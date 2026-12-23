# Claude's notebook

For me, or any agent that takes over, with no memory of earlier sessions. How the code works is in [DOCUMENTATION.md](../DOCUMENTATION.md) and [system_design.md](../../docs/system_design.md), what was done when is in [CHANGELOG.md](../CHANGELOG.md). RULE 6 in [RULES.md](../RULES.md) says how to keep this file.

## Now

Updated 2026-12-23 22:59 ICT.

- **Branch** `slop`. Release 0.1.27 is commit `67874c6`, followed by the commit that added this notebook. Neither is pushed: the user pushes from their own terminal. GitHub cannot be reached from my shell (the SSH key is not unlocked there), so I could not check whether it has newer commits.
- **Live on this computer** at `http://127.0.0.1:80`: UI and API 0.1.27 (the Telegram and tax calendar workers use the API image), PostgreSQL 0.1.1. Healthy when last checked. The next release is **0.1.28**.
- **Half done**: nothing.
- **Next step**: whatever the user asks. See the questions below.
- **Resume this session**: `claude --resume 71d1f575-72ea-4057-8496-80d8eb1f7341` in the project folder. **New session**: ask the agent to read `Agent/RULES.md` first; its first rule leads here.

## Waiting for the user

Do none of these without a clear yes, and do not keep asking.

1. Delete `crm_test_6b6ba22f72ed4bacae5cebbceedeca92` from the live database? An interrupted test run left it on 2026-12-21, before my session. Sample records only, about 2 MB, nothing uses it.
2. Offered earlier, never answered:
   - a limit on wrong password tries;
   - signing out the old Telegram when an account is linked to a new one, and unlinking Telegram when a new password is set;
   - backing up the live database, then fixing 24 sample task names and a repeated sample contact in it;
   - moving the image tuning settings into `.env`.
3. For the user to do: `ui/node_modules` still has Vite 8.3.6, because their development server runs from it. Stop it, run `npm ci` in `ui/`, start it again.

## How the user works

- Messages are short. Read them for what they are after, take the usual choice, and say how I read it when it could mean two things. Ask only when the answer changes the work.
- Reports: short, plain English, result first, no jargon. Say what was not done or not checked.
- After every change to the app: build, deploy, check that it is healthy, remove the old images, write the logs. A change to documents only needs no build.
- "Prepare for push" means: clean, tested, documented, everything committed on `slop`, **never pushed**.
- Everything in the app must work in English, Khmer and Chinese, in light and dark, and on a phone.

Decisions to keep:

- Keep the purple. Labels are short and in sentence case. The app calls itself "the CRM" or "Shalom CRM", never "Helot".
- Connection lost: people who are signed in get a small notice at the top centre, and changes are locked until it is back. The full "unavailable" page is only for people who are not signed in.
- A company's primary contact is its admin and invites colleagues, who are users.
- Consultation form: the company name is required, the Telegram username is optional.
- Lists show the newest first. Every list has filters that fit it, for every role. Rows can be selected only where that has a use.
- Invoices (unpaid too), receipts and files can be shared by link. Exported, signed or shared invoices and receipts are kept in Files and always show the latest details.
- Telegram notifications can be turned off, and separately for messages. The assigned agent and administrators hear about new messages.
- Administrators can edit every field of an account.
- Two-step sign-in: required for staff, optional for clients, with a small alert until it is on. How long a sign-in lasts is a setting. The user changed it on the live site: leave it.
- Settings live in `.env`. Versions restarted at 0.1.0 on 2026-12-21.

## How to test, build and deploy

### Leave alone

- The live database `helot_crm`: no tests, no changes, no sample data. Read counts only, never people's records.
- On the live site, only look at the sign-in page. Do not sign in, send messages, or make links, payments or signatures there.
- The `db`, `redis` and `stalwart` containers: never recreate them. Ports 80, 5001 and 5173 belong to the user, and so does the development server on 5173. Stop only what I started.
- `.env`: never print or rewrite its values.
- `.ovis/` and `ui/.ovis/` hold files the user pasted. `Agent/Helot-*` are guides another tool made. Never delete them.
- `install.sh`: run it only in a throwaway container, never on this computer.

### Backend tests

All 78, in six parts at once, each with its own database. About a minute; one after another takes more than three. Run it with `bash` from the project folder.

```sh
T=$(mktemp -d)
grep -oP '^    def \Ktest_\w+' core-system/tests/test_workspace_flows.py \
  | sed 's/^/tests.test_workspace_flows.WorkspaceFlowsTest./' | split -d -a 1 -n r/6 - "$T/part"
printf 'tests.%s\n' test_billing_allocations test_project_names test_tax_deadlines >> "$T/part0"
for i in 0 1 2 3 4 5; do (
  docker exec helot-db-1 createdb -U helot "helot_tests$i"
  docker run --rm --network helot_database \
    -v "$PWD/core-system:/app/core-system:ro" -v "$PWD/database:/app/database:ro" \
    --env-file <(sed -n 's/^POSTGRES_PASSWORD=/PGPASSWORD=/p' .env) \
    -e PGHOST=db -e PGUSER=helot -e "PGDATABASE=helot_tests$i" -e HELOT_REDIS_URL= \
    -e "HELOT_TEST_DATABASE_URL=dbname=helot_tests$i" -e PYTHONDONTWRITEBYTECODE=1 \
    helot-crm-api:latest python -m unittest $(cat "$T/part$i") > "$T/$i.log" 2>&1
  echo "part $i: exit $?, $(tail -3 "$T/$i.log" | tr '\n' ' ')"
  docker exec helot-db-1 dropdb -U helot --force "helot_tests$i"
) & done; wait; echo "logs in $T"
```

### A throwaway copy of the CRM

The whole CRM on `http://127.0.0.1:4199` with the sample data. The accounts are in [database/README.md](../../database/README.md).

```sh
D=${TMPDIR:-/tmp}/helot-e2e
docker exec helot-db-1 createdb -U helot helot_e2e
docker run -d --name helot-e2e-api --network helot_database \
  -v "$PWD/core-system:/app/core-system:ro" -v "$PWD/database:/app/database:ro" \
  --env-file <(sed -n 's/^POSTGRES_PASSWORD=/PGPASSWORD=/p' .env) \
  -e PGHOST=db -e PGUSER=helot -e PGDATABASE=helot_e2e -e HELOT_REDIS_URL= \
  helot-crm-api:latest gunicorn -b 0.0.0.0:5000 -w 1 --threads 8 api.server:app
until docker exec helot-e2e-api python -c "import urllib.request as u; u.urlopen('http://127.0.0.1:5000/api/health')" 2>/dev/null; do sleep 1; done
docker exec -i helot-db-1 psql -q -v ON_ERROR_STOP=1 -U helot -d helot_e2e < database/seeds/preview.sql
API=$(docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' helot-e2e-api)
cd ui && npx vite build --outDir "$D" --emptyOutDir
VITE_API_TARGET=http://$API:5000 nohup node node_modules/vite/bin/vite.js preview --outDir "$D" \
  --port 4199 --strictPort --host 127.0.0.1 > "$D.log" 2>&1 &
echo $! > "$D.pid"
```

Afterwards, stop the page server and remove the copy:

```sh
D=${TMPDIR:-/tmp}/helot-e2e
kill "$(cat "$D.pid")"
docker rm -f helot-e2e-api
docker exec helot-db-1 dropdb -U helot --force helot_e2e
rm -r "$D" "$D.log" "$D.pid"
```

### Browser checks

- `playwright-core` in a temporary folder, with the browser that is already in `~/.cache/ms-playwright/` (`chromium_headless_shell-*`).
- To skip the sign-in page, add a row to `sessions` in the throwaway database (SHA-256 of a random token, the user's ID, expiry in Unix seconds) and send the token as the cookie `helot_session`.
- Staff who sign in on the page need a two-step code. A code counts once: set `user_two_step.last_step` to 0 to use it again.
- Look at 1440, 820, 390 and 360 px, light and dark, in all three languages. Allow 15 seconds for the first page.
- A development build (`NODE_ENV=development npx vite build --mode development`) also reports React warnings, such as the same key used twice.
- Telegram pages need rows in `telegram_bot_state`, `telegram_subscribers` and `telegram_chat_messages`, and a made-up `HELOT_TELEGRAM_BOT_TOKEN` in the right format.

### Before a release

1. `npm run lint` in `ui/`. Every new text, server messages included, has the same key in `km.json` and `zh-CN.json`. New Chinese characters: rebuild the font (`ui/README.md`, "Fonts").
2. `npm audit` in `ui/`, and the pinned versions in `core-system/requirements.txt`.
3. Backend tests, then browser checks on the build that will be released.

### Release

```sh
(cd ui && npm version 0.1.28 --no-git-tag-version)
HELOT_VERSION=0.1.28 docker compose --profile docker-ui build core-system ui
docker compose -f compose.run.yml --profile docker-ui --profile tax-calendar up -d --no-build --no-deps core-system telegram-bot tax-calendar-sync ui
curl -s http://127.0.0.1:80/api/health
```

Build only what changed. The API applies the schema file when it starts, so the PostgreSQL image stays 0.1.1. Then check the version labels, the number of sessions before and after, and the logs. Remove the old image tags. Write the version in the logs, in "Docker image versions" in `DOCUMENTATION.md`, and here.

Before a commit, look at `git status` for files that do not belong, and search the changes for secrets and private addresses.

## Lessons

- **Tests and the live database.** The developer guide used to run the tests inside it. A review agent I started followed the guide and did that too. The guide now gives them their own database. Tell every helper which database to use.
- **Image tags.** `docker compose run` or `build` without `HELOT_VERSION` makes images tagged `0.1.0` and moves `latest`. For one-off containers use `-f compose.run.yml`.
- **Two date forms.** Records carry "23 Dec 2026" or "2026-12-23", but some carry a full timestamp. `dateKey` returns nothing for a timestamp, so a filter finds no rows. Use `isoDay` in `listFilters.js`, or `timestampKey`.
- **Server messages** are translated by exact match. Write fixed sentences, without values inside.
- **SQL.** `?` becomes `%s`, so never write a literal `%` in SQL that takes parameters.
- **The Telegram app signs people in every time it opens.** "Hide until the next sign-in" does nothing there; hide for the day instead.
- **Labels.** A note inside a `<label>` becomes part of the field's name for screen readers. Put it outside.
- **This computer** has four cores and a slow disk. Run at most two browser checks at once, and none beside the backend tests. A timeout or a page without styling under load is a bug only if it happens again.
- **A build that stops halfway** can leave a broken image ("failed to stat parent … snapshots"). Point `latest` at a working version, delete the broken image, build again.
- **What I say about GitHub.** `git fetch` failed silently once, and I reported that the branch matched. Show its errors before saying so.

Known and left as they are:

- Activity and history sentences ("Mina verified document") are stored in English, so they show in English on Khmer and Chinese pages.
- When Telegram cannot be reached, every notification waiting in that batch uses one of its five tries. A comment in `telegram_alerts.py` says this is intended.
- A signed-in person who sends an object where text belongs gets a server error on some routes. Nothing is saved.
- Pillow 13.0.0 has a known problem in `ImageMath`, with no fixed version yet. The CRM does not use it.
