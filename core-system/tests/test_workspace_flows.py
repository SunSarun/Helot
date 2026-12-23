"""Integration coverage for progress, reservations, and customer access."""

import base64
import hashlib
import hmac
import json
import os
import re
import struct
import time
from contextlib import contextmanager, redirect_stderr, redirect_stdout
from io import BytesIO, StringIO
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
import zlib
from unittest.mock import patch
from urllib.error import HTTPError
from uuid import uuid4

from psycopg import connect, sql
from psycopg.conninfo import make_conninfo

from api.routes import dispatch, upload
from crm import database, files, two_step
from crm.config import DatabaseConfig
from crm.repository import _token_hash, hash_password

TWO_STEP_REQUIRED = two_step.required


class WorkspaceFlowsTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        dsn = os.environ.get("HELOT_TEST_DATABASE_URL")
        if not dsn:
            raise unittest.SkipTest("Set HELOT_TEST_DATABASE_URL for the PostgreSQL flow tests.")
        schema_name = f"crm_test_{uuid4().hex}"
        schema = sql.Identifier(schema_name)
        with connect(dsn) as connection:
            connection.execute(sql.SQL("CREATE SCHEMA {}").format(schema))

        def drop_schema():
            with connect(dsn) as connection:
                connection.execute(sql.SQL("DROP SCHEMA {} CASCADE").format(schema))

        cls.addClassCleanup(drop_schema)
        scoped_dsn = make_conninfo(dsn, options=f"-c search_path={schema_name}")
        config = DatabaseConfig(postgres_dsn=scoped_dsn)
        cls.enterClassContext(patch.object(database, "DATABASE", config))
        cls.enterClassContext(patch("crm.cache.REDIS_URL", ""))
        # Advisory locks span schemas: keep the flow tests independent of the live bot worker.
        cls.enterClassContext(patch("crm.telegram_bot.POLL_LOCK", int(uuid4().hex[:15], 16)))
        # Uploaded files go to a temporary folder instead of ~/helot-data.
        cls.file_dir = cls.enterClassContext(TemporaryDirectory())
        cls.enterClassContext(patch.dict(os.environ, {"HELOT_FILE_DIR": cls.file_dir}))
        # Staff sign in with only a password here. The two-step tests ask for the code again (two_step_required).
        cls.secret_dir = cls.enterClassContext(TemporaryDirectory())
        cls.enterClassContext(patch.dict(os.environ, {"HELOT_TWO_STEP_KEY_FILE": str(Path(cls.secret_dir) / "two-step-key")}))
        cls.enterClassContext(patch("crm.two_step.required", return_value=False))
        database.init_db()
        seed = Path(__file__).resolve().parents[2] / "database" / "seeds" / "preview.sql"
        with connect(scoped_dsn, autocommit=True) as connection:
            connection.execute(seed.read_text(encoding="utf-8"))

    def api(self, method, path, payload=None, cookie="", status=200):
        actual, data, headers = dispatch(method, "/api" + path, "application/json", json.dumps(payload or {}).encode(), cookie, False)
        if isinstance(data, files.FileBody):
            # Files stream as raw downloads; the older tests compare them as base64.
            # Pictures may be cached for a day under their versioned URL; every other file is never stored.
            self.assertEqual(headers.get("Cache-Control"), "private, max-age=86400" if path.startswith("/photos/") else "private, no-store")
            with data.open() as source:
                data = {"fileName": data.name, "fileData": base64.b64encode(source.read()).decode()}
        self.assertEqual(actual, status, data)
        return data, headers.get("Set-Cookie", "").partition(";")[0]

    def login(self, email="admin@email.com", password="admin"):
        return self.api("POST", "/auth/login", {"email": email, "password": password})

    def test_telegram_chat_private_replies_scope_retries_and_stop(self):
        from crm import telegram_bot
        _, admin = self.login()
        _, agent = self.login("agent@email.com", "agent")
        _, portal = self.login("client@email.com", "client")
        _, finance = self.login("finance@email.com", "finance")
        path = "/telegram-chat"
        chat = "93322011"
        thread = path + "/" + chat
        def update(seq, text, kind="private"):
            return {"update_id": seq, "message": {"chat": {"id": int(chat), "type": kind},
                    "from": {"id": int(chat), "first_name": "Messenger"}, "text": text}}

        with patch("crm.telegram.current_token", return_value="93322:test"), patch("crm.telegram.call") as call:
            telegram_bot.remember_bot("93322", "test_bot")
            with database.get_connection() as conn:
                telegram_bot.process_updates(conn, [update(1, "/start"), update(2, "Hello"), update(2, "Hello"),
                                                     update(3, "Group", "group")])
            self.api("GET", path, cookie=portal, status=403)
            self.api("GET", path, cookie=finance, status=403)
            self.api("GET", thread, cookie=agent, status=404)
            self.assertEqual([(m["kind"], m["text"]) for m in self.api("GET", thread, cookie=admin)[0]["messages"]], [("start", ""), ("text", "Hello")])
            with database.get_connection() as conn:
                telegram_bot._link(conn, chat, "primary-SAMPLE-CL-1")
                telegram_bot.process_updates(conn, [update(4, "Tax question")])
            self.assertEqual([(m["kind"], m["text"]) for m in self.api("GET", thread, cookie=agent)[0]["messages"]], [("start", ""), ("text", "Tax question")])
            payload = {"requestId": "telegram-chat-test-01", "message": "Reply", "contactId": "primary-SAMPLE-CL-1", "botId": "93322"}
            call.return_value = {"message_id": 42}
            for _ in range(2):
                self.assertEqual(self.api("POST", thread, payload, agent)[0]["message"]["status"], "Sent")
            call.assert_called_once_with("93322:test", "sendMessage", {"chat_id": chat, "text": "Reply"})
            self.api("POST", thread, {**payload, "message": "Different"}, agent, status=400)
            with database.get_connection() as conn:
                telegram_bot.process_updates(conn, [update(5, "/stop")])
            self.api("POST", thread, {**payload, "requestId": "telegram-chat-test-02"}, admin, status=400)
            call.assert_called_once()
            with database.get_connection() as conn:
                conn.execute("DELETE FROM telegram_chat_messages WHERE chat_id = ?", (chat,))
                conn.execute("DELETE FROM telegram_subscribers WHERE chat_id = ?", (chat,))
            telegram_bot.forget_bot()

    def test_telegram_conversation_shows_everything_with_its_start_and_end(self):
        from crm import telegram_alerts, telegram_bot, telegram_chat
        from crm.telegram import TelegramError
        _, admin = self.login()
        _, agent = self.login("agent@email.com", "agent")
        suffix = uuid4().hex[:8]
        chat = str(7_000_000_000 + int(suffix, 16))
        thread = f"/telegram-chat/{chat}"
        noon = 1_797_000_000
        contact = "primary-SAMPLE-CL-1"
        def update(seq, **message):
            return {"update_id": seq, "message": {"chat": {"id": int(chat), "type": "private"}, "date": noon + seq,
                    "from": {"id": int(chat), "first_name": "Sok", "username": f"sok_{suffix}"}, **message}}
        def shown(cookie=admin):
            return [(item["kind"], item["text"]) for item in self.api("GET", thread, cookie=cookie)[0]["messages"]]
        def listed():
            return next(item for item in self.api("GET", "/telegram-chat", cookie=admin)[0]["threads"] if item["id"] == chat)

        with patch("crm.telegram.current_token", return_value="6161:test"), patch("crm.telegram.call") as call:
            telegram_bot.remember_bot("6161", "history_bot")
            def arrive(*updates):
                """The worker reads these updates, and its replies go out."""
                call.side_effect = lambda token, method, *_, **__: list(updates) if method == "getUpdates" else {"message_id": 1}
                telegram_bot.sync_once("6161:test")
                call.side_effect = None
                call.return_value = {"message_id": 1}

            arrive(update(1, text="/start secret-invite-token"))
            self.assertEqual(shown(), [("start", ""), ("bot", telegram_bot.WELCOME_UNLINKED)])
            self.assertEqual((listed()["lastKind"], listed()["endedAt"]), ("start", ""))
            with database.get_connection() as conn:
                telegram_bot._link(conn, chat, contact)
            # Everything the person sends is kept: text, attachments with a caption, a name or nothing, a phone number.
            arrive(update(2, text="Hello"), update(3, photo=[{"file_id": "a"}], caption="My receipt"), update(4, voice={"file_id": "b"}),
                   update(5, document={"file_name": "tax.pdf"}), update(6, sticker={"emoji": "🙏"}), update(7, pinned_message={"text": "x"}),
                   update(8, contact={"user_id": 5, "phone_number": "+85512"}), update(9, text="/start"))
            said = [("text", "Hello"), ("photo", "My receipt"), ("voice", ""), ("file", "tax.pdf"), ("sticker", "🙏"), ("contact", ""), ("text", "/start")]
            everything = shown()
            self.assertEqual([item for item in everything if item[0] not in ("start", "bot")], said)
            self.assertEqual([text for kind, text in everything if kind == "bot"][1], telegram_bot.PHONE_NOT_OWN)
            self.assertNotIn("secret-invite-token", json.dumps(everything))
            # An Agent for that company sees it from when the chat was linked, and when it started.
            self.assertEqual(shown(agent)[0], ("start", ""))
            self.assertNotIn(("bot", telegram_bot.WELCOME_UNLINKED), shown(agent))
            self.assertIn(("photo", "My receipt"), shown(agent))

            # Messages sent from other pages belong to the same chat.
            self.api("POST", f"/contacts/{contact}/messages", {"requestId": f"history-contact-{suffix}", "channel": "Telegram", "message": "From Contacts"}, admin)
            with database.get_connection() as conn:
                telegram_chat.record(conn, chat, "campaign", "New year offer", sender="New year", status="Sent")
            latest = [m for m in self.api("GET", thread, cookie=admin)[0]["messages"] if m["text"] in ("From Contacts", "New year offer")]
            self.assertEqual([(m["kind"], m["text"], m["sender"], m["status"]) for m in latest],
                             [("text", "From Contacts", "Mina Aun", "Sent"), ("campaign", "New year offer", "New year", "Sent")])
            self.assertEqual((listed()["last"], listed()["lastKind"]), ("From Contacts", "text"))  # not the campaign

            # Notifications to the company's portal account: bills only for people who see invoices, no private names.
            with database.get_connection() as conn:
                portal = conn.execute("SELECT id FROM users WHERE email = 'client@email.com'").fetchone()["id"]
                staff = conn.execute("SELECT id FROM users WHERE email = 'manager@email.com'").fetchone()["id"]
            def notify(user, kind, **details):
                with database.get_connection() as conn:
                    conn.execute("DELETE FROM telegram_alerts WHERE user_id = ? OR chat_id = ?", (user, chat))
                    telegram_alerts.attach(conn, user, chat, "Sok", turn_on=True)
                    telegram_alerts.person(conn, user, kind, "/portal", **details)
                    conn.execute("UPDATE telegram_alert_queue SET send_at = now()")
                self.assertEqual(telegram_alerts.deliver_due("6161:test"), 1)
            notify(portal, "invoice_issued", invoice="INV-9", amount="$75.00", due="2027-01-02")
            notify(portal, "message", name="Private Colleague")
            notify(staff, "message", name="Another Client")
            texts = shown()
            self.assertEqual([kind for kind, _ in texts[-2:]], ["bill", "notification"])
            self.assertIn("$75.00", texts[-2][1])
            self.assertEqual(texts[-1][1], "New message from …")
            self.assertNotIn("bill", [kind for kind, _ in shown(agent)])
            self.assertIn("notification", [kind for kind, _ in shown(agent)])

            # /stop ends it, once; a new /start begins again; blocking the bot ends it too.
            arrive(update(3_000_000, text="/stop"), update(3_000_001, text="/stop"))
            ended = listed()
            self.assertFalse(ended["active"])
            self.assertTrue(ended["endedAt"])
            arrive(update(3_000_010, text="/start"))
            self.assertEqual(listed()["endedAt"], "")
            arrive({"update_id": 3_000_020, "my_chat_member": {"chat": {"id": int(chat), "type": "private"}, "date": noon + 3_000_020,
                                                               "new_chat_member": {"status": "kicked"}}})
            self.assertEqual([kind for kind, _ in shown() if kind in telegram_chat.MARKS], ["start", "stopped", "start", "blocked"])
            # A send that Telegram refuses does the same, without a second mark for a chat that has already ended.
            telegram_bot.mark_stopped(chat)
            self.assertEqual([kind for kind, _ in shown()].count("blocked"), 1)
            arrive(update(3_000_030, text="/start"))
            call.side_effect = TelegramError("blocked")
            current = self.api("GET", thread, cookie=admin)[0]
            refused = self.api("POST", thread, {"requestId": f"history-refused-{suffix}", "message": "Still there?", "contactId": contact,
                                                "botId": current["botId"]}, admin)[0]["message"]
            self.assertEqual((refused["status"], refused["kind"]), ("Failed", "text"))
            self.assertIn(refused["id"], [item["id"] for item in self.api("GET", thread, cookie=admin)[0]["messages"]])
            self.assertFalse(listed()["active"])

            # Long conversations come in pages, without gaps or repeats.
            with database.get_connection() as conn:
                conn.execute("""INSERT INTO telegram_chat_messages (bot_id, chat_id, client_id, request_id, body, status, created_at)
                    SELECT '6161', ?, 'SAMPLE-CL-1', 'old-' || n, 'Old ' || n, 'Received', to_timestamp(? - n / 3) FROM generate_series(1, 450) n""", (chat, noon))
            from urllib.parse import quote
            page = self.api("GET", thread, cookie=admin)[0]
            seen = page["messages"]
            pages = 1
            while page["nextBefore"]:
                page = self.api("GET", f"{thread}?before={quote(page['nextBefore'], safe='')}", cookie=admin)[0]
                seen = page["messages"] + seen
                pages += 1
            self.assertEqual(pages, 3)
            self.assertEqual(len({item["id"] for item in seen}), len(seen))
            self.assertEqual(sum(item["text"].startswith("Old ") for item in seen), 450)
            self.assertEqual([item["at"] for item in seen], sorted(item["at"] for item in seen))
            for bad in ("x", "2027-01-01|m1", "|m1", "2027-01-01T00:00:00%2B00:00|"):
                self.api("GET", f"{thread}?before={bad}", cookie=admin, status=400)

            # Chats from before this was recorded: the one-time step marks their start before their first message.
            with database.get_connection() as conn:
                conn.execute("DELETE FROM telegram_chat_messages WHERE chat_id = ? AND kind <> 'text'", (chat,))
                telegram_chat.mark_starts(conn)
                telegram_chat.mark_starts(conn)
                rows = conn.execute("SELECT kind FROM telegram_chat_messages WHERE chat_id = ? ORDER BY created_at, id", (chat,)).fetchall()
                self.assertEqual([row["kind"] for row in rows].count("start"), 1)
                self.assertEqual(rows[0]["kind"], "start")
                conn.execute("DELETE FROM telegram_alerts WHERE chat_id = ?", (chat,))
                conn.execute("DELETE FROM telegram_chat_messages WHERE bot_id = '6161'")
                conn.execute("DELETE FROM telegram_subscribers WHERE chat_id = ?", (chat,))
            telegram_bot.forget_bot()

    def test_telegram_list_says_who_each_person_is(self):
        from crm import telegram_alerts, telegram_bot
        _, admin = self.login()
        _, agent = self.login("agent@email.com", "agent")
        suffix = uuid4().hex[:8]
        base = 5_000_000_000 + int(suffix, 16)
        chats = client, boss, visitor, stranger = [str(base + n) for n in range(4)]
        sequence = iter(range(1, 100))
        def says(who, text, name="Sok"):
            with database.get_connection() as conn:
                telegram_bot.process_updates(conn, [{"update_id": next(sequence), "message": {
                    "chat": {"id": int(who), "type": "private"}, "from": {"id": int(who), "first_name": name}, "text": text}}])
        def people(cookie=admin):
            return {item["id"]: item for item in self.api("GET", "/telegram-chat", cookie=cookie)[0]["threads"] if item["id"] in chats}
        def user(conn, email):
            return conn.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone()["id"]

        with patch("crm.telegram.current_token", return_value="8383:test"), patch("crm.telegram.call", return_value={"message_id": 1}):
            telegram_bot.remember_bot("8383", "people_bot")
            for chat in chats:
                says(chat, "/start")
            self.assertEqual({item["who"] for item in people().values()}, {"unknown"})
            with database.get_connection() as conn:
                telegram_bot._link(conn, client, "primary-SAMPLE-CL-1")
                telegram_alerts.attach(conn, user(conn, "manager@email.com"), boss, "Boss", turn_on=True)
                # Signed in from the Mini App only, and an account nobody linked to a contact.
                conn.execute("DELETE FROM telegram_app_links WHERE user_id = ?", (user(conn, "client@email.com"),))
                conn.execute("INSERT INTO telegram_app_links (telegram_user_id, user_id, linked_at) VALUES (?, ?, '')",
                             (int(visitor), user(conn, "client@email.com")))
                contact = conn.execute("SELECT phone, email FROM company_contacts WHERE id = 'primary-SAMPLE-CL-1'").fetchone()
                manager = conn.execute("SELECT assigned_manager FROM clients WHERE id = 'SAMPLE-CL-1'").fetchone()["assigned_manager"]
                names = {email: conn.execute("SELECT name FROM users WHERE email = ?", (email,)).fetchone()["name"]
                         for email in ("manager@email.com", "client@email.com")}
            says(client, "Hello")
            says(boss, "Testing the bot")
            found = people()
            self.assertEqual({chat: (item["who"], item["role"]) for chat, item in found.items()},
                             {client: ("client", ""), boss: ("staff", "Manager"), visitor: ("client", ""), stranger: ("unknown", "")})
            one = found[client]
            self.assertEqual((one["name"], one["company"], one["clientId"], one["agent"], one["primary"], one["telegramName"]),
                             ("Malis Heng", "Lantern Supply (Sample)", "SAMPLE-CL-1", manager, True, "Sok"))
            self.assertEqual((one["phone"], one["email"]), (contact["phone"], contact["email"]))
            self.assertEqual(found[boss]["name"], names["manager@email.com"])  # the account's name, not the Telegram one
            self.assertEqual((found[visitor]["name"], found[visitor]["contactId"]), (names["client@email.com"], None))
            self.assertTrue(found[visitor]["company"])
            self.assertEqual((found[stranger]["name"], found[stranger]["company"], found[stranger]["agent"]), ("Sok", "", ""))
            # The bell says the same.
            bell = {item["id"]: (item["name"], item["who"], item["role"]) for item in self.api("GET", "/bootstrap", cookie=admin)[0]["telegramUnread"]}
            self.assertEqual(bell, {client: ("Malis Heng", "client", ""), boss: (names["manager@email.com"], "staff", "Manager")})
            # Who wrote last, for "Waiting for reply". Pressing Start is not a message.
            self.assertTrue(one["lastIncoming"] and one["lastAt"])
            self.assertFalse(found[stranger]["lastIncoming"])
            self.api("POST", f"/telegram-chat/{client}", {"requestId": f"who-answer-{suffix}", "message": "Yes", "contactId": "primary-SAMPLE-CL-1", "botId": "8383"}, agent)
            self.assertEqual((people()[client]["lastIncoming"], people()[client]["last"]), (False, "Yes"))
            self.assertTrue(people()[client]["lastSender"])
            # An Agent still sees only their own clients.
            self.assertEqual(list(people(agent)), [client])

            with database.get_connection() as conn:
                conn.execute("DELETE FROM telegram_alert_queue")
                conn.execute("DELETE FROM telegram_alerts WHERE chat_id = ANY(?)", (chats,))
                conn.execute("DELETE FROM telegram_app_links WHERE telegram_user_id = ?", (int(visitor),))
                conn.execute("DELETE FROM telegram_chat_messages WHERE bot_id = '8383'")
                conn.execute("DELETE FROM telegram_subscribers WHERE chat_id = ANY(?)", (chats,))
            telegram_bot.forget_bot()

    def test_new_telegram_messages_reach_the_clients_agent_and_administrators(self):
        from crm import telegram_alerts, telegram_bot
        _, admin = self.login()
        _, manager = self.login("manager@email.com", "manager")
        _, agent = self.login("agent@email.com", "agent")
        _, finance = self.login("finance@email.com", "finance")
        _, portal = self.login("client@email.com", "client")
        suffix = uuid4().hex[:8]
        base = 6_000_000_000 + int(suffix, 16)
        chat, stranger, bosses, agents = (str(base + n) for n in range(4))
        # Another agent, who does not work with this client.
        invite = self.api("POST", "/users", {"role": "Agent", "name": f"Other Agent {suffix}", "email": f"other-{suffix}@example.com"}, admin, status=201)[0]
        _, other = self.api("POST", "/auth/accept", {"token": invite["token"], "password": "other-agent-password"})
        staff = {"admin": admin, "manager": manager, "agent": agent, "other": other, "finance": finance}
        thread = f"/telegram-chat/{chat}"
        sequence = iter(range(1, 100))
        def says(who, text):
            with database.get_connection() as conn:
                telegram_bot.process_updates(conn, [{"update_id": next(sequence), "message": {
                    "chat": {"id": int(who), "type": "private"}, "from": {"id": int(who), "first_name": "Sok"}, "text": text}}])
        def bells():
            """Who has something new in the bell: {who: {chat: count}}."""
            found = {who: {item["id"]: item["count"] for item in self.api("GET", "/bootstrap", cookie=cookie)[0]["telegramUnread"]}
                     for who, cookie in staff.items()}
            return {who: items for who, items in found.items() if items}
        def queued():
            with database.get_connection() as conn:
                rows = conn.execute("SELECT u.email, q.kind, q.path FROM telegram_alert_queue q JOIN users u ON u.id = q.user_id").fetchall()
                conn.execute("DELETE FROM telegram_alert_queue")
            return {row["email"].partition("@")[0]: (row["kind"], row["path"]) for row in rows}

        with patch("crm.telegram.current_token", return_value="7272:test"), patch("crm.telegram.call", return_value={"message_id": 1}):
            telegram_bot.remember_bot("7272", "bell_bot")
            with database.get_connection() as conn:
                for email, where in (("admin@email.com", bosses), ("agent@email.com", agents)):
                    person = conn.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone()["id"]
                    telegram_alerts.attach(conn, person, where, "Staff", turn_on=True)
                conn.execute("DELETE FROM telegram_alert_queue")
            says(chat, "/start")
            with database.get_connection() as conn:
                telegram_bot._link(conn, chat, "primary-SAMPLE-CL-1")
            self.assertEqual(bells(), {})  # pressing Start is not a message
            says(chat, "Hello")
            says(chat, "Are you there?")
            # The client's agent, Managers and Administrators; not other agents, and not Finance or the portal.
            self.assertEqual(bells(), {who: {chat: 2} for who in ("admin", "manager", "agent")})
            self.assertNotIn("telegramUnread", self.api("GET", "/bootstrap", cookie=portal)[0])
            path = f"/communications?view=telegram&chat={chat}"
            self.assertEqual(queued(), {who: ("telegram_message", path) for who in ("admin", "agent")})
            entry = self.api("GET", "/bootstrap", cookie=agent)[0]["telegramUnread"][0]
            self.assertEqual((entry["name"], entry["company"]), ("Malis Heng", "Lantern Supply (Sample)"))
            # Someone not linked to a client yet reaches only the people who see everyone.
            says(stranger, "/start")
            says(stranger, "Is this the tax office?")
            self.assertEqual({who: stranger in items for who, items in bells().items()}, {"admin": True, "manager": True, "agent": False})
            self.assertEqual(list(queued()), ["admin"])
            self.assertEqual(next(iter(bells()["admin"])), stranger)  # newest first

            # Looking at the list, or a tab in the background, reads nothing. Opening the conversation does, for that person only.
            self.api("GET", thread, cookie=agent)
            self.assertEqual(bells()["agent"], {chat: 2})
            says(chat, "One more")
            opened = self.api("GET", f"{thread}?reading=1", cookie=agent)[0]
            self.assertEqual(next(item["unread"] for item in opened["threads"] if item["id"] == chat), 3)
            self.assertNotIn("agent", bells())
            self.assertEqual(bells()["admin"][chat], 3)
            self.assertEqual(list(queued()), ["admin"])  # the agent has seen it, so nothing goes to their Telegram
            # An answer settles it for everyone.
            self.api("POST", thread, {"requestId": f"bell-answer-{suffix}", "message": "Yes", "contactId": "primary-SAMPLE-CL-1", "botId": "7272"}, agent)
            self.assertEqual(bells(), {who: {stranger: 1} for who in ("admin", "manager")})

            # Switched off: no bell and no Telegram for new messages, and the rest still arrives. It works without Telegram too.
            settings = "/me/telegram"
            self.api("PUT", settings, {"messages": "no"}, agent, status=400)
            says(chat, "Before")
            self.assertFalse(self.api("PUT", settings, {"messages": False}, agent)[0]["messages"])
            self.assertFalse(self.api("PUT", settings, {"messages": False}, manager)[0]["messages"])
            self.assertEqual(list(queued()), ["admin"])  # what was still waiting for the agent is dropped
            says(chat, "Quiet, please")
            self.assertEqual(list(bells()), ["admin"])
            self.assertEqual(list(queued()), ["admin"])
            self.assertTrue(self.api("GET", settings, cookie=agent)[0]["enabled"])
            self.assertEqual(next(item["unread"] for item in self.api("GET", "/telegram-chat", cookie=agent)[0]["threads"] if item["id"] == chat), 2)
            with database.get_connection() as conn:
                person = conn.execute("SELECT id FROM users WHERE email = 'agent@email.com'").fetchone()["id"]
                telegram_alerts.person(conn, person, "message", "/communications", name="Mina")
                telegram_alerts.person(conn, person, "file_shared", "/files", file="Plan")
            self.assertEqual(queued(), {"agent": ("file_shared", "/files")})
            # Saving other settings keeps the choice. Switching it on again shows what is still waiting.
            self.api("PATCH", "/me/settings", {"phone": "012 000 111"}, agent)
            self.assertFalse(self.api("GET", settings, cookie=agent)[0]["messages"])
            for cookie in (agent, manager):
                self.assertTrue(self.api("PUT", settings, {"messages": True}, cookie)[0]["messages"])
            self.assertEqual(bells()["agent"], {chat: 2})

            with database.get_connection() as conn:
                conn.execute("DELETE FROM telegram_alert_queue")
                conn.execute("DELETE FROM telegram_alerts WHERE chat_id = ANY(?)", ([bosses, agents],))
                conn.execute("DELETE FROM telegram_chat_messages WHERE bot_id = '7272'")
                conn.execute("DELETE FROM telegram_subscribers WHERE chat_id = ANY(?)", ([chat, stranger],))
            telegram_bot.forget_bot()

    def test_stored_colours_are_palette_tokens(self):
        from crm import repository
        tokens = {"bg-brand-soft", "text-brand-text", "bg-teal-soft", "text-teal"}
        _, admin = self.login()
        data = self.api("GET", "/bootstrap", cookie=admin)[0]
        self.assertTrue(data["clients"] and data["services"] and data["activities"])
        for item in data["clients"] + data["activities"]:
            self.assertLessEqual({item["avatarBg"], item["avatarText"]}, tokens, item["id"])
        for item in data["services"]:
            self.assertLessEqual({item["badgeBg"], item["badgeText"]}, tokens, item["id"])

        # Rows stored by older versions carry hex classes: the one-time step renames them.
        legacy = {"plum": ("bg-[#F3ECF8]", "text-[#4F2170]"), "teal": ("bg-[#E6F4F2]", "text-[#0F6B66]"),
                  "amber": ("bg-[#FDF2DC]", "text-[#9A6314]"), "other": ("bg-[#123456]", "text-[#654321]")}
        ids = [f"ACT-palette-{name}" for name in legacy]
        with database.get_connection() as conn:
            for id_, (bg, text) in zip(ids, legacy.values()):
                conn.execute("""
                    INSERT INTO activities (id, initials, avatar_bg, avatar_text, text, target, time)
                    VALUES (?, 'PT', ?, ?, 'Palette check', '', '')
                """, (id_, bg, text))
            repository.use_palette_tokens(conn)
            rows = conn.execute("SELECT id, avatar_bg, avatar_text FROM activities WHERE id = ANY(?)", (ids,)).fetchall()
            conn.execute("DELETE FROM activities WHERE id = ANY(?)", (ids,))
        self.assertEqual({r["id"]: (r["avatar_bg"], r["avatar_text"]) for r in rows}, {
            "ACT-palette-plum": ("bg-brand-soft", "text-brand-text"),
            "ACT-palette-teal": ("bg-teal-soft", "text-teal"),
            "ACT-palette-amber": ("bg-warning-soft", "text-warning"),
            "ACT-palette-other": ("bg-brand-soft", "text-brand-text"),
        })

    def test_project_cookie_rename_preserves_previous_sessions(self):
        _, cookie = self.login()
        self.assertTrue(cookie.startswith("helot_session="))
        previous = cookie.replace("helot_session=", "shalom_session=", 1)
        self.api("GET", "/bootstrap", cookie=previous)
        # A present new cookie takes priority over an old cookie with the same session.
        self.api("GET", "/bootstrap", cookie="helot_session=invalid; " + previous, status=401)
        self.api("POST", "/auth/logout", {}, previous)
        self.api("GET", "/bootstrap", cookie=cookie, status=401)

    def test_contact_email_composer_is_scoped_and_prevents_duplicate_sends(self):
        from concurrent.futures import ThreadPoolExecutor
        from unittest.mock import MagicMock
        _, admin = self.login()
        _, agent = self.login("agent@email.com", "agent")
        _, finance = self.login("finance@email.com", "finance")
        _, portal = self.login("client@email.com", "client")
        contact = self.api("POST", "/contacts", {"name": "Direct email recipient", "clientId": "SAMPLE-CL-1", "email": "direct@example.test"}, admin, status=201)[0]["contact"]
        foreign = self.api("POST", "/contacts", {"name": "Unassigned email recipient", "clientId": "SAMPLE-CL-4", "email": "foreign@example.test"}, admin, status=201)[0]["contact"]
        path = f"/contacts/{contact['id']}/messages"
        payload = {"requestId": "contact-email-request-0001", "channel": "Email", "subject": "Your filing", "message": "The review is complete."}
        deliver = MagicMock(return_value="sent")
        with patch("crm.stalwart_settings.sending_config", return_value={"sender": "crm@example.test"}), patch("crm.stalwart_settings.sender") as sender:
            sender.return_value.__enter__.return_value = deliver
            self.api("GET", path, status=401)
            self.api("GET", path, cookie=portal, status=403)
            self.api("POST", path, payload, portal, status=403)
            self.api("POST", f"/contacts/{foreign['id']}/messages", payload, agent, status=404)
            self.api("POST", f"/contacts/{foreign['id']}/messages", payload, finance, status=404)
            options = self.api("GET", path, cookie=finance)[0]["options"]
            self.assertTrue(options["channels"]["Email"]["ready"])
            self.assertEqual(options["channels"]["Email"]["recipient"], "direct@example.test")
            self.assertNotIn("password", json.dumps(options))
            self.api("POST", path, {**payload, "subject": "Bad\r\nBcc: attacker@example.test"}, finance, status=400)
            self.api("POST", path, {**payload, "message": " "}, finance, status=400)
            # Two concurrent requests can claim this message only once.
            with ThreadPoolExecutor(max_workers=2) as pool:
                responses = list(pool.map(lambda _: self.api("POST", path, {**payload, "to": "attacker@example.test", "sender": "forged@example.test"}, finance)[0]["message"], range(2)))
            self.assertEqual(responses[0]["id"], responses[1]["id"])
            deliver.assert_called_once_with("direct@example.test", "Your filing", "The review is complete.")
            result = self.api("GET", path + "/" + payload["requestId"], cookie=finance)[0]["message"]
            self.assertEqual(result["status"], "Sent")
            self.assertEqual(self.api("POST", path, payload, finance)[0]["message"], result)
            self.api("GET", path + "/" + payload["requestId"], cookie=agent, status=404)
            self.api("POST", path, {**payload, "message": "A different body"}, finance, status=400)
            deliver.assert_called_once()
            self.api("PATCH", f"/contacts/{contact['id']}", {"archived": True}, admin)
            self.api("POST", path, {**payload, "requestId": "contact-email-request-0002"}, finance, status=400)
            self.assertEqual(self.api("POST", path, payload, finance)[0]["message"]["status"], "Sent")

    def test_contact_email_uncertain_delivery_is_not_resent(self):
        from crm.stalwart_settings import SendRefused
        _, admin = self.login()
        path = "/contacts/primary-SAMPLE-CL-1/messages"
        payload = {"requestId": "uncertain-email-request-0001", "channel": "Email", "subject": "Follow-up", "message": "Please review the attached filing details."}
        with patch("crm.stalwart_settings.sending_config", side_effect=ValueError("private configuration detail")):
            options = self.api("GET", path, cookie=admin)[0]["options"]
            self.assertFalse(options["channels"]["Email"]["ready"])
            self.assertNotIn("private configuration detail", json.dumps(options))
            self.api("POST", path, payload, admin, status=400)
        with patch("crm.stalwart_settings.sending_config", return_value={"sender": "crm@example.test"}), patch("crm.stalwart_settings.sender") as sender:
            deliver = sender.return_value.__enter__.return_value
            deliver.return_value = "failed"
            first = self.api("POST", path, payload, admin)[0]["message"]
            self.assertEqual(first["status"], "Unknown")
            again = self.api("POST", path, payload, admin)[0]["message"]
            self.assertEqual(first, again)
            deliver.assert_called_once()
            deliver.side_effect = SendRefused("Stalwart refused the sender address. Check the sender email is allowed for this mailbox.")
            refused = self.api("POST", path, {**payload, "requestId": "refused-email-request-0001"}, admin)[0]["message"]
            self.assertEqual(refused["status"], "Failed")
            # Primary contacts can be sent to without creating an additional contact record.
            self.assertIn("sender address", refused["error"])

    def test_contact_telegram_composer_requires_active_subscription(self):
        from crm.telegram import TelegramError
        _, admin = self.login()
        _, agent = self.login("agent@email.com", "agent")
        contact = self.api("POST", "/contacts", {"name": "Direct Telegram recipient", "clientId": "SAMPLE-CL-1", "telegramUsername": "Direct_User", "telegramChatId": "71001"}, admin, status=201)[0]["contact"]
        path = f"/contacts/{contact['id']}/messages"
        payload = {"requestId": "contact-telegram-request-0001", "channel": "Telegram", "message": "Your filing is ready."}
        with patch("crm.telegram.current_token", return_value="4242:test-token"), patch("crm.telegram.call", return_value={"message_id": 81}) as send:
            self.assertFalse(self.api("GET", path, cookie=agent)[0]["options"]["channels"]["Telegram"]["ready"])
            self.api("POST", path, payload, agent, status=400)
            send.assert_not_called()
            with database.get_connection() as conn:
                conn.execute("""INSERT INTO telegram_subscribers (chat_id, telegram_user_id, username, display_name, status, contact_id, started_at, updated_at)
                    VALUES ('71001', '71001', 'Direct_User', 'Subscriber', 'Active', ?, 'now', 'now')""", (contact["id"],))
            self.assertTrue(self.api("GET", path, cookie=agent)[0]["options"]["channels"]["Telegram"]["ready"])
            self.api("POST", path, {**payload, "message": "😀" * 2001}, agent, status=400)
            result = self.api("POST", path, {**payload, "chatId": "999999", "to": "@attacker"}, agent)[0]["message"]
            self.assertEqual(result["status"], "Sent")
            send.assert_called_once_with("4242:test-token", "sendMessage", {"chat_id": "71001", "text": "Your filing is ready."})
            self.assertNotIn("test-token", json.dumps(result))
            self.assertNotIn("71001", json.dumps(result))
            self.assertEqual(self.api("POST", path, payload, agent)[0]["message"], result)
            send.assert_called_once()
            send.side_effect = TelegramError("blocked")
            failed = self.api("POST", path, {**payload, "requestId": "contact-telegram-request-0002"}, agent)[0]["message"]
            self.assertEqual(failed["status"], "Failed")
            self.assertFalse(self.api("GET", path, cookie=agent)[0]["options"]["channels"]["Telegram"]["ready"])
            self.api("POST", path, {**payload, "requestId": "contact-telegram-request-0003"}, agent, status=400)

    def document_html(self, client_id, invoice_id, payment_id=None):
        """The HTML an invoice or receipt PDF is printed from; text cannot simply be read back from a PDF."""
        from crm import billing_documents, client_delivery
        invoice, payment, client = client_delivery.billing_record(client_id, invoice_id, payment_id)
        return billing_documents.render_html(invoice, client, payment)

    def assertPdf(self, download, name):
        self.assertEqual(download["fileName"], name)
        self.assertTrue(base64.b64decode(download["fileData"]).startswith(b"%PDF-"))

    def customer(self, administrator_cookie, company_id, email):
        invitation, _ = self.api("POST", "/users", {
            "role": "Customer", "name": email.partition("@")[0], "email": email, "customerClientId": company_id,
        }, administrator_cookie, status=201)
        return self.api("POST", "/auth/accept", {"token": invitation["token"], "password": "portal-test-password"})

    def company_admin(self, administrator_cookie, company_id, email):
        """A portal login that staff make the company's primary contact, which makes it the company admin."""
        state, cookie = self.customer(administrator_cookie, company_id, email)
        self.api("POST", f"/clients/{company_id}/primary-contact", {"userId": state["user"]["id"]}, administrator_cookie)
        state, _ = self.api("GET", "/bootstrap", cookie=cookie)
        self.assertEqual(state["user"]["companyRole"], "Admin")
        return state, cookie

    def test_completed_task_reports_are_explicit_and_company_scoped(self):
        _, admin = self.login()
        _, agent = self.login("agent@email.com", "agent")
        _, portal = self.customer(admin, "SAMPLE-CL-1", "reports-one@example.com")
        _, other = self.customer(admin, "SAMPLE-CL-4", "reports-other@example.com")
        task = self.api("POST", "/tasks", {
            "title": "Report integration task", "clientId": "SAMPLE-CL-1", "assignee": "Veasna Pen",
            "notes": "INTERNAL: never publish automatically",
        }, admin, status=201)[0]["tasks"][0]
        path = f"/tasks/{task['id']}/report"
        report = {"title": "Tax work completed", "summary": "Reviewed the ledger and filed the return.",
                  "nextSteps": "Keep the filing confirmation.", "fileName": "confirmation.txt",
                  "fileData": base64.b64encode(b"Filing accepted").decode()}
        self.api("POST", path, report, agent, status=400)
        self.api("PATCH", f"/tasks/{task['id']}", {"status": "Completed"}, agent)
        self.api("POST", path, {"title": "", "summary": ""}, agent, status=400)
        self.api("POST", path, report, portal, status=403)
        saved = self.api("POST", path, report, agent)[0]["report"]
        self.assertEqual(saved["summary"], report["summary"])
        self.assertNotIn("INTERNAL", json.dumps(saved))
        retry = self.api("POST", path, {"title": "Duplicate", "summary": "Do not overwrite"}, agent)[0]["report"]
        self.assertEqual(saved, retry)
        visible = self.api("GET", "/portal/reports", cookie=portal)[0]["reports"]
        self.assertIn(saved["id"], {item["id"] for item in visible})
        self.assertNotIn(saved["id"], {item["id"] for item in self.api("GET", "/portal/reports", cookie=other)[0]["reports"]})
        attachment = f"/portal/reports/{saved['id']}/attachment"
        download = self.api("GET", attachment, cookie=portal)[0]
        self.assertEqual(base64.b64decode(download["fileData"]), b"Filing accepted")
        self.api("GET", attachment, cookie=other, status=404)
        self.api("GET", "/portal/reports", cookie=agent, status=403)
        self.api("GET", "/portal/reports", status=401)
        self.api("PATCH", f"/tasks/{task['id']}", {"assignee": "Mina Aun"}, admin)
        self.api("POST", path, report, agent, status=404)

    def test_portal_invoices_preview_payments_and_receipts_are_scoped_and_idempotent(self):
        _, admin = self.login()
        _, portal = self.customer(admin, "SAMPLE-CL-1", "invoices-one@example.com")
        _, other = self.customer(admin, "SAMPLE-CL-4", "invoices-other@example.com")
        made = self.api("POST", "/invoices", {"clientId": "SAMPLE-CL-1", "serviceName": "Advisory <script>alert(1)</script>", "total": 120.50}, admin, status=201)[0]
        inv = made["invoices"][0]
        self.api("POST", f"/invoices/{inv['id']}/payments", {"paymentType": "Partial", "amount": 20, "method": "Cash"}, admin)
        path = f"/portal/invoices/{inv['id']}/pay"
        self.api("GET", "/portal/invoices", status=401)
        self.api("GET", "/portal/invoices", cookie=admin, status=403)
        visible = self.api("GET", "/portal/invoices", cookie=portal)[0]["invoices"]
        self.assertIn(inv["id"], {item["id"] for item in visible})
        self.assertNotIn(inv["id"], {item["id"] for item in self.api("GET", "/portal/invoices", cookie=other)[0]["invoices"]})
        with patch.dict(os.environ, {"HELOT_PREVIEW_PAYMENTS": "0"}):
            self.api("POST", path, {"confirmPreview": True}, portal, status=403)
        with patch.dict(os.environ, {"HELOT_PREVIEW_PAYMENTS": "1"}):
            self.api("POST", path, {}, portal, status=400)
            self.api("POST", path, {"confirmPreview": True}, other, status=404)
            # Only the server's remaining balance, company and payment method may be used.
            result = self.api("POST", path, {"confirmPreview": True, "amount": 1, "clientId": "SAMPLE-CL-4", "method": "Cash"}, portal)[0]
            paid = next(item for item in result["invoices"] if item["id"] == inv["id"])
            again = self.api("POST", path, {"confirmPreview": True}, portal)[0]
            retried = next(item for item in again["invoices"] if item["id"] == inv["id"])
            self.assertEqual((paid["status"], paid["balance"], paid["paidAmount"]), ("Paid", 0, 120.50))
            self.assertEqual(paid["payments"], retried["payments"])
            self.assertEqual(len(paid["payments"]), 2)
            payment = paid["payments"][0]
            self.assertEqual((payment["amount"], payment["isPreview"], payment["method"]), (100.50, True, "Preview payment"))
            self.assertFalse(paid["payments"][1]["isPreview"])
            receipt_path = f"/portal/invoices/{inv['id']}/receipts/{payment['id']}"
            self.assertPdf(self.api("GET", receipt_path, cookie=portal)[0], f"{payment['receiptNumber']}.pdf")
            self.assertPdf(self.api("GET", f"/portal/invoices/{inv['id']}/document", cookie=portal)[0], f"{inv['id']}.pdf")
            html = self.document_html("SAMPLE-CL-1", inv["id"], payment["id"])
            self.assertIn("No money was charged", html)
            self.assertIn(payment["receiptNumber"], html)
            self.assertIn("$100.50", html)
            self.assertIn("Advisory &lt;script&gt;", html)
            self.assertNotIn("VAT included", html)
            self.assertNotIn("VAT (", self.document_html("SAMPLE-CL-1", inv["id"]))
            self.assertNotIn("<script>", html)
            self.api("GET", receipt_path, cookie=other, status=404)
            self.api("GET", f"/portal/invoices/{inv['id']}/receipts/PAY-missing", cookie=portal, status=404)
            self.api("GET", f"/portal/invoices/{inv['id']}/document", cookie=other, status=404)
        staff = self.api("GET", "/bootstrap", cookie=admin)[0]
        staff_invoice = next(item for item in staff["invoices"] if item["id"] == inv["id"])
        self.assertTrue(staff_invoice["payments"][0]["isPreview"])

    def test_health_reflects_database_readiness_even_when_cache_is_unavailable(self):
        ready, _ = self.api("GET", "/health")
        self.assertEqual((ready["service"], ready["status"], ready["databaseMode"]), ("helot-crm", "ok", "production"))
        with patch("api.routes.cache.status", return_value="unavailable"):
            degraded, _ = self.api("GET", "/health")
            self.assertEqual(degraded["cacheStatus"], "unavailable")
            self.assertEqual(degraded["status"], "ok")
        with patch("api.routes.database.healthy", return_value=False):
            down, _ = self.api("GET", "/health", status=503)
            self.assertEqual(down["status"], "unavailable")
        # A database that does not answer in time counts as not ready, without waiting for it.
        import threading
        import time
        release = threading.Event()

        def stalled_probe():
            release.wait(10)
            database._probe["ready"] = True

        with patch.object(database, "_run_probe", stalled_probe):
            started = time.monotonic()
            self.assertFalse(database.healthy(wait=0.2))
            self.assertFalse(database.healthy(wait=0.2))
            self.assertLess(time.monotonic() - started, 2)
            self.assertEqual(len([t for t in threading.enumerate() if t.name == "database-health"]), 1)
            release.set()
            database._probe["thread"].join(2)
        self.assertTrue(database.healthy())

    def test_customer_workspace_progress_and_files_stay_company_scoped(self):
        staff, admin = self.login()
        client_one = staff["clients"][0]["id"]
        client_two = staff["clients"][1]["id"]
        customer, first_cookie = self.customer(admin, client_one, "portal-one@example.com")
        _, second_cookie = self.customer(admin, client_two, "portal-two@example.com")
        self.assertEqual([client["id"] for client in customer["clients"]], [client_one])
        self.assertEqual(customer["user"]["role"], "User")
        self.assertNotIn("notes", customer["clients"][0])
        self.assertFalse(customer["users"] or customer["tasks"] or customer["invoices"])

        before = {item["id"] for item in staff["engagements"]}
        staff, _ = self.api("POST", "/engagements", {"clientId": client_one, "serviceId": "srv-ai"}, admin, status=201)
        service = next(service for service in staff["engagements"] if service["id"] not in before)
        service_id = service["id"]
        update = {"stageId": "collection", "status": "Completed", "dueDate": "2027-01-09", "customerNote": "Documents received."}
        self.api("PATCH", f"/engagements/{service_id}/progress", update, first_cookie, status=403)
        self.api("PATCH", f"/engagements/{service_id}/progress", {**update, "dueDate": "2027-02-30"}, admin, status=400)
        self.api("PATCH", f"/engagements/{service_id}/progress", update, admin)
        customer, _ = self.api("GET", "/bootstrap", cookie=first_cookie)
        progress = next(item["progress"] for item in customer["engagements"] if item["id"] == service_id)
        self.assertEqual(progress["percent"], 25)
        self.assertEqual(progress["stages"][0]["customerNote"], update["customerNote"])
        documents = [record for record in customer["documents"] if record["engagementId"] == service_id]
        self.assertEqual(len(documents), 3)
        self.assertTrue(all(not record["hasAttachment"] and "notes" not in record for record in documents))
        self.api("GET", f"/documents/{documents[0]['id']}/attachment", cookie=first_cookie, status=403)

        self.api("POST", "/chat", {"clientId": client_two}, first_cookie, status=404)
        thread, _ = self.api("POST", "/chat", {"clientId": client_one}, first_cookie)
        chat_id = thread["thread"]["id"]
        same_thread, _ = self.api("POST", "/chat", {"clientId": client_one}, admin)
        self.assertEqual(same_thread["thread"]["id"], chat_id)
        post = {"body": "Please confirm this file arrived.", "fileName": "statement.txt", "fileData": base64.b64encode(b"sample").decode(), "requestId": "unique-test-message-retry"}
        first, _ = self.api("POST", f"/chat/{chat_id}/messages", post, first_cookie)
        repeated, _ = self.api("POST", f"/chat/{chat_id}/messages", post, first_cookie)
        self.assertEqual(first, repeated)
        detail, _ = self.api("GET", f"/chat/{chat_id}", cookie=admin)
        # Only the sender may delete a message, so the other viewer sees canDelete false.
        self.assertEqual(detail["messages"], [{**first["message"], "canDelete": False}])
        file_path = f"/chat/{chat_id}/messages/{first['message']['id']}/attachment"
        file, _ = self.api("GET", file_path, cookie=admin)
        self.assertEqual(base64.b64decode(file["fileData"]), b"sample")
        self.api("GET", file_path, cookie=second_cookie, status=404)
        self.api("GET", f"/chat/{chat_id}", cookie=second_cookie, status=404)
        self.api("PATCH", f"/chat/{chat_id}", {"archived": True}, first_cookie, status=404)
        self.api("PATCH", f"/chat/{chat_id}", {"archived": True}, admin)
        self.api("POST", f"/chat/{chat_id}/messages", {"body": "Follow-up"}, first_cookie, status=400)
        self.api("GET", f"/chat/{chat_id}", cookie=first_cookie)
        self.api("PATCH", f"/chat/{chat_id}", {"archived": False}, admin)
        self.api("POST", f"/chat/{chat_id}/messages", {"body": "Received."}, admin)
        self.api("PATCH", f"/users/{customer['user']['id']}", {"role": "Administrator"}, admin, status=400)
        self.api("PATCH", f"/users/{customer['user']['id']}", {"customerClientId": client_two}, admin, status=400)
        self.api("PATCH", f"/users/{customer['user']['id']}", {"status": "Inactive"}, admin)
        self.api("GET", "/bootstrap", cookie=first_cookie, status=401)

    def test_customer_uploads_required_documents_for_staff_review(self):
        staff, admin = self.login()
        client_one = staff["clients"][0]["id"]
        client_two = staff["clients"][1]["id"]
        _, first_cookie = self.customer(admin, client_one, "upload-one@example.com")
        _, second_cookie = self.customer(admin, client_two, "upload-two@example.com")
        _, agent = self.login("agent@email.com", "agent")
        before = {item["id"] for item in staff["engagements"]}
        staff, _ = self.api("POST", "/engagements", {"clientId": client_one, "serviceId": "srv-ai"}, admin, status=201)
        service_id = next(item["id"] for item in staff["engagements"] if item["id"] not in before)
        customer, _ = self.api("GET", "/bootstrap", cookie=first_cookie)
        document = next(item for item in customer["documents"] if item["engagementId"] == service_id)
        path = f"/portal/documents/{document['id']}"
        upload = {"fileName": "C:\\scans\\statement.pdf", "fileData": base64.b64encode(b"first version").decode()}

        self.api("POST", path, upload, second_cookie, status=404)
        self.api("POST", path, upload, admin, status=403)
        self.api("POST", path, upload, agent, status=403)
        self.api("POST", path, {}, first_cookie, status=400)
        self.api("POST", path, {**upload, "fileData": "not base64!"}, first_cookie, status=400)
        self.api("PATCH", path, upload, first_cookie, status=404)
        self.api("POST", "/portal/documents/DOC-missing", upload, first_cookie, status=404)

        customer, _ = self.api("POST", path, upload, first_cookie)
        submitted = next(item for item in customer["documents"] if item["id"] == document["id"])
        self.assertTrue(submitted["hasAttachment"] and submitted["submitted"])
        self.assertEqual((submitted["fileName"], submitted["status"]), ("statement.pdf", "Pending"))
        self.assertNotIn("notes", submitted)
        other, _ = self.api("GET", "/bootstrap", cookie=second_cookie)
        self.assertNotIn(document["id"], {item["id"] for item in other["documents"]})

        replacement = {"fileName": "statement-v2.pdf", "fileData": base64.b64encode(b"second version").decode()}
        self.api("POST", path, replacement, first_cookie)
        staff, _ = self.api("GET", "/bootstrap", cookie=admin)
        record = next(item for item in staff["documents"] if item["id"] == document["id"])
        self.assertTrue(record["hasAttachment"] and record["clientSubmitted"])
        self.assertEqual((record["status"], record["fileName"]), ("Pending", "statement-v2.pdf"))
        self.assertEqual(record["uploadedBy"], "upload-one")
        self.assertTrue(any(item["text"].endswith("uploaded a requested document") for item in staff["activities"]))
        file, _ = self.api("GET", f"/documents/{document['id']}/attachment", cookie=admin)
        self.assertEqual(base64.b64decode(file["fileData"]), b"second version")
        self.api("GET", f"/documents/{document['id']}/attachment", cookie=first_cookie, status=403)

        # Staff rejection asks the customer for a new file even though the old one is kept.
        customer, _ = self.api("PATCH", f"/documents/{document['id']}", {"status": "Missing"}, admin)
        customer, _ = self.api("GET", "/bootstrap", cookie=first_cookie)
        rejected = next(item for item in customer["documents"] if item["id"] == document["id"])
        self.assertEqual((rejected["status"], rejected["submitted"], rejected["fileName"]), ("Missing", False, ""))
        self.api("POST", path, upload, first_cookie)

        staff, _ = self.api("PATCH", f"/documents/{document['id']}", {"status": "Received"}, admin)
        record = next(item for item in staff["documents"] if item["id"] == document["id"])
        self.assertEqual((record["status"], record["uploadedBy"], record["clientSubmitted"]), ("Received", "upload-one", False))
        self.api("POST", path, replacement, first_cookie, status=400)
        file, _ = self.api("GET", f"/documents/{document['id']}/attachment", cookie=admin)
        self.assertEqual(base64.b64decode(file["fileData"]), b"first version")
        customer, _ = self.api("GET", "/bootstrap", cookie=first_cookie)
        self.assertFalse(next(item for item in customer["documents"] if item["id"] == document["id"])["submitted"])

    def test_passwords_need_at_least_eight_characters(self):
        _, admin = self.login()
        invite, _ = self.api("POST", "/users", {
            "name": "Short Password", "email": "short-password@example.com", "role": "Agent", "assignedClients": "SAMPLE-CL-1",
        }, admin, status=201)
        self.api("POST", "/auth/accept", {"token": invite["token"], "password": "seven77"}, status=400)
        _, member = self.api("POST", "/auth/accept", {"token": invite["token"], "password": "eight888"})
        self.api("PATCH", "/me/settings", {"currentPassword": "eight888", "newPassword": "seven77"}, member, status=400)
        self.api("PATCH", "/me/settings", {"currentPassword": "eight888", "newPassword": "another8"}, member)
        self.login("short-password@example.com", "another8")

    def test_portal_files_list_only_the_companys_own_uploads(self):
        staff, admin = self.login()
        client_one, client_two = staff["clients"][5]["id"], staff["clients"][6]["id"]
        _, portal = self.customer(admin, client_one, "files-one@example.com")
        _, other = self.customer(admin, client_two, "files-two@example.com")
        before = {item["id"] for item in staff["engagements"]}
        staff, _ = self.api("POST", "/engagements", {"clientId": client_one, "serviceId": "srv-ai"}, admin, status=201)
        service_id = next(item["id"] for item in staff["engagements"] if item["id"] not in before)
        customer, _ = self.api("GET", "/bootstrap", cookie=portal)
        first, second = [item for item in customer["documents"] if item["engagementId"] == service_id][:2]
        encoded = lambda data: base64.b64encode(data).decode()
        self.api("POST", f"/portal/documents/{first['id']}", {"fileName": "ledger.xlsx", "fileData": encoded(b"ledger")}, portal)
        self.api("POST", f"/portal/documents/{second['id']}", {"fileName": "receipts.pdf", "fileData": encoded(b"receipts")}, portal)
        thread_id = self.api("POST", "/chat", {"clientId": client_one}, portal)[0]["thread"]["id"]
        self.api("POST", f"/chat/{thread_id}/messages", {"body": "Here you go", "fileName": "photo.png",
                 "fileData": encoded(b"png-bytes"), "requestId": "files-test-customer-01"}, portal)
        self.api("POST", f"/chat/{thread_id}/messages", {"body": "Thanks", "fileName": "staff-reply.pdf",
                 "fileData": encoded(b"staff"), "requestId": "files-test-staff-0001"}, admin)

        files, _ = self.api("GET", "/portal/files", cookie=portal)
        self.assertEqual(sorted((item["kind"], item["fileName"]) for item in files["files"]),
                         [("document", "ledger.xlsx"), ("document", "receipts.pdf"), ("message", "photo.png")])
        ledger = next(item for item in files["files"] if item["fileName"] == "ledger.xlsx")
        self.assertEqual((ledger["title"], ledger["status"], ledger["uploadedBy"]), (first["documentName"], "Pending", "files-one"))
        self.assertTrue(ledger["uploadedAt"].startswith("20"))
        photo = next(item for item in files["files"] if item["kind"] == "message")
        download, _ = self.api("GET", f"/portal/files/message/{photo['id']}", cookie=portal)
        self.assertEqual((download["fileName"], base64.b64decode(download["fileData"])), ("photo.png", b"png-bytes"))
        download, _ = self.api("GET", f"/portal/files/document/{first['id']}", cookie=portal)
        self.assertEqual(base64.b64decode(download["fileData"]), b"ledger")

        self.assertEqual(self.api("GET", "/portal/files", cookie=other)[0]["files"], [])
        self.api("GET", f"/portal/files/document/{first['id']}", cookie=other, status=404)
        self.api("GET", f"/portal/files/message/{photo['id']}", cookie=other, status=404)
        self.api("GET", "/portal/files", cookie=admin, status=403)
        # Government due dates are public, so the portal calendar can read them.
        deadlines, _ = self.api("GET", "/calendar/tax-deadlines", cookie=portal)
        self.assertEqual(set(deadlines), {"sourceUrl", "syncedAt", "deadlines"})
        self.api("GET", "/portal/files/document/DOC-missing", cookie=portal, status=404)
        self.api("GET", "/portal/files/other/x", cookie=portal, status=403)

        # Marking the upload Received keeps it; a staff replacement makes the file the team's.
        self.api("PATCH", f"/documents/{first['id']}", {"status": "Received"}, admin)
        self.api("PATCH", f"/documents/{second['id']}", {"fileName": "checked.pdf", "fileData": encoded(b"staff copy")}, admin)
        files, _ = self.api("GET", "/portal/files", cookie=portal)
        self.assertEqual(sorted(item["fileName"] for item in files["files"]), ["ledger.xlsx", "photo.png"])
        self.assertEqual(next(item for item in files["files"] if item["fileName"] == "ledger.xlsx")["status"], "Received")
        self.api("GET", f"/portal/files/document/{second['id']}", cookie=portal, status=404)

    def test_customer_upload_cannot_overwrite_concurrent_staff_verification(self):
        from crm import repository
        staff, admin = self.login()
        client_id = staff["clients"][2]["id"]
        _, cookie = self.customer(admin, client_id, "upload-race@example.com")
        before = {item["id"] for item in staff["engagements"]}
        staff, _ = self.api("POST", "/engagements", {"clientId": client_id, "serviceId": "srv-ai"}, admin, status=201)
        service_id = next(item["id"] for item in staff["engagements"] if item["id"] not in before)
        customer, _ = self.api("GET", "/bootstrap", cookie=cookie)
        document_id = next(item["id"] for item in customer["documents"] if item["engagementId"] == service_id)
        original = repository.get_connection

        @contextmanager
        def racing_connection(*args, **kwargs):
            with original(*args, **kwargs) as conn:
                class Racing:
                    def __getattr__(self, name):
                        return getattr(conn, name)

                    def execute(self, statement, parameters=None):
                        result = conn.execute(statement, parameters)
                        if not statement.startswith("SELECT * FROM documents WHERE id = ? AND client_id = ?"):
                            return result
                        row = result.fetchone()
                        # Staff verification commits between the customer's read and write.
                        repository.update_document(document_id, {"status": "Received", "actor": "Staff"})
                        return type("Fetched", (), {"fetchone": staticmethod(lambda: row)})()
                yield Racing()

        # Without the table lock, the conditional update alone must still refuse the write.
        with patch.object(repository, "lock_writes"), patch.object(repository, "get_connection", racing_connection):
            with self.assertRaisesRegex(ValueError, "already been received"):
                repository.submit_customer_document(document_id, client_id, {
                    "fileName": "late.pdf", "fileData": base64.b64encode(b"late").decode(), "actor": "Customer",
                })
        staff, _ = self.api("GET", "/bootstrap", cookie=admin)
        record = next(item for item in staff["documents"] if item["id"] == document_id)
        self.assertEqual((record["status"], record["hasAttachment"], record["clientSubmitted"]), ("Received", False, False))

    def test_chat_replies_and_saved_drafts_stay_with_their_conversation(self):
        workspace, admin = self.login()
        client_one, client_two = workspace["clients"][3]["id"], workspace["clients"][4]["id"]
        customer, portal = self.customer(admin, client_one, "reply-draft@example.com")
        _, other_portal = self.customer(admin, client_two, "reply-draft-other@example.com")
        thread_id = self.api("POST", "/chat", {"clientId": client_one}, portal)[0]["thread"]["id"]
        other_thread = self.api("POST", "/chat", {"clientId": client_two}, other_portal)[0]["thread"]["id"]
        path = f"/chat/{thread_id}"
        question, _ = self.api("POST", path + "/messages", {"body": "Which statements do you need?", "requestId": "reply-test-question-1"}, portal)
        foreign, _ = self.api("POST", f"/chat/{other_thread}/messages", {"body": "Other company", "requestId": "reply-test-foreign-1"}, other_portal)
        question_id = question["message"]["id"]
        self.assertIsNone(question["message"]["replyTo"])

        self.api("POST", path + "/messages", {"body": "No", "replyToId": foreign["message"]["id"], "requestId": "reply-test-bad-0001"}, admin, status=400)
        self.api("PUT", path + "/draft", {"body": "x", "replyToId": foreign["message"]["id"]}, admin, status=400)
        saved, _ = self.api("PUT", path + "/draft", {"body": "Please send the bank", "replyToId": question_id}, admin)
        self.assertEqual((saved["draft"]["body"], saved["draft"]["replyTo"]["id"]), ("Please send the bank", question_id))
        detail, _ = self.api("GET", path, cookie=admin)
        self.assertEqual(detail["draft"]["replyTo"]["body"], "Which statements do you need?")
        inbox, _ = self.api("GET", "/chat", cookie=admin)
        self.assertEqual(next(item for item in inbox["threads"] if item["id"] == thread_id)["draft"], "Please send the bank")
        # Drafts belong to the account that saved them.
        self.assertIsNone(self.api("GET", path, cookie=portal)[0]["draft"])
        self.assertEqual(next(item for item in self.api("GET", "/chat", cookie=portal)[0]["threads"])["draft"], "")
        self.api("PUT", path + "/draft", {"body": "Hidden"}, other_portal, status=404)
        self.api("PUT", path + "/draft", {"body": "x" * 5001}, admin, status=400)

        reply, _ = self.api("POST", path + "/messages", {"body": "Please send the bank statements.", "replyToId": question_id, "requestId": "reply-test-answer-01"}, admin)
        self.assertEqual(reply["message"]["replyTo"], {"id": question_id, "senderName": customer["user"]["name"], "body": "Which statements do you need?", "fileName": ""})
        detail, _ = self.api("GET", path, cookie=portal)
        self.assertEqual(detail["messages"][-1]["replyTo"]["id"], question_id)
        self.assertIsNone(self.api("GET", path, cookie=admin)[0]["draft"])
        self.api("PUT", path + "/draft", {"body": "x", "replyToId": "MSG-bad\u0000id"}, admin, status=400)
        self.api("POST", path + "/messages", {"body": "x", "replyToId": "not-a-message", "requestId": "reply-test-format-01"}, admin, status=400)
        self.api("PUT", path + "/draft", {"body": "Temporary"}, portal)
        cleared, _ = self.api("PUT", path + "/draft", {"body": "  "}, portal)
        self.assertIsNone(cleared["draft"])
        # A draft left on an archived conversation can still be read and discarded.
        self.api("PUT", path + "/draft", {"body": "Before archiving"}, admin)
        self.api("PATCH", path, {"archived": True}, admin)
        self.assertEqual(self.api("GET", path, cookie=admin)[0]["draft"]["body"], "Before archiving")
        self.assertIsNone(self.api("PUT", path + "/draft", {"body": ""}, admin)[0]["draft"])
        self.api("PATCH", path, {"archived": False}, admin)

        colleague = self.api("POST", "/users", {"name": "Draft Colleague", "email": "draft-colleague@example.com", "role": "Manager"}, admin, status=201)[0]
        colleague_data, colleague_cookie = self.api("POST", "/auth/accept", {"token": colleague["token"], "password": "draft-colleague-pass"})
        internal_id = self.api("POST", "/internal-chat", {"recipientId": colleague_data["user"]["id"]}, admin)[0]["thread"]["id"]
        internal = f"/internal-chat/{internal_id}"
        first, _ = self.api("POST", internal + "/messages", {"body": "Can you review?", "requestId": "reply-test-internal-1"}, admin)
        self.api("PUT", internal + "/draft", {"body": "Yes, today", "replyToId": first["message"]["id"]}, colleague_cookie)
        self.assertEqual(self.api("GET", internal, cookie=colleague_cookie)[0]["draft"]["body"], "Yes, today")
        self.assertIsNone(self.api("GET", internal, cookie=admin)[0]["draft"])
        self.api("PUT", internal + "/draft", {"body": "x", "replyToId": question_id}, colleague_cookie, status=400)
        # Portal users may use one-to-one chat with colleagues, but staff conversations stay hidden.
        self.api("PUT", internal + "/draft", {"body": "x"}, portal, status=404)
        answer, _ = self.api("POST", internal + "/messages", {"body": "Yes, today", "replyToId": first["message"]["id"], "requestId": "reply-test-internal-2"}, colleague_cookie)
        self.assertEqual(answer["message"]["replyTo"]["id"], first["message"]["id"])
        self.assertIsNone(self.api("GET", internal, cookie=colleague_cookie)[0]["draft"])

    def test_agent_can_update_assigned_progress_and_tasks_within_scope(self):
        workspace, agent = self.login("agent@email.com", "agent")
        user = workspace["user"]
        self.assertEqual(user["role"], "Agent")
        self.assertTrue(user["permissions"]["servicesManage"])
        self.assertNotIn("contractsManage", user["permissions"])
        self.assertFalse(workspace["documents"] or workspace["invoices"])
        self.assertTrue(all(not item["fee"] for item in workspace["engagements"]))

        own_service = workspace["engagements"][0]["id"]
        self.api("PATCH", f"/engagements/{own_service}/progress", {
            "stageId": "review", "status": "In Progress",
        }, agent)
        self.api("PATCH", f"/engagements/{own_service}", {"status": "Completed"}, agent, status=403)
        self.api("POST", "/engagements", {"clientId": workspace["clients"][0]["id"]}, agent, status=403)

        admin_workspace, admin = self.login()
        visible_clients = {item["id"] for item in workspace["clients"]}
        other_service = next(item for item in admin_workspace["engagements"] if item["clientId"] not in visible_clients)
        self.api("PATCH", f"/engagements/{other_service['id']}/progress", {
            "stageId": "review", "status": "In Progress",
        }, agent, status=404)
        task_workspace, _ = self.api("POST", "/tasks", {
            "title": "Assigned agent task", "clientId": workspace["clients"][0]["id"], "assignee": user["name"],
        }, admin, status=201)
        task_id = next(task["id"] for task in task_workspace["tasks"] if task["title"] == "Assigned agent task")
        self.api("PATCH", f"/tasks/{task_id}", {"status": "Review"}, agent)
        self.api("PATCH", f"/tasks/{task_id}", {"status": "Completed", "isOverdue": True}, agent, status=403)
        self.api("POST", f"/tasks/{task_id}/remind", {}, agent, status=403)
        self.api("GET", "/users", cookie=agent, status=403)

    def test_internal_chat_keeps_messages_and_files_between_staff_participants(self):
        workspace, admin = self.login()
        outsider_data, outsider = self.login("agent@email.com", "agent")
        customer_data, customer = self.customer(admin, workspace["clients"][0]["id"], "chat-client@example.com")
        invite, _ = self.api("POST", "/users", {
            "name": "Internal Chat Finance", "email": "chat-finance@example.com", "role": "Finance Employee",
        }, admin, status=201)
        colleague_data, colleague = self.api("POST", "/auth/accept", {
            "token": invite["token"], "password": "staff-chat-test-password",
        })
        colleague_id = colleague_data["user"]["id"]
        inbox, _ = self.api("GET", "/internal-chat", cookie=admin)
        members = {member["id"] for member in inbox["members"]}
        self.assertIn(colleague_id, members)
        self.assertIn(outsider_data["user"]["id"], members)
        self.assertNotIn(workspace["user"]["id"], members)
        self.assertNotIn(customer_data["user"]["id"], members)
        self.api("POST", "/internal-chat", {"recipientId": customer_data["user"]["id"]}, admin, status=404)
        self.api("POST", "/internal-chat", {"recipientId": workspace["user"]["id"]}, admin, status=404)
        opened, _ = self.api("POST", "/internal-chat", {"recipientId": colleague_id}, admin)
        same, _ = self.api("POST", "/internal-chat", {"recipientId": workspace["user"]["id"]}, colleague)
        thread_id = opened["thread"]["id"]
        self.assertEqual(same["thread"]["id"], thread_id)
        self.assertEqual(opened["thread"]["recipientName"], colleague_data["user"]["name"])

        path = f"/internal-chat/{thread_id}"
        attachment = base64.b64encode(b"Team only").decode()
        payload = {"body": "Please review.", "fileName": "review.txt", "fileData": attachment, "requestId": "internal-chat-test-id"}
        sent, _ = self.api("POST", path + "/messages", payload, admin)
        repeated, _ = self.api("POST", path + "/messages", payload, admin)
        self.assertTrue(sent["message"]["own"])
        self.assertEqual(sent, repeated)
        detail, _ = self.api("GET", path, cookie=colleague)
        self.assertEqual(detail["messages"], [{**sent["message"], "own": False, "canDelete": False}])
        file_path = path + f"/messages/{sent['message']['id']}/attachment"
        file, _ = self.api("GET", file_path, cookie=colleague)
        self.assertEqual(file["fileData"], attachment)
        reply, _ = self.api("POST", path + "/messages", {"body": "Reviewed."}, colleague)
        self.assertTrue(reply["message"]["own"])
        inbox, _ = self.api("GET", "/internal-chat", cookie=outsider)
        self.assertNotIn(thread_id, {thread["id"] for thread in inbox["threads"]})
        self.api("GET", path, cookie=outsider, status=404)
        self.api("GET", file_path, cookie=outsider, status=404)
        self.api("POST", path + "/messages", {"body": "Outside the conversation."}, outsider, status=404)
        # Customers have colleague chat, but a staff conversation is not found for them.
        self.api("GET", path, cookie=customer, status=404)
        self.api("GET", file_path, cookie=customer, status=404)
        self.api("GET", path.replace("/internal-chat", "/chat"), cookie=admin, status=404)
        self.api("POST", "/chat", {"clientId": workspace["clients"][0]["id"]}, colleague, status=403)

        self.api("PATCH", f"/users/{colleague_id}", {"status": "Inactive"}, admin)
        detail, _ = self.api("GET", path, cookie=admin)
        self.assertFalse(detail["thread"]["canSend"])
        self.api("POST", path + "/messages", {"body": "Are you available?"}, admin, status=400)

    def test_conversations_end_and_new_chats_start_fresh(self):
        staff, admin = self.login()
        client_id = staff["clients"][5]["id"]
        _, customer = self.customer(admin, client_id, "end-chat@example.com")
        _, agent = self.login("agent@email.com", "agent")
        admin_name = staff["user"]["name"]
        # Start from a client with no open conversation (other tests share this database).
        for thread in self.api("GET", "/chat", cookie=admin)[0]["threads"]:
            if thread["clientId"] == client_id and not thread["archivedAt"]:
                self.api("PATCH", f"/chat/{thread['id']}", {"archived": True}, admin)

        # Without "new", opening returns the client's open conversation.
        first = self.api("POST", "/chat", {"clientId": client_id}, admin)[0]["thread"]
        self.assertEqual(self.api("POST", "/chat", {"clientId": client_id}, customer)[0]["thread"]["id"], first["id"])
        # New chat reuses an open conversation that has no messages yet, so a double click opens one.
        self.assertEqual(self.api("POST", "/chat", {"clientId": client_id, "new": True}, admin)[0]["thread"]["id"], first["id"])
        self.api("POST", f"/chat/{first['id']}/messages", {"body": "Your 2026 return is filed."}, admin)
        second = self.api("POST", "/chat", {"clientId": client_id, "new": True}, admin)[0]["thread"]
        self.assertNotEqual(second["id"], first["id"])
        self.assertEqual(second["subject"], "")
        topic = self.api("POST", "/chat", {"clientId": client_id, "new": True, "subject": "  VAT refund  "}, admin)[0]["thread"]
        self.assertEqual(topic["subject"], "VAT refund")
        self.assertNotIn(topic["id"], {first["id"], second["id"]})
        self.assertEqual(self.api("POST", "/chat", {"clientId": client_id, "new": True, "subject": "VAT refund"}, admin)[0]["thread"]["id"], topic["id"])
        for subject in ("x" * 121, "two\nlines", 5):
            self.api("POST", "/chat", {"clientId": client_id, "new": True, "subject": subject}, admin, status=400)
        self.api("POST", "/chat", {"clientId": staff["clients"][6]["id"], "new": True}, customer, status=404)

        # Ending closes a conversation to new messages and records who ended it; history stays.
        self.api("PATCH", f"/chat/{first['id']}", {"archived": True}, customer, status=404)
        ended = self.api("PATCH", f"/chat/{first['id']}", {"archived": True}, admin)[0]["thread"]
        self.assertTrue(ended["archivedAt"])
        self.assertEqual(ended["endedBy"], admin_name)
        refused, _ = self.api("POST", f"/chat/{first['id']}/messages", {"body": "One more question"}, customer, status=400)
        self.assertEqual(refused["error"], "This conversation has ended. Start a new conversation to continue.")
        self.api("POST", f"/chat/{first['id']}/messages", {"body": "Staff too"}, admin, status=400)
        detail, _ = self.api("GET", f"/chat/{first['id']}", cookie=customer)
        self.assertEqual([message["body"] for message in detail["messages"]], ["Your 2026 return is filed."])

        # With every conversation ended, opening starts a new one instead of reviving an old one.
        for thread in (second, topic):
            self.api("PATCH", f"/chat/{thread['id']}", {"archived": True}, admin)
        fresh = self.api("POST", "/chat", {"clientId": client_id}, customer)[0]["thread"]
        self.assertNotIn(fresh["id"], {first["id"], second["id"], topic["id"]})
        self.assertFalse(fresh["archivedAt"])
        threads = self.api("GET", "/chat", cookie=customer)[0]["threads"]
        self.assertLessEqual({first["id"], second["id"], topic["id"], fresh["id"]}, {thread["id"] for thread in threads})
        self.assertEqual({thread["id"] for thread in threads if not thread["archivedAt"]}, {fresh["id"]})

        reopened = self.api("PATCH", f"/chat/{first['id']}", {"archived": False}, admin)[0]["thread"]
        self.assertEqual((reopened["archivedAt"], reopened["endedBy"]), ("", ""))
        sent = self.api("POST", f"/chat/{first['id']}/messages", {
            "body": "", "fileName": "receipt.txt", "fileData": base64.b64encode(b"receipt").decode(),
        }, customer)[0]["message"]
        # A file sent in an older conversation can still be removed from the portal's My files.
        self.api("POST", f"/portal/files/message/{sent['id']}/delete", {}, customer)
        detail, _ = self.api("GET", f"/chat/{first['id']}", cookie=admin)
        self.assertNotIn(sent["id"], {message["id"] for message in detail["messages"]})

        # Staff conversations end and start fresh the same way, and either participant may end one.
        agent_id = self.api("GET", "/bootstrap", cookie=agent)[0]["user"]["id"]
        one = self.api("POST", "/internal-chat", {"recipientId": agent_id}, admin)[0]["thread"]
        self.assertEqual(self.api("POST", "/internal-chat", {"recipientId": agent_id, "new": True}, admin)[0]["thread"]["id"], one["id"])
        self.api("POST", f"/internal-chat/{one['id']}/messages", {"body": "Can you cover Friday?"}, admin)
        two = self.api("POST", "/internal-chat", {"recipientId": agent_id, "new": True, "subject": "Payroll"}, admin)[0]["thread"]
        self.assertNotEqual(two["id"], one["id"])
        self.assertEqual((two["subject"], two["recipientId"]), ("Payroll", agent_id))
        ended = self.api("PATCH", f"/internal-chat/{two['id']}", {"archived": True}, agent)[0]["thread"]
        self.assertEqual(ended["endedBy"], "Veasna Pen")
        self.api("POST", f"/internal-chat/{two['id']}/messages", {"body": "Still there?"}, admin, status=400)
        self.api("PATCH", f"/internal-chat/{two['id']}", {"archived": "yes"}, admin, status=400)
        self.assertEqual(self.api("POST", "/internal-chat", {"recipientId": agent_id}, admin)[0]["thread"]["id"], one["id"])
        self.api("PATCH", f"/internal-chat/{two['id']}", {"archived": False}, admin)
        self.api("POST", f"/internal-chat/{two['id']}/messages", {"body": "Back again."}, admin)
        _, finance = self.login("finance@email.com", "finance")
        self.api("PATCH", f"/internal-chat/{two['id']}", {"archived": True}, finance, status=404)

        # Colleague chats in the portal cannot be ended.
        _, colleague = self.customer(admin, client_id, "end-chat-colleague@example.com")
        colleague_id = self.api("GET", "/bootstrap", cookie=colleague)[0]["user"]["id"]
        peer = self.api("POST", "/internal-chat", {"recipientId": colleague_id}, customer)[0]["thread"]
        self.api("PATCH", f"/internal-chat/{peer['id']}", {"archived": True}, customer, status=404)

    def upload(self, content, name, cookie, status=201, content_type="application/octet-stream", length=None):
        from urllib.parse import quote
        actual, data, _ = upload(BytesIO(content), len(content) if length is None else length, content_type, quote(name), cookie)
        self.assertEqual(actual, status, data)
        return data

    def test_large_files_stream_to_disk_and_attach_once(self):
        staff, admin = self.login()
        portal, customer = self.customer(admin, "SAMPLE-CL-1", "uploads@example.com")
        _, other = self.customer(admin, "SAMPLE-CL-2", "uploads-other@example.com")
        content = os.urandom(3 * 1024 * 1024 + 17)
        stored_files = lambda: sorted(item for item in Path(self.file_dir).rglob("*") if item.is_file())

        self.upload(content, "big.bin", "", status=401)
        self.upload(content, "big.bin", customer, status=415, content_type="application/json")
        self.upload(b"", "empty.bin", customer, status=413)
        self.upload(b"x", "huge.bin", customer, status=413, length=files.MAX_UPLOAD_BYTES + 1)
        self.upload(b"x", "bad\x01name", customer, status=400)
        before = stored_files()
        self.upload(b"short", "cut.bin", customer, status=400, length=10)
        self.assertEqual(stored_files(), before)

        sent = self.upload(content, "C:\\scans\\ledger 2026 \u2713.bin", customer)
        name = "ledger 2026 \u2713.bin"
        self.assertEqual((sent["fileName"], sent["bytes"], sent["fileSize"]), (name, len(content), "3.0 MB"))
        with database.get_connection() as conn:
            row = conn.execute("SELECT storage_key, uploaded_by FROM file_uploads WHERE id = ?", (sent["uploadId"],)).fetchone()
        stored = Path(self.file_dir) / row["storage_key"]
        self.assertEqual((stored.read_bytes(), row["uploaded_by"]), (content, portal["user"]["id"]))

        thread_id = self.api("POST", "/chat", {"clientId": "SAMPLE-CL-1"}, customer)[0]["thread"]["id"]
        path = f"/chat/{thread_id}/messages"
        self.api("POST", path, {"body": "Theirs", "uploadId": sent["uploadId"], "requestId": "upload-flow-0001"}, other, status=404)
        message = self.api("POST", path, {"body": "Ledger", "uploadId": sent["uploadId"], "requestId": "upload-flow-0002"}, customer)[0]["message"]
        self.assertEqual((message["fileName"], message["fileBytes"]), (name, len(content)))
        self.api("POST", path, {"body": "Again", "uploadId": sent["uploadId"], "requestId": "upload-flow-0003"}, customer, status=400)
        self.api("POST", path, {"body": "Fake", "uploadId": "UPL-" + "0" * 32, "requestId": "upload-flow-0004"}, customer, status=400)
        status, body, _ = dispatch("GET", f"/api{path}/{message['id']}/attachment", "", b"", admin, False)
        self.assertEqual((status, body.key, body.name), (200, row["storage_key"], name))
        with body.open() as source:
            self.assertEqual(source.read(), content)
        listed = self.api("GET", "/portal/files", cookie=customer)[0]["files"]
        self.assertIn((name, "3.0 MB"), {(item["fileName"], item["fileSize"]) for item in listed})

        # Staff attach an uploaded file to a document; another account's upload is refused.
        theirs = self.upload(b"%PDF scan", "scan.pdf", customer)
        document = staff["documents"][0]
        self.api("PATCH", f"/documents/{document['id']}", {"uploadId": theirs["uploadId"]}, admin, status=400)
        mine = self.upload(b"%PDF scan", "scan.pdf", admin)
        self.api("PATCH", f"/documents/{document['id']}", {"uploadId": mine["uploadId"], "status": "Received"}, admin)
        attachment = self.api("GET", f"/documents/{document['id']}/attachment", cookie=admin)[0]
        self.assertEqual(base64.b64decode(attachment["fileData"]), b"%PDF scan")

        # Files saved in the database before disk storage still download.
        with database.get_connection() as conn:
            conn.execute("UPDATE document_files SET content = ?, storage_key = '' WHERE document_id = ?", (b"legacy bytes", document["id"]))
        attachment = self.api("GET", f"/documents/{document['id']}/attachment", cookie=admin)[0]
        self.assertEqual(base64.b64decode(attachment["fileData"]), b"legacy bytes")

    def test_deleted_records_stay_in_the_database_but_leave_every_view(self):
        def stored(table, record_id):
            with database.get_connection() as conn:
                return conn.execute(f"SELECT deleted_at, deleted_by FROM {table} WHERE id = ?", (record_id,)).fetchone()

        staff, admin = self.login()
        _, agent = self.login("agent@email.com", "agent")
        _, manager = self.login("manager@email.com", "manager")
        new_id = lambda before, after, key: next(item["id"] for item in after[key] if item["id"] not in {i["id"] for i in before[key]})
        before = staff
        staff, _ = self.api("POST", "/clients", {"companyName": "Deletion Test Co", "registrationNumber": "DEL-1",
                            "contactPerson": "Dara Test", "phone": "012 000 111", "email": "deletion@example.com"}, admin, status=201)
        client_id = new_id(before, staff, "clients")
        before = staff
        staff, _ = self.api("POST", "/engagements", {"clientId": client_id, "serviceId": "srv-ai"}, admin, status=201)
        engagement_id = new_id(before, staff, "engagements")
        before = staff
        staff, _ = self.api("POST", "/tasks", {"title": "Delete me", "clientId": client_id, "assignee": "Veasna Pen"}, admin, status=201)
        task_id = new_id(before, staff, "tasks")
        before = staff
        staff, _ = self.api("POST", "/communications", {"clientId": client_id, "summary": "Call to delete"}, admin, status=201)
        communication_id = new_id(before, staff, "communications")
        document_id = next(item["id"] for item in staff["documents"] if item["clientId"] == client_id)

        # Agents cannot delete; invoices are never deleted; a manager can delete records.
        self.api("POST", f"/tasks/{task_id}/delete", {}, agent, status=404)
        self.api("POST", f"/engagements/{engagement_id}/delete", {}, agent, status=404)
        agent_view, _ = self.api("GET", "/bootstrap", cookie=agent)
        self.api("POST", f"/engagements/{agent_view['engagements'][0]['id']}/delete", {}, agent, status=403)
        self.assertFalse(agent_view["user"]["permissions"].get("recordsDelete"))
        invoice_id = staff["invoices"][0]["id"]
        self.api("POST", f"/invoices/{invoice_id}/delete", {}, admin, status=400)
        for module, record_id, table in (("tasks", task_id, "tasks"), ("communications", communication_id, "communications"),
                                         ("documents", document_id, "documents"), ("engagements", engagement_id, "engagements")):
            staff, _ = self.api("POST", f"/{module}/{record_id}/delete", {}, manager)
            self.assertNotIn(record_id, {item["id"] for item in staff[module]})
            self.assertEqual(stored(table, record_id)["deleted_by"], "Chenda Vong")
            self.api("POST", f"/{module}/{record_id}/delete", {}, manager, status=404)
            self.api("PATCH", f"/{module}/{record_id}", {"notes": "x"}, admin, status=404)
        self.assertIn("deleted a task", json.dumps(self.api("GET", "/history", cookie=admin)[0]))

        # Contacts and campaigns.
        contact = self.api("POST", "/contacts", {"clientId": client_id, "name": "Extra Contact", "email": "extra@example.com"}, admin, status=201)[0]["contact"]
        self.api("POST", f"/contacts/{contact['id']}/delete", {}, agent, status=403)
        self.api("POST", f"/contacts/primary-{client_id}/delete", {}, admin, status=404)
        self.api("POST", f"/contacts/{contact['id']}/delete", {}, admin)
        self.assertNotIn(contact["id"], {item["id"] for item in self.api("GET", "/contacts", cookie=admin)[0]["contacts"]})
        self.assertIsNotNone(stored("client_contacts", contact["id"])["deleted_at"])
        campaign = self.api("POST", "/campaigns", {"name": "Delete campaign", "channel": "Email", "message": "Hi"}, admin, status=201)[0]["campaign"]
        self.api("POST", f"/campaigns/{campaign['id']}/delete", {}, admin)
        self.assertNotIn(campaign["id"], {item["id"] for item in self.api("GET", "/campaigns", cookie=admin)[0]["campaigns"]})
        self.api("GET", f"/campaigns/{campaign['id']}", cookie=admin, status=404)

        # Chat: only the author deletes a message; it disappears for everyone, previews and quotes included.
        portal, customer = self.customer(admin, client_id, "deletion-portal@example.com")
        colleague_data, colleague = self.customer(admin, client_id, "deletion-colleague@example.com")
        thread_id = self.api("POST", "/chat", {"clientId": client_id}, customer)[0]["thread"]["id"]
        path = f"/chat/{thread_id}"
        kept = self.api("POST", path + "/messages", {"body": "Keep this", "requestId": "delete-flow-0001"}, admin)[0]["message"]
        gone = self.api("POST", path + "/messages", {"body": "Oops wrong file", "fileName": "wrong.txt",
                        "fileData": base64.b64encode(b"wrong").decode(), "requestId": "delete-flow-0002"}, customer)[0]["message"]
        self.assertTrue(gone["canDelete"])
        self.api("POST", path + "/messages", {"body": "Replying", "replyToId": gone["id"], "requestId": "delete-flow-0003"}, admin)
        self.assertFalse(self.api("GET", path, cookie=colleague)[0]["messages"][1]["canDelete"])
        self.api("POST", f"{path}/messages/{gone['id']}/delete", {}, admin, status=404)
        self.api("POST", f"{path}/messages/{gone['id']}/delete", {}, colleague, status=404)
        files = self.api("GET", "/portal/files", cookie=customer)[0]["files"]
        self.assertEqual([(item["fileName"], item["canDelete"]) for item in files], [("wrong.txt", True)])
        self.api("POST", f"{path}/messages/{gone['id']}/delete", {}, customer)
        detail, _ = self.api("GET", path, cookie=admin)
        self.assertEqual([item["body"] for item in detail["messages"]], ["Keep this", "Replying"])
        self.assertIsNone(detail["messages"][1]["replyTo"])
        self.assertEqual(detail["thread"]["lastMessage"], "Replying")
        self.api("GET", f"{path}/messages/{gone['id']}/attachment", cookie=admin, status=404)
        self.assertEqual(self.api("GET", "/portal/files", cookie=customer)[0]["files"], [])
        self.assertIsNotNone(stored("chat_messages", gone["id"])["deleted_at"])
        self.api("POST", path + "/messages", {"body": "Oops wrong file", "requestId": "delete-flow-0002"}, customer, status=400)
        self.api("POST", path + "/messages", {"body": "x", "replyToId": gone["id"], "requestId": "delete-flow-0004"}, admin, status=400)
        self.api("POST", f"{path}/messages/{kept['id']}/delete", {}, admin)

        # Colleague chat follows the same rule.
        peer = self.api("POST", "/internal-chat", {"recipientId": colleague_data["user"]["id"]}, customer)[0]["thread"]
        note = self.api("POST", f"/internal-chat/{peer['id']}/messages", {"body": "Private", "requestId": "delete-flow-0005"}, customer)[0]["message"]
        self.api("POST", f"/internal-chat/{peer['id']}/messages/{note['id']}/delete", {}, colleague, status=404)
        self.api("POST", f"/internal-chat/{peer['id']}/messages/{note['id']}/delete", {}, customer)
        self.assertEqual(self.api("GET", f"/internal-chat/{peer['id']}", cookie=colleague)[0]["messages"], [])

        # Portal: withdraw a checklist upload before review (the file is archived), and hide a service request.
        staff, _ = self.api("POST", "/engagements", {"clientId": client_id, "serviceId": "srv-ai"}, admin, status=201)
        checklist = next(item for item in self.api("GET", "/bootstrap", cookie=customer)[0]["documents"])
        self.api("POST", f"/portal/documents/{checklist['id']}", {"fileName": "draft.pdf",
                 "fileData": base64.b64encode(b"draft").decode()}, customer)
        upload = next(item for item in self.api("GET", "/portal/files", cookie=customer)[0]["files"] if item["kind"] == "document")
        self.assertTrue(upload["canDelete"])
        self.api("POST", f"/portal/files/document/{checklist['id']}/delete", {}, admin, status=403)
        self.assertEqual(self.api("POST", f"/portal/files/document/{checklist['id']}/delete", {}, colleague)[0]["files"], [])
        self.api("POST", f"/portal/files/document/{checklist['id']}/delete", {}, colleague, status=404)
        with database.get_connection() as conn:
            archived = conn.execute("SELECT file_name, storage_key, deleted_by FROM deleted_document_files WHERE document_id = ?",
                                    (checklist["id"],)).fetchone()
        # The withdrawn file stays on disk; the archive row keeps its storage key.
        self.assertEqual((archived["file_name"], (Path(self.file_dir) / archived["storage_key"]).read_bytes(), archived["deleted_by"]),
                         ("draft.pdf", b"draft", "deletion-colleague"))
        refreshed = next(item for item in self.api("GET", "/bootstrap", cookie=customer)[0]["documents"] if item["id"] == checklist["id"])
        self.assertEqual((refreshed["status"], refreshed.get("fileName", "")), ("Pending", ""))
        service = portal["services"][0]["id"]
        requests = self.api("POST", "/portal/service-requests", {"serviceId": service}, customer, status=201)[0]["serviceRequests"]
        data, _ = self.api("POST", f"/portal/service-requests/{requests[0]['id']}/delete", {}, customer)
        self.assertEqual(data["serviceRequests"], [])
        self.assertNotIn(requests[0]["id"], {item["id"] for item in self.api("GET", "/bootstrap", cookie=admin)[0]["serviceRequests"]})
        self.api("POST", "/portal/service-requests", {"serviceId": service}, customer, status=201)

        # Users: admins only, never themselves; the account can no longer sign in and its email stays reserved.
        self.api("POST", f"/users/{colleague_data['user']['id']}/delete", {}, manager, status=403)
        self.api("POST", f"/users/{staff['user']['id']}/delete", {}, admin, status=400)
        staff, _ = self.api("POST", f"/users/{colleague_data['user']['id']}/delete", {}, admin)
        self.assertNotIn(colleague_data["user"]["id"], {item["id"] for item in staff["users"]})
        self.api("GET", "/bootstrap", cookie=colleague, status=401)
        self.api("POST", "/auth/login", {"email": "deletion-colleague@example.com", "password": "portal-test-password"}, status=401)
        self.api("POST", "/users", {"role": "Customer", "name": "Again", "email": "deletion-colleague@example.com",
                 "customerClientId": client_id}, admin, status=400)

        # Deleting the client hides it with everything that belongs to it, including its portal.
        staff, _ = self.api("POST", f"/clients/{client_id}/delete", {}, admin)
        self.assertNotIn(client_id, {item["id"] for item in staff["clients"]})
        self.assertFalse([item for key in ("engagements", "documents", "tasks", "communications", "serviceRequests")
                          for item in staff[key] if item["clientId"] == client_id])
        self.assertNotIn(thread_id, {item["id"] for item in self.api("GET", "/chat", cookie=admin)[0]["threads"]})
        self.assertEqual(self.api("GET", "/bootstrap", cookie=customer)[0]["clients"], [])
        self.api("GET", "/portal/files", cookie=customer, status=404)
        self.api("POST", "/tasks", {"title": "Late", "clientId": client_id, "assignee": "Veasna Pen"}, admin, status=404)
        self.assertIsNotNone(stored("clients", client_id)["deleted_at"])

    def test_portal_colleagues_chat_only_within_their_company(self):
        staff, admin = self.login()

        def new_company(name):
            # A new company each time: positions in the client list move as other tests add clients,
            # and a sample company may already have portal accounts from another test.
            before = {item["id"] for item in self.api("GET", "/bootstrap", cookie=admin)[0]["clients"]}
            after = self.api("POST", "/clients", {
                "companyName": name, "registrationNumber": name.upper()[:12], "contactPerson": "Dara Test",
                "phone": "012 000 111", "email": f"{name.lower().replace(' ', '-')}@example.com",
            }, admin, status=201)[0]["clients"]
            return next(item["id"] for item in after if item["id"] not in before)

        suffix = uuid4().hex[:8]
        company, other_company = new_company(f"Colleagues {suffix}"), new_company(f"Outsiders {suffix}")
        first, first_cookie = self.customer(admin, company, "colleague-one@example.com")
        second, second_cookie = self.customer(admin, company, "colleague-two@example.com")
        outsider, outsider_cookie = self.customer(admin, other_company, "colleague-out@example.com")
        admin_id = staff["user"]["id"]

        inbox, _ = self.api("GET", "/internal-chat", cookie=first_cookie)
        self.assertEqual([member["id"] for member in inbox["members"]], [second["user"]["id"]])
        staff_inbox, _ = self.api("GET", "/internal-chat", cookie=admin)
        self.assertFalse({first["user"]["id"], outsider["user"]["id"]} & {member["id"] for member in staff_inbox["members"]})
        self.api("POST", "/internal-chat", {"recipientId": outsider["user"]["id"]}, first_cookie, status=404)
        self.api("POST", "/internal-chat", {"recipientId": admin_id}, first_cookie, status=404)
        self.api("POST", "/internal-chat", {"recipientId": first["user"]["id"]}, admin, status=404)

        thread = self.api("POST", "/internal-chat", {"recipientId": second["user"]["id"]}, first_cookie)[0]["thread"]
        self.assertTrue(thread["canSend"])
        path = f"/internal-chat/{thread['id']}"
        sent, _ = self.api("POST", path + "/messages", {"body": "Did you send the bank statement?", "fileName": "note.txt",
                           "fileData": base64.b64encode(b"hello").decode(), "requestId": "colleague-chat-0001"}, first_cookie)
        detail, _ = self.api("GET", path, cookie=second_cookie)
        self.assertEqual([(item["body"], item["own"]) for item in detail["messages"]], [("Did you send the bank statement?", False)])
        self.assertEqual(detail["thread"]["recipientName"], "colleague-one")
        attachment, _ = self.api("GET", f"{path}/messages/{sent['message']['id']}/attachment", cookie=second_cookie)
        self.assertEqual(base64.b64decode(attachment["fileData"]), b"hello")
        for cookie in (outsider_cookie, admin):
            self.api("GET", path, cookie=cookie, status=404)
            self.api("POST", path + "/messages", {"body": "x", "requestId": "colleague-chat-0002"}, cookie, status=404)
        self.assertEqual(self.api("GET", "/internal-chat", cookie=outsider_cookie)[0]["threads"], [])

        self.api("PATCH", f"/users/{second['user']['id']}", {"status": "Inactive"}, admin)
        detail, _ = self.api("GET", path, cookie=first_cookie)
        self.assertFalse(detail["thread"]["canSend"])
        self.api("POST", path + "/messages", {"body": "Still there?", "requestId": "colleague-chat-0003"}, first_cookie, status=400)

    def test_service_type_edits_apply_to_future_assignments(self):
        workspace, admin = self.login()
        client_id = workspace["clients"][0]["id"]
        _, customer = self.customer(admin, client_id, "catalog-edits@example.com")
        _, agent = self.login("agent@email.com", "agent")
        service = {
            "name": "Catalog edit test", "cycle": "Annual", "defaultFee": "75.50",
            "requiredDocs": ["Original checklist item"],
        }
        catalog, _ = self.api("POST", "/services", service, admin, status=201)
        service_id = next(item["id"] for item in catalog["services"] if item["name"] == service["name"])
        assignment = {"clientId": client_id, "serviceId": service_id}
        before, _ = self.api("POST", "/engagements", assignment, admin, status=201)
        original = next(item for item in before["engagements"] if item["serviceId"] == service_id)
        with database.get_connection() as conn:
            conn.execute("DELETE FROM engagement_service_checklists WHERE engagement_id = ?", (original["id"],))

        path = f"/services/{service_id}"
        changes = {"name": "Updated catalog edit test", "defaultFee": "105", "requiredDocs": ["New checklist item"]}
        self.api("PATCH", path, changes, agent, status=403)
        self.api("PATCH", path, {"name": "Monthly Tax Compliance"}, admin, status=400)
        self.api("PATCH", "/services/srv-missing", changes, admin, status=404)
        updated, _ = self.api("PATCH", path, changes, admin)
        self.assertEqual(next(item for item in updated["services"] if item["id"] == service_id)["name"], changes["name"])
        after, _ = self.api("POST", "/engagements", assignment, admin, status=201)
        original = next(item for item in after["engagements"] if item["id"] == original["id"])
        added = next(item for item in after["engagements"] if item["serviceId"] == service_id and item["id"] != original["id"])
        self.assertEqual((original["serviceName"], original["fee"]), (service["name"], "$75.50"))
        self.assertEqual((added["serviceName"], added["fee"]), (changes["name"], "$105"))
        portal, _ = self.api("GET", "/bootstrap", cookie=customer)
        self.assertEqual(
            {doc["engagementId"]: doc["documentName"] for doc in portal["documents"] if doc["engagementId"] in {original["id"], added["id"]}},
            {original["id"]: "Original checklist item", added["id"]: "New checklist item"},
        )

    def test_service_engagements_keep_several_owners(self):
        staff, admin = self.login()
        _, agent = self.login("agent@email.com", "agent")
        legacy = next(item for item in staff["engagements"] if item["status"] == "Active" and item["clientId"] == "SAMPLE-CL-1")
        self.assertEqual(legacy["owners"], [legacy["owner"]])
        path = f"/engagements/{legacy['id']}"

        owners = ["Veasna Pen", "Chenda Vong", "Veasna Pen "]
        data, _ = self.api("PATCH", path, {"owners": owners}, admin)
        saved = next(item for item in data["engagements"] if item["id"] == legacy["id"])
        self.assertEqual((saved["owners"], saved["owner"]), (["Veasna Pen", "Chenda Vong"], "Veasna Pen, Chenda Vong"))
        self.api("PATCH", path, {"owners": ["Chenda Vong"]}, agent, status=403)
        for refused in ([], [""], "Veasna Pen", ["Malis Heng"], ["Nobody Here"], [f"Staff {n}" for n in range(11)]):
            self.api("PATCH", path, {"owners": refused}, admin, status=400)

        data, _ = self.api("PATCH", path, {"status": "Pending"}, admin)
        self.assertEqual(next(item for item in data["engagements"] if item["id"] == legacy["id"])["owners"],
                         ["Veasna Pen", "Chenda Vong"])
        with database.get_connection() as conn:
            conn.execute("UPDATE engagements SET owners = '', owner = 'Former Owner' WHERE id = ?", (legacy["id"],))
        data, _ = self.api("PATCH", path, {"owners": ["Former Owner", "Mina Aun"]}, admin)
        self.assertEqual(next(item for item in data["engagements"] if item["id"] == legacy["id"])["owners"],
                         ["Former Owner", "Mina Aun"])

        assignment = {"clientId": legacy["clientId"], "serviceId": legacy["serviceId"], "owners": ["Mina Aun", "Monika Khem"]}
        created, _ = self.api("POST", "/engagements", assignment, admin, status=201)
        known = {item["id"] for item in staff["engagements"]}
        added = [item for item in created["engagements"] if item["id"] not in known]
        self.assertEqual([(item["owners"], item["owner"]) for item in added], [(["Mina Aun", "Monika Khem"], "Mina Aun, Monika Khem")])
        self.api("POST", "/engagements", {**assignment, "owners": ["Former Owner"]}, admin, status=400)

    def test_portal_customers_request_services_and_staff_answer(self):
        staff, admin = self.login()
        _, agent = self.login("agent@email.com", "agent")
        portal, customer = self.customer(admin, "SAMPLE-CL-1", "service-requests@example.com")
        _, other = self.customer(admin, "SAMPLE-CL-2", "other-requests@example.com")
        self.assertEqual(portal["serviceRequests"], [])
        self.assertTrue(portal["services"])
        self.assertFalse(any("defaultFee" in item for item in portal["services"]))
        first, second, third = (item["id"] for item in portal["services"][:3])
        known = {item["id"] for item in staff["engagements"]}

        self.api("POST", "/portal/service-requests", {"serviceId": "srv-missing"}, customer, status=400)
        self.api("POST", "/portal/service-requests", {"serviceId": first, "note": "x" * 2001}, customer, status=400)
        data, _ = self.api("POST", "/portal/service-requests", {"serviceId": first, "note": " Need it by March "}, customer, status=201)
        self.assertEqual([(item["serviceId"], item["status"], item["note"]) for item in data["serviceRequests"]],
                         [(first, "Pending", "Need it by March")])
        self.assertFalse(any("requestedBy" in item or "clientId" in item for item in data["serviceRequests"]))
        self.api("POST", "/portal/service-requests", {"serviceId": first}, customer, status=400)
        self.api("POST", "/portal/service-requests", {"serviceId": first}, admin, status=403)
        data, _ = self.api("POST", "/portal/service-requests", {"serviceId": second}, customer, status=201)
        cancel_id = next(item["id"] for item in data["serviceRequests"] if item["serviceId"] == second)
        self.api("POST", f"/portal/service-requests/{cancel_id}/cancel", {}, other, status=404)
        data, _ = self.api("POST", f"/portal/service-requests/{cancel_id}/cancel", {}, customer)
        self.assertEqual(next(item for item in data["serviceRequests"] if item["id"] == cancel_id)["status"], "Cancelled")
        self.api("POST", f"/portal/service-requests/{cancel_id}/cancel", {}, customer, status=400)
        self.api("POST", "/portal/service-requests/SRQ-missing/cancel", {}, customer, status=404)

        staff, _ = self.api("GET", "/bootstrap", cookie=admin)
        pending = next(item for item in staff["serviceRequests"] if item["clientId"] == "SAMPLE-CL-1" and item["status"] == "Pending")
        self.assertEqual((pending["serviceId"], pending["requestedBy"]), (first, "service-requests"))
        agent_view, _ = self.api("GET", "/bootstrap", cookie=agent)
        self.assertEqual(agent_view["serviceRequests"], [])
        self.api("POST", f"/service-requests/{pending['id']}/decline", {}, agent, status=403)
        self.api("POST", f"/service-requests/{pending['id']}/decline", {}, customer, status=403)
        self.api("POST", "/service-requests/SRQ-missing/decline", {}, admin, status=404)
        self.api("POST", f"/service-requests/{pending['id']}/decline", {"response": "We already file this for you."}, admin)
        portal, _ = self.api("GET", "/bootstrap", cookie=customer)
        declined = next(item for item in portal["serviceRequests"] if item["id"] == pending["id"])
        self.assertEqual((declined["status"], declined["response"]), ("Declined", "We already file this for you."))
        self.api("POST", f"/service-requests/{pending['id']}/decline", {}, admin, status=400)

        data, _ = self.api("POST", "/portal/service-requests", {"serviceId": third}, customer, status=201)
        request_id = next(item["id"] for item in data["serviceRequests"] if item["serviceId"] == third and item["status"] == "Pending")
        assign = {"clientId": "SAMPLE-CL-1", "serviceId": third, "requestId": request_id, "requestResponse": "Starting next week."}
        self.api("POST", "/engagements", {**assign, "clientId": "SAMPLE-CL-2"}, admin, status=400)
        created, _ = self.api("POST", "/engagements", assign, admin, status=201)
        added = [item for item in created["engagements"] if item["id"] not in known]
        self.assertEqual([(item["clientId"], item["serviceId"]) for item in added], [("SAMPLE-CL-1", third)])
        approved = next(item for item in created["serviceRequests"] if item["id"] == request_id)
        self.assertEqual((approved["status"], approved["engagementId"], approved["decidedBy"]), ("Approved", added[0]["id"], "Mina Aun"))
        self.api("POST", "/engagements", assign, admin, status=400)
        again, _ = self.api("GET", "/bootstrap", cookie=admin)
        self.assertEqual(len([item for item in again["engagements"] if item["id"] not in known]), 1)
        portal, _ = self.api("GET", "/bootstrap", cookie=customer)
        self.assertIn(added[0]["id"], {item["id"] for item in portal["engagements"]})
        self.assertEqual(next(item for item in portal["serviceRequests"] if item["id"] == request_id)["response"], "Starting next week.")
        other_view, _ = self.api("GET", "/bootstrap", cookie=other)
        self.assertEqual(other_view["serviceRequests"], [])

    def test_finance_bills_completed_services_once_with_vat_and_payment_types(self):
        staff, admin = self.login()
        open_service = next(item for item in staff["engagements"] if item["clientId"] == "SAMPLE-CL-1" and item["status"] != "Completed")
        catalog = next(item for item in staff["services"] if item["name"] != open_service["serviceName"])
        added, _ = self.api("POST", "/engagements", {"clientId": "SAMPLE-CL-1", "serviceId": catalog["id"]}, admin, status=201)
        second = next(item for item in added["engagements"] if item["clientId"] == "SAMPLE-CL-1" and item["serviceName"] == catalog["name"])

        # Completing tasks bills nothing; completing services makes them ready to bill.
        task_workspace, _ = self.api("POST", "/tasks", {"title": "Close the books", "clientId": "SAMPLE-CL-1", "assignee": "Veasna Pen"}, admin, status=201)
        task = next(item for item in task_workspace["tasks"] if item["title"] == "Close the books")
        before = len(task_workspace["invoices"])
        after_task, _ = self.api("PATCH", f"/tasks/{task['id']}", {"status": "Completed"}, admin)
        self.assertEqual(len(after_task["invoices"]), before)
        self.assertFalse([item for item in after_task["unbilledServices"] if item["id"] in (open_service["id"], second["id"])])
        self.api("PATCH", f"/engagements/{open_service['id']}", {"status": "Completed"}, admin)
        for stage in ("collection", "preparation", "review", "delivery"):
            ready, _ = self.api("PATCH", f"/engagements/{second['id']}/progress", {"stageId": stage, "status": "Completed"}, admin)
        unbilled = {item["id"]: item for item in ready["unbilledServices"]}
        self.assertIn(open_service["id"], unbilled)
        self.assertIn(second["id"], unbilled)
        fee = float(open_service["fee"].replace("$", "").replace(",", ""))
        self.assertEqual(unbilled[open_service["id"]]["fee"], fee)
        self.assertTrue(unbilled[open_service["id"]]["completedDate"])

        # Only billing roles see what is ready to bill, within their clients.
        finance_workspace, finance = self.login("finance@email.com", "finance")
        self.assertIn(open_service["id"], {item["id"] for item in finance_workspace["unbilledServices"]})
        self.assertTrue(all(item["clientId"] in {"SAMPLE-CL-1", "SAMPLE-CL-3", "SAMPLE-CL-8"} for item in finance_workspace["unbilledServices"]))
        for email, password in (("agent@email.com", "agent"), ("manager@email.com", "manager")):
            other, cookie = self.login(email, password)
            self.assertFalse(other["unbilledServices"])
            self.api("POST", "/invoices", {"clientId": "SAMPLE-CL-1", "lines": [{"engagementId": open_service["id"]}]}, cookie, status=403)

        # Bad bills are refused.
        other_client = next(item for item in staff["engagements"] if item["clientId"] not in ("SAMPLE-CL-1",))
        unfinished = next((item for item in staff["engagements"] if item["clientId"] == "SAMPLE-CL-1" and item["status"] != "Completed" and item["id"] != open_service["id"]), None)
        for lines in (
            [], [{"engagementId": other_client["id"]}], [{"engagementId": open_service["id"]}, {"engagementId": open_service["id"]}],
            [{"description": "", "amount": 10}], [{"description": "Courier", "amount": 0}], [{"engagementId": open_service["id"], "amount": -1}],
            *([[{"engagementId": unfinished["id"]}]] if unfinished else []),
        ):
            self.api("POST", "/invoices", {"clientId": "SAMPLE-CL-1", "lines": lines}, finance, status=400)
        self.api("POST", "/invoices", {"clientId": "SAMPLE-CL-1", "lines": [{"description": "Courier", "amount": 5}], "dueDate": "2000-01-01"}, finance, status=400)

        # One bill sums both services and an extra line, with VAT on top.
        billed, _ = self.api("POST", "/invoices", {"clientId": "SAMPLE-CL-1", "vat": True, "lines": [
            {"engagementId": open_service["id"]},
            {"engagementId": second["id"], "amount": 300},
            {"description": "Courier to the tax office", "amount": 12.5},
        ]}, finance, status=201)
        invoice = billed["invoices"][0]
        self.assertRegex(invoice["id"], r"^INV-\d{4}-\d{3,}$")
        subtotal = fee + 300 + 12.5
        self.assertEqual((invoice["subtotal"], invoice["vatRate"], invoice["vatAmount"]), (subtotal, 10.0, round(subtotal * 0.1, 2)))
        self.assertEqual((invoice["total"], invoice["balance"], invoice["status"]), (round(subtotal * 1.1, 2), round(subtotal * 1.1, 2), "Unpaid"))
        self.assertEqual([line["amount"] for line in invoice["lines"]], [fee, 300.0, 12.5])
        self.assertIn("completed", invoice["lines"][0]["description"])
        self.assertFalse({open_service["id"], second["id"]} & {item["id"] for item in billed["unbilledServices"]})
        self.api("POST", "/invoices", {"clientId": "SAMPLE-CL-1", "lines": [{"engagementId": second["id"]}]}, finance, status=400)

        # Reopening and completing a service again makes it billable again, flagged as billed before.
        self.api("PATCH", f"/engagements/{second['id']}", {"status": "Active"}, admin)
        again, _ = self.api("PATCH", f"/engagements/{second['id']}", {"status": "Completed"}, admin)
        rebill = next(item for item in again["unbilledServices"] if item["id"] == second["id"])
        self.assertEqual(rebill["billedBefore"], invoice["id"])

        # Payments: partial must leave a balance, full settles it, nothing after that.
        balance = invoice["balance"]
        self.api("POST", f"/invoices/{invoice['id']}/payments", {"paymentType": "Partial", "amount": balance}, finance, status=400)
        self.api("POST", f"/invoices/{invoice['id']}/payments", {"paymentType": "Advance", "amount": 1}, finance, status=400)
        self.api("POST", f"/invoices/{invoice['id']}/payments", {"paymentType": "Partial", "amount": 1, "date": "2999-01-01"}, finance, status=400)
        partial, _ = self.api("POST", f"/invoices/{invoice['id']}/payments", {"paymentType": "Partial", "amount": 100, "method": "Cash"}, finance)
        paid = next(item for item in partial["invoices"] if item["id"] == invoice["id"])
        self.assertEqual((paid["status"], paid["paidAmount"], paid["payments"][0]["paymentType"]), ("Partial", 100.0, "Partial"))
        full, _ = self.api("POST", f"/invoices/{invoice['id']}/payments", {"paymentType": "Full"}, finance)
        settled = next(item for item in full["invoices"] if item["id"] == invoice["id"])
        self.assertEqual((settled["status"], settled["balance"], settled["paidAmount"]), ("Paid", 0.0, round(subtotal * 1.1, 2)))
        self.assertEqual(settled["payments"][0]["paymentType"], "Full")
        self.api("POST", f"/invoices/{invoice['id']}/payments", {"paymentType": "Full"}, finance, status=400)

        # The older single-amount form still issues a one-line bill without VAT.
        legacy, _ = self.api("POST", "/invoices", {"clientId": "SAMPLE-CL-1", "serviceName": "Advisory", "total": 80}, finance, status=201)
        legacy_invoice = legacy["invoices"][0]
        self.assertEqual(legacy_invoice["vatAmount"], 0.0)
        self.assertEqual([{key: line[key] for key in ("description", "amount", "engagementId", "balance")} for line in legacy_invoice["lines"]], [{"description": "Advisory", "amount": 80.0, "engagementId": "", "balance": 80.0}])

        # A draft left from the earlier per-task billing can still be issued or discarded.
        with database.get_connection() as conn:
            conn.execute("""
                INSERT INTO invoices (id, client_id, client_name, service_name, issued_date, issued_full_date,
                                      due_date, due_full_date, total, paid_amount, balance, status, task_id)
                VALUES ('DRF-TEST', 'SAMPLE-CL-1', 'Lantern Supply (Sample)', 'Bookkeeping', '01 Dec', '01 Dec 2026',
                        '15 Dec', '15 Dec 2026', 120, 0, 120, 'Draft', 'TSK-OLD')
            """)
        self.api("POST", "/invoices/DRF-TEST/payments", {"amount": 10}, finance, status=400)
        self.api("POST", "/invoices/DRF-TEST/issue", {"total": 0}, finance, status=400)
        issued, _ = self.api("POST", "/invoices/DRF-TEST/issue", {"total": 125}, finance)
        self.assertFalse([item for item in issued["invoices"] if item["status"] == "Draft" and item["id"] == "DRF-TEST"])

    def test_combined_invoice_partial_payments_clear_services_and_retry_once(self):
        from concurrent.futures import ThreadPoolExecutor
        _, admin = self.login()
        _, finance = self.login("finance@email.com", "finance")
        _, portal = self.customer(admin, "SAMPLE-CL-1", "combined-bill@example.com")
        _, other = self.customer(admin, "SAMPLE-CL-4", "combined-other@example.com")
        created = self.api("POST", "/invoices", {"clientId": "SAMPLE-CL-1", "lines": [
            {"description": "Annual filing", "amount": 300},
            {"description": "Monthly filing", "amount": 100},
            {"description": "Bookkeeping review", "amount": 200},
        ]}, finance, status=201)[0]["invoices"][0]
        invoice_id = created["id"]
        self.assertEqual((created["total"], created["balance"]), (600, 600))
        self.api("POST", f"/invoices/{invoice_id}/payments", {"paymentType": "Partial", "amount": 250, "method": "Cash"}, finance)
        path = f"/portal/invoices/{invoice_id}/pay"
        with patch.dict(os.environ, {"HELOT_PREVIEW_PAYMENTS": "1"}):
            visible = next(inv for inv in self.api("GET", "/portal/invoices", cookie=portal)[0]["invoices"] if inv["id"] == invoice_id)
            self.assertEqual([line["balance"] for line in visible["lines"]], [300, 0, 50])
            first_receipt = visible["payments"][0]
            self.assertEqual([item["amount"] for item in first_receipt["allocations"]], [100, 150])
            payload = {"confirmPreview": True, "paymentType": "Partial", "amount": 50, "requestId": "combined-partial-request-0001"}
            for bad in ({**payload, "requestId": ""}, {**payload, "amount": 350}, {**payload, "amount": 351}, {**payload, "amount": 0}, {**payload, "amount": 0.001}, {**payload, "paymentType": ""}):
                self.api("POST", path, bad, portal, status=400)
            self.api("POST", path, payload, other, status=404)
            with ThreadPoolExecutor(max_workers=2) as pool:
                responses = list(pool.map(lambda _: self.api("POST", path, payload, portal)[0], range(2)))
            snapshots = [next(inv for inv in data["invoices"] if inv["id"] == invoice_id) for data in responses]
            self.assertEqual(snapshots[0], snapshots[1])
            self.assertEqual([line["balance"] for line in snapshots[0]["lines"]], [300, 0, 0])
            self.assertEqual((snapshots[0]["paidAmount"], len(snapshots[0]["payments"])), (300, 2))
            self.api("POST", path, {**payload, "amount": 49}, portal, status=400)
            self.api("POST", path, {**payload, "paymentType": "Full"}, portal, status=400)
            settled = self.api("POST", path, {"confirmPreview": True, "paymentType": "Full", "requestId": "combined-full-request-00002"}, portal)[0]
            settled = next(inv for inv in settled["invoices"] if inv["id"] == invoice_id)
            self.assertEqual((settled["status"], settled["balance"], settled["paidAmount"]), ("Paid", 0, 600))
            self.assertTrue(all(line["status"] == "Paid" for line in settled["lines"]))
            # Its place in the list moves down; everything the receipt says stays.
            self.assertEqual({**settled["payments"][-1], "position": 0}, {**first_receipt, "position": 0})
            # Even a retry of the earlier partial payment after settlement is the same payment.
            retried = self.api("POST", path, payload, portal)[0]
            self.assertEqual(len(next(inv for inv in retried["invoices"] if inv["id"] == invoice_id)["payments"]), 3)
            receipt_path = f"/portal/invoices/{invoice_id}/receipts/{first_receipt['id']}"
            self.assertPdf(self.api("GET", receipt_path, cookie=portal)[0], f"{first_receipt['receiptNumber']}.pdf")
            document = self.document_html("SAMPLE-CL-1", invoice_id, first_receipt["id"])
            self.assertIn("Services paid by this payment", document)
            self.assertIn("Balance after this payment", document)
            self.assertIn("$150.00", document)
            self.api("GET", receipt_path, cookie=other, status=404)
            staff = next(inv for inv in self.api("GET", "/bootstrap", cookie=finance)[0]["invoices"] if inv["id"] == invoice_id)
            self.assertEqual([line["balance"] for line in staff["lines"]], [line["balance"] for line in settled["lines"]])
            self.assertEqual(staff["payments"], settled["payments"])

    def test_receipts_print_as_pdf_and_open_from_a_link_for_30_days(self):
        from concurrent.futures import ThreadPoolExecutor
        from datetime import datetime, timedelta
        from PIL import Image
        from crm import receipt_links
        from crm.database import get_connection
        _, admin = self.login()
        _, finance = self.login("finance@email.com", "finance")
        _, manager = self.login("manager@email.com", "manager")
        _, agent = self.login("agent@email.com", "agent")
        latest = lambda: self.api("GET", "/bootstrap", cookie=admin)[0]["activities"][0]

        def public(path, status=200, method="GET"):
            actual, data, headers = dispatch(method, "/api/public/receipts/" + path, "application/json", b"", "", False)
            self.assertEqual(actual, status, data)
            self.assertEqual((headers["X-Robots-Tag"], headers["Referrer-Policy"]), ("noindex, nofollow", "no-referrer"))
            if isinstance(data, files.FileBody):
                with data.open() as source:
                    return {"fileName": data.name, "contentType": data.content_type, "fileData": base64.b64encode(source.read()).decode()}
            return data

        # A company of its own, with a Khmer name, a logo, a VAT TIN and an address.
        suffix = uuid4().hex[:8]
        name = f"Receipt Co {suffix} ក្រុមហ៊ុន"
        before = {item["id"] for item in self.api("GET", "/bootstrap", cookie=admin)[0]["clients"]}
        after = self.api("POST", "/clients", {
            "companyName": name, "registrationNumber": f"REG-{suffix}", "contactPerson": "Dara Test",
            "phone": "012 000 333", "email": f"receipt-{suffix}@example.com",
            "taxVatTin": "K009-901234567", "address": "No. 12, Street 310, Phnom Penh",
        }, admin, status=201)[0]["clients"]
        client_id = next(item["id"] for item in after if item["id"] not in before)
        logo = BytesIO()
        Image.new("RGB", (300, 120), "teal").save(logo, format="PNG")
        self.api("POST", f"/clients/{client_id}/logo", {"logo": base64.b64encode(logo.getvalue()).decode()}, admin)
        _, portal = self.customer(admin, client_id, f"receipts-{suffix}@example.com")
        _, other = self.customer(admin, "SAMPLE-CL-4", f"receipts-other-{suffix}@example.com")

        # Two services with VAT, paid in two parts.
        created = self.api("POST", "/invoices", {"clientId": client_id, "vat": True, "lines": [
            {"description": "Annual tax filing ការដាក់ពន្ធ", "amount": 300},
            {"description": "Bookkeeping", "amount": 100},
        ]}, admin, status=201)[0]["invoices"]
        invoice_id = next(item["id"] for item in created if item["clientId"] == client_id)
        for amount in (150, 90):
            state = self.api("POST", f"/invoices/{invoice_id}/payments", {"paymentType": "Partial", "amount": amount, "method": "Cash"}, admin)[0]
        second, first = next(item for item in state["invoices"] if item["id"] == invoice_id)["payments"]
        receipt = f"/invoices/{invoice_id}/receipts/{first['id']}"

        # Billing staff who see the client download PDFs; others cannot.
        self.assertPdf(self.api("GET", receipt, cookie=admin)[0], f"{first['receiptNumber']}.pdf")
        self.assertPdf(self.api("GET", f"/invoices/{invoice_id}/document", cookie=admin)[0], f"{invoice_id}.pdf")
        self.assertPdf(self.api("GET", f"/portal{receipt}", cookie=portal)[0], f"{first['receiptNumber']}.pdf")
        self.api("GET", receipt, cookie=finance, status=404)
        self.api("GET", receipt, cookie=manager, status=403)
        self.api("GET", receipt, cookie=agent, status=403)
        self.api("GET", receipt, cookie=portal, status=403)
        self.api("GET", f"/portal{receipt}", cookie=other, status=404)
        self.api("GET", f"/invoices/{invoice_id}/receipts/PAY-missing", cookie=admin, status=404)
        self.api("POST", receipt, {}, admin, status=404)
        # Finance prints receipts for its own clients.
        owned = self.api("POST", "/invoices", {"clientId": "SAMPLE-CL-1", "serviceName": "Payroll review", "total": 80}, finance, status=201)[0]["invoices"]
        owned_id = next(item["id"] for item in owned if item["serviceName"] == "Payroll review" and item["clientId"] == "SAMPLE-CL-1")
        paid = self.api("POST", f"/invoices/{owned_id}/payments", {"paymentType": "Full", "method": "Cash"}, finance)[0]["invoices"]
        owned_payment = next(item for item in paid if item["id"] == owned_id)["payments"][0]
        self.assertPdf(self.api("GET", f"/invoices/{owned_id}/receipts/{owned_payment['id']}", cookie=finance)[0],
                       f"{owned_payment['receiptNumber']}.pdf")

        # The receipt shows both logos, the company and the invoice when this payment was made.
        html = self.document_html(client_id, invoice_id, first["id"])
        self.assertEqual(html.count('src="data:image/'), 2)
        for text in (name, "K009-901234567", "No. 12, Street 310, Phnom Penh", first["receiptNumber"], invoice_id, "Invoice total, VAT included",
                     "Annual tax filing ការដាក់ពន្ធ", "$150.00", "$440.00", "Cash", first["reference"]):
            self.assertIn(text, html)
        self.assertRegex(html, r"Paid before this receipt</td><td class=\"number\">\$0\.00")
        self.assertRegex(html, r"Balance after this payment</td><td class=\"number\">\$290\.00")
        self.assertRegex(html, r"Balance on [^<]+</td><td class=\"number\">\$200\.00")
        later = self.document_html(client_id, invoice_id, second["id"])
        self.assertRegex(later, r"Paid before this receipt</td><td class=\"number\">\$150\.00")
        self.assertRegex(later, r"Balance after this payment</td><td class=\"number\">\$200\.00")
        self.assertNotIn("Balance on", later)
        statement = self.document_html(client_id, invoice_id)
        for text in ("INVOICE", "Billed to", first["receiptNumber"], second["receiptNumber"], "$200.00", "Bookkeeping", "VAT (10%)", "$40.00"):
            self.assertIn(text, statement)

        # A link: made once by the company or billing staff, and the same for everyone.
        link_path = f"/portal{receipt}/link"
        self.assertEqual(self.api("GET", link_path, cookie=portal)[0], {"link": None})
        made = self.api("POST", link_path, {}, portal)[0]["link"]
        self.assertRegex(made["token"], r"^[A-Za-z0-9_-]{32}$")
        self.assertEqual(made["createdBy"], f"receipts-{suffix}")
        lifetime = datetime.fromisoformat(made["expiresAt"]) - datetime.fromisoformat(made["createdAt"])
        self.assertEqual(lifetime, timedelta(days=30))
        self.assertEqual(self.api("POST", link_path, {}, portal)[0]["link"], made)
        self.assertEqual(self.api("GET", f"{receipt}/link", cookie=admin)[0]["link"], made)
        self.assertEqual(self.api("GET", link_path, cookie=portal)[0]["link"], made)
        self.api("GET", f"/portal{receipt}/link", cookie=other, status=404)
        self.api("POST", f"/portal{receipt}/link", {}, other, status=404)
        self.api("GET", f"{receipt}/link", cookie=manager, status=403)
        self.api("GET", f"{receipt}/link", cookie=finance, status=404)
        self.api("POST", f"/portal/invoices/{invoice_id}/receipts/PAY-missing/link", {}, portal, status=404)
        self.assertEqual((latest()["text"].split(" ", 1)[1], latest()["target"]), ("shared a payment receipt link", first["receiptNumber"]))
        managed = self.api("GET", "/bootstrap", cookie=manager)[0]["activities"]
        self.assertFalse([item for item in managed if "receipt link" in item["text"]])

        # Anyone with the link opens the receipt without signing in, and downloads the PDF.
        shown = public(made["token"])
        self.assertEqual(set(shown), {"receipt", "invoice", "company", "expiresAt"})
        self.assertEqual(shown["expiresAt"], made["expiresAt"])
        self.assertEqual({key: shown["receipt"][key] for key in ("number", "amount", "paidBefore", "balanceAfter", "balanceToday", "method", "isPreview")},
                         {"number": first["receiptNumber"], "amount": 150, "paidBefore": 0, "balanceAfter": 290, "balanceToday": 200,
                          "method": "Cash", "isPreview": False})
        self.assertEqual(sum(item["amount"] for item in shown["receipt"]["allocations"]), 150)
        self.assertEqual(set(shown["invoice"]), {"id", "issuedFullDate", "dueFullDate", "total", "vatAmount"})
        self.assertEqual((shown["invoice"]["id"], shown["invoice"]["total"], shown["invoice"]["vatAmount"]), (invoice_id, 440, 40))
        self.assertEqual((shown["company"]["name"], shown["company"]["taxVatTin"]), (name, "K009-901234567"))
        self.assertTrue(shown["company"]["logo"].startswith("data:image/webp;base64,"))
        pdf = public(made["token"] + "/pdf")
        self.assertEqual((pdf["fileName"], pdf["contentType"]), (f"{first['receiptNumber']}.pdf", "application/pdf"))
        self.assertTrue(base64.b64decode(pdf["fileData"]).startswith(b"%PDF-"))
        for wrong in ("short", made["token"] + "x", made["token"][:-1] + "!", made["token"].lower() if made["token"] != made["token"].lower() else made["token"].upper()):
            public(wrong, status=404)
        public(made["token"], status=404, method="POST")

        # Pressing Share at the same moment still makes one link.
        with get_connection() as conn:
            conn.execute("UPDATE receipt_links SET stopped_at = ?, stopped_by = 'test' WHERE token = ?", (datetime.now().isoformat(), made["token"]))
        user = {"id": "USR-test", "name": "Concurrent Test"}
        with ThreadPoolExecutor(max_workers=2) as pool:
            tokens = {link["token"] for link in pool.map(lambda _: receipt_links.share("receipt", first["id"], client_id, first["receiptNumber"], user), range(2))}
        self.assertEqual(len(tokens), 1)
        public(made["token"], status=404)
        shared = tokens.pop()

        # Stopping turns the link off for everyone; the row stays on record.
        self.assertEqual(self.api("POST", f"{receipt}/link/stop", {}, admin)[0], {"link": None})
        public(shared, status=404)
        self.assertEqual(self.api("GET", link_path, cookie=portal)[0], {"link": None})
        stopped = latest()
        self.assertEqual(stopped["text"].split(" ", 1)[1], "stopped sharing a payment receipt link")
        # Stopping again changes nothing and records nothing.
        self.assertEqual(self.api("POST", f"{receipt}/link/stop", {}, admin)[0], {"link": None})
        self.assertEqual(latest()["id"], stopped["id"])
        self.api("GET", f"{receipt}/link/stop", cookie=admin, status=404)
        with get_connection(snapshot=True) as conn:
            rows = conn.execute("SELECT token, stopped_at, stopped_by FROM receipt_links WHERE payment_id = ? ORDER BY created_at, id", (first["id"],)).fetchall()
        self.assertEqual(len(rows), 2)
        self.assertTrue(all(row["stopped_at"] for row in rows))

        # After 30 days a link opens nothing, and sharing again makes a new one.
        renewed = self.api("POST", link_path, {}, portal)[0]["link"]
        self.assertNotIn(renewed["token"], {made["token"], shared})
        with get_connection() as conn:
            conn.execute("UPDATE receipt_links SET expires_at = ? WHERE token = ?", ("2000-01-01T00:00:00+00:00", renewed["token"]))
        public(renewed["token"], status=404)
        self.assertEqual(self.api("GET", link_path, cookie=portal)[0], {"link": None})
        fresh = self.api("POST", link_path, {}, portal)[0]["link"]
        public(fresh["token"])

        settings = "/settings/receipt-links"
        for denied in (manager, agent):
            self.api("GET", settings, cookie=denied, status=403)
        for denied in (manager, agent, portal):
            self.api("PUT", settings, {"audience": "off", "days": 7}, denied, status=403)
        listing = self.api("GET", settings, cookie=admin)[0]
        entry = next(link for link in listing["links"] if link["receipt"] == first["receiptNumber"])
        self.assertNotIn("token", entry)
        self.assertEqual((entry["invoiceId"], entry["amount"], entry["method"]), (invoice_id, 150, "Cash"))
        preview_path = settings + "/" + entry["id"] + "/preview"
        for viewer in (portal, admin):
            self.assertEqual(self.api("GET", preview_path, cookie=viewer)[0], public(fresh["token"]))
        for viewer in (finance, other):
            self.api("GET", preview_path, cookie=viewer, status=404)
        self.api("GET", preview_path, cookie=manager, status=403)
        self.assertEqual(self.api("GET", settings + f"?clientId={client_id}", cookie=admin)[0]["links"], [entry])
        self.assertNotIn(entry, self.api("GET", settings + "?clientId=SAMPLE-CL-4", cookie=admin)[0]["links"])
        self.assertNotIn(entry, self.api("GET", settings, cookie=finance)[0]["links"])
        end = settings + "/" + entry["id"] + "/stop"
        self.api("POST", end, {}, finance, status=404)
        self.api("GET", settings, status=401)
        self.assertEqual(self.api("GET", settings, cookie=portal)[0]["links"], [entry])
        other_listing = self.api("GET", settings + f"?clientId={client_id}", cookie=other)[0]["links"]
        self.assertNotIn(entry, other_listing)
        self.api("POST", end, {"clientId": client_id}, other, status=404)
        self.api("POST", end, {}, manager, status=403)
        public(fresh["token"])
        self.api("PUT", settings, {"audience": "everyone", "days": 1}, admin, status=400)
        try:
            self.api("PUT", settings, {"audience": "off", "days": 7}, finance)
            public(fresh["token"], status=404)
            public(fresh["token"] + "/pdf", status=404)
            self.api("POST", receipt + "/link", {}, admin, status=403)
            self.api("PUT", settings, {"audience": "staff", "days": 7}, admin)
            public(fresh["token"])
            self.api("GET", link_path, cookie=portal, status=403)
            self.api("POST", link_path, {}, portal, status=403)
            self.assertEqual(self.api("POST", end, {}, portal)[0]["links"], [])
            self.api("GET", preview_path, cookie=portal, status=404)
            public(fresh["token"], status=404)
            public(fresh["token"] + "/pdf", status=404)
            fresh = self.api("POST", receipt + "/link", {}, admin)[0]["link"]
            self.assertEqual(datetime.fromisoformat(fresh["expiresAt"]) - datetime.fromisoformat(fresh["createdAt"]), timedelta(days=7))
            self.api("POST", end, {}, portal)  # A stale stop button cannot revoke the replacement.
            public(fresh["token"])
            # The company can revoke even a staff-created, paused link before public access resumes.
            self.api("PUT", settings, {"audience": "off", "days": 30}, admin)
            paused = self.api("GET", settings, cookie=portal)[0]
            self.assertEqual(paused["audience"], "off")
            self.api("POST", settings + "/" + paused["links"][0]["id"] + "/stop", {}, portal)
            self.api("PUT", settings, {"audience": "everyone", "days": 30}, admin)
            public(fresh["token"], status=404)
            fresh = self.api("POST", link_path, {}, portal)[0]["link"]
        finally:
            self.api("PUT", settings, {"audience": "everyone", "days": 30}, admin)

        # A deleted client's receipts open nothing.
        self.api("POST", f"/clients/{client_id}/delete", {}, admin)
        public(fresh["token"], status=404)
        self.api("GET", receipt, cookie=admin, status=404)

    def test_invoices_open_from_a_share_link(self):
        from concurrent.futures import ThreadPoolExecutor
        from crm import receipt_links
        from crm.database import get_connection
        _, admin = self.login()
        _, finance = self.login("finance@email.com", "finance")
        _, manager = self.login("manager@email.com", "manager")
        suffix = uuid4().hex[:8]
        client_id = self.new_company(admin, f"Invoice Link Co {suffix}", "Dara Test", f"invoice-link-{suffix}@example.com")
        _, portal = self.customer(admin, client_id, f"invoice-links-{suffix}@example.com")
        _, other = self.customer(admin, "SAMPLE-CL-4", f"invoice-links-other-{suffix}@example.com")
        latest = lambda: self.api("GET", "/bootstrap", cookie=admin)[0]["activities"][0]

        def public(path, status=200, method="GET", kind="invoices"):
            actual, data, headers = dispatch(method, f"/api/public/{kind}/{path}", "application/json", b"", "", False)
            self.assertEqual(actual, status, data)
            self.assertEqual((headers["X-Robots-Tag"], headers["Referrer-Policy"]), ("noindex, nofollow", "no-referrer"))
            return data

        created = self.api("POST", "/invoices", {"clientId": client_id, "vat": True, "lines": [
            {"description": "Annual tax filing", "amount": 300}, {"description": "Bookkeeping", "amount": 100},
        ]}, admin, status=201)[0]["invoices"]
        invoice_id = next(item["id"] for item in created if item["clientId"] == client_id)
        path = f"/invoices/{invoice_id}/document"

        # Only the company and billing staff who see the client reach the link.
        self.assertEqual(self.api("GET", f"{path}/link", cookie=admin)[0], {"link": None})
        for cookie, prefix, status in ((manager, "", 403), (finance, "", 404), (portal, "", 403), (other, "/portal", 404), (None, "", 401)):
            self.api("GET", f"{prefix}{path}/link", cookie=cookie or "", status=status)
            self.api("POST", f"{prefix}{path}/link", {}, cookie or "", status=status)
        self.api("POST", "/invoices/INV-missing/document/link", {}, admin, status=404)

        # Two people sharing at once get one link, and everyone allowed sees the same one.
        user = {"id": "USR-test", "name": "Concurrent Test", "role": "Administrator"}
        with ThreadPoolExecutor(max_workers=2) as pool:
            tokens = {link["token"] for link in pool.map(lambda _: receipt_links.share("invoice", invoice_id, client_id, invoice_id, user), range(2))}
        self.assertEqual(len(tokens), 1)
        made = self.api("POST", f"{path}/link", {}, admin)[0]["link"]
        self.assertEqual({made["token"]}, tokens)
        self.assertEqual(self.api("GET", f"/portal{path}/link", cookie=portal)[0]["link"], made)
        self.assertEqual((latest()["text"].split(" ", 1)[1], latest()["target"]), ("shared an invoice link", invoice_id))
        self.assertFalse([item for item in self.api("GET", "/bootstrap", cookie=manager)[0]["activities"] if "invoice link" in item["text"]])

        # Without signing in: the invoice as it stands, and nothing internal.
        shown = public(made["token"])
        self.assertEqual(set(shown), {"invoice", "company", "expiresAt"})
        self.assertEqual(set(shown["invoice"]), {"id", "issuedFullDate", "dueFullDate", "status", "isOverdue", "subtotal", "vatRate",
                                                 "vatAmount", "total", "paidAmount", "balance", "lines", "payments"})
        self.assertEqual((shown["invoice"]["id"], shown["invoice"]["total"], shown["invoice"]["balance"], shown["invoice"]["payments"]),
                         (invoice_id, 440, 440, []))
        self.assertEqual([line["description"] for line in shown["invoice"]["lines"]], ["Annual tax filing", "Bookkeeping"])
        self.assertEqual(shown["company"]["name"], f"Invoice Link Co {suffix}")
        with public(made["token"] + "/pdf").open() as pdf:
            self.assertTrue(pdf.read().startswith(b"%PDF-"))
        # A later payment shows on the same link.
        state = self.api("POST", f"/invoices/{invoice_id}/payments", {"paymentType": "Partial", "amount": 140, "method": "Cash"}, admin)[0]
        payment = next(item for item in state["invoices"] if item["id"] == invoice_id)["payments"][0]
        shown = public(made["token"])["invoice"]
        self.assertEqual((shown["status"], shown["paidAmount"], shown["balance"]), ("Partial", 140, 300))
        self.assertEqual([item["receiptNumber"] for item in shown["payments"]], [payment["receiptNumber"]])

        # Invoice and receipt links are separate and never open each other.
        receipt = self.api("POST", f"/invoices/{invoice_id}/receipts/{payment['id']}/link", {}, admin)[0]["link"]
        self.assertNotEqual(receipt["token"], made["token"])
        public(receipt["token"], kind="receipts")
        public(receipt["token"], status=404)
        self.assertIn("receipt link", public(made["token"], status=404, kind="receipts")["error"])
        self.assertIn("invoice link", public("x" * 32, status=404)["error"])
        public(made["token"], status=404, method="POST")

        # Both are listed, previewed and stopped in one place; stopping one leaves the other.
        settings = "/settings/receipt-links"
        links = {link["kind"]: link for link in self.api("GET", settings, cookie=portal)[0]["links"]}
        self.assertEqual(set(links), {"invoice", "receipt"})
        self.assertEqual((links["invoice"]["invoiceId"], links["invoice"]["amount"]), (invoice_id, 440))
        self.assertFalse({"token", "receipt", "method"} & set(links["invoice"]))
        self.assertEqual(self.api("GET", f"{settings}/{links['invoice']['id']}/preview", cookie=portal)[0], public(made["token"]))
        self.api("POST", f"{settings}/{links['invoice']['id']}/stop", {}, other, status=404)
        self.api("POST", f"{settings}/{links['invoice']['id']}/stop", {}, portal)
        self.assertEqual((latest()["text"].split(" ", 1)[1], latest()["target"]), ("stopped sharing an invoice link", invoice_id))
        public(made["token"], status=404)
        public(receipt["token"], kind="receipts")
        again = self.api("POST", f"/portal{path}/link", {}, portal)[0]["link"]
        self.assertNotEqual(again["token"], made["token"])
        self.assertEqual(self.api("POST", f"{path}/link/stop", {}, admin)[0], {"link": None})
        public(again["token"], status=404)

        # The sharing policy covers invoices too, and a link always names exactly one document.
        again = self.api("POST", f"{path}/link", {}, admin)[0]["link"]
        try:
            self.api("PUT", settings, {"audience": "staff", "days": 7}, admin)
            self.api("POST", f"/portal{path}/link", {}, portal, status=403)
            self.api("PUT", settings, {"audience": "off", "days": 7}, admin)
            public(again["token"], status=404)
            public(again["token"] + "/pdf", status=404)
            self.api("POST", f"{path}/link", {}, admin, status=403)
        finally:
            self.api("PUT", settings, {"audience": "everyone", "days": 30}, admin)
        with self.assertRaises(database.INTEGRITY_ERRORS), get_connection() as conn:
            conn.execute("UPDATE receipt_links SET payment_id = ? WHERE token = ?", (payment["id"], again["token"]))
        public(again["token"])
        self.api("POST", f"/clients/{client_id}/delete", {}, admin)
        public(again["token"], status=404)

    def test_billing_documents_print_together_and_can_be_signed(self):
        from PIL import Image, ImageDraw
        from crm import signatures
        from crm.database import get_connection

        def picture(draw=True, size=(600, 200), mode="RGBA"):
            image = Image.new(mode, size, (0, 0, 0, 0) if mode == "RGBA" else (255, 255, 255))
            if draw:
                ImageDraw.Draw(image).line([(100, 150), (200, 40), (300, 150), (420, 60)], fill=(20, 20, 20), width=6)
            output = BytesIO()
            image.save(output, format="PNG")
            return base64.b64encode(output.getvalue()).decode("ascii")

        def pages(file):
            body = base64.b64decode(file["fileData"])
            self.assertTrue(body.startswith(b"%PDF-"))
            # Page objects sit in compressed streams.
            streams = [zlib.decompressobj().decompress(part) for part in re.findall(rb"stream\n(x.+?)endstream", body, re.S)]
            return sum(len(re.findall(rb"/Type /Page\b", part)) for part in streams)

        _, admin = self.login()
        _, finance = self.login("finance@email.com", "finance")
        _, manager = self.login("manager@email.com", "manager")
        suffix = uuid4().hex[:8]
        client_id = self.new_company(admin, f"Signed Co {suffix}", "Dara Test", f"signed-{suffix}@example.com")
        other_id = self.new_company(admin, f"Other Signed Co {suffix}", "Dara Test", f"signed-other-{suffix}@example.com")
        _, portal = self.customer(admin, client_id, f"signed-portal-{suffix}@example.com")
        ids = []
        for owner, amount in ((client_id, 100), (client_id, 50), (other_id, 70)):
            state = self.api("POST", "/invoices", {"clientId": owner, "lines": [{"description": "Filing", "amount": amount}]}, admin, status=201)[0]
            ids.append(next(item["id"] for item in state["invoices"] if item["clientId"] == owner and item["id"] not in ids))

        # Paying one of a company's open invoices leaves the others open, and its receipt stands alone.
        state = self.api("POST", f"/invoices/{ids[1]}/payments", {"paymentType": "Full", "method": "Cash"}, admin)[0]
        by_id = {item["id"]: item for item in state["invoices"]}
        self.assertEqual((by_id[ids[0]]["balance"], by_id[ids[1]]["balance"]), (100, 0))
        payment = by_id[ids[1]]["payments"][0]

        path = "/invoices/documents/pdf"
        unpaid, receipt, foreign = {"invoiceId": ids[0]}, {"invoiceId": ids[1], "paymentId": payment["id"]}, {"invoiceId": ids[2]}
        signature = {"image": picture(), "title": "  Finance   Lead ", "save": True}

        # Billing staff only, and only invoices and payments that exist.
        self.api("POST", path, {"documents": [unpaid]}, status=401)
        for cookie in (manager, portal):
            self.api("POST", path, {"documents": [unpaid]}, cookie, status=403)
        self.api("GET", path, cookie=admin, status=404)
        for documents in ([{"invoiceId": "INV-missing"}], [unpaid, {"invoiceId": ids[0], "paymentId": payment["id"]}]):
            self.api("POST", path, {"documents": documents}, admin, status=404)
        for documents in (None, [], [unpaid] * 31, ["INV"], [{"invoiceId": 5}], [{"invoiceId": ids[0], "paymentId": 5}]):
            self.api("POST", path, {"documents": documents}, admin, status=400)

        # One PDF for one or several documents, across companies.
        one = self.api("POST", path, {"documents": [unpaid]}, admin)[0]
        self.assertPdf(one, f"{ids[0]}.pdf")
        together = self.api("POST", path, {"documents": [unpaid, receipt, foreign]}, admin)[0]
        self.assertRegex(together["fileName"], r"^helot-billing-[0-9-]{10}\.pdf$")
        self.assertEqual((pages(one), pages(together)), (1, 3))

        # Signing needs ink, prints the account's own name, and is noted for billing staff only.
        self.assertEqual(self.api("GET", "/me/signature", cookie=admin)[0], {"signature": None})
        for bad in ({"title": ""}, {"image": picture(draw=False)}, {"image": picture(draw=False, mode="RGB")}, {"image": "nope"},
                    {"image": picture(), "title": "x" * 81}, "signed", {"image": picture(), "title": 5}):
            self.api("POST", path, {"documents": [unpaid], "signature": bad}, admin, status=400)
        signed = self.api("POST", path, {"documents": [unpaid, receipt], "signature": signature}, admin)[0]
        self.assertTrue(signed["fileName"].endswith("-signed.pdf"))
        self.assertEqual(pages(signed), 2)
        noted = self.api("GET", "/bootstrap", cookie=admin)[0]["activities"][:2]
        self.assertEqual({(item["text"].split(" ", 1)[1], item["target"]) for item in noted},
                         {("signed an invoice PDF", ids[0]), ("signed a payment receipt PDF", payment["receiptNumber"])})
        self.assertFalse([item for item in self.api("GET", "/bootstrap", cookie=manager)[0]["activities"] if " signed a" in item["text"]])

        # A kept signature belongs to one account, signs again without drawing, and can be removed.
        kept = self.api("GET", "/me/signature", cookie=admin)[0]["signature"]
        self.assertEqual(kept["title"], "Finance Lead")
        self.assertTrue(kept["image"].startswith("data:image/png;base64,"))
        self.assertEqual(self.api("GET", "/me/signature", cookie=finance)[0], {"signature": None})
        self.api("GET", "/me/signature", cookie=portal, status=403)
        self.assertPdf(self.api("POST", path, {"documents": [receipt], "signature": {"title": "Finance Lead"}}, admin)[0],
                       f"{payment['receiptNumber']}-signed.pdf")
        table = {"kind": "billing", "language": "km", "title": "Invoices", "subtitle": "",
                 "sections": [{"title": "Invoices", "columns": [{"header": "Invoice"}], "rows": [[ids[0]]]}]}
        self.assertTrue(self.api("POST", "/exports/pdf", {**table, "signature": {"title": ""}}, admin)[0]["fileName"].endswith("-signed.pdf"))
        self.api("POST", "/exports/pdf", {**table, "signature": {"title": ""}}, finance, status=400)
        self.assertEqual(self.api("POST", "/me/signature/remove", {}, admin)[0], {"signature": None})
        self.api("POST", path, {"documents": [unpaid], "signature": {"title": ""}}, admin, status=400)
        with get_connection() as conn:
            self.assertEqual(conn.execute("SELECT count(*) AS n FROM user_signatures").fetchone()["n"], 0)

        # Names and titles print as text, in the language of the document.
        for language in ("en", "km", "zh-CN"):
            block = signatures.printed({**signatures.sign({"id": "USR-x", "name": "<b>Dara</b>"}, {"image": picture(), "title": "Lead"})}, language)
            self.assertTrue(block["by"] and "{" not in block["on"])

    def test_exported_and_shared_billing_documents_stay_current_in_files(self):
        from PIL import Image, ImageDraw
        from crm import billing_files, client_delivery
        from crm.billing_documents import render_html
        from crm.database import get_connection

        def picture():
            image = Image.new("RGB", (600, 200), (255, 255, 255))
            ImageDraw.Draw(image).line([(100, 150), (200, 40), (300, 150)], fill=(20, 20, 20), width=6)
            output = BytesIO()
            image.save(output, format="PNG")
            return base64.b64encode(output.getvalue()).decode("ascii")

        def public(path, status=200):
            actual, data, _ = dispatch("GET", f"/api/public/{path}", "application/json", b"", "", False)
            self.assertEqual(actual, status, data)
            return data

        _, admin = self.login()
        _, manager = self.login("manager@email.com", "manager")
        _, agent = self.login("agent@email.com", "agent")
        _, finance = self.login("finance@email.com", "finance")
        suffix = uuid4().hex[:8]
        name = f"Kept Co {suffix}"
        client_id = self.new_company(admin, name, "Dara Test", f"kept-{suffix}@example.com")
        _, portal = self.customer(admin, client_id, f"kept-portal-{suffix}@example.com")
        ids = []
        for amount in (100, 50, 70):
            state = self.api("POST", "/invoices", {"clientId": client_id, "lines": [{"description": "Filing", "amount": amount}]}, admin, status=201)[0]
            ids.append(next(item["id"] for item in state["invoices"] if item["clientId"] == client_id and item["id"] not in ids))
        def pay(invoice_id, amount):
            state = self.api("POST", f"/invoices/{invoice_id}/payments", {"paymentType": "Partial", "amount": amount, "method": "Cash"}, admin)[0]
            return next(item for item in state["invoices"] if item["id"] == invoice_id)["payments"][0]
        paid = pay(ids[1], 20)

        place = f"billing:{client_id}"
        browse = lambda where=place, cookie=admin, status=200: self.api("GET", f"/drive?place={where}", cookie=cookie, status=status)[0]
        names = lambda listing: [item["name"] for item in listing["items"]]
        entry = lambda number: next(item for item in browse()["items"] if item["billing"]["number"] == number)
        folder = lambda cookie=admin: [item["name"] for item in browse(f"client:{client_id}", cookie)["items"]]
        texts = lambda: [(item["text"].split(" ", 1)[1], item["target"]) for item in self.api("GET", "/bootstrap", cookie=admin)[0]["activities"][:2]]
        pdf = "/invoices/documents/pdf"

        # Nothing is there until someone exports or shares it, and a client reading its own PDF does not count.
        self.assertPdf(self.api("GET", f"/portal/invoices/{ids[0]}/document", cookie=portal)[0], f"{ids[0]}.pdf")
        self.assertEqual((names(browse()), folder()), ([], ["Sent by the client"]))

        # A download, a signed export and a shared link each add their own document, once.
        for _ in range(2):
            self.assertPdf(self.api("GET", f"/invoices/{ids[0]}/document", cookie=admin)[0], f"{ids[0]}.pdf")
        self.api("POST", pdf, {"documents": [{"invoiceId": ids[1]}, {"invoiceId": ids[1], "paymentId": paid["id"]}],
                               "signature": {"image": picture(), "title": "Finance Lead"}}, admin)
        link = self.api("POST", f"/portal/invoices/{ids[2]}/document/link", {}, portal)[0]["link"]
        listing = browse()
        self.assertEqual(sorted(names(listing)), sorted([f"{ids[0]}.pdf", f"{ids[1]}-signed.pdf", f"{paid['receiptNumber']}-signed.pdf", f"{ids[2]}.pdf"]))
        self.assertEqual(listing["path"], [{"place": "clients", "label": "Clients"}, {"place": f"client:{client_id}", "label": name, "plain": True},
                                           {"place": place, "label": "Invoices and receipts"}])
        self.assertFalse(listing["canEdit"] or listing["sharedWith"])
        self.assertEqual(folder(), ["Sent by the client", "Invoices and receipts"])
        # The last one exported or shared comes first, whichever way it got there.
        self.assertEqual(names(listing)[0], f"{ids[2]}.pdf")
        self.api("GET", f"/invoices/{ids[0]}/document", cookie=admin)
        self.assertEqual(names(browse())[:2], [f"{ids[0]}.pdf", f"{ids[2]}.pdf"])
        self.api("POST", f"/invoices/{ids[2]}/document/link", {}, admin)
        self.assertEqual(names(browse())[:2], [f"{ids[2]}.pdf", f"{ids[0]}.pdf"])
        self.assertEqual(entry(ids[2])["billing"]["link"], link)
        self.assertEqual((entry(ids[2])["addedBy"], entry(ids[0])["billing"]["signature"], entry(ids[0])["billing"]["link"]), (f"kept-portal-{suffix}", None, None))
        signed = entry(ids[1])
        self.assertEqual((signed["billing"]["signature"]["title"], signed["billing"]["signature"]["changed"], signed["billing"]["balance"]), ("Finance Lead", False, 30))
        everything = browse("billing")
        self.assertLessEqual(set(names(listing)), set(names(everything)))
        self.assertEqual({item["billing"]["clientName"] for item in everything["items"] if item["billing"]["clientId"] == client_id}, {name})
        clients = lambda cookie: next(item["itemCount"] for item in browse("clients", cookie)["items"] if item["place"] == f"client:{client_id}")
        self.assertEqual((clients(admin), clients(manager)), (2, 1))

        # Only billing staff who work with the client reach them, wherever they ask.
        self.assertEqual(folder(manager), ["Sent by the client"])
        self.assertNotIn(signed["id"], [item["id"] for item in browse("billing", finance)["items"]])
        for cookie, status in ((manager, 404), (agent, 404), (finance, 404), (portal, 404)):
            browse(place, cookie, status)
        for cookie in (manager, agent, portal):
            browse("billing", cookie, 404)
        browse("billing:CL-missing", admin, 404)
        self.assertEqual(self.api("GET", "/drive?place=shared", cookie=portal)[0]["items"], [])
        path = f"/drive/billing/{signed['id']}"
        for cookie, status in ((manager, 403), (agent, 403), (portal, 403), (finance, 404), ("", 401)):
            self.api("GET", f"{path}/download", cookie=cookie, status=status)
            self.api("POST", f"{path}/delete", {}, cookie, status=status)
        self.api("GET", "/drive/billing/BFL-missing/download", cookie=admin, status=404)
        self.api("POST", f"{path}/download", {}, admin, status=404)

        # The saved file and its link print the same signed document, and exporting it unsigned again keeps the signature.
        self.api("POST", pdf, {"documents": [{"invoiceId": ids[1]}]}, admin)
        self.assertPdf(self.api("GET", f"{path}/download", cookie=admin)[0], f"{ids[1]}-signed.pdf")
        token = self.api("POST", f"/invoices/{ids[1]}/document/link", {}, admin)[0]["link"]["token"]
        shown = public(f"invoices/{token}")
        self.assertEqual({key: shown["signature"][key] for key in ("name", "title", "changed")}, {"name": "Mina Aun", "title": "Finance Lead", "changed": False})
        self.assertTrue(shown["signature"]["image"].startswith("data:image/png;base64,"))
        self.assertEqual(public(f"invoices/{token}/pdf").name, f"{ids[1]}-signed.pdf")
        self.assertNotIn("signature", public(f"invoices/{link['token']}"))
        self.assertEqual(public(f"invoices/{link['token']}/pdf").name, f"{ids[2]}.pdf")
        def printed(payment_id=None):
            record = client_delivery.billing_record(client_id, ids[1], payment_id)
            return render_html(*(record[index] for index in (0, 2, 1)), billing_files.signature(record))
        self.assertIn("Signed on", printed())
        self.assertNotIn("Updated after signing", printed())

        # Shared links are listed newest first too.
        self.assertEqual([item["invoiceId"] for item in self.api("GET", f"/settings/receipt-links?clientId={client_id}", cookie=admin)[0]["links"]], [ids[1], ids[2]])

        # A later payment reaches the file, the list and the link, and the signed copies say they changed.
        latest = pay(ids[1], 10)
        # The payment recorded last has position 0, for staff and for the company, whichever invoice it is on.
        self.assertEqual(latest["position"], 0)
        older = pay(ids[0], 5)
        for cookie, path_ in ((admin, "/bootstrap"), (portal, "/portal/invoices")):
            found = {payment["id"]: payment["position"] for invoice in self.api("GET", path_, cookie=cookie)[0]["invoices"] for payment in invoice["payments"]}
            self.assertEqual([found[older["id"]], found[latest["id"]], found[paid["id"]]], [0, 1, 2])
        html = printed()
        for text in ("$20.00", "Mina Aun", "Finance Lead", "Updated after signing. Details as of "):
            self.assertIn(text, html)
        self.assertIn("Updated after signing", printed(paid["id"]))
        self.assertEqual((entry(ids[1])["billing"]["balance"], entry(ids[1])["billing"]["signature"]["changed"]), (20, True))
        shown = public(f"invoices/{token}")
        self.assertEqual((shown["invoice"]["balance"], shown["signature"]["changed"]), (20, True))
        # Signing again, by someone else or the same person, covers the new figures.
        self.api("POST", pdf, {"documents": [{"invoiceId": ids[1]}], "signature": {"image": picture(), "title": "Director"}}, admin)
        again = browse()["items"][0]
        self.assertEqual((again["id"], again["billing"]["signature"]["title"], again["billing"]["signature"]["changed"]), (signed["id"], "Director", False))
        # New client details count as a change too.
        with get_connection() as conn:
            conn.execute("UPDATE clients SET address = 'New street 5' WHERE id = ?", (client_id,))
        self.assertIn("New street 5", printed())
        self.assertTrue(entry(ids[1])["billing"]["signature"]["changed"])

        # Links in the list follow the sharing policy.
        try:
            self.api("PUT", "/settings/receipt-links", {"audience": "off", "days": 30}, admin)
            self.assertIsNone(entry(ids[1])["billing"]["link"])
        finally:
            self.api("PUT", "/settings/receipt-links", {"audience": "everyone", "days": 30}, admin)
        self.assertEqual(entry(ids[1])["billing"]["link"]["token"], token)

        # Stopping a link keeps the file. Taking the file out drops the signature and stops its link; the invoice stays.
        self.api("POST", f"/invoices/{ids[2]}/document/link/stop", {}, admin)
        self.assertIsNone(entry(ids[2])["billing"]["link"])
        self.assertEqual(self.api("POST", f"{path}/delete", {}, admin)[0], {"id": signed["id"], "deleted": True})
        self.assertEqual(texts(), [("removed an invoice PDF from Files", ids[1]), ("stopped sharing an invoice link", ids[1])])
        self.assertFalse([item for item in self.api("GET", "/bootstrap", cookie=manager)[0]["activities"] if "from Files" in item["text"]])
        self.assertNotIn(signed["id"], [item["id"] for item in browse()["items"]])
        public(f"invoices/{token}", 404)
        self.api("GET", f"{path}/download", cookie=admin, status=404)
        self.api("POST", f"{path}/delete", {}, admin, status=404)
        self.assertPdf(self.api("GET", f"/invoices/{ids[1]}/document", cookie=admin)[0], f"{ids[1]}.pdf")
        fresh = entry(ids[1])
        self.assertNotEqual(fresh["id"], signed["id"])
        self.assertIsNone(fresh["billing"]["signature"])
        with get_connection() as conn:
            kept = conn.execute("SELECT deleted_at, signed_title FROM billing_files WHERE id = ?", (signed["id"],)).fetchone()
            self.assertTrue(kept["deleted_at"] and kept["signed_title"] == "Director")

        # Links made before Files listed them are added once; a deleted client's documents leave Files.
        self.api("POST", f"/invoices/{ids[2]}/document/link", {}, admin)
        with get_connection() as conn:
            conn.execute("DELETE FROM billing_files WHERE invoice_id = ?", (ids[2],))
            for _ in range(2):
                billing_files.add_shared(conn)
        self.assertEqual(entry(ids[2])["addedBy"], "Mina Aun")
        self.api("POST", f"/clients/{client_id}/delete", {}, admin)
        browse(place, admin, 404)
        self.assertNotIn(client_id, {item["billing"]["clientId"] for item in browse("billing")["items"]})
        self.api("GET", f"/drive/billing/{fresh['id']}/download", cookie=admin, status=404)

    def test_exported_tables_print_as_pdf_for_roles_that_export(self):
        from datetime import datetime
        from crm import export_documents
        from crm.repository import TZ
        _, admin = self.login()
        _, finance = self.login("finance@email.com", "finance")
        _, manager = self.login("manager@email.com", "manager")
        _, agent = self.login("agent@email.com", "agent")
        _, portal = self.customer(admin, "SAMPLE-CL-1", f"export-{uuid4().hex[:8]}@example.com")
        today = datetime.now(TZ).date().isoformat()

        def table(rows=2, columns=3, kind="clients", **extra):
            return {"kind": kind, "language": "en", "title": "Clients", "subtitle": "Exported today · 2 rows", **extra,
                    "sections": [{"title": "Clients",
                                  "columns": [{"header": f"Column {index}"} for index in range(columns)],
                                  "rows": [[f"Row {row} cell {index}" for index in range(columns)] for row in range(rows)]}]}

        # Only roles that export reports print a table, and only with POST.
        self.api("POST", "/exports/pdf", table(), status=401)
        self.api("POST", "/exports/pdf", table(), agent, status=403)
        self.api("POST", "/exports/pdf", table(), portal, status=403)
        self.api("GET", "/exports/pdf", cookie=admin, status=404)
        for cookie, kind, name in ((admin, "clients", "clients"), (manager, "engagements", "services"),
                                   (finance, "billing", "billing"), (finance, "reservations", "consultations")):
            self.assertPdf(self.api("POST", "/exports/pdf", table(kind=kind), cookie)[0], f"helot-{name}-{today}.pdf")

        # A request that is not a table is refused before anything prints.
        unreadable = {"error": "This export could not be read. Try again."}
        sections = table()["sections"]
        broken = [
            table(kind="users"), table(title=""), table(title=["Clients"]), {**table(), "sections": "Clients"},
            {**table(), "sections": sections * 3}, {**table(), "sections": []}, table(rows=0), table(columns=21),
            {**table(), "sections": [{**sections[0], "columns": [{"header": ""}, {"header": "B"}, {"header": "C"}]}]},
            {**table(), "sections": [{**sections[0], "columns": ["A", "B", "C"]}]},
            {**table(), "sections": [{**sections[0], "rows": [["only two", "cells"]]}]},
            {**table(), "sections": [{**sections[0], "rows": [["a", {"html": "<b>"}, "c"]]}]},
            {**table(), "sections": [{**sections[0], "rows": [["a", True, "c"]]}]},
        ]
        for payload in broken:
            self.assertEqual(self.api("POST", "/exports/pdf", payload, admin, status=400)[0], unreadable)
        # Too many rows is refused with what to do instead, across both billing sections together.
        too_many = {"error": "A PDF can hold up to 1,000 rows. Choose fewer rows, or export to Excel."}
        self.assertEqual(self.api("POST", "/exports/pdf", table(rows=1001), admin, status=400)[0], too_many)
        both = table(rows=600, kind="billing")
        both["sections"].append({**both["sections"][0], "title": "Payments"})
        self.assertEqual(self.api("POST", "/exports/pdf", both, finance, status=400)[0], too_many)

        # Every value prints as text; long cells are cut, and unknown languages print as English.
        hostile = table(language="fr", title="<script>alert(1)</script>")
        hostile["sections"][0]["columns"][0]["header"] = "<img src=x onerror=alert(1)>"
        hostile["sections"][0]["rows"][0][1] = "Lantern & Sons <b>bold</b>"
        hostile["sections"][0]["rows"][1][2] = "x" * 5000
        html = export_documents.render_html(export_documents.checked(hostile))
        self.assertIn("&lt;script&gt;alert(1)&lt;/script&gt;", html)
        self.assertIn("&lt;img src=x onerror=alert(1)&gt;", html)
        self.assertIn("Lantern &amp; Sons &lt;b&gt;bold&lt;/b&gt;", html)
        self.assertNotIn("<script>", html)
        self.assertNotIn("<b>bold", html)
        self.assertIn("x" * 999 + "…", html)
        self.assertNotIn("x" * 1000, html)
        self.assertIn('<html lang="en">', html)
        self.assertIn('<html lang="km">', export_documents.render_html(export_documents.checked(table(language="km"))))

        # A narrow table prints portrait in large text; a wide one landscape, sized to fit.
        narrow = export_documents.checked(table())
        self.assertEqual(export_documents.layout(narrow["sections"]), {"landscape": False, "size": 9, "padding": 1.4})
        wide = export_documents.checked(table(rows=5, columns=16))
        for row in wide["sections"][0]["rows"]:
            row[3] = "No. 12, Street 310, Boeung Keng Kang 1, Phnom Penh, Cambodia"
        wide["sections"][0]["columns"][5]["type"] = "date"
        wide["sections"][0]["columns"][6]["type"] = "money"
        shape = export_documents.layout(wide["sections"])
        self.assertTrue(shape["landscape"])
        self.assertLess(shape["size"], 9)
        shares = [column["share"] for column in wide["sections"][0]["columns"]]
        self.assertAlmostEqual(sum(shares), 100, places=1)
        # The address gets the most room, and dates and amounts are right-aligned where they are numbers.
        self.assertEqual(max(shares), shares[3])
        html = export_documents.render_html(wide)
        self.assertIn("size: A4 landscape", html)
        self.assertEqual(html.count('<td class="right">'), 5)
        # Two billing sections each get a heading; one section is titled by the document alone.
        billing = table(kind="billing", title="Invoices and payments")
        billing["sections"].append({**billing["sections"][0], "title": "Payments"})
        self.assertIn("<h2>Payments</h2>", export_documents.render_html(export_documents.checked(billing)))
        self.assertNotIn("<h2>", export_documents.render_html(export_documents.checked(table())))
        self.assertPdf(self.api("POST", "/exports/pdf", billing, finance)[0], f"helot-billing-{today}.pdf")

        # Khmer has no spaces between words: lines wrap between syllables, never under a letter.
        self.assertEqual(export_documents._breakable("ក្រុមហ៊ុន អង្គរ"), "ក្រុម\u200bហ៊ុន អង្គរ")
        self.assertEqual(export_documents._breakable("ពន្ធលើប្រាក់ចំណូល"), "ពន្ធ\u200bលើ\u200bប្រាក់ចំ\u200bណូល")
        self.assertEqual(export_documents._breakable("Lantern Supply"), "Lantern Supply")
        self.assertEqual(export_documents._pieces("លេខសម្គាល់អតិថិជន SAMPLE-CL-1"), ["លេខសម្គាល់អតិ", "ថិជន", "SAMPLE-CL-1"])
        self.assertEqual(export_documents._pieces("吴哥贸易有限公司"), ["吴哥", "贸易", "有限", "公司"])
        khmer = table(language="km", columns=12)
        khmer["sections"][0]["columns"][0]["header"] = "លេខសម្គាល់អតិថិជន"
        html = export_documents.render_html(export_documents.checked(khmer))
        self.assertIn("<th>លេខស\u200bម្គាល់អ\u200bតិ\u200bថិជន</th>", html)
        # A long email address keeps its whole width when the page has room for every word.
        emails = table(rows=3, columns=12)
        for number, row in enumerate(emails["sections"][0]["rows"]):
            row[4] = f"accounts.department{number}@lantern-supply-sample.example"
        emails = export_documents.checked(emails)
        widths = export_documents._measure(emails["sections"][0])
        self.assertGreater(widths[4][2], export_documents.LONGEST_WORD)
        shape = export_documents.layout(emails["sections"])
        room = export_documents._room(shape["landscape"], shape["size"], 12)
        _, chosen, whole = export_documents._balance(widths, room)
        self.assertTrue(whole)
        self.assertGreaterEqual(chosen[4], widths[4][2])

    def test_one_payment_across_a_companys_open_invoices_pays_oldest_first(self):
        from datetime import date, timedelta
        _, admin = self.login()
        _, finance = self.login("finance@email.com", "finance")
        activity = lambda: self.api("GET", "/bootstrap", cookie=admin)[0]["activities"][0]
        due = lambda days: (date.today() + timedelta(days=days)).isoformat()

        def bill(amount, days):
            data = self.api("POST", "/invoices", {"clientId": "SAMPLE-CL-1", "dueDate": due(days),
                                                  "lines": [{"description": f"Filing {amount}", "amount": amount}]}, finance, status=201)[0]
            return data["invoices"][0]["id"]

        later, sooner = bill(100, 20), bill(50, 5)
        path = "/clients/SAMPLE-CL-1/payments"
        pay = {"invoiceIds": [later, sooner], "paymentType": "Partial", "amount": 70, "method": "Cash"}
        for bad in ({**pay, "invoiceIds": [later]}, {**pay, "invoiceIds": [later, later]}, {**pay, "invoiceIds": "x"},
                    {**pay, "paymentType": "Advance"}, {**pay, "amount": 150}, {**pay, "amount": 151}, {**pay, "amount": 0},
                    {**pay, "date": "2999-01-01"}):
            self.api("POST", path, bad, finance, status=400)
        self.api("POST", path, {**pay, "invoiceIds": [later, "INV-NOPE"]}, finance, status=404)
        self.api("POST", "/clients/SAMPLE-CL-4/payments", pay, finance, status=404)  # outside Finance's clients
        for email, password in (("agent@email.com", "agent"), ("manager@email.com", "manager")):
            self.api("POST", path, pay, self.login(email, password)[1], status=403)
        self.api("GET", path, cookie=finance, status=404)

        # $70 settles the invoice due sooner ($50) and leaves $80 on the later one.
        data = self.api("POST", path, pay, finance)[0]
        invoices = {inv["id"]: inv for inv in data["invoices"]}
        self.assertEqual((invoices[sooner]["status"], invoices[sooner]["balance"]), ("Paid", 0))
        self.assertEqual((invoices[later]["status"], invoices[later]["balance"], invoices[later]["paidAmount"]), ("Partial", 80, 20))
        first, second = invoices[sooner]["payments"][0], invoices[later]["payments"][0]
        self.assertEqual((first["amount"], first["paymentType"], second["amount"], second["paymentType"]), (50, "Full", 20, "Partial"))
        self.assertTrue(first["batchId"].startswith("BATCH-"))
        self.assertEqual((first["batchId"], first["reference"], first["method"]), (second["batchId"], second["reference"], "Cash"))
        entry = activity()
        self.assertEqual((entry["text"], entry["actor"], entry["clientId"]), ("Monika recorded a $70.00 partial payment across 2 invoices", "Monika Khem", "SAMPLE-CL-1"))
        # The issued invoices keep their lines and totals.
        self.assertEqual((invoices[later]["total"], [line["amount"] for line in invoices[later]["lines"]]), (100, [100]))

        # A settled invoice cannot be paid again; a full payment settles the rest.
        self.api("POST", path, {**pay, "paymentType": "Full"}, finance, status=400)
        third = bill(30, 10)
        data = self.api("POST", path, {"invoiceIds": [third, later], "paymentType": "Full"}, finance)[0]
        invoices = {inv["id"]: inv for inv in data["invoices"]}
        self.assertEqual([invoices[key]["balance"] for key in (later, third)], [0, 0])
        self.assertEqual([invoices[key]["payments"][0]["amount"] for key in (third, later)], [30, 80])
        self.assertTrue(activity()["text"].endswith("recorded a $110.00 full payment across 2 invoices"))
        # A payment on one invoice has no batch.
        fourth = bill(10, 3)
        data = self.api("POST", f"/invoices/{fourth}/payments", {"paymentType": "Full"}, finance)[0]
        self.assertEqual(next(inv for inv in data["invoices"] if inv["id"] == fourth)["payments"][0]["batchId"], "")

    def test_files_keep_my_files_private_and_share_with_people_roles_and_clients(self):
        from urllib.parse import urlencode
        _, admin = self.login()
        _, manager = self.login("manager@email.com", "manager")
        _, agent = self.login("agent@email.com", "agent")
        _, finance = self.login("finance@email.com", "finance")
        browse = lambda cookie, status=200, **query: self.api("GET", "/drive?" + urlencode(query), cookie=cookie, status=status)[0]
        folder_in = lambda cookie, name, status=201, **where: self.api("POST", "/drive/folders", {"name": name, **where}, cookie, status=status)[0]
        def add_file(cookie, content, name, status=201, **where):
            uploaded = self.upload(content, name, cookie)
            return self.api("POST", "/drive/files", {"uploadId": uploaded["uploadId"], **where}, cookie, status=status)[0]
        share = lambda cookie, item, shares, status=200: self.api("PUT", f"/drive/items/{item}/shares", {"shares": shares}, cookie, status=status)[0]
        download = lambda cookie, item, status=200: self.api("GET", f"/drive/items/{item}/download", cookie=cookie, status=status)[0]
        shared_names = lambda cookie: [item["name"] for item in browse(cookie, place="shared")["items"]]

        # Places: My files, Shared with me, All staff and the role's team folder; Administrators see every role folder.
        self.assertEqual([place["id"] for place in browse(agent, place="mine")["places"]], ["mine", "shared", "links", "clients", "team", "role:Agent"])
        self.assertEqual([place["id"] for place in browse(admin, place="mine")["places"]][:10],
                         ["mine", "shared", "links", "clients", "billing", "team", "role:Administrator", "role:Manager", "role:Agent", "role:Finance Employee"])

        # My files are private: only the owner sees them, Administrators included.
        templates = folder_in(agent, "Client templates", place="mine")["id"]
        notes = add_file(agent, b"agent notes", "notes.txt", parentId=templates)["id"]
        folder_in(agent, "Drafts", parentId=templates)
        listing = browse(agent, folder=templates)
        self.assertEqual([(item["kind"], item["name"]) for item in listing["items"]], [("folder", "Drafts"), ("file", "notes.txt")])
        self.assertEqual(listing["path"], [{"place": "mine", "label": "My files"}, {"id": templates, "name": "Client templates"}])
        self.assertTrue(listing["canEdit"] and listing["canShare"])
        self.assertEqual(browse(agent, place="mine")["items"][0]["itemCount"], 2)
        self.assertEqual(listing["items"][1]["addedBy"], "Veasna Pen")
        # Folders come first, and in each group the newest: a name later in the alphabet does not hold one back.
        order = folder_in(agent, "Order", place="mine")["id"]
        for added in ("a.txt", "z.txt", "m.txt"):
            add_file(agent, b"order", added, parentId=order)
        for added in ("Alpha", "Zulu"):
            folder_in(agent, added, parentId=order)
        ordered = browse(agent, folder=order)["items"]
        self.assertEqual([item["name"] for item in ordered], ["Zulu", "Alpha", "m.txt", "z.txt", "a.txt"])
        self.api("PATCH", f"/drive/items/{ordered[-1]['id']}", {"name": "changed.txt"}, agent)
        self.assertEqual([item["name"] for item in browse(agent, folder=order)["items"]][2:], ["changed.txt", "m.txt", "z.txt"])
        self.api("POST", f"/drive/items/{order}/delete", {}, agent)
        for cookie in (manager, admin, finance):
            browse(cookie, folder=templates, status=404)
            download(cookie, notes, status=404)
            self.api("PATCH", f"/drive/items/{notes}", {"name": "x.txt"}, cookie, status=404)
            folder_in(cookie, "Intrusion", status=404, parentId=templates)
        browse(admin, place="user:SAMPLE-AGENT", status=404)
        browse(agent, place="nowhere", status=404)
        for name in ("", "a/b", "..", "back\\slash", "x" * 256, None):
            folder_in(agent, name, status=400, place="mine")
        # An upload is attached once, and only by the account that sent it.
        uploaded = self.upload(b"finance only", "finance.txt", finance)
        self.api("POST", "/drive/files", {"uploadId": uploaded["uploadId"], "place": "mine"}, agent, status=400)
        self.api("POST", "/drive/files", {"uploadId": uploaded["uploadId"], "place": "mine"}, finance, status=201)
        self.api("POST", "/drive/files", {"uploadId": uploaded["uploadId"], "place": "mine"}, finance, status=400)

        # Share with one person to view and a whole role to edit.
        bad_shares = (
            [{"type": "role", "id": "User", "access": "view"}],
            [{"type": "client", "id": "SAMPLE-CL-1", "access": "edit"}],
            [{"type": "client", "id": "SAMPLE-CL-3", "access": "view"}],  # not one of the agent's clients
            [{"type": "user", "id": "SAMPLE-AGENT", "access": "view"}],
            [{"type": "user", "id": "SAMPLE-CLIENT", "access": "view"}],
            [{"type": "user", "id": "USR-missing", "access": "view"}],
            [{"type": "staff", "access": "admin"}],
            [{"type": "user", "id": "SAMPLE-MANAGER", "access": "view"}] * 2,
            "everyone",
        )
        for shares in bad_shares:
            share(agent, templates, shares, status=400)
        saved = share(agent, templates, [{"type": "user", "id": "SAMPLE-MANAGER", "access": "view"},
                                         {"type": "role", "id": "Finance Employee", "access": "edit"}])
        self.assertEqual(sorted((item["label"], item["access"]) for item in saved["shares"]), [("Chenda Vong", "view"), ("Finance", "edit")])
        shared = browse(manager, place="shared")["items"]
        self.assertEqual([(item["name"], item["sharedBy"], item["canEdit"]) for item in shared], [("Client templates", "Veasna Pen", False)])
        viewing = browse(manager, folder=templates)
        self.assertEqual(viewing["path"][0], {"place": "shared", "label": "Shared with me"})
        self.assertFalse(viewing["canEdit"] or viewing["canShare"])
        self.assertEqual(base64.b64decode(download(manager, notes)["fileData"]), b"agent notes")
        folder_in(manager, "Not allowed", status=403, parentId=templates)
        self.api("PATCH", f"/drive/items/{notes}", {"name": "renamed.txt"}, manager, status=403)
        self.api("GET", f"/drive/items/{templates}/shares", cookie=manager, status=403)
        # Editors add files and manage only what they added.
        mine = add_file(finance, b"finance figures", "figures.csv", parentId=templates)["id"]
        self.api("PATCH", f"/drive/items/{mine}", {"name": "figures-2026.csv"}, finance)
        self.api("PATCH", f"/drive/items/{notes}", {"name": "mine-now.txt"}, finance, status=403)
        self.api("POST", f"/drive/items/{notes}/delete", {}, finance, status=403)
        self.api("PUT", f"/drive/items/{templates}/shares", {"shares": []}, finance, status=403)
        self.assertIn("figures-2026.csv", [item["name"] for item in browse(agent, folder=templates)["items"]])
        self.api("POST", f"/drive/items/{mine}/delete", {}, finance)
        self.assertNotIn("figures-2026.csv", [item["name"] for item in browse(agent, folder=templates)["items"]])

        # Team folders: members add files; people manage what they added; Administrators manage everything.
        playbook = add_file(agent, b"agent playbook", "playbook.pdf", place="role:Agent")["id"]
        browse(manager, place="role:Agent", status=404)
        browse(finance, place="role:Agent", status=404)
        self.assertTrue(browse(admin, place="role:Agent")["items"][0]["canManage"])
        common = folder_in(finance, "Month end", place="team")["id"]
        team_view = browse(agent, place="team")["items"]
        self.assertEqual([(item["name"], item["canEdit"], item["canManage"], item["canShare"]) for item in team_view],
                         [("Month end", True, False, False)])
        folder_in(agent, "Agent notes", parentId=common)
        self.api("GET", f"/drive/items/{common}/shares", cookie=finance)
        self.api("GET", f"/drive/items/{common}/shares", cookie=agent, status=403)
        self.api("POST", f"/drive/items/{common}/delete", {}, agent, status=403)
        self.api("POST", f"/drive/items/{playbook}/delete", {}, admin)
        self.assertFalse(browse(agent, place="role:Agent")["items"])

        # Client companies only view, from the portal; staff details never reach them.
        _, portal = self.customer(admin, "SAMPLE-CL-1", "files-client@example.com")
        _, other = self.customer(admin, "SAMPLE-CL-4", "files-other@example.com")
        guide = add_file(agent, b"client guide", "Guide for clients.pdf", place="mine")["id"]
        share(agent, guide, [{"type": "client", "id": "SAMPLE-CL-1", "access": "view"}])
        entry = self.api("GET", "/bootstrap", cookie=admin)[0]["activities"][0]
        self.assertEqual((entry["text"], entry["target"], entry["clientId"]),
                         ("Veasna shared a file with", "Lantern Supply (Sample) · Guide for clients.pdf", "SAMPLE-CL-1"))
        client_view = browse(portal, place="shared")
        self.assertEqual([place["id"] for place in client_view["places"]], ["shared"])
        self.assertEqual(client_view["path"], [{"place": "shared", "label": "Shared with you"}])
        self.assertEqual([item["name"] for item in client_view["items"]], ["Guide for clients.pdf"])
        self.assertNotIn("sharedWith", client_view["items"][0])
        self.assertFalse(client_view["items"][0]["canEdit"])
        self.assertEqual(base64.b64decode(download(portal, guide)["fileData"]), b"client guide")
        self.assertFalse(browse(other, place="shared")["items"])
        download(other, guide, status=404)
        browse(portal, place="mine", status=404)
        folder_in(portal, "Client folder", status=403, place="mine")
        self.api("GET", "/drive/share-targets", cookie=portal, status=403)
        targets = self.api("GET", "/drive/share-targets", cookie=agent)[0]
        self.assertLessEqual({"SAMPLE-CL-1", "SAMPLE-CL-2", "SAMPLE-CL-5"}, {item["id"] for item in targets["clients"]})
        self.assertNotIn("SAMPLE-CL-3", {item["id"] for item in targets["clients"]})
        self.assertNotIn("SAMPLE-AGENT", {item["id"] for item in targets["people"]})
        self.assertNotIn("SAMPLE-CLIENT", {item["id"] for item in targets["people"]})
        # Sharing a folder shares what is inside it, and stopping is recorded, not deleted.
        share(agent, templates, [{"type": "client", "id": "SAMPLE-CL-1", "access": "view"}])
        self.assertEqual(shared_names(portal), ["Client templates", "Guide for clients.pdf"])
        self.assertEqual([item["name"] for item in browse(portal, folder=templates)["items"]], ["Drafts", "notes.txt"])
        self.assertEqual(shared_names(manager), [])
        share(agent, templates, [])
        self.assertEqual(shared_names(portal), ["Guide for clients.pdf"])
        browse(portal, folder=templates, status=404)
        self.assertEqual(self.api("GET", "/bootstrap", cookie=admin)[0]["activities"][0]["text"], "Veasna stopped sharing a folder with")
        with database.get_connection() as conn:
            kept = conn.execute("SELECT COUNT(*) AS total FROM drive_shares WHERE item_id = ? AND removed_at IS NOT NULL", (templates,)).fetchone()
        self.assertEqual(kept["total"], 3)

        # Deleting marks the folder; everything inside goes with it for everyone.
        share(agent, templates, [{"type": "user", "id": "SAMPLE-MANAGER", "access": "view"}])
        self.api("POST", f"/drive/items/{templates}/delete", {}, agent)
        self.assertEqual(shared_names(manager), [])
        for cookie in (agent, manager):
            download(cookie, notes, status=404)
            browse(cookie, folder=templates, status=404)
        with database.get_connection() as conn:
            row = conn.execute("SELECT deleted_at, deleted_by FROM drive_items WHERE id = ?", (templates,)).fetchone()
        self.assertEqual(row["deleted_by"], "SAMPLE-AGENT")
        self.assertTrue(row["deleted_at"])

        # Folders nest up to 20 levels.
        parent = folder_in(agent, "Level 1", place="mine")["id"]
        for level in range(2, 21):
            parent = folder_in(agent, f"Level {level}", parentId=parent)["id"]
        folder_in(agent, "Level 21", status=400, parentId=parent)

        # A deleted account's files stay reachable for Administrators only.
        invite = self.api("POST", "/users", {"name": "Files Leaver", "email": "files-leaver@example.com", "role": "Agent",
                                             "assignedClients": "SAMPLE-CL-1"}, admin, status=201)[0]
        leaver_data, leaver = self.api("POST", "/auth/accept", {"token": invite["token"], "password": "files-leaver-password"})
        leaver_id = leaver_data["user"]["id"]
        handover = folder_in(leaver, "Handover", place="mine")["id"]
        add_file(leaver, b"handover notes", "handover.txt", parentId=handover)
        browse(admin, place=f"user:{leaver_id}", status=404)
        self.api("POST", f"/users/{leaver_id}/delete", {}, admin)
        former = [place for place in browse(admin, place="mine")["places"] if place.get("formerMember")]
        self.assertEqual(former, [{"id": f"user:{leaver_id}", "label": "Files Leaver", "formerMember": True}])
        kept_files = browse(admin, place=f"user:{leaver_id}")
        self.assertEqual(([item["name"] for item in kept_files["items"]], kept_files["path"][0]["label"]), (["Handover"], "Files Leaver"))
        self.assertTrue(browse(admin, folder=handover)["canShare"])
        browse(manager, place=f"user:{leaver_id}", status=404)
        browse(manager, folder=handover, status=404)

    @contextmanager
    def two_step_required(self):
        """Two-step sign-in as it runs for real. Yields a clock to move: `clock.time.return_value += 30`."""
        with patch("crm.two_step.required", TWO_STEP_REQUIRED), patch("crm.two_step.time") as clock:
            clock.time.return_value = time.time()
            yield clock

    @staticmethod
    def app_code(key, moment):
        """What an authenticator app with this key shows (RFC 6238), worked out here and not by the CRM."""
        digest = hmac.new(base64.b32decode(key), struct.pack(">Q", int(moment) // 30), hashlib.sha1).digest()
        start = digest[-1] & 0x0F
        return str((struct.unpack(">I", digest[start:start + 4])[0] & 0x7FFFFFFF) % 10**6).zfill(6)

    def wrong_code(self, key, moment):
        near = {self.app_code(key, moment + 30 * offset) for offset in range(-3, 4)}
        return next(code for code in (str(digit) * 6 for digit in range(10)) if code not in near)

    def second_step(self, step, code, status=200):
        return self.api("POST", "/auth/two-step", {"challenge": step["challenge"], "code": code}, status=status)

    def staff_invitation(self, admin, role="Agent"):
        suffix = uuid4().hex[:8]
        email = f"two-step-{suffix}@example.com"
        invite = self.api("POST", "/users", {"role": role, "name": f"Two Step {suffix}", "email": email, "department": "Tax"}, admin, status=201)[0]
        return email, {"token": invite["token"], "password": "two-step-password"}

    def test_authenticator_codes_follow_the_standard(self):
        secret = b"12345678901234567890"  # The SHA-1 examples in RFC 6238, appendix B.
        for moment, code in ((59, "287082"), (1111111109, "081804"), (1111111111, "050471"), (1234567890, "005924"), (20000000000, "353130")):
            self.assertEqual(two_step._code(secret, moment // 30), code)
            self.assertEqual(self.app_code(base64.b32encode(secret).decode(), moment), code)
        khmer, wide = "".join(chr(0x17E0 + digit) for digit in range(1, 7)), "".join(chr(0xFF10 + digit) for digit in range(1, 7))
        for typed, read in (("123 456", "123456"), (" 12-34-56 ", "123456"), (khmer, "123456"), (wide, "123456"), ("abcde-fghjk", "ABCDEFGHJK"),
                            ("\u4e00" * 6, ""), (None, ""), (123456, ""), ("1" * 41, "")):
            self.assertEqual(two_step._typed(typed), read)

    def test_staff_sign_in_takes_a_code_from_their_authenticator_app(self):
        _, admin = self.login()
        email, invitation = self.staff_invitation(admin)
        sign_in = lambda password="two-step-password": self.api("POST", "/auth/login", {"email": email, "password": password}, status=401)
        with self.two_step_required() as clock:
            now = lambda: clock.time.return_value
            # The invitation saves their password, and then nothing opens before they set up an app.
            refused, cookie = self.api("POST", "/auth/accept", invitation, status=401)
            step = refused["twoStep"]
            self.assertEqual((cookie, step["step"], step["account"]), ("", "setup", email))
            self.assertRegex(step["key"], r"^[A-Z2-7]{32}$")
            self.assertEqual(step["uri"], f"otpauth://totp/Shalom%20CRM:{email.replace('@', '%40')}?secret={step['key']}&issuer=Shalom%20CRM")
            self.assertRegex(step["qr"]["path"], r"^(M\d+ \d+h\d+v1h-\d+z)+$")
            with database.get_connection() as conn:
                user_id = conn.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone()["id"]
                self.assertIsNone(conn.execute("SELECT 1 FROM sessions WHERE user_id = ?", (user_id,)).fetchone())
            listed = lambda: next(item for item in self.api("GET", "/users", cookie=admin)[0]["users"] if item["id"] == user_id)
            self.assertEqual((listed()["twoStep"], listed()["lastLogin"]), (False, ""))

            # Another sign-in offers another app. The first one confirmed is the one, and the other is gone.
            other = sign_in()[0]["twoStep"]
            self.assertNotEqual(other["key"], step["key"])
            self.assertIn("not right", self.second_step(step, self.wrong_code(step["key"], now()), 400)[0]["error"])
            self.second_step(step, self.app_code(other["key"], now()), 400)
            self.second_step({"challenge": "unknown"}, "123456", 401)
            self.second_step({"challenge": None}, "123456", 401)
            state, cookie = self.second_step(step, self.app_code(step["key"], now()))
            self.assertEqual((state["user"]["email"], state["user"]["twoStep"], len(state["recoveryCodes"])), (email, True, 10))
            self.assertEqual((listed()["twoStep"], bool(listed()["lastLogin"])), (True, True))
            self.second_step(step, self.app_code(step["key"], now()), 401)
            self.second_step(other, self.app_code(other["key"], now()), 401)

            # From then on: the password, then the newest code, which works once.
            answer, nothing = sign_in()
            waiting = answer["twoStep"]
            self.assertEqual((set(waiting), waiting["step"], nothing), ({"step", "challenge"}, "code", ""))
            self.assertIn("already used", self.second_step(waiting, self.app_code(step["key"], now()), 400)[0]["error"])
            for off in (-90, -60, 60, 90):
                self.assertIn("not right", self.second_step(waiting, self.app_code(step["key"], now() + off), 400)[0]["error"])
            clock.time.return_value += 60
            again, second = self.second_step(waiting, self.app_code(step["key"], now() - 30))  # A phone half a minute behind.
            self.assertIsNone(again["recoveryCodes"])
            self.api("GET", "/bootstrap", cookie=cookie)  # Signing in elsewhere leaves this session alone.
            self.second_step(waiting, self.app_code(step["key"], now()), 401)

            # The code has to follow within ten minutes. A new password or a closed account ends a sign-in under way.
            late = sign_in()[0]["twoStep"]
            clock.time.return_value += 601
            self.assertIn("Sign in again", self.second_step(late, self.app_code(step["key"], now()), 401)[0]["error"])
            early = sign_in()[0]["twoStep"]
            self.api("PATCH", "/me/settings", {"currentPassword": "two-step-password", "newPassword": "two-step-password-2"}, second)
            self.second_step(early, self.app_code(step["key"], now()), 401)
            waiting = sign_in("two-step-password-2")[0]["twoStep"]
            self.api("PATCH", f"/users/{user_id}", {"status": "Inactive"}, admin)
            self.second_step(waiting, self.app_code(step["key"], now()), 401)

            # Without the key kept outside the database no code can be checked, and nobody gets past that.
            self.api("PATCH", f"/users/{user_id}", {"status": "Active"}, admin)
            waiting = sign_in("two-step-password-2")[0]["twoStep"]
            with patch.dict(os.environ, {"HELOT_TWO_STEP_KEY_FILE": str(Path(self.secret_dir) / "missing")}), self.assertLogs("crm.two_step", "ERROR"):
                for code in (self.app_code(step["key"], now()), state["recoveryCodes"][0]):
                    self.assertIn("could not be checked", self.second_step(waiting, code, 400)[0]["error"])
            self.second_step(waiting, self.app_code(step["key"], now()))

    def test_wrong_codes_have_to_wait_and_recovery_codes_work_once(self):
        _, admin = self.login()
        email, invitation = self.staff_invitation(admin)
        with self.two_step_required() as clock:
            now = lambda: clock.time.return_value
            app = self.api("POST", "/auth/accept", invitation, status=401)[0]["twoStep"]
            codes = self.second_step(app, self.app_code(app["key"], now()))[0]["recoveryCodes"]
            self.assertEqual(len(set(codes)), 10)
            for code in codes:
                self.assertRegex(code, r"^[2-9A-HJKMNP-Z]{5}-[2-9A-HJKMNP-Z]{5}$")

            def attempt(code, status=200):
                step = self.api("POST", "/auth/login", {"email": email, "password": "two-step-password"}, status=401)[0]["twoStep"]
                return self.second_step(step, code, status)
            clock.time.return_value += 30
            for _ in range(4):
                attempt(self.wrong_code(app["key"], now()), 400)
            attempt("12345", 400)  # Not a code at all, so not a guess.
            blocked = attempt(self.wrong_code(app["key"], now()), 429)[0]
            self.assertEqual((blocked["minutes"], "recovery code" in blocked["error"]), (1, True))
            # The wait holds for the right code and for every sign-in, and doubles up to an hour.
            attempt(self.app_code(app["key"], now()), 429)
            for minutes in (2, 4, 8, 16, 32, 60, 60):
                clock.time.return_value += blocked["minutes"] * 60
                blocked = attempt(self.wrong_code(app["key"], now()), 429)[0]
                self.assertEqual(blocked["minutes"], minutes)
            attempt("AAAAA-AAAAA", 400)
            _, cookie = attempt(f" {codes[3].lower()} ")  # A recovery code works meanwhile, once, and ends the wait.
            attempt(codes[3], 400)
            _, second = attempt(self.app_code(app["key"], now()))
            status = self.api("GET", "/me/two-step", cookie=cookie)[0]
            self.assertEqual((status["required"], status["enabled"], status["recoveryCodesLeft"], bool(status["since"])), (True, True, 9, True))

            # New recovery codes take a code from the app, and the old ones stop working.
            path = "/me/two-step/recovery-codes"
            self.api("POST", path, {}, cookie, status=400)
            clock.time.return_value += 30
            renewed = self.api("POST", path, {"code": self.app_code(app["key"], now())}, cookie)[0]
            self.assertEqual((renewed["recoveryCodesLeft"], len(renewed["recoveryCodes"]), set(renewed["recoveryCodes"]) & set(codes)), (10, 10, set()))
            attempt(codes[0], 400)
            attempt(renewed["recoveryCodes"][0])
            self.api("GET", "/bootstrap", cookie=second)

    def test_clients_choose_two_step_sign_in_in_settings(self):
        _, admin = self.login()
        email = f"two-step-client-{uuid4().hex[:8]}@example.com"
        sign_in = lambda status=200: self.api("POST", "/auth/login", {"email": email, "password": "portal-test-password"}, status=status)
        path = "/me/two-step"
        with self.two_step_required() as clock:
            now = lambda: clock.time.return_value
            _, phone = self.customer(admin, "SAMPLE-CL-2", email)  # An invited client goes straight in.
            _, laptop = sign_in()
            alert = lambda cookie: not self.api("GET", "/bootstrap", cookie=cookie)[0]["user"]["twoStep"]  # The page asks to set it up.
            self.assertEqual(self.api("GET", path, cookie=laptop)[0], {"required": False, "enabled": False, "since": "", "recoveryCodesLeft": 0})
            self.assertTrue(alert(laptop))
            self.api("GET", path, status=401)
            for wrong in ({}, {"currentPassword": "wrong"}, {"code": "123456"}):
                self.assertIn("current password", self.api("POST", f"{path}/setup", wrong, laptop, status=400)[0]["error"])
            app = self.api("POST", f"{path}/setup", {"currentPassword": "portal-test-password"}, laptop)[0]
            self.assertEqual(app["account"], email)
            sign_in()  # Not on until a code proves the app works.
            self.assertTrue(alert(laptop))
            confirm = lambda step, code, cookie=laptop, status=200: self.api("POST", f"{path}/confirm", {"challenge": step["challenge"], "code": code}, cookie, status)[0]
            confirm(app, self.wrong_code(app["key"], now()), status=400)
            _, stranger = self.login("client@email.com", "client")
            self.assertIn("expired", confirm(app, self.app_code(app["key"], now()), stranger, 400)["error"])
            self.second_step(app, self.app_code(app["key"], now()), 401)  # Not a way to sign in.
            on = confirm(app, self.app_code(app["key"], now()))
            self.assertEqual((on["enabled"], on["recoveryCodesLeft"], len(on["recoveryCodes"])), (True, 10, 10))
            self.assertNotIn("recoveryCodes", self.api("GET", path, cookie=laptop)[0])
            self.assertFalse(alert(laptop))
            self.api("GET", "/bootstrap", cookie=phone, status=401)  # Signed in before, without a code.

            # Another app takes a code from this one: an open session and the password are not enough.
            self.api("POST", f"{path}/setup", {"currentPassword": "portal-test-password"}, laptop, status=400)
            clock.time.return_value += 30
            newer = self.api("POST", f"{path}/setup", {"code": self.app_code(app["key"], now())}, laptop)[0]
            confirm(newer, self.app_code(newer["key"], now()))
            clock.time.return_value += 30
            step = sign_in(401)[0]["twoStep"]
            self.second_step(step, self.app_code(app["key"], now()), 400)
            self.second_step(step, on["recoveryCodes"][0], 400)
            _, phone = self.second_step(step, self.app_code(newer["key"], now()))

            # Clients can turn it off with a code. Staff cannot.
            self.api("POST", f"{path}/off", {"code": self.app_code(newer["key"], now())}, phone, status=400)
            clock.time.return_value += 30
            self.assertFalse(self.api("POST", f"{path}/off", {"code": self.app_code(newer["key"], now())}, phone)[0]["enabled"])
            self.assertTrue(alert(phone))
            sign_in()
            self.api("POST", f"{path}/off", {"code": "123456"}, phone, status=400)
            self.assertIn("stays on", self.api("POST", f"{path}/off", {"code": "123456"}, admin, status=400)[0]["error"])
            self.assertTrue(self.api("GET", path, cookie=admin)[0]["required"])

    def test_two_step_sign_in_is_reset_by_an_administrator_or_on_the_server(self):
        from scripts import reset_two_step
        state, admin = self.login()
        _, manager = self.login("manager@email.com", "manager")
        email, invitation = self.staff_invitation(admin, "Manager")
        with self.two_step_required() as clock:
            def set_up(answer):
                clock.time.return_value += 30
                return self.second_step(answer["twoStep"], self.app_code(answer["twoStep"]["key"], clock.time.return_value))
            sign_in = lambda: self.api("POST", "/auth/login", {"email": email, "password": "two-step-password"}, status=401)[0]
            member, cookie = set_up(self.api("POST", "/auth/accept", invitation, status=401)[0])
            path = f"/users/{member['user']['id']}/two-step/reset"
            waiting = sign_in()["twoStep"]
            for other in (manager, cookie):
                self.api("POST", path, {}, other, status=403)
            self.api("GET", path, cookie=admin, status=404)
            self.assertIn("Settings", self.api("POST", f"/users/{state['user']['id']}/two-step/reset", {}, admin, status=400)[0]["error"])
            shown = self.api("POST", path, {}, admin)[0]
            self.assertFalse(next(item for item in shown["users"] if item["id"] == member["user"]["id"])["twoStep"])
            self.assertEqual((shown["activities"][0]["text"], shown["activities"][0]["target"]), ("Mina reset two-step sign-in for", member["user"]["name"]))
            self.api("POST", path, {}, admin, status=404)
            # They are signed out, a sign-in under way ends, and they set up a new app.
            self.api("GET", "/bootstrap", cookie=cookie, status=401)
            self.second_step(waiting, member["recoveryCodes"][0], 401)
            _, cookie = set_up(sign_in())

            def on_the_server(address):
                with patch("sys.argv", ["reset_two_step", "--email", address]), redirect_stdout(StringIO()) as said, redirect_stderr(StringIO()):
                    reset_two_step.main()
                return said.getvalue()
            self.assertIn(member["user"]["name"], on_the_server(f" {email.upper()} "))
            self.api("GET", "/bootstrap", cookie=cookie, status=401)
            self.assertEqual(sign_in()["twoStep"]["step"], "setup")
            for address in (email, "nobody@example.com"):
                with self.assertRaises(SystemExit):
                    on_the_server(address)

    def test_administrators_choose_how_long_sign_ins_last(self):
        path, hour, default = "/admin/sessions", 3600, {"staffHours": 12, "clientHours": 12}
        _, admin = self.login()
        _, manager = self.login("manager@email.com", "manager")
        save = lambda staff, client, status=200: self.api("PUT", path, {"staffHours": staff, "clientHours": client}, admin, status)[0]

        def sign_in(name):
            """Their cookie. The browser keeps it exactly as long as the CRM accepts it."""
            status, _, headers = dispatch("POST", "/api/auth/login", "application/json",
                                          json.dumps({"email": f"{name}@email.com", "password": name}).encode(), "", False)
            self.assertEqual(status, 200)
            cookie, _, rest = headers["Set-Cookie"].partition(";")
            self.assertEqual(int(re.search(r"Max-Age=(\d+)", rest)[1]) // hour, hours_left(cookie))
            return cookie

        def hours_left(cookie):
            with database.get_connection() as conn:
                ends = conn.execute("SELECT expires_at FROM sessions WHERE token_hash = ?",
                                    (_token_hash(cookie.partition("=")[2]),)).fetchone()["expires_at"]
            return round((ends - time.time()) / hour)

        self.assertEqual(self.api("GET", path, cookie=admin)[0], default)
        self.addCleanup(save, *default.values())
        for method in ("GET", "PUT"):
            self.api(method, path, default, manager, 403)
            self.api(method, path, default, status=401)
        for wrong in (0, 2, 721, 12.0, "12", True, None):
            save(wrong, 12, 400)
            save(12, wrong, 400)
        self.assertEqual(self.api("GET", path, cookie=admin)[0], default)

        agent, client = sign_in("agent"), sign_in("client")
        self.assertEqual((hours_left(agent), hours_left(client)), (12, 12))
        self.assertEqual(save(4, 168), {"staffHours": 4, "clientHours": 168})
        self.assertEqual(self.api("GET", path, cookie=admin)[0], {"staffHours": 4, "clientHours": 168})
        # Less time counts at once, also for the Administrator. More time starts at the next sign-in.
        self.assertEqual((hours_left(agent), hours_left(admin), hours_left(client)), (4, 4, 12))
        self.assertEqual((hours_left(sign_in("agent")), hours_left(sign_in("client"))), (4, 168))
        with patch("crm.repository.time") as clock:
            for after, staff, customer in ((4 * hour - 60, 200, 200), (4 * hour + 60, 401, 200), (12 * hour + 60, 401, 401)):
                clock.time.return_value = time.time() + after
                self.api("GET", "/bootstrap", cookie=agent, status=staff)
                self.api("GET", "/bootstrap", cookie=client, status=customer)

        save(4, 168)  # Nothing changes, so it is not in the history twice.
        save(1, 24)
        history = [item["target"] for item in self.api("GET", "/history", cookie=admin)[0]["activities"] if item["text"].endswith(" changed sign-in expiry to")]
        self.assertEqual(history, ["1 hour for staff, 1 day for clients", "4 hours for staff, 7 days for clients"])

    def test_telegram_mini_app_asks_linked_accounts_for_their_code(self):
        token = "123456:" + "C" * 35
        _, admin = self.login()
        email, invitation = self.staff_invitation(admin)
        account = {"email": email, "password": "two-step-password"}
        telegram_id = int(uuid4().hex[:8], 16)
        launch = lambda person=telegram_id: {"initData": self._telegram_launch(token, user_id=person)}
        open_app = lambda cookie="", status=200, person=telegram_id: self.api("POST", "/telegram/app/session", launch(person), cookie, status)
        with patch.dict(os.environ, {"HELOT_TELEGRAM_BOT_TOKEN": token, "HELOT_TELEGRAM_TOKEN_FILE": str(Path(self.secret_dir) / "no-token")}):
            # Linked with only a password, before staff needed a code.
            self.api("POST", "/auth/accept", invitation)
            _, session = self.api("POST", "/telegram/app/link", {**launch(), **account})
            with self.two_step_required() as clock:
                now = lambda: clock.time.return_value
                # The session the app has goes on. Without one, Telegram alone cannot set up an authenticator app.
                again, same = open_app(session)
                self.assertEqual((again["linked"], again["user"]["email"], same), (True, email, session))
                # It keeps its own end: opening the app again is not a new sign-in.
                with database.get_connection() as conn:
                    conn.execute("UPDATE sessions SET expires_at = ? WHERE token_hash = ?",
                                 (int(time.time()) + 600, _token_hash(session.partition("=")[2])))
                headers = dispatch("POST", "/api/telegram/app/session", "application/json", json.dumps(launch()).encode(), session, True)[2]
                self.assertIn(int(re.search(r"Max-Age=(\d+)", headers["Set-Cookie"])[1]), range(570, 601))
                self.assertFalse(open_app()[0]["linked"])
                self.api("POST", "/telegram/app/link", {**launch(), **account, "password": "wrong"}, status=401)
                app = self.api("POST", "/telegram/app/link", {**launch(), **account}, status=401)[0]["twoStep"]
                status, state, headers = dispatch("POST", "/api/auth/two-step", "application/json",
                                                  json.dumps({"challenge": app["challenge"], "code": self.app_code(app["key"], now())}).encode(), "", True)
                self.assertEqual((status, len(state["recoveryCodes"])), (200, 10))
                self.assertIn("SameSite=None; Secure; Partitioned", headers["Set-Cookie"])

                # Now the app asks for a code whenever it has no session of this account.
                clock.time.return_value += 30
                step = open_app(status=401)[0]["twoStep"]
                self.assertEqual((set(step), step["step"]), ({"step", "challenge"}, "code"))
                self.assertIn("twoStep", open_app(admin, 401)[0])
                _, cookie = self.second_step(step, self.app_code(app["key"], now()))
                self.assertEqual(open_app(cookie)[0]["user"]["email"], email)
                # Unlinked while the code was asked for: that sign-in is over, and does not link it again.
                step = open_app(status=401)[0]["twoStep"]
                self.api("POST", "/telegram/app/unlink", {}, cookie)
                clock.time.return_value += 30
                self.second_step(step, self.app_code(app["key"], now()), 401)

                # Another Telegram account is linked only once the code is right.
                other = telegram_id + 1
                step = self.api("POST", "/telegram/app/link", {**launch(other), **account}, status=401)[0]["twoStep"]
                self.assertEqual(step["step"], "code")
                self.assertFalse(open_app(person=other)[0]["linked"])
                self.second_step(step, self.wrong_code(app["key"], now()), 400)
                self.assertFalse(open_app(person=other)[0]["linked"])
                _, cookie = self.second_step(step, self.app_code(app["key"], now()))
                self.assertTrue(open_app(cookie, person=other)[0]["linked"])
                self.assertEqual(self.api("GET", "/me/telegram", cookie=cookie)[0]["telegramName"], "Dara")

                # A client without two-step sign-in still opens the app with Telegram alone.
                client = f"two-step-app-{uuid4().hex[:8]}@example.com"
                self.customer(admin, "SAMPLE-CL-2", client)
                self.api("POST", "/telegram/app/link", {**launch(telegram_id + 2), "email": client, "password": "portal-test-password"})
                self.assertEqual(open_app(person=telegram_id + 2)[0]["user"]["email"], client)

    def test_administrators_edit_account_details_and_a_new_name_keeps_the_work(self):
        _, admin = self.login()
        _, manager = self.login("manager@email.com", "manager")
        suffix = uuid4().hex[:8]
        old, new = f"Rina Khun {suffix}", f"Rina Chan {suffix}"
        def staff(name, email):
            invite = self.api("POST", "/users", {"role": "Agent", "name": name, "email": email, "department": "Tax & Compliance"}, admin, status=201)[0]
            state, cookie = self.api("POST", "/auth/accept", {"token": invite["token"], "password": "account-edit-password"})
            return state["user"]["id"], cookie
        agent_id, agent = staff(old, f"rina-{suffix}@example.com")
        edit = lambda changes, status=200, user=agent_id, cookie=admin: self.api("PATCH", f"/users/{user}", changes, cookie, status=status)[0]
        account = lambda user=agent_id: self.api("GET", f"/users/{user}", cookie=admin)[0]["user"]
        boot = lambda cookie: self.api("GET", "/bootstrap", cookie=cookie)[0]

        # Work under the agent's name: a client they manage, a shared service, a task and a note.
        before = {item["id"] for item in boot(admin)["clients"]}
        clients = self.api("POST", "/clients", {
            "companyName": f"Rename Co {suffix}", "registrationNumber": f"REG-{suffix}", "contactPerson": "Dara Test",
            "phone": "012 000 333", "email": f"rename-{suffix}@example.com", "assignedManager": old,
        }, admin, status=201)[0]["clients"]
        client_id = next(item["id"] for item in clients if item["id"] not in before)
        self.api("POST", "/engagements", {"clientId": client_id, "serviceId": "srv-ai", "owners": ["Veasna Pen", old]}, admin, status=201)
        self.api("POST", "/tasks", {"title": f"Rename task {suffix}", "clientId": client_id, "assignee": old, "dueDate": "2027-01-15"}, admin, status=201)
        self.api("POST", "/communications", {"clientId": client_id, "channel": "Email", "subject": "Hello", "summary": "Note", "statusType": "completed"}, agent, status=201)
        def work(state):
            mine = lambda module: [item for item in state[module] if item["clientId"] == client_id]
            return ([item["assignedManager"] for item in state["clients"] if item["id"] == client_id],
                    sorted(tuple(item["owners"]) for item in mine("engagements") if "Veasna Pen" in item["owners"]),
                    [(item["assignee"], item["assigneeInitials"]) for item in mine("tasks") if item["title"] == f"Rename task {suffix}"],
                    [item["employee"] for item in mine("communications")])
        self.assertEqual(work(boot(agent)), ([old], [("Veasna Pen", old)], [(old, "RK")], [old]))

        # Name, sign-in email and contact details save together; everything under the old name follows.
        details = {"phone": "012 345 678", "jobTitle": "Senior agent", "organization": "", "contactEmail": "rina@example.org",
                   "streetAddress": "12 Norodom", "city": "Phnom Penh", "province": "", "postalCode": "12000", "country": "Cambodia",
                   "displayName": new, "language": "km", "theme": "dark"}
        self.assertEqual(set(account()["details"]), set(details))
        self.assertEqual(account()["details"]["displayName"], old)  # never set: their name, not an empty field
        saved = edit({"name": f"  Rina   Chan {suffix} ", "email": f"Rina.Chan-{suffix}@Example.com", **details})
        self.assertEqual(account()["details"], details)
        entry = next(item for item in saved["users"] if item["id"] == agent_id)
        self.assertEqual((entry["name"], entry["initials"], entry["email"], entry["role"], entry["department"]),
                         (new, "RC", f"rina.chan-{suffix}@example.com", "Agent", "Tax & Compliance"))
        self.assertEqual((saved["activities"][0]["text"], saved["activities"][0]["target"]), ("Mina updated the account of", new))
        after = ([new], [("Veasna Pen", new)], [(new, "RC")], [new])
        self.assertEqual(work(boot(admin)), after)
        # The agent stays signed in, still sees their work, and finds the changes in their own Settings.
        seen = boot(agent)
        self.assertEqual(work(seen), after)
        own = seen["user"]["settings"]
        self.assertEqual((seen["user"]["name"], own["displayName"], own["fullName"], own["phone"], own["jobTitle"]), (new, new, new, "012 345 678", "Senior agent"))
        # They sign in with the new address only, and history keeps the name of the time.
        self.api("POST", "/auth/login", {"email": f"rina-{suffix}@example.com", "password": "account-edit-password"}, status=401)
        self.api("POST", "/auth/login", {"email": f"rina.chan-{suffix}@example.com", "password": "account-edit-password"})
        with database.get_connection() as conn:
            self.assertTrue(conn.execute("SELECT 1 FROM activities WHERE actor = ?", (old,)).fetchone())

        # A display name they chose stays theirs. Saving the same values changes and records nothing.
        self.api("PATCH", "/me/settings", {"displayName": "Rina"}, agent)
        latest = boot(admin)["activities"][0]["id"]
        details["displayName"] = "Rina"
        edit({"name": new, "email": f"rina.chan-{suffix}@example.com", **details, "status": "Active", "newPassword": ""})
        self.assertEqual(boot(admin)["activities"][0]["id"], latest)
        edit({"name": f"Rina Sok {suffix}"})
        self.assertEqual((boot(agent)["user"]["settings"]["displayName"], boot(agent)["user"]["settings"]["phone"]), ("Rina", "012 345 678"))

        # Refused, with nothing half saved: names and addresses in use, bad values, and other roles.
        for bad in ({"name": "Veasna Pen"}, {"name": " "}, {"name": "x" * 121}, {"name": 5}, {"email": "agent@email.com"}, {"email": "nobody"},
                    {"name": f"Half {suffix}", "email": "agent@email.com"}, {"name": f"Half {suffix}", "contactEmail": "nobody"},
                    {"phone": "1" * 41}, {"jobTitle": "x" * 121}, {"city": "a\nb"},
                    {"displayName": ""}, {"language": "fr"}, {"theme": "pink"}, {"profilePhoto": "bm90IGEgcGljdHVyZQ=="},
                    {"newPassword": "short"}, {"jobTitle": "Half saved", "newPassword": "x" * 257}):
            edit(bad, status=400)
        self.assertEqual((account()["name"], account()["details"]), (f"Rina Sok {suffix}", details))
        for cookie, status in ((manager, 403), (agent, 403), ("", 401)):
            edit({"name": "Someone Else"}, status=status, cookie=cookie)
            self.api("GET", f"/users/{agent_id}", cookie=cookie, status=status)

        from PIL import Image
        # A picture, then a new password: it signs them out, only the new one works, and History names both.
        buffer = BytesIO()
        Image.new("RGB", (40, 30), "purple").save(buffer, format="PNG")
        photo = lambda state: next(item for item in state["users"] if item["id"] == agent_id)["photo"]
        self.assertTrue(photo(edit({"profilePhoto": base64.b64encode(buffer.getvalue()).decode()})))
        self.assertTrue(boot(agent)["user"]["settings"]["profilePhoto"])
        self.assertFalse(photo(edit({"profilePhoto": ""})))
        saved = edit({"newPassword": "given-by-admin"})
        self.assertEqual((saved["activities"][0]["text"], saved["activities"][0]["target"]), ("Mina set a new password for", f"Rina Sok {suffix}"))
        self.assertNotIn("given-by-admin", json.dumps(saved))
        self.api("GET", "/bootstrap", cookie=agent, status=401)
        self.api("POST", "/auth/login", {"email": f"rina.chan-{suffix}@example.com", "password": "account-edit-password"}, status=401)
        _, agent = self.api("POST", "/auth/login", {"email": f"rina.chan-{suffix}@example.com", "password": "given-by-admin"})

        # Two staff accounts with one name (from before names had to differ): nobody can tell whose work it is, so it stays.
        twin_id, _ = staff(f"Twin {suffix}", f"twin-{suffix}@example.com")
        with database.get_connection() as conn:
            conn.execute("UPDATE users SET name = ? WHERE id = ?", (f"Rina Sok {suffix}", twin_id))
        edit({"name": f"Twin {suffix}"}, user=twin_id)
        self.assertEqual(work(boot(admin))[0], [f"Rina Sok {suffix}"])

        # An invitation sent to a wrong address stops working when the address is corrected.
        invite = self.api("POST", "/users", {"role": "Customer", "name": "Portal Person", "email": f"typo-{suffix}@example.com",
                                             "customerClientId": client_id}, admin, status=201)[0]
        edit({"email": f"right-{suffix}@example.com", "name": "Veasna Pen"}, user=invite["user"]["id"])  # a client may share a name with staff
        self.api("POST", "/auth/accept", {"token": invite["token"], "password": "account-edit-password"}, status=400)
        edit({"newPassword": "too-early-for-this"}, status=400, user=invite["user"]["id"])
        renewed = self.api("POST", f"/users/{invite['user']['id']}/invitation", {}, admin)[0]["token"]
        state, _ = self.api("POST", "/auth/accept", {"token": renewed, "password": "account-edit-password"})
        self.assertEqual((state["user"]["name"], state["user"]["email"]), ("Veasna Pen", f"right-{suffix}@example.com"))
        self.assertIn(("Veasna Pen", f"Rina Sok {suffix}"), work(boot(admin))[1])

        # Administrators edit themselves too. Their own email or password needs the current one and ends other sessions.
        me = boot(admin)["user"]
        for secret in ({"email": f"mina-{suffix}@example.com"}, {"newPassword": "another-password"}):
            for proof in ({}, {"currentPassword": "wrong"}):
                edit({**secret, **proof}, status=400, user=me["id"])
        _, other = self.login()
        try:
            answer = edit({"email": f"mina-{suffix}@example.com", "newPassword": "another-password", "currentPassword": "admin"}, user=me["id"])
            self.assertEqual(answer["user"]["email"], f"mina-{suffix}@example.com")
            self.api("GET", "/bootstrap", cookie=other, status=401)
            self.api("POST", "/auth/login", {"email": f"mina-{suffix}@example.com", "password": "another-password"})
        finally:
            edit({"email": me["email"], "newPassword": "admin-again", "currentPassword": "another-password"}, user=me["id"])
            with database.get_connection() as conn:
                conn.execute("UPDATE users SET password_hash = ? WHERE id = ?", (hash_password("admin"), me["id"]))
        try:
            answer = edit({"name": f"Mina {suffix}", "email": me["email"]}, user=me["id"])
            self.assertEqual(answer["user"]["name"], f"Mina {suffix}")
        finally:
            edit({"name": me["name"]}, user=me["id"])
        self.assertEqual(boot(admin)["user"]["name"], me["name"])

    def test_files_open_from_a_share_link(self):
        from datetime import datetime
        from urllib.parse import urlencode
        _, admin = self.login()
        _, manager = self.login("manager@email.com", "manager")
        _, agent = self.login("agent@email.com", "agent")
        _, finance = self.login("finance@email.com", "finance")
        _, portal = self.customer(admin, "SAMPLE-CL-1", "file-links@example.com")
        browse = lambda cookie, **query: self.api("GET", "/drive?" + urlencode(query), cookie=cookie)[0]
        latest = lambda: self.api("GET", "/bootstrap", cookie=admin)[0]["activities"][0]
        def add_file(cookie, content, name, **where):
            uploaded = self.upload(content, name, cookie)
            return self.api("POST", "/drive/files", {"uploadId": uploaded["uploadId"], **where}, cookie, status=201)[0]["id"]
        def link(cookie, item, method="GET", stop=False, status=200):
            return self.api(method, f"/drive/items/{item}/link{'/stop' if stop else ''}", cookie=cookie, status=status)[0].get("link")
        def public(token, status=200, method="GET"):
            actual, data, headers = dispatch(method, f"/api/public/files/{token}", "application/json", b"", "", False)
            self.assertEqual(actual, status, data)
            self.assertEqual((headers["X-Robots-Tag"], headers["Referrer-Policy"]), ("noindex, nofollow", "no-referrer"))
            return data
        def content(token):
            data = public(f"{token}/download")
            with data.open() as source:
                return data.name, source.read()
        linked = lambda cookie: [item["name"] for item in browse(cookie, place="links")["items"] if not item.get("billing")]

        # The owner of a file in My files makes one link; anyone opens it, without signing in.
        guide = add_file(agent, b"filing guide", "Guide.pdf", place="mine")
        self.assertIsNone(link(agent, guide))
        made = link(agent, guide, "POST")
        self.assertEqual((link(agent, guide, "POST"), link(agent, guide)), (made, made))
        view = public(made["token"])
        self.assertEqual((set(view), set(view["file"])), ({"file", "expiresAt"}, {"name", "size", "bytes", "createdAt"}))
        self.assertEqual((view["file"]["name"], view["file"]["bytes"], view["expiresAt"]), ("Guide.pdf", 12, made["expiresAt"]))
        self.assertEqual(content(made["token"]), ("Guide.pdf", b"filing guide"))
        # The link always opens the file as it is named now.
        self.api("PATCH", f"/drive/items/{guide}", {"name": "Filing guide 2027.pdf"}, agent)
        self.assertEqual((public(made["token"])["file"]["name"], content(made["token"])[0]), ("Filing guide 2027.pdf",) * 2)
        # A token opens its own kind only, and nothing else is a link.
        for wrong in ("x" * 32, made["token"][:-1], guide):
            public(wrong, 404)
        public(made["token"], 404, "POST")
        for kind in ("invoices", "receipts"):
            self.assertEqual(dispatch("GET", f"/api/public/{kind}/{made['token']}", "application/json", b"", "", False)[0], 404)

        # Only people who may share the file reach its link. Folders have none.
        for cookie, status in ((admin, 404), (manager, 404), (finance, 404), (portal, 403), ("", 401)):
            for method, stop in (("GET", False), ("POST", False), ("POST", True)):
                link(cookie, guide, method, stop, status)
        self.api("PUT", f"/drive/items/{guide}/shares", {"shares": [{"type": "role", "id": "Manager", "access": "edit"},
                                                                    {"type": "client", "id": "SAMPLE-CL-1", "access": "view"}]}, agent)
        link(manager, guide, status=403)
        link(manager, guide, "POST", status=403)
        for cookie in (manager, portal):
            seen = next(item for item in browse(cookie, place="shared")["items"] if item["id"] == guide)
            self.assertNotIn("link", seen)
        folder = self.api("POST", "/drive/folders", {"name": "Public", "place": "mine"}, agent, status=201)[0]["id"]
        link(agent, folder, "POST", status=400)

        # Shared by link lists what each person may stop, newest link first, and Files marks it.
        inside = add_file(agent, b"inside", "Inside.txt", parentId=folder)
        second = link(agent, inside, "POST")
        with database.get_connection() as conn:
            conn.execute("UPDATE drive_links SET created_at = ? WHERE token = ?", ("2026-01-01T00:00:00+00:00", made["token"]))
        self.assertEqual(linked(agent)[:2], ["Inside.txt", "Filing guide 2027.pdf"])
        self.assertEqual(browse(agent, folder=folder)["items"][0]["link"]["token"], second["token"])
        for cookie in (admin, manager, finance):
            self.assertFalse({"Inside.txt", "Filing guide 2027.pdf"} & set(linked(cookie)))
        self.assertEqual(self.api("GET", "/drive?place=links", cookie=portal, status=404)[0]["error"], "File or folder not found.")

        # In a client folder the person who added the file and Administrators share it, and the client's History says so.
        letter = add_file(agent, b"letter", "Letter.pdf", place="client:SAMPLE-CL-1")
        link(manager, letter, "POST", status=403)
        public_letter = link(agent, letter, "POST")
        self.assertEqual((latest()["text"], latest()["target"], latest()["clientId"]),
                         ("Veasna shared a file link", "Lantern Supply (Sample) · Letter.pdf", "SAMPLE-CL-1"))
        self.assertIn("Letter.pdf", linked(admin))
        self.assertEqual(link(admin, letter), public_letter)
        self.assertIsNone(link(admin, letter, "POST", stop=True))
        self.assertEqual(latest()["text"], "Mina stopped sharing a file link")
        public(public_letter["token"], 404)
        public(f"{public_letter['token']}/download", 404)
        self.assertNotEqual(link(agent, letter, "POST")["token"], public_letter["token"])

        # Billing staff also find the invoices they shared by link.
        invoice = next(item for item in self.api("GET", "/bootstrap", cookie=admin)[0]["invoices"] if item["status"] != "Draft" and item["clientId"] == "SAMPLE-CL-1")
        self.api("POST", f"/invoices/{invoice['id']}/document/link", {}, admin)
        self.assertEqual([item["billing"]["number"] for item in browse(admin, place="links")["items"] if item.get("billing")][:1], [invoice["id"]])
        self.assertFalse([item for item in browse(agent, place="links")["items"] if item.get("billing")])
        self.api("POST", f"/invoices/{invoice['id']}/document/link/stop", {}, admin)

        # The sharing settings cover file links: turning sharing off pauses them, and new ones last as long as set.
        self.api("PUT", "/settings/receipt-links", {"audience": "off", "days": 7}, admin)
        try:
            public(made["token"], 404)
            self.assertEqual(linked(agent), [])
            link(agent, guide, "POST", status=403)
        finally:
            self.api("PUT", "/settings/receipt-links", {"audience": "staff", "days": 7}, admin)
        try:
            public(made["token"])
            week = link(agent, add_file(agent, b"week", "Week.txt", place="mine"), "POST")
            self.assertEqual((datetime.fromisoformat(week["expiresAt"]) - datetime.fromisoformat(week["createdAt"])).days, 7)
        finally:
            self.api("PUT", "/settings/receipt-links", {"audience": "everyone", "days": 30}, admin)

        # Expiry, deleting the file or the folder around it, and switching off the owner's account all end a link.
        with database.get_connection() as conn:
            conn.execute("UPDATE drive_links SET expires_at = ? WHERE token = ?", ("2000-01-01T00:00:00+00:00", week["token"]))
        public(week["token"], 404)
        self.api("POST", f"/drive/items/{folder}/delete", {}, agent)
        public(second["token"], 404)
        self.assertNotIn("Inside.txt", linked(agent))
        with database.get_connection() as conn:
            conn.execute("UPDATE users SET status = 'Inactive' WHERE email = 'agent@email.com'")
        try:
            public(made["token"], 404)
            self.assertIn("Letter.pdf", linked(admin))
        finally:
            with database.get_connection() as conn:
                conn.execute("UPDATE users SET status = 'Active' WHERE email = 'agent@email.com'")
        public(made["token"])
        self.api("POST", f"/drive/items/{guide}/delete", {}, agent)
        public(made["token"], 404)

    def test_client_folders_reach_staff_who_work_with_the_client_and_the_company(self):
        from urllib.parse import urlencode
        _, admin = self.login()
        _, manager = self.login("manager@email.com", "manager")
        _, agent = self.login("agent@email.com", "agent")
        _, finance = self.login("finance@email.com", "finance")
        browse = lambda cookie, status=200, **query: self.api("GET", "/drive?" + urlencode(query), cookie=cookie, status=status)[0]
        folder_in = lambda cookie, name, status=201, **where: self.api("POST", "/drive/folders", {"name": name, **where}, cookie, status=status)[0]
        def add_file(cookie, content, name, status=201, **where):
            uploaded = self.upload(content, name, cookie)
            return self.api("POST", "/drive/files", {"uploadId": uploaded["uploadId"], **where}, cookie, status=status)[0]
        download = lambda cookie, item, status=200: self.api("GET", f"/drive/items/{item}/download", cookie=cookie, status=status)[0]
        fetch = lambda cookie, path, status=200: self.api("GET", path, cookie=cookie, status=status)[0]
        listed = lambda cookie: [item["place"] for item in browse(cookie, place="clients")["items"]]
        names = lambda listing: [item["name"] for item in listing["items"]]
        latest = lambda: self.api("GET", "/bootstrap", cookie=admin)[0]["activities"][0]
        encoded = lambda data: base64.b64encode(data).decode()

        # A new company looked after by the agent, so no other test has files in its folder.
        suffix = uuid4().hex[:8]
        name = f"Folder Co {suffix}"
        before = {item["id"] for item in self.api("GET", "/bootstrap", cookie=admin)[0]["clients"]}
        after = self.api("POST", "/clients", {
            "companyName": name, "registrationNumber": f"REG-{suffix}", "contactPerson": "Dara Test",
            "phone": "012 000 222", "email": f"folder-{suffix}@example.com", "assignedManager": "Veasna Pen",
        }, admin, status=201)[0]["clients"]
        client_id = next(item["id"] for item in after if item["id"] not in before)
        place = f"client:{client_id}"

        # Every staff role has Clients, listing the companies each person works with elsewhere.
        self.assertEqual([item["id"] for item in browse(finance, place="mine")["places"]][:4], ["mine", "shared", "links", "clients"])
        for cookie in (admin, manager, agent):
            self.assertIn(place, listed(cookie))
        self.assertNotIn(place, listed(finance))
        self.assertIn("client:SAMPLE-CL-8", listed(finance))
        self.assertNotIn("client:SAMPLE-CL-8", listed(agent))
        entry = next(item for item in browse(admin, place="clients")["items"] if item["place"] == place)
        self.assertEqual((entry["name"], entry["kind"], entry["itemCount"], entry["canManage"], entry["client"]), (name, "folder", 1, False, True))

        # Staff who work with the client add files and folders, like a team folder.
        top = browse(admin, place=place)
        self.assertEqual(top["path"], [{"place": "clients", "label": "Clients"}, {"place": place, "label": name, "plain": True}])
        self.assertEqual(top["sharedWith"], [{"type": "client", "id": client_id, "label": name, "access": "view", "inherited": True}])
        self.assertTrue(top["canEdit"])
        self.assertEqual([(item["name"], item["place"]) for item in top["items"]], [("Sent by the client", f"sent:{client_id}")])
        reports = folder_in(admin, "Reports", place=place)["id"]
        self.assertEqual((latest()["text"], latest()["target"], latest()["clientId"]), ("Mina added a folder for", f"{name} · Reports", client_id))
        letter = add_file(agent, b"engagement letter", "Engagement letter.pdf", place=place)["id"]
        summary = add_file(agent, b"q1 summary", "Q1 summary.pdf", parentId=reports)["id"]
        self.assertEqual((latest()["text"], latest()["target"]), ("Veasna added a file for", f"{name} · Q1 summary.pdf"))
        self.assertEqual([(item["name"], item["canManage"], item.get("clientFolder")) for item in browse(agent, place=place)["items"]],
                         [("Sent by the client", False, None), ("Reports", False, True), ("Engagement letter.pdf", True, True)])
        self.api("PATCH", f"/drive/items/{reports}", {"name": "Agent rename"}, agent, status=403)
        self.api("PATCH", f"/drive/items/{letter}", {"name": "Engagement letter 2027.pdf"}, agent)
        inside = browse(agent, folder=reports)
        self.assertEqual(inside["path"], top["path"] + [{"id": reports, "name": "Reports"}])
        self.assertEqual(([share["id"] for share in inside["sharedWith"]], inside["canEdit"]), ([client_id], True))
        self.assertTrue(browse(admin, place=place)["items"][2]["canManage"])
        # Staff who do not work with the client reach nothing.
        browse(finance, place=place, status=404)
        browse(finance, folder=reports, status=404)
        download(finance, letter, status=404)
        folder_in(finance, "Intrusion", status=404, place=place)
        folder_in(finance, "Intrusion", status=404, parentId=reports)
        browse(agent, place="client:SAMPLE-CL-8", status=404)

        # The company sees its folder under Shared with you, view only; another company sees nothing.
        _, portal = self.customer(admin, client_id, f"folder-client-{suffix}@example.com")
        _, other = self.customer(admin, "SAMPLE-CL-4", f"folder-other-{suffix}@example.com")
        shared = browse(portal, place="shared")
        self.assertEqual([(item["name"], item["canEdit"]) for item in shared["items"]], [("Reports", False), ("Engagement letter 2027.pdf", False)])
        self.assertFalse({"sharedWith", "clientFolder"} & set(shared["items"][0]))
        inside = browse(portal, folder=reports)
        self.assertEqual(inside["path"], [{"place": "shared", "label": "Shared with you"}, {"id": reports, "name": "Reports"}])
        self.assertEqual((names(inside), inside["canEdit"], inside["sharedWith"]), (["Q1 summary.pdf"], False, []))
        self.assertEqual(base64.b64decode(download(portal, summary)["fileData"]), b"q1 summary")
        for blocked in (place, "clients", f"sent:{client_id}"):
            browse(portal, place=blocked, status=404)
        folder_in(portal, "Mine", status=403, parentId=reports)
        self.api("PATCH", f"/drive/items/{summary}", {"name": "x.pdf"}, portal, status=403)
        self.assertNotIn("Reports", names(browse(other, place="shared")))
        browse(other, folder=reports, status=404)
        download(other, summary, status=404)

        # Colleagues can be added; client companies cannot, as the folder already reaches its own company.
        for target in (client_id, "SAMPLE-CL-1"):
            self.api("PUT", f"/drive/items/{reports}/shares", {"shares": [{"type": "client", "id": target, "access": "view"}]}, admin, status=400)
        self.api("PUT", f"/drive/items/{reports}/shares", {"shares": [{"type": "role", "id": "Finance Employee", "access": "view"}]}, admin)
        self.assertIn("Reports", names(browse(finance, place="shared")))
        self.assertEqual(base64.b64decode(download(finance, summary)["fileData"]), b"q1 summary")
        inherited = self.api("GET", f"/drive/items/{reports}/shares", cookie=admin)[0]["inherited"]
        self.assertEqual([(share["label"], share["access"]) for share in inherited], [(name, "view")])

        # Sent by the client: checklist uploads for roles that see documents, attachments for roles that see its conversations.
        document = self.api("GET", "/bootstrap", cookie=portal)[0]["documents"][0]
        self.api("POST", f"/portal/documents/{document['id']}", {"fileName": "ledger.xlsx", "fileData": encoded(b"ledger")}, portal)
        thread_id = self.api("POST", "/chat", {"clientId": client_id}, portal)[0]["thread"]["id"]
        self.api("POST", f"/chat/{thread_id}/messages", {"body": "Here you go", "fileName": "photo.png",
                 "fileData": encoded(b"png-bytes"), "requestId": f"folder-test-{suffix}"}, portal)
        sent = browse(admin, place=f"sent:{client_id}")
        sender = f"folder-client-{suffix}"
        self.assertEqual(sorted((item["source"], item["name"], item["addedBy"]) for item in sent["items"]),
                         [("document", "ledger.xlsx", sender), ("message", "photo.png", sender)])
        self.assertEqual((sent["path"][-1], sent["canEdit"]), ({"place": f"sent:{client_id}", "label": "Sent by the client"}, False))
        by_name = {item["name"]: item for item in sent["items"]}
        self.assertEqual((by_name["photo.png"]["bytes"], by_name["ledger.xlsx"]["title"]), (len(b"png-bytes"), document["documentName"]))
        self.assertEqual(base64.b64decode(fetch(admin, by_name["ledger.xlsx"]["download"])["fileData"]), b"ledger")
        self.assertEqual(browse(admin, place=place)["items"][0]["itemCount"], 2)
        self.assertEqual(names(browse(agent, place=f"sent:{client_id}")), ["photo.png"])
        fetch(agent, by_name["ledger.xlsx"]["download"], status=404)
        self.assertEqual(base64.b64decode(fetch(agent, by_name["photo.png"]["download"])["fileData"]), b"png-bytes")
        fetch(agent, by_name["photo.png"]["download"].replace(client_id, "SAMPLE-CL-1"), status=404)
        fetch(finance, by_name["photo.png"]["download"], status=404)
        fetch(portal, by_name["photo.png"]["download"], status=403)
        # Finance sees neither elsewhere, so its client folders have no Sent by the client.
        self.assertFalse(any(item.get("sent") for item in browse(finance, place="client:SAMPLE-CL-8")["items"]))
        browse(finance, place="sent:SAMPLE-CL-8", status=404)

        # Removing a file is recorded too. Deleting the company hides its folder from everyone, rows kept.
        self.api("POST", f"/drive/items/{letter}/delete", {}, agent)
        self.assertEqual((latest()["text"], latest()["target"]), ("Veasna removed a file for", f"{name} · Engagement letter 2027.pdf"))
        self.api("POST", f"/clients/{client_id}/delete", {}, admin)
        self.assertNotIn(place, listed(admin))
        browse(admin, place=place, status=404)
        browse(admin, folder=reports, status=404)
        download(admin, summary, status=404)
        self.assertNotIn("Reports", names(browse(finance, place="shared")))
        browse(finance, folder=reports, status=404)
        browse(portal, place="shared", status=403)
        with database.get_connection() as conn:
            kept = conn.execute("SELECT COUNT(*) AS total FROM drive_items WHERE space = ? AND deleted_at IS NULL", (place,)).fetchone()
        self.assertEqual(kept["total"], 2)

    def test_spreadsheet_imports_check_rows_skip_existing_records_and_add_the_rest(self):
        _, admin = self.login()
        _, manager = self.login("manager@email.com", "manager")
        _, agent = self.login("agent@email.com", "agent")
        _, finance = self.login("finance@email.com", "finance")
        _, portal = self.login("client@email.com", "client")

        def rows(*items, first=2):
            return [{"row": first + index, "values": values} for index, values in enumerate(items)]

        def check(kind, items, cookie=manager, commit=False, options=None, status=200):
            payload = {"rows": items, "commit": commit, **({"options": options} if options else {})}
            return self.api("POST", f"/imports/{kind}", payload, cookie, status=status)[0]

        def by_row(result):
            return {item["row"]: item for item in result["rows"]}

        one = rows({"companyName": "Imported Co"})
        # Each import needs the permission for adding that record by hand.
        self.api("POST", "/imports/clients", {"rows": one}, status=401)
        for kind in ("clients", "contacts", "engagements", "tasks"):
            check(kind, one, agent, status=403)
            check(kind, one, finance, status=403)
            check(kind, one, portal, status=403)
        self.api("GET", "/imports/clients", cookie=manager, status=404)
        self.api("POST", "/imports/invoices", {"rows": one}, manager, status=404)
        # The request itself must be well formed.
        self.assertEqual(check("clients", [], status=400)["error"], "Choose a file with at least one row to import.")
        self.assertEqual(check("clients", rows(*[{"companyName": "x"}] * 2001), status=400)["error"], "Import up to 2,000 rows at a time.")
        for bad in ([{"row": "2", "values": {}}], [{"row": 2, "values": {"companyName": 5}}], ["row"]):
            check("clients", bad, status=400)
        check("clients", one, options={"startService": "yes"}, status=400)
        check("clients", one, options={"unknown": True}, status=400)
        check("tasks", one, options={"startService": True}, status=400)
        self.api("POST", "/imports/clients", {"rows": one, "commit": "true"}, manager, status=400)

        # Clients: a check reports every row and writes nothing.
        before = len(self.api("GET", "/bootstrap", cookie=admin)[0]["clients"])
        good = {"companyName": "Imported Lotus Trading", "registrationNumber": "IMP-001", "contactPerson": "Sokha Lim",
                "phone": "012 345 678", "email": "sokha@lotus.example", "notes": "Line one\r\nLine two"}
        client_rows = rows(
            good,
            {**good, "companyName": "  lantern   SUPPLY (sample) ", "registrationNumber": "NEW-REG"},
            {**good, "companyName": "Renamed Company", "registrationNumber": "sample reg 2"},
            {**good, "companyName": "Lotus Trading Again", "registrationNumber": "imp 001"},
            {**good, "companyName": "Missing contact details", "registrationNumber": "IMP-004", "phone": "", "email": ""},
            {**good, "companyName": "Bad email", "registrationNumber": "IMP-005", "email": "not-an-email"},
            {**good, "companyName": "Unknown service", "registrationNumber": "IMP-006", "primaryService": "Cleaning"},
            {**good, "companyName": "Bad status", "registrationNumber": "IMP-007", "status": "Paused"},
            {**good, "companyName": "Unknown owner", "registrationNumber": "IMP-008", "assignedManager": "Nobody Here"},
            {**good, "companyName": "Imported Mekong Foods", "registrationNumber": "IMP-009", "status": "pending",
             "primaryService": "tax compliance", "assignedManager": "veasna pen", "email": "dara@mekong.example"},
            {**good, "companyName": "x" * 201, "registrationNumber": "IMP-010"},
            {**good, "id": "SAMPLE-CL-3", "companyName": "Edited name", "registrationNumber": "IMP-011"},
        )
        result = check("clients", client_rows)
        self.assertEqual(result["counts"], {"ready": 2, "duplicate": 4, "error": 6})
        self.assertEqual(result["imported"], 0)
        found = by_row(result)
        self.assertEqual((found[2]["status"], found[2]["label"]), ("ready", "Imported Lotus Trading"))
        self.assertEqual(found[3]["message"], "Already in the CRM as {0} ({1}).")
        self.assertEqual(found[3]["params"], ["Lantern Supply (Sample)", "SAMPLE-CL-1"])
        self.assertEqual(found[4]["params"][1], "SAMPLE-CL-2")
        self.assertEqual((found[5]["message"], found[5]["params"]), ("Same company as row {0}.", [2]))
        self.assertEqual(found[6]["params"], [{"t": ["Phone", "Contact email"]}])
        self.assertEqual(found[7]["params"], [{"t": "Contact email"}])
        self.assertEqual((found[8]["message"], found[8]["params"]), ("There is no service type called {0}.", ["Cleaning"]))
        self.assertEqual(found[9]["params"], [{"t": "Status"}, "Active, Pending, Inactive"])
        self.assertEqual(found[10]["params"], ["Nobody Here"])
        self.assertEqual(found[11]["status"], "ready")
        self.assertEqual(found[12]["params"], [{"t": "Company name"}, 200])
        self.assertEqual(found[13]["params"][1], "SAMPLE-CL-3")
        self.assertEqual(len(self.api("GET", "/bootstrap", cookie=admin)[0]["clients"]), before)
        # A company that is already in the CRM is skipped even when its row is incomplete (an exported file).
        incomplete = by_row(check("clients", rows({"id": "SAMPLE-CL-4", "companyName": "Anything"}, {"companyName": "Lantern Supply (Sample)"})))
        self.assertEqual([incomplete[2]["status"], incomplete[3]["status"]], ["duplicate", "duplicate"])
        self.assertEqual((incomplete[3]["label"], incomplete[3]["params"][1]), ("Lantern Supply (Sample)", "SAMPLE-CL-1"))

        # Importing adds only the ready rows, under the same rules as the form.
        result = check("clients", client_rows, commit=True, options={"startService": False})
        self.assertEqual((result["imported"], result["counts"]["ready"]), (2, 2))
        workspace = self.api("GET", "/bootstrap", cookie=admin)[0]
        lotus = next(item for item in workspace["clients"] if item["companyName"] == "Imported Lotus Trading")
        mekong = next(item for item in workspace["clients"] if item["companyName"] == "Imported Mekong Foods")
        self.assertEqual((lotus["status"], lotus["assignedManager"], lotus["notes"]), ("Active", "Chenda Vong", "Line one\nLine two"))
        self.assertEqual((mekong["status"], mekong["primaryService"], mekong["assignedManager"]), ("Pending", "Tax Compliance", "Veasna Pen"))
        self.assertFalse([item for item in workspace["engagements"] if item["clientId"] in {lotus["id"], mekong["id"]}])
        self.assertIn(mekong["id"], {item["id"] for item in self.api("GET", "/bootstrap", cookie=agent)[0]["clients"]})
        texts = [item["text"] for item in workspace["activities"]]
        self.assertIn("Chenda added a new client", texts)
        # Importing the same file again adds nothing.
        again = check("clients", client_rows, commit=True)
        self.assertEqual((again["imported"], again["counts"]["ready"], again["counts"]["duplicate"]), (0, 0, 6))
        # By default a new client starts its initial service, like Register New Client.
        started = check("clients", rows({**good, "companyName": "Imported Orchid Spa", "registrationNumber": "IMP-020"}), commit=True)
        self.assertEqual(started["imported"], 1)
        workspace = self.api("GET", "/bootstrap", cookie=admin)[0]
        orchid = next(item for item in workspace["clients"] if item["companyName"] == "Imported Orchid Spa")
        self.assertEqual([item["serviceName"] for item in workspace["engagements"] if item["clientId"] == orchid["id"]], ["Monthly Tax Compliance"])
        self.assertTrue([item for item in workspace["documents"] if item["clientId"] == orchid["id"]])
        # A deleted client no longer counts as existing.
        self.api("POST", f"/clients/{orchid['id']}/delete", {}, admin)
        self.assertEqual(check("clients", rows({**good, "companyName": "Imported Orchid Spa", "registrationNumber": "IMP-020"}))["counts"]["ready"], 1)

        # Contacts: matched by email (including company primary contacts), otherwise by name at the company.
        contact = {"name": "Import Contact One", "client": "Lantern Supply (Sample)", "email": "one@import.example"}
        result = check("contacts", rows(
            contact,
            {**contact, "name": "Primary duplicate", "email": "accounts@sample-1.example"},
            {**contact, "name": "Same again", "email": "ONE@import.example"},
            {**contact, "name": "No way to reach", "email": ""},
            {**contact, "name": "Unknown company", "client": "Nowhere Ltd"},
            {"name": "By client ID", "clientId": "sample-cl-2", "phone": "+855 12 000 111", "jobTitle": "Accountant"},
            {**contact, "name": "Bad Telegram", "email": "", "telegramUsername": "@a b"},
            {**contact, "name": "", "email": "nameless@import.example"},
        ))
        found = by_row(result)
        self.assertEqual(result["counts"], {"ready": 2, "duplicate": 2, "error": 4})
        self.assertEqual(found[3]["params"][1], "Lantern Supply (Sample)")
        self.assertEqual(found[4]["params"], [2])
        self.assertEqual(found[6]["params"], ["Nowhere Ltd"])
        self.assertEqual((found[7]["status"], found[7]["label"]), ("ready", "By client ID · Canopy Foods (Sample)"))
        self.assertEqual(found[9]["params"], [{"t": ["Name"]}])
        self.assertEqual(check("contacts", rows(contact, {"name": "By client ID", "clientId": "sample-cl-2", "phone": "+855 12 000 111"}), commit=True)["imported"], 2)
        contacts = self.api("GET", "/contacts", cookie=manager)[0]["contacts"]
        imported = next(item for item in contacts if item["name"] == "By client ID")
        self.assertEqual((imported["clientId"], imported["phone"]), ("SAMPLE-CL-2", "+855 12 000 111"))
        self.assertEqual(check("contacts", rows(contact))["counts"]["duplicate"], 1)

        # Services: one open service per company and type; dates are read day first.
        workspace = self.api("GET", "/bootstrap", cookie=admin)[0]
        open_pairs = {(item["clientId"], item["serviceId"]) for item in workspace["engagements"] if item["status"] != "Completed"}
        names = {item["id"]: item["name"] for item in workspace["services"]}
        free = lambda client: [name for sid, name in names.items() if (client, sid) not in open_pairs]
        open_one = next(item for item in workspace["engagements"] if item["clientId"] == "SAMPLE-CL-1" and item["status"] != "Completed")
        main = free("SAMPLE-CL-2")[0]
        service = {"clientId": "SAMPLE-CL-2", "service": main, "owners": "Veasna Pen; chenda vong",
                   "contractStart": "2027-01-01", "contractEnd": "31/12/2027", "fee": "$300/mo"}
        finished = {**service, "service": "Tax Audit & Assessment", "contractStart": "2025-01-01", "contractEnd": "2025-12-31", "status": "Completed"}
        result = check("engagements", rows(
            service,
            {"clientId": "SAMPLE-CL-1", "service": open_one["serviceName"]},
            {**service, "contractStart": "1 Jan 2027"},
            finished,
            {**service, "service": "Company Reg.", "owners": "Nobody Here"},
            {**service, "service": "Annual MOC Filing", "contractStart": "2027-02-01", "contractEnd": "2027-01-01"},
            {**service, "service": "Tax Advisory", "contractStart": "12/31/2027"},
            {**service, "service": "Cleaning"},
            {"client": "lantern supply (sample)", "service": free("SAMPLE-CL-1")[0].upper(), "contractStart": "20-01-2027"},
        ))
        found = by_row(result)
        self.assertEqual(result["counts"], {"ready": 3, "duplicate": 2, "error": 4})
        self.assertEqual(found[3]["message"], "{0} already has an open {1} service.")
        self.assertEqual(found[3]["params"], ["Lantern Supply (Sample)", {"t": open_one["serviceName"]}])
        self.assertEqual((found[4]["message"], found[4]["params"]), ("Same service as row {0}.", [2]))
        self.assertEqual(found[6]["params"], ["Nobody Here"])
        self.assertEqual(found[7]["message"], "The end date must be on or after the start date.")
        self.assertEqual(found[8]["params"], [{"t": "Start date"}])
        self.assertEqual(found[9]["params"], ["Cleaning"])
        self.assertEqual(check("engagements", rows(service, finished), commit=True)["imported"], 2)
        workspace = self.api("GET", "/bootstrap", cookie=admin)[0]
        added = next(item for item in workspace["engagements"] if item["clientId"] == "SAMPLE-CL-2" and item["serviceName"] == main and item["status"] == "Active")
        audit = next(item for item in workspace["engagements"] if item["clientId"] == "SAMPLE-CL-2" and item["contractStart"] == "01 Jan 2025")
        self.assertEqual((added["owners"], added["contractStart"], added["contractEnd"], added["fee"]),
                         (["Veasna Pen", "Chenda Vong"], "01 Jan 2027", "31 Dec 2027", "$300/mo"))
        # A finished service gets no checklist and stays out of Ready to bill unless asked.
        unbilled = {item["id"] for item in workspace["unbilledServices"]}
        self.assertEqual((audit["status"], audit["id"] in unbilled), ("Completed", False))
        self.assertFalse([item for item in workspace["documents"] if item["notes"] == "Auto-generated for Tax Audit & Assessment" and item["clientId"] == "SAMPLE-CL-2"])
        self.assertTrue([item for item in workspace["documents"] if item["notes"] == f"Auto-generated for {main}" and item["clientId"] == "SAMPLE-CL-2"])
        billed = check("engagements", rows({"clientId": "SAMPLE-CL-3", "service": "Bookkeeping", "contractStart": "2025-03-01",
                                            "contractEnd": "2025-06-30", "status": "Completed"}), commit=True, options={"billCompleted": True})
        self.assertEqual(billed["imported"], 1)
        workspace = self.api("GET", "/bootstrap", cookie=admin)[0]
        billable = next(item for item in workspace["engagements"] if item["clientId"] == "SAMPLE-CL-3" and item["contractStart"] == "01 Mar 2025")
        self.assertIn(billable["id"], {item["id"] for item in workspace["unbilledServices"]})
        self.assertEqual(check("engagements", rows(service))["counts"]["duplicate"], 1)

        # Tasks: matched by company, title and due date; a task without a company is internal.
        task = {"title": "Collect January receipts", "client": "Lantern Supply (Sample)", "assignee": "veasna pen",
                "dueDate": "2027-01-15", "priority": "high", "status": "in progress", "serviceName": "Monthly Tax Compliance"}
        result = check("tasks", rows(
            task,
            {"title": "Plan the team offsite", "assignee": "Chenda Vong", "dueDate": "2027-02-01"},
            {"title": "No owner or date"},
            {**task, "title": "Unknown person", "assignee": "Nobody Here"},
            {**task, "title": "Urgent one", "priority": "Urgent"},
            {**task, "title": "  collect   january RECEIPTS "},
        ))
        found = by_row(result)
        self.assertEqual(result["counts"], {"ready": 2, "duplicate": 1, "error": 3})
        self.assertEqual(found[4]["params"], [{"t": ["Assignee", "Due date"]}])
        self.assertEqual(found[6]["params"], [{"t": "Priority"}, "Normal, High"])
        self.assertEqual((found[7]["message"], found[7]["params"]), ("Same task as row {0}.", [2]))
        self.assertEqual(check("tasks", rows(task, {"title": "Plan the team offsite", "assignee": "Chenda Vong", "dueDate": "2027-02-01"}), commit=True)["imported"], 2)
        tasks = self.api("GET", "/bootstrap", cookie=admin)[0]["tasks"]
        receipts = next(item for item in tasks if item["title"] == "Collect January receipts")
        offsite = next(item for item in tasks if item["title"] == "Plan the team offsite")
        self.assertEqual((receipts["assignee"], receipts["priority"], receipts["status"], receipts["dueFullDate"], receipts["clientId"]),
                         ("Veasna Pen", "High", "In Progress", "15 Jan 2027", "SAMPLE-CL-1"))
        self.assertEqual((offsite["clientId"], offsite["clientName"]), ("", "Internal"))
        again = by_row(check("tasks", rows(task, {"title": "Plan the team offsite", "assignee": "Chenda Vong", "dueDate": "01/02/2027"})))
        self.assertEqual((again[2]["message"], again[2]["params"]), ("{0} already has this task, due {1}.", ["Lantern Supply (Sample)", {"date": "15 Jan 2027"}]))
        self.assertEqual(again[3]["params"], [{"t": "Internal"}, {"date": "01 Feb 2027"}])

    def test_management_and_finance_see_distinct_workspace_areas(self):
        admin_data, admin = self.login()
        for role, email in (("Manager", "role-manager@example.com"), ("Finance Employee", "role-finance@example.com")):
            invite, _ = self.api("POST", "/users", {
                "name": role + " Test", "email": email, "role": role, "assignedClients": "SAMPLE-CL-1",
            }, admin, status=201)
            data, cookie = self.api("POST", "/auth/accept", {
                "token": invite["token"], "password": "role-test-password",
            })
            self.assertEqual(data["user"]["permissions"], admin_data["rolePermissions"][role])
            if role == "Manager":
                self.assertEqual(len(data["clients"]), len(admin_data["clients"]))
                self.assertTrue(data["documents"])
                self.api("GET", "/invoices", cookie=cookie, status=403)
            else:
                self.assertEqual([item["id"] for item in data["clients"]], ["SAMPLE-CL-1"])
                self.assertTrue(all(item["clientId"] == "SAMPLE-CL-1" for item in data["invoices"]))
                self.api("GET", "/tasks", cookie=cookie, status=403)
            self.api("GET", "/users", cookie=cookie, status=403)

    def test_primary_contact_switch_keeps_person_ids_and_company_scope(self):
        from crm import telegram_bot
        _, admin = self.login()
        _, manager = self.login("manager@email.com", "manager")
        _, agent = self.login("agent@email.com", "agent")
        _, outsider = self.login("client@email.com", "client")
        booking = self.api("POST", "/reservations", {"fullName": "Original Booker", "email": "booking@example.test",
                           "companyName": "Switch test company", "phoneNumber": "012333456"}, status=201)[0]["reservation"]
        cid = booking["clientId"]
        original = f"primary-{cid}"
        state, portal = self.customer(admin, cid, "colleague-primary@example.test")
        member = state["user"]["id"]
        saved = self.api("POST", "/contacts", {"name": "Saved colleague", "clientId": cid, "email": "other@example.test",
                         "phone": "012333457", "jobTitle": "Director"}, admin, status=201)[0]["contact"]
        staff_path = f"/clients/{cid}/primary-contact"
        portal_path = "/portal/company/primary-contact"
        # A login that is not the primary contact is a user: it cannot make itself the primary contact (the admin).
        self.assertEqual(self.api("GET", portal_path, cookie=portal, status=403)[0]["error"], "Only your company admin can do this.")
        self.api("POST", portal_path, {"userId": member}, portal, status=403)
        self.assertEqual(self.api("GET", staff_path, cookie=admin)[0]["people"],
                         [{"name": "colleague-primary", "userId": member}, {"contactId": saved["id"], "name": "Saved colleague"}])
        self.api("GET", staff_path, cookie=agent, status=403)
        self.api("POST", staff_path, {"contactId": saved["id"]}, portal, status=403)
        self.api("POST", portal_path, {"userId": member}, outsider, status=404)
        with database.get_connection() as conn:
            conn.execute("INSERT INTO telegram_invites (token, contact_id, created_at) VALUES ('switch-test', ?, '')", (original,))
        self.api("POST", staff_path, {"userId": member}, admin)
        state = self.api("GET", "/bootstrap", cookie=portal)[0]
        company = state["company"]
        self.assertEqual((company["contactPerson"], company["email"]), ("colleague-primary", "colleague-primary@example.test"))
        self.assertEqual((state["user"]["companyRole"], company["adminName"]), ("Admin", "colleague-primary"))
        # As the admin it chooses in the portal: only active logins, and nobody else is there yet.
        self.assertEqual(self.api("GET", portal_path, cookie=portal)[0]["people"], [])
        self.api("POST", portal_path, {"contactId": saved["id"]}, portal, status=404)
        self.api("POST", portal_path, {"userId": member}, portal)
        self.api("POST", staff_path, {"contactId": saved["id"]}, manager)
        self.assertEqual(self.api("GET", "/bootstrap", cookie=portal)[0]["user"]["companyRole"], "User")
        self.api("GET", portal_path, cookie=portal, status=403)
        rows = [r for r in self.api("GET", "/contacts", cookie=admin)[0]["contacts"] if r["clientId"] == cid]
        self.assertEqual(len(rows), 3)
        self.assertEqual([r["id"] for r in rows if r["primary"]], [saved["id"]])
        self.assertEqual(next(r for r in rows if r["id"] == original)["name"], "Original Booker")
        self.api("PATCH", "/contacts/" + saved["id"], {"archived": True}, admin, status=400)
        with database.get_connection() as conn:
            self.assertEqual(telegram_bot._contact_by_invite(conn, "switch-test"), original)
            self.assertEqual(telegram_bot._contact_name(conn, original), "Original Booker")
            self.assertEqual(telegram_bot._contact_by_phone(conn, "012333456"), original)
        # Legacy companies can have both the original alias and a saved copy, and
        # the booker's sign-in email can differ from their contact email.
        self.api("POST", "/contacts", {"clientId": cid, "name": "Original Booker", "email": "booking@example.test"}, admin, status=201)
        invitation = self.api("POST", "/users", {"role": "User", "name": "Original Booker", "email": "booker-login@example.test",
                              "customerClientId": cid}, admin, status=201)[0]
        booker, booker_cookie = self.api("POST", "/auth/accept", {"token": invitation["token"], "password": "portal-test-password"})
        self.assertEqual(booker["user"]["companyRole"], "User")
        self.api("POST", staff_path, {"userId": booker["user"]["id"]}, admin)
        company = self.api("GET", "/bootstrap", cookie=portal)[0]["company"]
        self.assertEqual((company["contactPerson"], company["email"]), ("Original Booker", "booking@example.test"))
        selected = [c for c in self.api("GET", "/contacts", cookie=admin)[0]["contacts"] if c["clientId"] == cid and c["primary"]]
        self.assertEqual([c["id"] for c in selected], [original])
        self.assertEqual(self.api("GET", "/bootstrap", cookie=booker_cookie)[0]["user"]["companyRole"], "Admin")

    def test_client_users_tab_lists_portal_accounts_of_visible_companies(self):
        _, admin = self.login()
        agent_data, agent = self.login("agent@email.com", "agent")
        finance_data, finance = self.login("finance@email.com", "finance")
        agent_clients = {item["id"] for item in agent_data["clients"]}
        finance_clients = {item["id"] for item in finance_data["clients"]}
        agent_only = sorted(agent_clients - finance_clients)[0]
        finance_only = sorted(finance_clients - agent_clients)[0]
        suffix = uuid4().hex[:8]
        invited = {}
        for client_id in (agent_only, finance_only):
            result, _ = self.api("POST", "/users", {
                "name": f"Portal {client_id} {suffix}", "email": f"portal-{client_id.lower()}-{suffix}@example.com",
                "role": "User", "customerClientId": client_id,
            }, admin, status=201)
            invited[client_id] = result["user"]["id"]

        # Each account carries only what the tab shows, never staff or credential fields.
        admin_data, _ = self.api("GET", "/bootstrap", cookie=admin)
        accounts = {item["id"]: item for item in admin_data["portalAccounts"]}
        fields = {"id", "initials", "name", "email", "status", "lastLogin", "clientId", "photo", "companyAdmin"}
        self.assertTrue(all(set(item) == fields for item in accounts.values()))
        self.assertEqual(accounts["SAMPLE-CLIENT"]["clientId"], "SAMPLE-CL-1")
        self.assertTrue(accounts["SAMPLE-CLIENT"]["companyAdmin"])
        # The seeded colleague shares Lantern Supply's portal as a User.
        self.assertEqual((accounts["SAMPLE-COLLEAGUE"]["clientId"], accounts["SAMPLE-COLLEAGUE"]["companyAdmin"]), ("SAMPLE-CL-1", False))
        colleague, _ = self.login("colleague@email.com", "colleague")
        self.assertEqual((colleague["user"]["companyRole"], colleague["company"]["adminName"]), ("User", "Malis Heng"))
        self.assertFalse(accounts[invited[agent_only]]["companyAdmin"])
        self.assertEqual(accounts[invited[agent_only]]["status"], "Invited")
        self.assertEqual(accounts[invited[finance_only]]["clientId"], finance_only)

        # Staff without user administration see the accounts of the companies they can open.
        for cookie, own, other in ((agent, agent_only, finance_only), (finance, finance_only, agent_only)):
            data, _ = self.api("GET", "/bootstrap", cookie=cookie)
            visible = {item["id"] for item in data["clients"]}
            ids = {item["id"] for item in data["portalAccounts"]}
            self.assertTrue(all(item["clientId"] in visible for item in data["portalAccounts"]))
            self.assertIn(invited[own], ids)
            self.assertNotIn(invited[other], ids)
            self.api("GET", "/users", cookie=cookie, status=403)

        manager_data, _ = self.login("manager@email.com", "manager")
        self.assertLessEqual(set(invited.values()), {item["id"] for item in manager_data["portalAccounts"]})
        self.assertFalse(any(member["id"] in invited.values() for member in manager_data["users"]))
        portal_data, _ = self.login("client@email.com", "client")
        self.assertFalse(portal_data.get("portalAccounts"))

        # A deleted account leaves the tab.
        self.api("POST", f"/users/{invited[finance_only]}/delete", {}, admin)
        data, _ = self.api("GET", "/bootstrap", cookie=finance)
        self.assertNotIn(invited[finance_only], {item["id"] for item in data["portalAccounts"]})

    def test_portal_company_details_save_contacts_and_queue_legal_changes(self):
        staff, admin = self.login()
        suffix = uuid4().hex[:8]
        before = {item["id"] for item in staff["clients"]}
        staff, _ = self.api("POST", "/clients", {
            "companyName": f"Profile Test Co {suffix}", "registrationNumber": "PT-1", "businessType": "Trading company",
            "contactPerson": "Dara Test", "phone": "012 000 111", "email": f"profile-{suffix}@example.com",
        }, admin, status=201)
        client_id = next(item["id"] for item in staff["clients"] if item["id"] not in before)
        _, colleague = self.customer(admin, client_id, f"profile-user-{suffix}@example.com")
        # Invited with the primary contact's email, this login becomes the company admin.
        portal, customer = self.customer(admin, client_id, f"profile-{suffix}@example.com")
        self.assertEqual(portal["user"]["companyRole"], "Admin")
        self.assertEqual(portal["company"]["registrationNumber"], "PT-1")
        self.assertIsNone(portal["profileRequest"])
        # Colleagues are users: they read the company details but cannot change them.
        colleague_view, _ = self.api("GET", "/bootstrap", cookie=colleague)
        self.assertEqual((colleague_view["user"]["companyRole"], colleague_view["company"]["adminName"]),
                         ("User", f"profile-{suffix}"))
        for path, body in (("/portal/company", {"phone": "099 111 222"}), ("/portal/company/cancel-request", {}),
                           ("/portal/company/logo", {"logo": ""})):
            self.api("PATCH" if path == "/portal/company" else "POST", path, body, colleague, status=403)

        # Contact details save at once; legal details wait for staff.
        new_name = f"Profile Renamed Co {suffix}"
        portal, _ = self.api("PATCH", "/portal/company", {
            "phone": "099 111 222", "address": "No. 5, Street 271", "companyName": new_name, "taxVatTin": "K001-555",
        }, customer)
        self.assertEqual((portal["company"]["phone"], portal["company"]["address"]), ("099 111 222", "No. 5, Street 271"))
        self.assertEqual(portal["company"]["companyName"], f"Profile Test Co {suffix}")
        self.assertEqual(portal["profileRequest"]["status"], "Pending")
        self.assertEqual(portal["profileRequest"]["changes"], {"companyName": new_name, "taxVatTin": "K001-555"})
        for bad in ({"email": "not-an-email"}, {"companyName": " "}, {"phone": 5}, {"address": "x" * 301}):
            self.api("PATCH", "/portal/company", bad, customer, status=400)
        # A legal field sent back at its current value leaves the request; one left out keeps its waiting value.
        portal, _ = self.api("PATCH", "/portal/company", {"taxVatTin": ""}, customer)
        self.assertEqual(portal["profileRequest"]["changes"], {"companyName": new_name})
        request_id = portal["profileRequest"]["id"]

        # Only people who edit client profiles see and answer the request.
        for email, password, sees in (("admin@email.com", "admin", True), ("manager@email.com", "manager", True),
                                      ("agent@email.com", "agent", False), ("finance@email.com", "finance", False)):
            data, cookie = self.login(email, password)
            self.assertEqual(request_id in {item["id"] for item in data["profileRequests"]}, sees, email)
            if not sees:
                self.api("POST", f"/profile-requests/{request_id}/approve", {}, cookie, status=403)
        self.api("POST", f"/profile-requests/{request_id}/approve", {}, customer, status=403)
        self.api("PATCH", "/portal/company", {"phone": "1"}, admin, status=403)

        staff, _ = self.api("POST", f"/profile-requests/{request_id}/approve", {}, admin)
        client = next(item for item in staff["clients"] if item["id"] == client_id)
        self.assertEqual((client["companyName"], client["phone"]), (new_name, "099 111 222"))
        self.assertNotIn(request_id, {item["id"] for item in staff["profileRequests"]})
        self.api("POST", f"/profile-requests/{request_id}/decline", {}, admin, status=400)
        portal, _ = self.api("GET", "/bootstrap", cookie=customer)
        self.assertEqual(portal["company"]["companyName"], new_name)
        self.assertEqual(portal["clients"][0]["companyName"], new_name)
        self.assertEqual(portal["profileRequest"]["status"], "Approved")

        # The customer can withdraw a waiting request; the last answer shows again.
        portal, _ = self.api("PATCH", "/portal/company", {"businessType": "Service company"}, customer)
        self.assertEqual(portal["profileRequest"]["status"], "Pending")
        portal, _ = self.api("POST", "/portal/company/cancel-request", {}, customer)
        self.assertEqual(portal["profileRequest"]["status"], "Approved")
        self.api("POST", "/portal/company/cancel-request", {}, customer, status=404)

        # A declined request leaves the record unchanged and carries the reply.
        portal, _ = self.api("PATCH", "/portal/company", {"registrationNumber": "PT-2"}, customer)
        _, manager = self.login("manager@email.com", "manager")
        staff, _ = self.api("POST", f"/profile-requests/{portal['profileRequest']['id']}/decline",
                            {"response": "Please send the new certificate."}, manager)
        self.assertEqual(next(item for item in staff["clients"] if item["id"] == client_id)["registrationNumber"], "PT-1")
        portal, _ = self.api("GET", "/bootstrap", cookie=customer)
        self.assertEqual((portal["profileRequest"]["status"], portal["profileRequest"]["response"]),
                         ("Declined", "Please send the new certificate."))
        self.assertEqual(portal["company"]["registrationNumber"], "PT-1")

    def test_profile_pictures_and_company_logos_follow_access(self):
        from io import BytesIO
        from PIL import Image

        def png(size, colour):
            output = BytesIO()
            Image.new("RGB", size, colour).save(output, format="PNG")
            return base64.b64encode(output.getvalue()).decode()

        def picture(path, cookie, status=200):
            data, _ = self.api("GET", path.split("?")[0], cookie=cookie, status=status)
            return base64.b64decode(data["fileData"]) if status == 200 else None

        staff, admin = self.login()
        agent_data, agent = self.login("agent@email.com", "agent")
        agent_clients = {item["id"] for item in agent_data["clients"]}
        hidden = next(item["id"] for item in staff["clients"] if item["id"] not in agent_clients)
        suffix = uuid4().hex[:8]
        _, portal = self.company_admin(admin, hidden, f"photo-{suffix}@example.com")
        _, other_portal = self.customer(admin, sorted(agent_clients)[0], f"photo-other-{suffix}@example.com")

        # Each account sets its own picture; staff then see it next to that account.
        self.api("PATCH", "/me/settings", {"profilePhoto": png((400, 300), "red")}, portal)
        self.api("PATCH", "/me/settings", {"profilePhoto": png((300, 300), "blue")}, admin)
        staff, _ = self.api("GET", "/bootstrap", cookie=admin)
        account = next(item for item in staff["portalAccounts"] if item["name"] == f"photo-{suffix}")
        admin_user = next(item for item in staff["users"] if item["email"] == "admin@email.com")
        self.assertTrue(account["photo"].startswith(f"/photos/users/{account['id']}?v="))
        self.assertEqual(staff["staffPhotos"][admin_user["name"]], admin_user["photo"])
        image = Image.open(BytesIO(picture(account["photo"], admin)))
        self.assertEqual((image.format, image.size), ("WEBP", (256, 256)))

        # A portal account's picture follows company access; staff pictures are visible to everyone signed in.
        picture(account["photo"], agent, status=404)
        picture(account["photo"], other_portal, status=404)
        picture(account["photo"], portal)
        picture(admin_user["photo"], portal)
        picture(admin_user["photo"], agent)
        agent_view, _ = self.api("GET", "/bootstrap", cookie=agent)
        self.assertNotIn(account["id"], {item["id"] for item in agent_view["portalAccounts"]})
        self.assertIn(admin_user["name"], agent_view["staffPhotos"])

        # Company logos: staff who edit clients and the company's admin in the portal set them.
        self.api("POST", f"/clients/{hidden}/logo", {"logo": png((600, 150), "green")}, agent, status=403)
        self.api("POST", f"/clients/{hidden}/logo", {}, admin, status=400)
        self.api("POST", f"/clients/{hidden}/logo", {"logo": "bm90IGFuIGltYWdl"}, admin, status=400)
        staff, _ = self.api("POST", f"/clients/{hidden}/logo", {"logo": png((600, 150), "green")}, admin)
        logo = next(item for item in staff["clients"] if item["id"] == hidden)["logo"]
        self.assertTrue(logo.startswith(f"/photos/clients/{hidden}?v="))
        wide = Image.open(BytesIO(picture(logo, admin))).convert("RGB")
        self.assertEqual(wide.size, (256, 256))
        self.assertEqual(wide.getpixel((128, 4)), (255, 255, 255))  # a wide logo keeps its shape on white
        self.assertGreater(wide.getpixel((128, 128))[1], 100)
        self.assertEqual(staff["activities"][0]["actor"], admin_user["name"])
        picture(logo, agent, status=404)
        picture(logo, other_portal, status=404)
        portal_data, _ = self.api("POST", "/portal/company/logo", {"logo": png((200, 200), "purple")}, portal)
        self.assertEqual(portal_data["company"]["logo"], portal_data["clients"][0]["logo"])
        self.assertNotEqual(portal_data["company"]["logo"], logo)
        picture(portal_data["company"]["logo"], portal)
        portal_data, _ = self.api("POST", "/portal/company/logo", {"logo": ""}, portal)
        self.assertEqual(portal_data["company"]["logo"], "")
        self.api("GET", f"/photos/clients/{hidden}", cookie=portal, status=404)
        self.api("POST", "/portal/company/logo", {"logo": ""}, admin, status=403)

        # Messages carry the sender's picture.
        thread_id = self.api("POST", "/chat", {"clientId": hidden}, portal)[0]["thread"]["id"]
        self.api("POST", f"/chat/{thread_id}/messages", {"body": "Hello", "requestId": f"photo-message-{suffix}"}, portal)
        detail, _ = self.api("GET", f"/chat/{thread_id}", cookie=admin)
        self.assertEqual(detail["messages"][-1]["senderPhoto"], account["photo"])

    def test_completed_service_can_reopen_one_milestone(self):
        staff, admin = self.login()
        service = next(item for item in staff["engagements"] if item["status"] == "Completed")
        path = f"/engagements/{service['id']}/progress"
        data, _ = self.api("PATCH", path, {"stageId": "delivery", "status": "In Progress"}, admin)
        service = next(item for item in data["engagements"] if item["id"] == service["id"])
        self.assertEqual((service["status"], service["progress"]["percent"]), ("Active", 75))
        data, _ = self.api("PATCH", path, {"stageId": "delivery", "status": "Completed"}, admin)
        service = next(item for item in data["engagements"] if item["id"] == service["id"])
        self.assertEqual((service["status"], service["progress"]["percent"]), ("Completed", 100))

    def test_email_campaigns_send_each_recipient_through_stalwart_smtp(self):
        import smtplib

        _, agent = self.login("agent@email.com", "agent")
        _, admin = self.login()
        self.api("GET", "/admin/email/default", cookie=admin, status=404)
        self.api("GET", "/admin/email/cloudflare", cookie=admin, status=404)

        run = uuid4().hex[:8]
        people = []
        for name in ("Accepted", "Refused", "Dropped", "After"):
            record, _ = self.api("POST", "/contacts", {
                "name": f"Smtp {name} {run}", "clientId": "SAMPLE-CL-1", "email": f"{name.lower()}-{run}@example.com",
            }, admin, status=201)
            people.append(record["contact"])
        created, _ = self.api("POST", "/campaigns", {
            "name": f"Year-end\nchecklist {run}", "channel": "Email",
            "message": "Please send your year-end documents.", "contactIds": [person["id"] for person in people],
        }, admin, status=201)
        campaign_id = created["campaign"]["id"]
        send_path = f"/campaigns/{campaign_id}/send"
        self.api("POST", send_path, {}, admin, status=400)  # still a draft
        self.api("PATCH", f"/campaigns/{campaign_id}", {"action": "start"}, admin)
        self.api("POST", send_path, {}, agent, status=403)

        env = {
            "HELOT_STALWART_SMTP_HOST": "mail.example.test", "HELOT_STALWART_SMTP_PORT": "465",
            "HELOT_STALWART_SMTP_SECURITY": "tls", "HELOT_STALWART_SMTP_PASSWORD": "mock-mail-password",
            "HELOT_STALWART_SMTP_CA_PEM": "",
        }
        with patch.dict(os.environ, env):
            self.api("POST", "/admin/email/stalwart/disconnect", {}, admin)
            missing, _ = self.api("POST", send_path, {}, admin, status=400)
            self.assertIn("Mailbox server (Stalwart)", missing["error"])
            self.api("PUT", "/admin/email/stalwart", {"username": "crm@example.test", "senderEmail": "office@example.test"}, admin)

            sessions, messages = [], []

            class FakeSmtp:
                def __init__(self, host, port, timeout, context):
                    sessions.append((host, port, timeout, context.check_hostname))
                    self.logins = []

                def __enter__(self):
                    return self

                def __exit__(self, *exc):
                    return False

                def login(self, username, password):
                    self.logins.append((username, password))

                def send_message(self, message, from_addr, to_addrs):
                    messages.append((message, from_addr, to_addrs))
                    to = to_addrs[0]
                    if to.startswith("refused-"):
                        raise smtplib.SMTPRecipientsRefused({to: (550, b"No such user")})
                    if to.startswith("dropped-"):
                        raise smtplib.SMTPServerDisconnected("lost")
                    return {}

            with patch("crm.stalwart_settings.smtplib.SMTP_SSL", FakeSmtp):
                result, _ = self.api("POST", send_path, {}, admin)
            self.assertEqual((result["result"]["sent"], result["result"]["failed"]), (2, 2))
            # One session, reopened only after the dropped connection.
            self.assertEqual(sessions, [("mail.example.test", 465, 20, True)] * 2)
            message, from_addr, to_addrs = messages[0]
            self.assertEqual((from_addr, to_addrs), ("office@example.test", [people[0]["email"]]))
            self.assertEqual((message["From"], message["To"]), ("office@example.test", people[0]["email"]))
            self.assertEqual(message["Subject"], f"Year-end checklist {run}")
            self.assertEqual(message.get_content().strip(), "Please send your year-end documents.")
            self.assertTrue(message["Message-ID"].endswith("@example.test>"))
            statuses = {item["contactId"]: item["status"] for item in result["result"]["campaign"]["recipients"]}
            self.assertEqual([statuses[person["id"]] for person in people], ["Sent", "Pending", "Pending", "Sent"])
            self.assertEqual(result["result"]["campaign"]["history"][0]["detail"], "2 sent, 2 failed via Stalwart")

            # A repeated send never emails someone who already received the message.
            messages.clear()
            with patch("crm.stalwart_settings.smtplib.SMTP_SSL", FakeSmtp):
                self.api("POST", send_path, {}, admin)
            self.assertEqual(sorted(item[2][0] for item in messages), sorted([people[1]["email"], people[2]["email"]]))

            class BadLogin(FakeSmtp):
                def login(self, username, password):
                    raise smtplib.SMTPAuthenticationError(535, b"Invalid credentials")

            with patch("crm.stalwart_settings.smtplib.SMTP_SSL", BadLogin):
                refused, _ = self.api("POST", send_path, {}, admin, status=400)
            self.assertIn("rejected the SMTP login", refused["error"])
            self.api("POST", "/admin/email/stalwart/disconnect", {}, admin)

        run_sms = uuid4().hex[:8]
        sms, _ = self.api("POST", "/campaigns", {"name": f"SMS {run_sms}", "channel": "SMS", "contactIds": []}, admin, status=201)
        self.api("POST", f"/campaigns/{sms['campaign']['id']}/send", {}, admin, status=400)

    def test_stalwart_configuration_checks_tls_login_without_sending_mail(self):
        path = "/admin/email/stalwart"
        self.api("GET", path, status=401)
        _, agent = self.login("agent@email.com", "agent")
        self.api("GET", path, cookie=agent, status=403)
        self.api("POST", path + "/check", {}, agent, status=403)
        _, admin = self.login()
        config = {"username": "crm@example.test", "senderEmail": "crm@example.test"}
        env = {
            "HELOT_STALWART_SMTP_HOST": "mail.example.test",
            "HELOT_STALWART_SMTP_PORT": "587",
            "HELOT_STALWART_SMTP_SECURITY": "starttls",
            "HELOT_STALWART_SMTP_PASSWORD": "mock-mail-password",
            "HELOT_STALWART_SMTP_CA_PEM": "",
        }
        self.api("PUT", path, {**config, "username": "user\nname"}, admin, status=400)
        with patch.dict(os.environ, env):
            settings, _ = self.api("PUT", path, {**config, "host": "payload.example.test"}, admin)
            self.assertEqual(settings, {
                **config, "host": "mail.example.test", "port": "587",
                "security": "starttls", "passwordConfigured": True,
            })
            with patch("crm.stalwart_settings.smtplib.SMTP") as smtp:
                connection = smtp.return_value.__enter__.return_value
                result, _ = self.api("POST", path + "/check", {}, admin)
                self.assertEqual(result, {"authenticated": True})
                smtp.assert_called_once_with("mail.example.test", 587, timeout=6)
                self.assertEqual([call[0] for call in connection.method_calls], ["ehlo", "starttls", "ehlo", "login"])
                self.assertTrue(connection.starttls.call_args.kwargs["context"].check_hostname)
                connection.login.assert_called_once_with("crm@example.test", "mock-mail-password")
            self.api("POST", path + "/disconnect", {}, admin)
            self.api("POST", path + "/check", {}, admin, status=400)

    @staticmethod
    def _telegram_launch(token, user_id=777000123, first_name="Dara", signed_at=None, tamper=None):
        import hashlib
        import hmac
        import time
        from urllib.parse import urlencode
        fields = {
            "auth_date": str(int(time.time()) if signed_at is None else signed_at),
            "query_id": "AAHtest",
            "user": json.dumps({"id": user_id, "first_name": first_name}, separators=(",", ":")),
        }
        check = "\n".join(f"{key}={value}" for key, value in sorted(fields.items()))
        secret = hmac.new(b"WebAppData", token.encode(), hashlib.sha256).digest()
        fields["hash"] = hmac.new(secret, check.encode(), hashlib.sha256).hexdigest()
        if tamper:
            fields.update(tamper)
        return urlencode(fields)

    def test_telegram_notifications_reach_the_right_people_and_can_be_turned_off(self):
        import time
        from crm import telegram_alerts, telegram_bot
        from crm.telegram import TelegramError
        _, admin = self.login()
        _, agent = self.login("agent@email.com", "agent")
        _, finance = self.login("finance@email.com", "finance")
        suffix = uuid4().hex[:8]
        client_id = self.new_company(admin, f"Alert Co {suffix}", "Sophal Lead", f"alert-lead-{suffix}@example.com")
        state, portal = self.customer(admin, client_id, f"alert-one-{suffix}@example.com")
        _, outsider = self.customer(admin, "SAMPLE-CL-4", f"alert-other-{suffix}@example.com")
        base = int(suffix, 16)
        chats = {name: str(base * 10 + n) for n, name in enumerate(("admin", "agent", "finance", "portal", "outsider"))}
        cookies = {"admin": admin, "agent": agent, "finance": finance, "portal": portal, "outsider": outsider}
        path = "/me/telegram"

        def say(who, text):
            chat = int(chats[who])
            with database.get_connection() as conn:
                return telegram_bot.process_updates(conn, [{"update_id": 1, "message": {
                    "chat": {"id": chat, "type": "private"}, "from": {"id": chat, "first_name": who.title()}, "text": text}}])

        def queued():
            """What waits, as {who: [kinds]}; clears it."""
            with database.get_connection() as conn:
                rows = conn.execute("""SELECT a.chat_id, q.kind FROM telegram_alert_queue q
                    JOIN telegram_alerts a ON a.user_id = q.user_id ORDER BY q.id""").fetchall()
                conn.execute("DELETE FROM telegram_alert_queue")
            names = {chat: who for who, chat in chats.items()}
            result = {}
            for row in rows:
                result.setdefault(names[row["chat_id"]], []).append(row["kind"])
            return result

        with patch("crm.telegram.current_token", return_value=""):
            self.assertFalse(self.api("GET", path, cookie=portal)[0]["available"])
            self.api("POST", f"{path}/connect", {}, portal, status=400)
        with patch("crm.telegram.current_token", return_value="5151:test"), patch("crm.telegram.call") as call:
            telegram_bot.remember_bot("5151", "alert_bot")
            self.api("GET", path, status=401)
            self.assertEqual(self.api("GET", path, cookie=portal)[0],
                             {"available": True, "connected": False, "enabled": False, "telegramName": "", "messages": True})
            self.api("PUT", path, {"enabled": True}, portal, status=400)
            links = {}
            for who, cookie in cookies.items():
                link = self.api("POST", f"{path}/connect", {}, cookie)[0]["link"]
                self.assertTrue(link.startswith("https://t.me/alert_bot?start="))
                links[who] = link.partition("start=")[2]
                self.assertEqual(len(say(who, f"/start {links[who]}")), 1)
            self.assertEqual(self.api("GET", path, cookie=portal)[0],
                             {"available": True, "connected": True, "enabled": True, "telegramName": "Portal", "messages": True})
            with database.get_connection() as conn:
                # The link works once, staff do not become campaign subscribers, and only a hash was stored.
                self.assertIsNone(telegram_alerts.accept_link(conn, links["portal"], chats["outsider"], "X"))
                self.assertFalse(conn.execute("SELECT 1 FROM telegram_subscribers WHERE chat_id = ANY(?)", (list(chats.values()),)).fetchone())
            # Opening the used link again changes nothing for staff: they stay connected, and are no subscriber.
            self.assertEqual(say("admin", f"/start {links['admin']}")[0]["text"], telegram_alerts.text("turned_on", ""))
            with database.get_connection() as conn:
                self.assertFalse(conn.execute("SELECT 1 FROM telegram_subscribers WHERE chat_id = ANY(?)", (list(chats.values()),)).fetchone())
                conn.execute("INSERT INTO telegram_alert_links (user_id, token_hash, expires_at) VALUES (?, ?, ?)",
                             (state["user"]["id"], telegram_alerts._hash("expired-link"), int(time.time()) - 1))
                self.assertIsNone(telegram_alerts.accept_link(conn, "expired-link", chats["portal"], "X"))
                conn.execute("DELETE FROM telegram_alert_links")
            queued()

            # Tasks reach the person they are assigned to, never the person assigning them.
            task = {"title": "File the return", "clientId": client_id, "assignee": "Veasna Pen", "dueDate": "2030-01-15"}
            self.api("POST", "/tasks", task, admin, status=201)
            self.assertEqual(queued(), {"agent": ["task_assigned"]})
            me = self.api("GET", "/bootstrap", cookie=admin)[0]["user"]["name"]
            self.api("POST", "/tasks", {**task, "assignee": me}, admin, status=201)
            self.assertEqual(queued(), {})

            # Billing: the company hears about its invoice and payment, other companies and roles do not.
            invoices = self.api("POST", "/invoices", {"clientId": client_id, "lines": [{"description": "Setup", "amount": 50}]}, admin, status=201)[0]["invoices"]
            invoice_id = next(item["id"] for item in invoices if item["clientId"] == client_id)
            self.assertEqual(queued(), {"portal": ["invoice_issued"]})
            self.api("POST", f"/invoices/{invoice_id}/payments", {"paymentType": "Full", "method": "Cash"}, admin)
            self.assertEqual(queued(), {"portal": ["payment_received"]})

            # Requests go to staff who can answer them and see the client; the answer goes back.
            service = self.api("GET", "/bootstrap", cookie=portal)[0]["services"][0]
            request = self.api("POST", "/portal/service-requests", {"serviceId": service["id"]}, portal, status=201)[0]["serviceRequests"][0]
            self.assertEqual(queued(), {"admin": ["service_requested"]})
            self.api("POST", f"/service-requests/{request['id']}/decline", {"response": "Later"}, admin)
            self.assertEqual(queued(), {"portal": ["service_declined"]})

            # Messages: one notification for a burst, none once the conversation is open, and no message text in it.
            thread = self.api("POST", "/chat", {"clientId": client_id}, portal)[0]["thread"]["id"]
            for body in ("SECRET one", "SECRET two"):
                self.api("POST", f"/chat/{thread}/messages", {"body": body}, portal)
            with database.get_connection() as conn:
                rows = conn.execute("SELECT * FROM telegram_alert_queue").fetchall()
                self.assertEqual([row["kind"] for row in rows], ["client_message"])
                self.assertNotIn("SECRET", rows[0]["details"])
                self.assertGreater(rows[0]["send_at"], rows[0]["created_at"])
            self.api("GET", f"/chat/{thread}", cookie=admin)
            self.assertEqual(queued(), {})
            self.api("POST", f"/chat/{thread}/messages", {"body": "Hello"}, admin)
            self.assertEqual(queued(), {"portal": ["message"]})
            # An agent hears from clients once they are assigned to them.
            self.api("PATCH", f"/clients/{client_id}", {"assignedManager": "Veasna Pen"}, admin)
            queued()
            self.api("POST", f"/chat/{thread}/messages", {"body": "Hello again"}, portal)
            self.assertEqual({who: kinds for who, kinds in queued().items()}, {"admin": ["client_message"], "agent": ["client_message"]})

            # The public form reaches the people who manage consultations.
            self.api("POST", "/reservations", {"fullName": "Alert Visitor", "email": f"visitor-{suffix}@example.com",
                                               "phoneNumber": "012 000 000", "companyName": f"Visitor {suffix}"}, status=201)
            self.assertEqual(queued(), {"admin": ["consultation"]})

            # Sending: the person's language, a button when the CRM has a public address, and the row is gone.
            def invoice():
                self.api("POST", "/invoices", {"clientId": client_id, "dueDate": "2030-02-03",
                                               "lines": [{"description": "More", "amount": 1200}]}, admin, status=201)
            self.api("PATCH", "/me/settings", {"language": "zh-CN"}, portal)
            invoice()
            call.reset_mock()
            self.assertEqual(telegram_alerts.deliver_due("5151:test"), 1)
            sent = call.call_args.args[2]
            self.assertEqual(sent["chat_id"], chats["portal"])
            self.assertIn("$1,200.00 · 截止 2030年2月3日", sent["text"])
            self.assertNotIn("reply_markup", sent)
            self.assertEqual(telegram_alerts.deliver_due("5151:test"), 0)
            with database.get_connection() as conn:
                before = conn.execute("SELECT url FROM telegram_app_settings").fetchone()
                conn.execute("INSERT INTO telegram_app_settings (singleton, url) VALUES (TRUE, 'https://crm.example.com') "
                             "ON CONFLICT (singleton) DO UPDATE SET url = excluded.url")
            invoice()
            telegram_alerts.deliver_due("5151:test")
            self.assertEqual(call.call_args.args[2]["reply_markup"]["inline_keyboard"][0][0]["web_app"]["url"],
                             "https://crm.example.com/tg?to=%2Fportal%2Finvoices")
            # A refused button is left out; an outage keeps the notification for later.
            invoice()
            call.side_effect = [TelegramError("invalid"), {"message_id": 1}]
            self.assertEqual(telegram_alerts.deliver_due("5151:test"), 1)
            self.assertNotIn("reply_markup", call.call_args.args[2])
            invoice()
            call.side_effect = TelegramError("unavailable")
            with self.assertRaises(TelegramError):
                telegram_alerts.deliver_due("5151:test")
            call.side_effect = None
            self.assertEqual(telegram_alerts.deliver_due("5151:test"), 0)
            with database.get_connection() as conn:
                conn.execute("UPDATE telegram_alert_queue SET send_at = now()")
            self.assertEqual(telegram_alerts.deliver_due("5151:test"), 1)
            with database.get_connection() as conn:
                conn.execute("DELETE FROM telegram_app_settings")
                if before:
                    conn.execute("INSERT INTO telegram_app_settings (singleton, url) VALUES (TRUE, ?)", (before["url"],))

            # Off in Settings: nothing is queued, and what waited is dropped. Turning on sends a test message.
            invoice()
            self.assertFalse(self.api("PUT", path, {"enabled": False}, portal)[0]["enabled"])
            invoice()
            self.assertEqual(queued(), {})
            self.api("PUT", path, {"enabled": "yes"}, portal, status=400)
            call.side_effect = TelegramError("blocked")
            self.api("PUT", path, {"enabled": True}, portal, status=400)
            call.side_effect = None
            self.assertTrue(self.api("PUT", path, {"enabled": True}, portal)[0]["enabled"])
            # /stop and /start in the bot work the same switch, for clients and staff.
            for who in ("portal", "admin"):
                say(who, "/stop")
                self.assertFalse(self.api("GET", path, cookie=cookies[who])[0]["enabled"])
                say(who, "/start")
                self.assertTrue(self.api("GET", path, cookie=cookies[who])[0]["enabled"])
            # Blocking the bot turns them off.
            invoice()
            call.side_effect = TelegramError("blocked")
            self.assertEqual(telegram_alerts.deliver_due("5151:test"), 0)
            call.side_effect = None
            self.assertEqual(self.api("GET", path, cookie=portal)[0]["enabled"], False)
            self.api("PUT", path, {"enabled": True}, portal)
            # A deactivated account hears nothing more, even what was already waiting.
            invoice()
            self.api("PATCH", f"/users/{state['user']['id']}", {"status": "Inactive"}, admin)
            call.reset_mock()
            self.assertEqual(telegram_alerts.deliver_due("5151:test"), 0)
            call.assert_not_called()
            self.assertFalse(self.api("POST", f"{path}/disconnect", {}, admin)[0]["connected"])
            with database.get_connection() as conn:
                conn.execute("DELETE FROM telegram_alert_queue")
                conn.execute("DELETE FROM telegram_alerts")
                conn.execute("DELETE FROM telegram_chat_messages WHERE chat_id = ANY(?)", (list(chats.values()),))
                conn.execute("DELETE FROM telegram_subscribers WHERE chat_id = ANY(?)", (list(chats.values()),))
            telegram_bot.forget_bot()

    def test_telegram_notification_texts_are_complete(self):
        from string import Formatter
        from crm import telegram_alerts
        fields = lambda text: sorted(name for _, name, _, _ in Formatter().parse(text) if name)
        for kind, texts in telegram_alerts.TEXT.items():
            self.assertEqual(len(texts), 3, kind)
            self.assertEqual(len({tuple(fields(text)) for text in texts}), 1, kind)
            for language in telegram_alerts.LANGUAGES:
                telegram_alerts.text(kind, language, **{name: "15 Jan 2030" for name in fields(texts[0])})

    def test_telegram_mini_app_verifies_launch_data_links_accounts_and_signs_in(self):
        import time
        token = "123456:" + "A" * 35
        _, admin = self.login()
        with TemporaryDirectory() as directory, patch.dict(os.environ, {
            "HELOT_TELEGRAM_TOKEN_FILE": str(Path(directory) / "telegram-token"), "HELOT_TELEGRAM_BOT_TOKEN": "",
        }):
            refused, _ = self.api("POST", "/telegram/app/session", {"initData": self._telegram_launch(token)}, status=400)
            self.assertIn("not set up", refused["error"])
            os.environ["HELOT_TELEGRAM_BOT_TOKEN"] = token
            relaunch = "Close the app and open it again from the Telegram bot."
            for bad in (
                self._telegram_launch(token, tamper={"user": json.dumps({"id": 1, "first_name": "Mallory"})}),
                self._telegram_launch("999:" + "B" * 35),
                self._telegram_launch(token, signed_at=int(time.time()) - 3 * 24 * 3600),
                self._telegram_launch(token) + "&auth_date=1",
            ):
                failed, _ = self.api("POST", "/telegram/app/session", {"initData": bad}, status=400)
                self.assertEqual(failed["error"], relaunch)
            self.api("POST", "/telegram/app/session", {"initData": ""}, status=400)

            first = self._telegram_launch(token)
            unlinked, cookie = self.api("POST", "/telegram/app/session", {"initData": first})
            self.assertEqual((unlinked, cookie), ({"linked": False, "firstName": "Dara"}, ""))
            self.api("POST", "/telegram/app/link", {"initData": first, "email": "agent@email.com", "password": "wrong"}, status=401)
            linked, agent = self.api("POST", "/telegram/app/link", {"initData": first, "email": "agent@email.com", "password": "agent"})
            self.assertTrue(linked["linked"])
            self.assertEqual(linked["user"]["email"], "agent@email.com")
            self.assertTrue(agent)
            self.api("GET", "/bootstrap", cookie=agent)

            # A linked Telegram account opens a session without a password.
            again, session = self.api("POST", "/telegram/app/session", {"initData": self._telegram_launch(token)})
            self.assertEqual(again["user"]["email"], "agent@email.com")
            self.assertNotEqual(session, agent)
            status, _, headers = dispatch("POST", "/api/telegram/app/session", "application/json",
                                          json.dumps({"initData": self._telegram_launch(token)}).encode(), "", True)
            self.assertEqual(status, 200)
            self.assertIn("SameSite=None; Secure; Partitioned", headers["Set-Cookie"])
            status, _, headers = dispatch("POST", "/api/auth/login", "application/json",
                                          json.dumps({"email": "agent@email.com", "password": "agent"}).encode(), "", True)
            self.assertIn("SameSite=Lax; Secure", headers["Set-Cookie"])

            # Linking the same Telegram account to a customer moves the link, and the customer opens the portal.
            self.customer(admin, "SAMPLE-CL-2", "telegram-portal@example.com")
            moved, _ = self.api("POST", "/telegram/app/link", {
                "initData": self._telegram_launch(token), "email": "telegram-portal@example.com", "password": "portal-test-password",
            })
            self.assertTrue(moved["user"]["permissions"]["portalAccess"])
            portal, portal_cookie = self.api("POST", "/telegram/app/session", {"initData": self._telegram_launch(token)})
            self.assertEqual(portal["user"]["email"], "telegram-portal@example.com")
            # A second Telegram account for the same customer replaces the first link.
            second = self._telegram_launch(token, user_id=888000999, first_name="Sok")
            self.api("POST", "/telegram/app/link", {"initData": second, "email": "telegram-portal@example.com", "password": "portal-test-password"})
            dropped, _ = self.api("POST", "/telegram/app/session", {"initData": self._telegram_launch(token)})
            self.assertFalse(dropped["linked"])

            # Signing out of the app unlinks Telegram and ends the session.
            _, second_cookie = self.api("POST", "/telegram/app/session", {"initData": self._telegram_launch(token, user_id=888000999)})
            alerts = self.api("GET", "/me/telegram", cookie=second_cookie)[0]
            self.assertEqual((alerts["connected"], alerts["enabled"], alerts["telegramName"]), (True, True, "Sok"))
            self.api("POST", "/telegram/app/unlink", {}, second_cookie)
            self.api("GET", "/bootstrap", cookie=second_cookie, status=401)
            gone, _ = self.api("POST", "/telegram/app/session", {"initData": self._telegram_launch(token, user_id=888000999)})
            self.assertFalse(gone["linked"])
            self.api("POST", "/telegram/app/unlink", {}, status=401)
            self.api("GET", "/bootstrap", cookie=portal_cookie)

    def test_telegram_mini_app_settings_publish_the_menu_button(self):
        path = "/admin/telegram/app"
        self.api("GET", path, status=401)
        _, agent = self.login("agent@email.com", "agent")
        self.api("GET", path, cookie=agent, status=403)
        self.api("PUT", path, {"publicUrl": "https://crm.example.com"}, agent, status=403)
        _, admin = self.login()
        empty, _ = self.api("GET", path, cookie=admin)
        self.assertEqual((empty["publicUrl"], empty["appUrl"]), ("", ""))
        for bad in ("http://crm.example.com", "https://localhost", "https://10.0.0.8", "https://[::1]",
                    "https://user:secret@crm.example.com", "https://crm", "https://crm.example.com/?next=1", "crm.example.com", 5):
            self.api("PUT", path, {"publicUrl": bad}, admin, status=400)
        token = "123456:" + "A" * 35
        with TemporaryDirectory() as directory, patch.dict(os.environ, {
            "HELOT_TELEGRAM_TOKEN_FILE": str(Path(directory) / "telegram-token"), "HELOT_TELEGRAM_BOT_TOKEN": "",
        }):
            missing, _ = self.api("PUT", path, {"publicUrl": "https://crm.example.com"}, admin, status=400)
            self.assertIn("bot token", missing["error"])
            os.environ["HELOT_TELEGRAM_BOT_TOKEN"] = token
            calls = []
            with patch("crm.telegram.call", side_effect=lambda *args, **kwargs: calls.append(args) or True):
                saved, _ = self.api("PUT", path, {"publicUrl": " https://CRM.Example.com:443/ "}, admin)
                self.assertEqual((saved["publicUrl"], saved["appUrl"]), ("https://crm.example.com", "https://crm.example.com/tg"))
                self.assertEqual(calls[-1], (token, "setChatMenuButton", {"menu_button": {
                    "type": "web_app", "text": "Open CRM", "web_app": {"url": "https://crm.example.com/tg"},
                }}))
            from crm.telegram import TelegramError
            with patch("crm.telegram.call", side_effect=TelegramError("invalid")):
                refused, _ = self.api("PUT", path, {"publicUrl": "https://other.example.com"}, admin, status=400)
                self.assertIn("did not accept", refused["error"])
            kept, _ = self.api("GET", path, cookie=admin)
            self.assertEqual(kept["publicUrl"], "https://crm.example.com")
            with patch("crm.telegram.call", side_effect=lambda *args, **kwargs: calls.append(args) or True):
                cleared, _ = self.api("POST", path + "/disconnect", {}, admin)
                self.assertEqual(calls[-1], (token, "setChatMenuButton", {"menu_button": {"type": "default"}}))
            self.assertEqual(cleared["appUrl"], "")

    def test_telegram_settings_and_campaign_recipients(self):
        path = "/admin/telegram"
        self.api("GET", path, status=401)
        _, agent = self.login("agent@email.com", "agent")
        self.api("GET", path, cookie=agent, status=403)
        self.api("POST", path + "/check", {}, agent, status=403)
        _, admin = self.login()
        with TemporaryDirectory() as directory:
            token_path = Path(directory) / "telegram-token"
            with patch.dict(os.environ, {
                "HELOT_TELEGRAM_TOKEN_FILE": str(token_path),
                "HELOT_TELEGRAM_BOT_TOKEN": "",
            }):
                self._verify_telegram_token_settings(path, admin, agent, token_path)

        contact = {"name": "Telegram Campaign Contact", "clientId": "SAMPLE-CL-1", "telegramUsername": "@Example_Tg"}
        self.api("POST", "/contacts", {**contact, "telegramUsername": "t.me/Example_Tg"}, admin, status=400)
        record, _ = self.api("POST", "/contacts", contact, admin, status=201)
        self.assertEqual(record["contact"]["telegramUsername"], "Example_Tg")
        contact_id = record["contact"]["id"]
        duplicate, _ = self.api("POST", "/contacts", {
            **contact, "name": "Duplicate Telegram Recipient", "telegramUsername": "example_tg",
        }, admin, status=201)
        self.api("POST", "/campaigns", {
            "name": "Duplicate Telegram campaign", "channel": "Telegram",
            "contactIds": [contact_id, duplicate["contact"]["id"]],
        }, admin, status=400)
        invited, _ = self.api("POST", "/campaigns", {
            "name": "Recipient without Telegram", "channel": "Telegram", "contactIds": ["primary-SAMPLE-CL-1"],
        }, admin, status=201)
        # Contacts without a usable number or username can still be invited to start the bot.
        self.assertEqual(
            [(item["destination"], item["telegramChatReady"]) for item in invited["campaign"]["recipients"]],
            [("", False)],
        )
        created, _ = self.api("POST", "/campaigns", {
            "name": "Telegram campaign", "channel": "Telegram", "contactIds": [contact_id],
        }, admin, status=201)
        campaign = created["campaign"]
        self.assertEqual(campaign["recipients"][0]["destination"], "@Example_Tg")
        campaign_path = f"/campaigns/{campaign['id']}"
        started, _ = self.api("PATCH", campaign_path, {"action": "start"}, admin)
        self.assertEqual(started["campaign"]["status"], "In Progress")
        self.api("PATCH", f"{campaign_path}/recipients/{contact_id}", {"status": "Sent"}, admin)
        completed, _ = self.api("PATCH", campaign_path, {"action": "complete"}, admin)
        self.assertEqual(completed["campaign"]["status"], "Completed")

    def test_telegram_phone_recipients_normalize_and_stay_scoped(self):
        _, admin = self.login()
        _, agent = self.login("agent@email.com", "agent")
        contact = {"name": "Phone-only recipient", "clientId": "SAMPLE-CL-4", "phone": "០១២ ៣៤៥ ៦៧៨"}
        record, _ = self.api("POST", "/contacts", contact, admin, status=201)
        phone_contact = record["contact"]
        self.assertEqual(phone_contact["telegramDestination"], "+85512345678")
        self.assertEqual(phone_contact["telegramUsername"], "")
        outsider_contacts, _ = self.api("GET", "/contacts", cookie=agent)
        self.assertNotIn(phone_contact["id"], {item["id"] for item in outsider_contacts["contacts"]})

        alternate, _ = self.api("POST", "/contacts", {
            **contact, "name": "Same phone, international", "phone": "00855 (0)12-345-678",
            "telegramUsername": "Second_Tg",
        }, admin, status=201)
        self.assertEqual(alternate["contact"]["telegramDestination"], "+85512345678")
        self.api("POST", "/campaigns", {
            "name": "Duplicate phone recipients", "channel": "Telegram",
            "contactIds": [phone_contact["id"], alternate["contact"]["id"]],
        }, admin, status=400)

        self.api("PATCH", "/clients/SAMPLE-CL-7", {"phone": "+1 (202) 555-0123"}, admin)
        primary = "primary-SAMPLE-CL-7"
        created, _ = self.api("POST", "/campaigns", {
            "name": "Telegram phone outreach", "channel": "Telegram",
            "contactIds": [phone_contact["id"], primary],
        }, admin, status=201)
        campaign = created["campaign"]
        self.assertEqual(
            {recipient["contactId"]: recipient["destination"] for recipient in campaign["recipients"]},
            {phone_contact["id"]: "+85512345678", primary: "+12025550123"},
        )
        started, _ = self.api("PATCH", f"/campaigns/{campaign['id']}", {"action": "start"}, admin)
        self.assertEqual(started["campaign"]["status"], "In Progress")
        self.assertEqual(started["campaign"]["recipients"], campaign["recipients"])

        invalid, _ = self.api("POST", "/contacts", {
            **contact, "name": "Phone with extension", "phone": "012 345 678 ext 45",
        }, admin, status=201)
        invited, _ = self.api("POST", "/campaigns", {
            "name": "Unusable phone number", "channel": "Telegram", "contactIds": [invalid["contact"]["id"]],
        }, admin, status=201)
        # Contacts without a usable number or username can still be invited to start the bot.
        self.assertEqual(
            [(item["destination"], item["telegramChatReady"]) for item in invited["campaign"]["recipients"]],
            [("", False)],
        )

    def test_telegram_campaign_auto_send_requires_chat_id_and_marks_success(self):
        _, admin = self.login()
        saved, _ = self.api("POST", "/contacts", {
            "name": "Bot recipient", "clientId": "SAMPLE-CL-1", "phone": "+85512345678", "telegramChatId": "123456789",
        }, admin, status=201)
        contact = saved["contact"]
        self.assertEqual(contact["telegramChatId"], "123456789")
        created, _ = self.api("POST", "/campaigns", {
            "name": "Automatic Telegram", "channel": "Telegram", "message": "Tax filing reminder",
            "contactIds": [contact["id"]],
        }, admin, status=201)
        campaign_id = created["campaign"]["id"]
        self.api("PATCH", f"/campaigns/{campaign_id}", {"action": "start"}, admin)
        with patch("crm.telegram.current_token", return_value="42:test-token"), \
                patch("crm.telegram_bot.sync_if_idle"), \
                patch("crm.telegram.send_message", return_value="sent") as sender:
            result, _ = self.api("POST", f"/campaigns/{campaign_id}/send", {}, admin)
        self.assertEqual((result["result"]["sent"], result["result"]["failed"]), (1, 0))
        sender.assert_called_once_with("123456789", "Tax filing reminder")
        self.assertEqual(result["result"]["campaign"]["recipients"][0]["status"], "Sent")

    def test_telegram_start_links_subscribers_and_campaign_delivers(self):
        from crm import telegram_bot

        _, admin = self.login()
        _, agent = self.login("agent@email.com", "agent")
        self.api("GET", "/telegram/subscribers", None, agent, status=403)

        def contact(name, **fields):
            saved, _ = self.api("POST", "/contacts", {"name": name, "clientId": "SAMPLE-CL-1", **fields}, admin, status=201)
            return saved["contact"]["id"]

        by_username = contact("Username Starter", telegramUsername="Start_User")
        by_phone = contact("Phone Starter", phone="012 777 456")
        by_invite = contact("Invite Starter", email="invite.starter@example.com")
        never = contact("Never Started", phone="+85599111222")

        def private(user_id, text=None, username=None, **extra):
            sender = {"id": user_id, "is_bot": False, "first_name": f"User {user_id}"}
            if username:
                sender["username"] = username
            message = {"chat": {"id": user_id, "type": "private"}, "from": sender, **extra}
            if text is not None:
                message["text"] = text
            return message

        updates, replies = [], []

        def fake_call(token, method, payload=None, **_):
            if method == "getMe":
                return {"id": 4242, "is_bot": True, "username": "helot_test_bot"}
            if method == "getUpdates":
                return [update for update in updates if update["update_id"] >= payload["offset"]]
            if method == "sendMessage":
                replies.append(payload)
                return {}
            raise AssertionError(method)

        with patch("crm.telegram.current_token", return_value="4242:test-token"), patch("crm.telegram.call", side_effect=fake_call):
            invite, _ = self.api("POST", "/telegram/invites", {"contactId": by_invite}, admin, status=201)
            link = invite["invite"]["link"]
            self.assertRegex(link, r"^https://t\.me/helot_test_bot\?start=[A-Za-z0-9_-]{24}$")
            again, _ = self.api("POST", "/telegram/invites", {"contactId": by_invite}, admin, status=201)
            self.assertEqual(again["invite"]["link"], link)
            self.api("POST", "/telegram/invites", {"contactId": "missing-contact"}, admin, status=404)
            token = link.rpartition("=")[2]

            updates.extend([
                {"update_id": 10, "message": private(7001, "/start", username="start_user")},
                {"update_id": 11, "message": private(7002, f"/start {token}")},
                {"update_id": 12, "message": private(7003, "/start")},
                {"update_id": 13, "message": private(7003, contact={"phone_number": "85512777456", "user_id": 7003})},
                {"update_id": 14, "message": {**private(7004, "/start"), "chat": {"id": -100, "type": "group"}}},
                {"update_id": 15, "message": private(7005, "/start")},
                {"update_id": 16, "message": private(7005, "/stop")},
                {"update_id": 17, "message": private(7006, contact={"phone_number": "85512345678", "user_id": 9999})},
                {"update_id": 18, "message": private(7007, "hello")},
            ])
            listed, _ = self.api("POST", "/telegram/sync", {}, admin)
            self.assertEqual(listed["botUsername"], "helot_test_bot")
            subscribers = {item["chatId"]: item for item in listed["subscribers"]}
            self.assertEqual(subscribers["7001"]["contactId"], by_username)
            self.assertEqual(subscribers["7002"]["contactId"], by_invite)
            self.assertEqual((subscribers["7003"]["contactId"], subscribers["7003"]["phone"]), (by_phone, "+85512777456"))
            self.assertEqual((subscribers["7005"]["status"], subscribers["7005"]["contactId"]), ("Stopped", ""))
            self.assertNotIn("-100", subscribers)
            self.assertNotIn("7006", subscribers)
            self.assertNotIn("7007", subscribers)
            by_chat = {}
            for reply in replies:
                by_chat.setdefault(reply["chat_id"], []).append(reply)
            self.assertIn("request_contact", json.dumps(by_chat["7003"][0]["reply_markup"]))
            self.assertIn("phone number is connected", by_chat["7003"][1]["text"])
            self.assertIn("Username Starter", by_chat["7001"][0]["text"])
            self.assertIn("own number", by_chat["7006"][0]["text"])
            self.assertNotIn("7007", by_chat)

            # Invite links work once and never take over a contact that is already connected.
            updates.append({"update_id": 30, "message": private(7008, f"/start {token}")})
            updates.append({"update_id": 31, "message": private(7009, "/start", username="start_user")})
            listed, _ = self.api("POST", "/telegram/sync", {}, admin)
            subscribers = {item["chatId"]: item for item in listed["subscribers"]}
            self.assertEqual((subscribers["7008"]["contactId"], subscribers["7009"]["contactId"]), ("", ""))
            self.assertEqual((subscribers["7002"]["contactId"], subscribers["7001"]["contactId"]), (by_invite, by_username))
            fresh, _ = self.api("POST", "/telegram/invites", {"contactId": by_invite}, admin, status=201)
            self.assertNotEqual(fresh["invite"]["link"], link)
            replies.clear()

            # Updates already applied are not applied twice.
            count = len(replies)
            self.api("POST", "/telegram/sync", {}, admin)
            self.assertEqual(len(replies), count)

            # Someone who was not matched can be linked by staff, including to a primary contact.
            updates.append({"update_id": 32, "message": private(7005, "/start")})
            self.api("POST", "/telegram/sync", {}, admin)
            self.api("PUT", "/telegram/subscribers/7005", {"contactId": "missing"}, admin, status=400)
            linked, _ = self.api("PUT", "/telegram/subscribers/7005", {"contactId": "primary-SAMPLE-CL-2"}, admin)
            self.assertEqual({item["chatId"]: item["contactId"] for item in linked["subscribers"]}["7005"], "primary-SAMPLE-CL-2")
            self.api("PUT", "/telegram/subscribers/123", {"contactId": None}, admin, status=404)
            contacts, _ = self.api("GET", "/contacts", None, admin)
            connected = {item["id"]: item["telegramConnected"] for item in contacts["contacts"]}
            self.assertTrue(connected[by_username] and connected["primary-SAMPLE-CL-2"])
            self.assertFalse(connected[never])

            created, _ = self.api("POST", "/campaigns", {
                "name": "Started bot outreach", "channel": "Telegram", "message": "Your filing is due",
                "contactIds": [by_username, by_phone, by_invite, never, "primary-SAMPLE-CL-2"],
            }, admin, status=201)
            campaign_id = created["campaign"]["id"]
            ready = {item["contactId"]: item["telegramChatReady"] for item in created["campaign"]["recipients"]}
            self.assertEqual(ready, {by_username: True, by_phone: True, by_invite: True, never: False, "primary-SAMPLE-CL-2": True})
            self.api("PATCH", f"/campaigns/{campaign_id}", {"action": "start"}, admin)
            outcomes = {"7001": "sent", "7003": "sent", "7002": "blocked", "7005": "failed"}
            with patch("crm.telegram.send_message", side_effect=lambda chat, text: outcomes[chat]) as sender:
                result, _ = self.api("POST", f"/campaigns/{campaign_id}/send", {}, admin)
            self.assertEqual(
                (result["result"]["sent"], result["result"]["unavailable"], result["result"]["failed"]), (2, 1, 2),
            )
            self.assertEqual(sender.call_count, 4)
            statuses = {item["contactId"]: (item["status"], item["telegramChatReady"]) for item in result["result"]["campaign"]["recipients"]}
            self.assertEqual(statuses[by_username], ("Sent", True))
            self.assertEqual(statuses[by_invite], ("Pending", False))  # Blocked the bot, so delivery stops.
            self.assertEqual(statuses[never], ("Pending", False))
            # A second send only retries the recipients still pending.
            with patch("crm.telegram.send_message", return_value="sent") as sender:
                result, _ = self.api("POST", f"/campaigns/{campaign_id}/send", {}, admin)
            self.assertEqual(sender.call_args_list[0].args[0], "7005")
            self.assertEqual(result["result"]["sent"], 1)

            status = telegram_bot.status()
            self.assertEqual((status["botUsername"], status["lastError"]), ("helot_test_bot", ""))

    def _verify_telegram_token_settings(self, path, admin, agent, token_path):
        unchanged = {"tokenConfigured": False, "tokenSaved": False}
        saved = {"tokenConfigured": True, "tokenSaved": True}

        def settings():
            data = self.api("GET", path, cookie=admin)[0]
            return {key: data[key] for key in ("tokenConfigured", "tokenSaved")}

        self.assertEqual(settings(), unchanged)
        self.api("POST", path + "/check", {}, admin, status=400)
        self.api("PUT", path, {"token": "12345:test-token"}, agent, status=403)
        self.api("POST", path + "/disconnect", {}, agent, status=403)
        self.api("PUT", path, {"token": "not-a-valid-token"}, admin, status=400)
        self.assertFalse(token_path.exists())

        bot = b'{"ok":true,"result":{"id":12345,"is_bot":true,"username":"example_crm_bot"}}'
        with patch("crm.telegram.build_opener") as opener:
            opener.return_value.open.return_value = BytesIO(bot)
            result, _ = self.api("PUT", path, {"token": "  12345:test-token  "}, admin)
            self.assertEqual(result, {**saved, "botId": "12345", "username": "example_crm_bot"})
            self.assertEqual(token_path.stat().st_mode & 0o777, 0o600)
            self.assertEqual(settings(), saved)
            self.assertEqual(self.api("GET", path, cookie=admin)[0]["bot"]["botUsername"], "example_crm_bot")
            opener.return_value.open.side_effect = HTTPError("https://api.telegram.org/", 401, "Unauthorized", {}, None)
            self.api("PUT", path, {"token": "99999:invalid-replacement"}, admin, status=502)
            opener.return_value.open.side_effect = None
            opener.return_value.open.return_value = BytesIO(b'{"ok":true,"result":{"id":12345,"is_bot":true}}')
            result, _ = self.api("POST", path + "/check", {}, admin)
            request = opener.return_value.open.call_args.args[0]
            self.assertEqual(request.get_method(), "GET")
            self.assertTrue(request.full_url.endswith("/bot12345:test-token/getMe"))
            self.assertEqual(result, {"botId": "12345", "username": None})

        with patch.dict(os.environ, {"HELOT_TELEGRAM_BOT_TOKEN": "54321:environment-token"}):
            self.assertEqual(self.api("POST", path + "/disconnect", {}, admin)[0], {
                "tokenConfigured": True, "tokenSaved": False,
            })
        self.assertFalse(token_path.exists())
        self.assertEqual(settings(), unchanged)

    def test_consultation_updates_reach_the_person_who_booked(self):
        from unittest.mock import MagicMock
        from crm import telegram_bot
        _, admin = self.login()
        _, manager = self.login("manager@email.com", "manager")
        _, agent = self.login("agent@email.com", "agent")
        _, finance = self.login("finance@email.com", "finance")
        _, portal = self.login("client@email.com", "client")
        # The bot state is shared with the Telegram tests: put it back afterwards.
        with database.get_connection() as conn:
            saved = conn.execute("SELECT bot_id, bot_username, update_offset FROM telegram_bot_state WHERE singleton").fetchone()
            saved = (saved["bot_id"], saved["bot_username"], saved["update_offset"])

        def restore_bot():
            with database.get_connection() as conn:
                conn.execute("UPDATE telegram_bot_state SET bot_id = ?, bot_username = ?, update_offset = ? WHERE singleton", saved)
        self.addCleanup(restore_bot)

        booking = {"fullName": "Dara Sok", "companyName": "Update Example Co", "email": "dara@example.test",
                   "phoneNumber": "012 600 700", "language": "km"}
        # Without a bot, the confirmation has no Telegram link. The form's language is kept.
        with patch("crm.telegram.current_token", return_value=""):
            plain = self.api("POST", "/reservations", booking, status=201)[0]
        self.assertEqual(plain["telegramLink"], "")
        self.assertEqual(plain["reservation"]["language"], "km")
        self.assertIsNone(plain["reservation"]["lastMessage"])
        # With a bot whose name the worker knows, booking gives a one-time Start link without calling Telegram.
        telegram_bot.remember_bot("4242", "helot_test_bot")
        with patch("crm.telegram.current_token", return_value="4242:test-token"), \
                patch("crm.telegram.call", side_effect=AssertionError("no Telegram call while booking")):
            data = self.api("POST", "/reservations", {**booking, "language": "xx"}, status=201)[0]
        reservation = data["reservation"]
        self.assertEqual(reservation["language"], "")
        self.assertRegex(data["telegramLink"], r"^https://t\.me/helot_test_bot\?start=[A-Za-z0-9_-]{24}$")
        path = f"/reservations/{reservation['id']}/messages"

        # Only roles that manage consultations can see or send updates.
        self.api("GET", path, status=401)
        for cookie in (agent, finance, portal):
            self.api("GET", path, cookie=cookie, status=403)
            self.api("POST", path, {}, cookie, status=403)
            self.api("POST", f"/reservations/{reservation['id']}/telegram-link", {}, cookie, status=403)
        self.api("GET", "/reservations/VSP-MISSING/messages", cookie=admin, status=404)

        email = {"requestId": "consultation-email-0001", "channel": "Email", "subject": "Your consultation is scheduled",
                 "message": "Hello Dara, see you on 12 January."}
        with patch("crm.stalwart_settings.sending_config", side_effect=ValueError("private configuration detail")), \
                patch("crm.telegram.current_token", return_value="4242:test-token"):
            options = self.api("GET", path, cookie=admin)[0]["options"]
            self.assertEqual((options["channels"]["Email"]["ready"], options["channels"]["Email"]["settings"]), (False, True))
            self.assertEqual(options["channels"]["Email"]["recipient"], "dara@example.test")
            self.assertEqual((options["channels"]["Telegram"]["linked"], options["channels"]["Telegram"]["settings"]), (False, False))
            self.assertNotIn("private configuration detail", json.dumps(options))
            self.assertFalse(options["channels"]["Telegram"]["ready"])
            self.assertTrue(options["canInvite"])
            self.assertEqual(options["messages"], [])
            self.api("POST", path, email, admin, status=400)
            self.api("POST", path, {**email, "channel": "Telegram", "requestId": "consultation-telegram-0000"}, admin, status=400)
            # Staff can copy the same one-time link and send it themselves.
            invite = self.api("POST", f"/reservations/{reservation['id']}/telegram-link", {}, admin)[0]["invite"]
            self.assertEqual(invite["link"], data["telegramLink"])

        deliver = MagicMock(return_value="sent")
        with patch("crm.stalwart_settings.sending_config", return_value={"sender": "crm@example.test"}), \
                patch("crm.stalwart_settings.sender") as sender:
            sender.return_value.__enter__.return_value = deliver
            self.api("POST", path, {**email, "subject": "Bad\r\nBcc: attacker@example.test"}, admin, status=400)
            sent = self.api("POST", path, {**email, "to": "attacker@example.test"}, admin)[0]["message"]
            self.assertEqual((sent["status"], sent["recipient"], sent["sentBy"]), ("Sent", "dara@example.test", "Mina Aun"))
            deliver.assert_called_once_with("dara@example.test", "Your consultation is scheduled", "Hello Dara, see you on 12 January.")
            # Repeating a request returns its result and never sends again.
            self.assertEqual(self.api("POST", path, email, admin)[0]["message"], sent)
            self.api("POST", path, {**email, "message": "Something else"}, admin, status=400)
            self.assertEqual(self.api("GET", f"{path}/{email['requestId']}", cookie=admin)[0]["message"], sent)
            self.api("GET", f"{path}/{email['requestId']}", cookie=manager, status=404)
            deliver.assert_called_once()

        # Pressing Start through the booking link connects the chat to the booking's contact.
        start = {"update_id": 1, "message": {
            "chat": {"id": 8801, "type": "private"}, "text": f"/start {data['telegramLink'].rpartition('=')[2]}",
            "from": {"id": 8801, "is_bot": False, "first_name": "Dara", "username": "dara_sok"},
        }}
        with database.get_connection() as conn:
            replies = telegram_bot.process_updates(conn, [start])
        self.assertIn("Hello Dara Sok", replies[0]["text"])
        message = {"requestId": "consultation-telegram-0001", "channel": "Telegram", "message": "Your consultation is confirmed."}
        with patch("crm.telegram.current_token", return_value="4242:test-token"), \
                patch("crm.telegram.call", return_value={"message_id": 5}) as call, \
                patch("crm.stalwart_settings.sending_config", side_effect=ValueError("not set")):
            options = self.api("GET", path, cookie=manager)[0]["options"]
            self.assertEqual((options["channels"]["Telegram"]["ready"], options["channels"]["Telegram"]["recipient"]), (True, "@dara_sok"))
            self.assertFalse(options["canInvite"])
            self.api("POST", path, {**message, "message": "😀" * 2001}, manager, status=400)
            result = self.api("POST", path, {**message, "chatId": "999"}, manager)[0]["message"]
            self.assertEqual((result["status"], result["recipient"], result["sentBy"]), ("Sent", "@dara_sok", "Chenda Vong"))
            call.assert_called_once_with("4242:test-token", "sendMessage", {"chat_id": "8801", "text": "Your consultation is confirmed."})
            self.assertNotIn("8801", json.dumps(result))
            history = self.api("GET", path, cookie=admin)[0]["options"]["messages"]
            self.assertEqual([item["channel"] for item in history], ["Telegram", "Email"])
            # A chat that blocked the bot is a definite failure, explained, and the chat stops.
            call.side_effect = __import__("crm.telegram", fromlist=["TelegramError"]).TelegramError("blocked")
            blocked = self.api("POST", path, {**message, "requestId": "consultation-telegram-0002"}, manager)[0]["message"]
            self.assertEqual(blocked["status"], "Failed")
            self.assertIn("blocked your Telegram bot", blocked["error"])
            self.assertFalse(self.api("GET", path, cookie=manager)[0]["options"]["channels"]["Telegram"]["ready"])
        listed = next(item for item in self.api("GET", "/reservations", cookie=admin)[0]["reservations"] if item["id"] == reservation["id"])
        self.assertEqual((listed["lastMessage"]["channel"], listed["lastMessage"]["status"]), ("Telegram", "Failed"))
        activity = self.api("GET", "/history", cookie=admin)[0]["activities"]
        self.assertTrue(any("sent a consultation update by Telegram" in entry["text"] for entry in activity))

    def test_consultation_converts_existing_lead_and_records_history(self):
        _, admin = self.login()
        for company in ({}, {"companyName": "  "}):
            data, _ = self.api("POST", "/reservations", {"fullName": "Som Smith", "email": "som@example.com",
                                                         "phoneNumber": "012 555 123", **company}, status=400)
            self.assertIn("company name", data["error"])
        data, _ = self.api("POST", "/reservations", {
            "fullName": "Som Smith", "companyName": "Consultation Example", "email": "som@example.com", "phoneNumber": "012 555 123",
        }, status=201)
        reservation = data["reservation"]
        self.assertEqual(reservation["status"], "New")
        self.assertEqual(reservation["telegramUsername"], "")
        path = f"/reservations/{reservation['id']}"
        self.api("PATCH", path, {"status": "Scheduled"}, admin, status=400)
        self.api("PATCH", path, {"status": "Scheduled", "appointmentDate": "2027-01-12"}, admin)
        data, _ = self.api("PATCH", path, {"status": "Converted"}, admin)
        self.assertEqual(data["reservation"]["clientId"], reservation["clientId"])
        bootstrap, _ = self.api("GET", "/bootstrap", cookie=admin)
        self.assertEqual(next(client["status"] for client in bootstrap["clients"] if client["id"] == reservation["clientId"]), "Active")
        history, _ = self.api("GET", "/history", cookie=admin)
        self.assertTrue(any("Converted" in entry["text"] for entry in history["activities"]))

    def test_consultation_takes_an_optional_telegram_username(self):
        from crm import telegram_bot

        _, admin = self.login()
        booking = {"fullName": "Bopha Kim", "companyName": "Telegram Booking Co", "email": "bopha@example.test",
                   "phoneNumber": "012 700 800", "profession": "Sole proprietorship"}
        for bad in ("two words", "https://t.me/bopha", "a" * 33, "bopha!"):
            data, _ = self.api("POST", "/reservations", {**booking, "telegramUsername": bad}, status=400)
            self.assertEqual(data["error"], "Enter a valid Telegram username.")
        self.assertFalse(any(item["companyName"] == "Telegram Booking Co"
                             for item in self.api("GET", "/reservations", cookie=admin)[0]["reservations"]))
        saved = self.api("POST", "/reservations", {**booking, "telegramUsername": " @Bopha_Kim "}, status=201)[0]["reservation"]
        self.assertEqual(saved["telegramUsername"], "Bopha_Kim")
        listed = next(item for item in self.api("GET", "/reservations", cookie=admin)[0]["reservations"] if item["id"] == saved["id"])
        self.assertEqual((listed["telegramUsername"], listed["profession"]), ("Bopha_Kim", "Sole proprietorship"))
        client = next(item for item in self.api("GET", "/bootstrap", cookie=admin)[0]["clients"] if item["id"] == saved["clientId"])
        self.assertEqual(client["businessType"], "Sole proprietorship")
        # Anyone can type any username on the public form, so it must not link that person's chat to this client.
        with database.get_connection() as conn:
            self.assertIsNone(telegram_bot._contact_by_username(conn, "Bopha_Kim"))

    def new_company(self, admin, name, contact, email):
        staff, _ = self.api("GET", "/bootstrap", cookie=admin)
        before = {item["id"] for item in staff["clients"]}
        staff, _ = self.api("POST", "/clients", {"companyName": name, "registrationNumber": "CA-1",
                            "contactPerson": contact, "phone": "012 555 000", "email": email}, admin, status=201)
        return next(item["id"] for item in staff["clients"] if item["id"] not in before)

    def test_company_admin_invites_colleagues_who_join_as_users(self):
        from crm import company_members
        _, admin = self.login()
        suffix = uuid4().hex[:8]
        cid = self.new_company(admin, f"Colleague Co {suffix}", "Sophal Lead", f"sophal-{suffix}@example.com")
        path = "/portal/colleagues"
        # A login staff invite for someone else is a user; the primary contact's own login is the admin.
        early, early_cookie = self.customer(admin, cid, f"early-{suffix}@example.com")
        self.assertEqual(early["user"]["companyRole"], "User")
        lead, owner = self.customer(admin, cid, f"sophal-{suffix}@example.com")
        self.assertEqual((lead["user"]["companyRole"], lead["company"]["adminName"]), ("Admin", f"sophal-{suffix}"))

        listing = self.api("GET", path, cookie=owner)[0]
        self.assertTrue(listing["canManage"])
        self.assertEqual([(m["name"], m["role"], m["status"], m["you"]) for m in listing["members"]],
                         [(f"sophal-{suffix}", "Admin", "Active", True), (f"early-{suffix}", "User", "Active", False)])
        self.assertIn("lastLogin", listing["members"][1])
        # Users see who can sign in, but no sign-in details, and change nothing.
        seen = self.api("GET", path, cookie=early_cookie)[0]
        self.assertEqual((seen["canManage"], seen["adminName"]), (False, f"sophal-{suffix}"))
        self.assertNotIn("lastLogin", seen["members"][0])
        self.api("POST", path, {"name": "Nope", "email": f"nope-{suffix}@example.com"}, early_cookie, status=403)
        self.api("PATCH", f"{path}/{lead['user']['id']}", {"status": "Inactive"}, early_cookie, status=403)
        self.api("GET", "/portal/company/primary-contact", cookie=early_cookie, status=403)
        # Portal routes are for the company's own logins.
        self.api("GET", path, cookie=admin, status=403)
        self.api("GET", path, status=401)

        # The admin invites a colleague with a one-time link; a new link replaces the old one.
        for bad in ({"name": "", "email": f"x-{suffix}@example.com"}, {"name": "X", "email": "not-an-email"},
                    {"name": "X", "email": "x@localhost"}, {"name": "X" * 121, "email": f"x-{suffix}@example.com"},
                    {"name": 5, "email": f"x-{suffix}@example.com"}, {"email": f"x-{suffix}@example.com"}):
            self.api("POST", path, bad, owner, status=400)
        # The same answer for staff, other companies' and deleted logins: nothing about who uses an address.
        for taken in ("agent@email.com", "client@email.com", f"early-{suffix}@example.com"):
            error = self.api("POST", path, {"name": "Copy", "email": taken.upper()}, owner, status=400)[0]["error"]
            self.assertEqual(error, "This email address can’t be invited. Use another address, or ask our team for help.")
        invited = self.api("POST", path, {"name": "  Dara   Colleague ", "email": f" Dara-{suffix}@Example.com "}, owner, status=201)[0]
        member = invited["member"]
        self.assertEqual((member["name"], member["email"], member["role"], member["status"]),
                         ("Dara Colleague", f"dara-{suffix}@example.com", "User", "Invited"))
        renewed = self.api("POST", f"{path}/{member['id']}/invitation", {}, owner)[0]["token"]
        self.api("POST", "/auth/accept", {"token": invited["token"], "password": "colleague-pass"}, status=400)
        colleague, colleague_cookie = self.api("POST", "/auth/accept", {"token": renewed, "password": "colleague-pass"})
        self.assertEqual((colleague["user"]["companyRole"], colleague["clients"][0]["id"]), ("User", cid))
        self.api("POST", f"{path}/{member['id']}/invitation", {}, owner, status=400)
        staff, _ = self.api("GET", "/bootstrap", cookie=admin)
        accounts = {item["name"]: item["companyAdmin"] for item in staff["portalAccounts"] if item["clientId"] == cid}
        self.assertEqual(accounts, {f"sophal-{suffix}": True, f"early-{suffix}": False, "Dara Colleague": False})
        self.assertTrue(any(entry["text"].endswith("invited colleague") and entry["target"] == "Dara Colleague"
                            for entry in staff["activities"]))
        with patch.object(company_members, "MAX_MEMBERS", 3):
            self.api("POST", path, {"name": "One Too Many", "email": f"many-{suffix}@example.com"}, owner, status=400)

        # Turning a colleague's sign-in off signs them out; turning it back on restores it.
        self.api("PATCH", f"{path}/{lead['user']['id']}", {"status": "Inactive"}, owner, status=400)
        self.api("PATCH", f"{path}/{member['id']}", {"status": "Paused"}, owner, status=400)
        self.api("PATCH", f"{path}/SAMPLE-CLIENT", {"status": "Inactive"}, owner, status=404)
        off = self.api("PATCH", f"{path}/{member['id']}", {"status": "Inactive"}, owner)[0]
        self.assertEqual((off["member"]["status"], off["token"]), ("Inactive", None))
        self.api("GET", "/bootstrap", cookie=colleague_cookie, status=401)
        self.assertNotIn(member["id"], {item["id"] for item in self.api("GET", path, cookie=early_cookie)[0]["members"]})
        on = self.api("PATCH", f"{path}/{member['id']}", {"status": "Active"}, owner)[0]
        self.assertEqual((on["member"]["status"], on["token"]), ("Active", None))
        _, colleague_cookie = self.login(f"dara-{suffix}@example.com", "colleague-pass")
        # Someone who never set a password is invited again instead.
        late = self.api("POST", path, {"name": "Late Joiner", "email": f"late-{suffix}@example.com"}, owner, status=201)[0]
        self.api("PATCH", f"{path}/{late['member']['id']}", {"status": "Active"}, owner, status=400)
        self.api("PATCH", f"{path}/{late['member']['id']}", {"status": "Inactive"}, owner)
        self.api("POST", "/auth/accept", {"token": late["token"], "password": "late-joiner-pass"}, status=400)
        again = self.api("PATCH", f"{path}/{late['member']['id']}", {"status": "Active"}, owner)[0]
        self.assertEqual(again["member"]["status"], "Invited")
        self.api("POST", "/auth/accept", {"token": again["token"], "password": "late-joiner-pass"})

        # The admin hands the role to an active colleague and becomes a user.
        people = self.api("GET", "/portal/company/primary-contact", cookie=owner)[0]["people"]
        self.assertEqual({item["name"] for item in people}, {f"early-{suffix}", "Dara Colleague", "Late Joiner"})
        self.api("POST", "/portal/company/primary-contact", {"userId": member["id"]}, owner)
        self.assertEqual(self.api("GET", "/bootstrap", cookie=owner)[0]["user"]["companyRole"], "User")
        self.assertFalse(self.api("GET", path, cookie=owner)[0]["canManage"])
        self.api("POST", path, {"name": "Too Late", "email": f"too-late-{suffix}@example.com"}, owner, status=403)
        self.api("PATCH", "/portal/company", {"phone": "099 000 000"}, owner, status=403)
        handed = self.api("GET", path, cookie=colleague_cookie)[0]
        self.assertTrue(handed["canManage"])
        self.assertEqual([m["name"] for m in handed["members"] if m["role"] == "Admin"], ["Dara Colleague"])
        company = self.api("GET", "/bootstrap", cookie=colleague_cookie)[0]["company"]
        self.assertEqual((company["contactPerson"], company["email"]), ("Dara Colleague", f"dara-{suffix}@example.com"))

    def test_existing_companies_keep_their_primary_contact_login_as_admin(self):
        from crm import primary_contacts
        _, admin = self.login()
        suffix = uuid4().hex[:8]
        primary_email = f"kanha-{suffix}@example.com"
        cid = self.new_company(admin, f"Backfill Co {suffix}", "Kanha Primary", primary_email)
        role = lambda cookie: self.api("GET", "/bootstrap", cookie=cookie)[0]["user"]["companyRole"]

        def unlink():
            # As before company admins: nothing stored links the primary contact to a login.
            with database.get_connection() as conn:
                conn.execute("UPDATE clients SET primary_contact_id = NULL WHERE id = ?", (cid,))
                conn.execute("DELETE FROM client_contacts WHERE id = ?", (f"primary-{cid}",))

        # Staff invite the primary contact by name with a different sign-in email: still their login.
        invitation = self.api("POST", "/users", {"role": "User", "name": "Kanha Primary", "email": f"kanha-login-{suffix}@example.com",
                              "customerClientId": cid}, admin, status=201)[0]
        lead_state, lead = self.api("POST", "/auth/accept", {"token": invitation["token"], "password": "portal-test-password"})
        lead_id = lead_state["user"]["id"]
        _, other = self.customer(admin, cid, f"other-{suffix}@example.com")
        self.assertEqual((role(lead), role(other)), ("Admin", "User"))

        unlink()
        self.assertEqual(role(lead), "User")
        # The release step ran once for this database already; starting again changes nothing.
        database.init_db()
        self.assertEqual(role(lead), "User")
        # Staff can link the primary contact's matching login: the contact itself stays as it was.
        staff_path = f"/clients/{cid}/primary-contact"
        self.assertIn({"name": "Kanha Primary", "userId": lead_id}, self.api("GET", staff_path, cookie=admin)[0]["people"])
        staff, _ = self.api("POST", staff_path, {"userId": lead_id}, admin)
        client = next(item for item in staff["clients"] if item["id"] == cid)
        self.assertEqual((client["contactPerson"], client["email"]), ("Kanha Primary", primary_email))
        self.assertEqual((role(lead), role(other)), ("Admin", "User"))
        self.assertNotIn(lead_id, {item.get("userId") for item in self.api("GET", staff_path, cookie=admin)[0]["people"]})

        # The one-time step links the login that already counted as the primary contact.
        unlink()
        with database.get_connection() as conn:
            primary_contacts.backfill_admins(conn)
        self.assertEqual((role(lead), role(other)), ("Admin", "User"))
        # Taking the primary contact's email as one's own sign-in never makes anyone the admin.
        self.api("PATCH", "/me/settings", {"email": primary_email, "currentPassword": "portal-test-password"}, other)
        with database.get_connection() as conn:
            primary_contacts.backfill_admins(conn)
        self.assertEqual((role(lead), role(other)), ("Admin", "User"))
        self.api("POST", "/portal/colleagues", {"name": "Spoofed", "email": f"spoofed-{suffix}@example.com"}, other, status=403)

if __name__ == "__main__":
    unittest.main()
