# Agent changelog

Entries are newest first. Earlier work was reconstructed on December 18, 2026 from the conversation and working tree. Exact completion times for those entries were unavailable.

## 2026-12-23 22:59 ICT — A personal notebook for every agent (documents only)

**Prompt** “can you update agent rule to ask them to keep a personal notebook in the agent folder. also you can write you note in it. so i can resume session or create new session with full context. thank”

**Changed**
- `Agent/RULES.md`: new RULE 6. Each agent keeps `Agent/notebooks/<agent>.md`: where the work stands, open questions, how the user works, commands that work, lessons. RULE 1 has agents read it before any work.
- `Agent/notebooks/claude.md`: Claude's notebook, with the state after 0.1.27, the open questions, the user's decisions so far, and recipes for tests, a throwaway copy of the CRM and a release.
- `docs/system_design.md` and the “Next session” part of `PROMPT_HISTORY.md` mention the notebooks.

**Checks** The test recipe (78 tests pass) and the throwaway copy (start, open a page signed in, remove) were run exactly as written in the notebook. Links and paths checked; no secrets or private addresses.

**Status** Committed on `slop`, not pushed. The app did not change, so there is no new release.

## 2026-12-23 22:52 ICT — Clean-up, small fixes and ready to push (release 0.1.27: API and UI)

**Prompt** “clean the project up and scan and fix minor bug. prepare for push. thank”

**Fixed**
- Communications → Telegram: choosing a “Last message” date emptied the list.
- The bot: staff who opened their own connect link a second time were signed up as a client subscriber and asked for their phone number. They now stay connected.
- Files → Invoices and receipts: after signing or sharing several at once, the rows showed it only after leaving the page.
- History and Calendar: the Client filter offered a renamed client under the name typed in its consultation. History said that nothing matched while consultations were still loading.
- Khmer and Chinese: role descriptions in User accounts, “(Email)” on a client's notes, the “e.g.” examples in forms and 19 server messages were in English.
- The “Document status” choice in the document window had no label for screen readers. “Mark as received” and its neighbours follow sentence case.
- The client's Invoices page used one React key twice.
- A NUL character in any text (the sign-in and consultation forms included) got a server error (500). `VALUE_ERRORS` in `crm/database.py` answers 400.
- nginx in the UI image wrote every address to the container log, so also the access tokens of share links. `access_log off`, as `install.sh` already did. Errors are still logged.

**Cleaned up**
- 233 unused translations, unused exports, `EmptyState`, one CSS rule and leftover test variables removed. The Chinese font was rebuilt for the new messages.
- The made-up name “Dara R.” as a fallback in `repository.py` is gone: `actor` is required.
- Server messages are fixed sentences in plain words, with both translations.
- Known security problems in packages: Flask 3.1.3, Werkzeug 3.1.9, Jinja2 3.1.6, Vite 8.3.8. Pillow 13.0.0 has one in `ImageMath`, which the CRM does not use and which has no fixed version yet.
- Docs: links to files that no longer exist, the public routes in the API guide, one machine's folder in the deployment guide. The developer guide ran the tests inside the CRM's own database; they get their own now.
- Docker: the 0.1.26 images, scratch copies and about 4 GB of old build cache removed.

**Left alone**
- `crm_test_6b6ba22f72ed4bacae5cebbceedeca92` in the live database: an area an interrupted test run left on 2026-12-21 (sample records only, 2 MB, unused). Not deleted without the user's yes.
- A Telegram outage uses one of the five tries of every notification in the batch, as the comment in `telegram_alerts.py` intends.
- Activity and history sentences (“Mina verified document”) are stored in English and show that way in Khmer and Chinese.
- A signed-in person sending an object or number where text belongs still gets a 500 on some routes. Nothing is saved.

**Files** `routes.py`, `database.py`, `files.py`, `repository.py`, `telegram_bot.py`, `requirements.txt`, `nginx.conf.template`, `listFilters.js`, `ArchivePage.jsx`, `CalendarPage.jsx`, `DocumentTools.jsx`, `FileBrowser.jsx`, `CrmModals.jsx`, `UsersAccessPage.jsx`, `ClientDetailPage.jsx`, `DocumentsPage.jsx`, `PortalInvoicesPage.jsx`, translations, font, tests, docs.

**Checks** 78 backend tests pass on the release image. Every page of the admin, manager, agent, finance and client accounts was opened in four looks (English, Khmer, Chinese, phone and desktop, light and dark), with 1,339 button presses, on scratch databases. Malformed data sent to all endpoints. 215 older browser checks and 28 new ones pass. Lint, translations and font complete; `npm audit` finds nothing. On the live site: versions, counts and the sign-in page only.

**Deployed** API and UI 0.1.27; PostgreSQL stays 0.1.1 (only a comment moved in the schema). Open sessions were kept.

**Status** Deployed and committed on `slop` with everything since 0.1.8. Not pushed.

## 2026-12-23 22:08 ICT — An alert to set up two-step sign-in (release 0.1.26: API and UI)

**Prompt** “all account add a small status alert to set up MFA for security. thank”

**Changed**
- Every account without two-step sign-in, staff and clients, sees a slim bar under the top bar: “Protect your account: two-step sign-in (MFA) is not set up.” **Set up** opens it in Settings. The bar goes as soon as it is on, and comes back if it is turned off or reset.
- The × (“Remind me tomorrow”) closes it for the rest of the day, for that account in that browser. The first draft closed it until the next sign-in, but the Telegram app signs people in every time it opens, so it would have come straight back.
- Not shown on Messages, which fills the screen, nor on the set-up itself.
- **User accounts** marks every joined account without it, in amber with an icon. Before, only staff were marked, in grey.
- The snapshot's own `user` now has `twoStep`.
- `docs/system_design.md` said new passwords need 12 characters; the code asks for 8, and now the document does too.

**Files** new: `ui/src/components/layout/TwoStepAlert.jsx`. Changed: `repository.py` (`user_with_settings`), both layouts, `lib/twoStep.js`, `index.css`, `TwoStepSettings.jsx`, `SecondStep.jsx`, `UsersAccessPage.jsx`, translations, tests, docs.

**Checks** 78 backend tests pass on the release image, with new checks in two of them. 85 browser checks for this on scratch databases (all six sample accounts, closing it, another account in the same browser, the next day, setting it up, invitations, the Telegram app, three languages, phones from 320 px, dark mode, lost connection) and 130 older ones for two-step sign-in and sign-in expiry. Lint clean, translations and font complete. On the live site: versions, counts and the sign-in page only.

**Deployed** API and UI 0.1.26; PostgreSQL stays 0.1.1, no schema change. Open sessions were kept. The 0.1.25 images, scratch databases and test containers removed.

**Status** Deployed, not committed.

## 2026-12-23 21:17 ICT — How long a sign-in lasts is a setting (release 0.1.25: API and UI)

**Prompt** “can you add setting how many it expired”

Read as: how long until a sign-in expires (it was fixed at 12 hours, which the 0.1.24 report mentioned). It could also have meant a limit on wrong password tries, which that report asked about; the user was told both.

**Changed**
- **Settings → Sign-in expiry**, for Administrators: how long staff and clients stay signed in, chosen separately. 1, 4, 8 or 12 hours, or 1, 3, 7, 14 or 30 days. Both start at 12 hours, as before.
- The time counts from the sign-in, not from the last click. A shorter time also cuts sessions that are open now; a longer one starts at the next sign-in, because browsers drop the cookie at the time it was given.
- The cookie and the session always end together. A Mini App session that goes on keeps the time it has left; before, its cookie started a new 12 hours each time.
- The change is listed in History.

**Files** new: `ui/src/pages/SignInExpirySettings.jsx`. Changed: `repository.py` (`SESSION_HOURS`, `_signed_in`, `save_session_settings`), `telegram_app.py`, `routes.py` (`/api/admin/sessions`), the schema (`session_settings`), `SettingsPage.jsx`, translations, the Chinese font (845 characters), tests, docs.

**Checks** 78 backend tests pass on the release image, one new; eight deliberate mistakes in this code were each caught. 57 browser checks for this on a scratch database (saving, each role, real sign-ins, the end of a sign-in on the web and in the Mini App, three languages, phone, dark mode, failed loading and saving) and 71 older ones for two-step sign-in. A 0.1.24 database upgrades with its sessions kept. Lint clean, translations and font complete. On the live site: versions, counts and the sign-in page only; the setting was not changed there.

**Deployed** API and UI 0.1.25; PostgreSQL stays 0.1.1, the API added the table at startup. The 0.1.24 images, scratch databases and test container removed.

**Status** Deployed, not committed. Passwords still have no limit on tries.

## 2026-12-23 20:54 ICT — Two-step sign-in with Google Authenticator (release 0.1.24: API and UI)

**Prompt** “can you implement Goolge TOTP for all role but for client make it option and add it in the setting for them to set it later.”

**Changed**
- **Staff** (Administrator, Manager, Agent, Finance Employee) need a 6-digit code from Google Authenticator, or another authenticator app, after their password. They set it up at their next sign-in: scan the QR code, or paste the key when the app is on the same phone. Open sessions are not cut off; they end within 12 hours.
- **Clients** choose: asked once after they accept an invitation (**Not now** is fine), and **Settings → Two-step sign-in** turns it on or off.
- No session exists before the code, in every way in: password, invitation, and opening or linking the Telegram Mini App.
- Ten recovery codes, each used once, shown once. Settings also has **Use another phone** and **New recovery codes**; both need a code.
- After five wrong codes a wait of a minute, doubling up to an hour. A code works once.
- **User accounts**: who has it, a filter, and **Reset** under **Edit** for someone who lost their phone. On the server: `python -m scripts.reset_two_step --email …`, or `helot reset-two-step` without Docker.
- The codes are checked with a key in the `crm_secrets` volume, outside the database: **back it up with the database**.
- Also: a bell notification opened while already on Messages no longer redraws the page (left over from 0.1.22).

**Files** new: `core-system/crm/two_step.py`, `core-system/scripts/reset_two_step.py`, `ui/src/components/auth/`, `ui/src/components/modals/MemberTwoStep.jsx`, `ui/src/pages/TwoStepSettings.jsx`, `ui/src/lib/twoStep.js`, `ui/src/lib/clipboard.js`. Changed: `repository.py`, `telegram_app.py`, `routes.py`, `deletion.py`, `company_members.py`, `cache.py`, the schema (three tables), `requirements.txt` (`segno`, draws the QR code), `compose.run.yml`, `install.sh`, `CrmContext.jsx`, `AccessPage.jsx`, `TelegramMiniApp.jsx`, `SettingsPage.jsx`, `UsersAccessPage.jsx`, `CrmModals.jsx`, `listFilters.js`, `index.css`, translations, the Chinese font, docs.

**Checks** 77 backend tests pass on the release image, six new. 113 browser checks for this on a scratch database (every staff role, clients, invitations, Settings, User accounts, the Mini App, three languages, phone, dark mode), and 66 older ones for Messages and accounts. Four QR codes captured from the page decode to the right key and account. Lint clean, font complete. On the live site: versions, tables, counts and the sign-in page only; nobody was signed in or set up there.

**Deployed** API and UI 0.1.24; PostgreSQL stays 0.1.1, the API added the three tables at startup. The 0.1.23 images, scratch database and test containers removed.

**Status** Deployed, not committed. Passwords themselves still have no limit on tries.

## 2026-12-23 20:03 ICT — Who is who, and filters, in Telegram conversations (release 0.1.23: API and UI)

**Prompt** “in Telegram form can you add more detail about who is who, and add filter. it kinda confusing. thank”

**Changed**
- Each person in **Messages → Telegram** has a badge and colour: **Client** (company, job title), **Staff** (role) or **Not linked**. Staff who connected their own Telegram used to look like unknown customers; they now show their account name and role. The bell says the same.
- The list shows who wrote last and when. **Details** in a conversation shows company, role, agent, phone, email and Telegram name.
- Filters: Clients / Staff / Not linked, **Waiting for reply**, company, agent, active or ended, date of the last message. Search also covers phone, email, agent and Telegram name. Filters stay in the page address.
- A conversation that is not linked says so and has **Link to a contact** for Managers and Administrators (the existing subscriber window, for that person only).

**Checks** 71 backend tests pass, one new. 63 browser checks on a scratch database (26 for this, 17 bell, 20 conversation page; three languages, phone, dark mode). Lint clean, font complete. On the live site only counts were read; its signed-in pages were not opened.

**Deployed** API and UI 0.1.23; PostgreSQL stays 0.1.1, no schema change. The 0.1.22 images, scratch database and test container removed.

**Status** Deployed, not committed.

## 2026-12-23 19:50 ICT — New Telegram messages in the bell, and a switch for message notifications (release 0.1.22: API and UI)

**Prompt** “can you also notify there assigned agent and also admin also add a setting to disable about in comming messages. thank”

**Changed**
- A new message to the Telegram bot shows in the bell, beside **Messages** in the menu, as an unread number in the Telegram list, and as a pop-up, for the client's agents, Managers and Administrators. Before, only people who had connected their own Telegram heard of it. Chats not linked to a client reach Managers and Administrators.
- It clears for a person who opens the conversation, and for everyone when someone replies. Opening it also cancels a Telegram notification still waiting.
- **Settings → Notifications** (was Telegram notifications) has **New messages**, per person: off stops the bell, the pop-up and Telegram notifications about messages, and keeps the rest.
- Notifications open the conversation itself (`/communications?view=telegram&chat=…`).

**Database** `telegram_chat_reads`, `user_settings.message_alerts` (default on).

**Checks** 70 backend tests pass, one new. 17 browser checks for this and 20 for the conversation page on a scratch database (three languages, phone, dark mode). Lint clean, font complete. On the live site only counts were read; its signed-in pages were not opened and no message was sent.

**Deployed** API and UI 0.1.22 healthy, no errors in the logs; PostgreSQL stays 0.1.1. The 0.1.21 images, scratch database and test container removed.

**Status** Deployed, not committed.

## 2026-12-23 19:37 ICT — Full Telegram conversations with start and end (release 0.1.21: API and UI)

**Prompt** “can update the Telegram message section to read all the chat previous conversation with the bot from telegram also marked when it start and end. thank”

**Changed**
- **Messages → Telegram** shows the whole recorded chat by day: attachments (as labels), phone shares, automatic replies, campaigns, messages from Contacts and Consultations, and portal notifications. Before, only typed text and staff replies.
- **Conversation started** and **Conversation ended** marks (/stop, or bot blocked or deleted), and both dates under the name. **Load earlier messages** replaces the 200-message limit.
- Conversations sort by the newest message a person wrote, so a campaign does not move everyone up.
- Privacy: invoice and payment notifications only for people who see invoices, no names from private portal messages, and never a colleague's own notifications.

**Database** `telegram_chat_messages.kind`, two indexes, and the one-time step `telegram-starts`, which marks the start of existing chats from their saved start date.

**Limit** Telegram's Bot API has no chat history, so messages from before the CRM recorded them cannot be fetched.

**Checks** 69 backend tests pass, one new. 20 browser checks on a scratch database (long conversation, agent view, three languages, phone, dark mode). Chinese font rebuilt (836 characters). Lint clean. On the live site only counts were read; its signed-in pages were not opened.

**Deployed** API and UI 0.1.21 healthy, no errors in the logs; PostgreSQL stays 0.1.1. The 0.1.20 images, scratch database and test container removed.

**Status** Deployed, not committed.

## 2026-12-23 19:08 ICT — Every account field in Edit account (release 0.1.20: API and UI)

**Prompt** “just add all the field to update. thank”

**Changed**
- **User accounts → Edit** now also has the profile picture, display name, language, appearance and a new password, and the mailing address is always open. The picture saves at once; the rest with **Save changes**.
- A new password signs the person out and is recorded in History as “set a new password for”, without the password. Someone still invited chooses theirs when they accept.
- Administrators can change their own sign-in email and password here too (0.1.19 sent them to Settings); it asks for the current password and ends their other sessions.
- Renaming someone always updates the full name in their own profile; a display name they chose stays.
- Settings and this form share `components/ui/PhotoPicker.jsx`; the server shares its checks (`_check_details`, `_save_photo`, `_confirm_password`).

**Checks** 68 backend tests pass. 23 browser checks for this form on a scratch database (three languages, phone to desktop, dark mode). They caught an empty, required display name for people who never set one; fixed and tested. Lint clean. No account was changed on the live site, and its signed-in pages were not opened.

**Deployed** API and UI 0.1.20 healthy, no errors in the logs; PostgreSQL stays 0.1.1. The 0.1.19 images, scratch database and test container removed.

**Status** Deployed, not committed.

## 2026-12-23 18:59 ICT — Edit account details (release 0.1.19: API and UI)

**Prompt** “In Account management. can you add edit form to update account info .thank”

**Changed**
- **User accounts → Edit** (was **Edit access**) also changes the full name, sign-in email, job title, organization, contact email, phone number and mailing address, above the access settings. The same window opens from a client's **Users** tab. Administrators only.
- Renaming a staff member renames them on the clients they manage, their tasks, services and notes, because those records name staff and an Agent sees only work under their own name. History, messages, reports and signatures keep the old name.
- A new sign-in email works at once with the same password. For a pending invitation the old link stops and the window gives a new one. Administrators still change their own sign-in email in Settings, with their password.
- History records “updated the account of”.
- The profile field list moved to `ui/src/data/profileFields.js`, used by Settings too; the server checks and saves both through the same functions.

**Checks** 68 backend tests pass, one new. Browser checks on a scratch database: 16 for this form (three languages, phone to desktop, dark mode). Lint clean, font complete. No account was changed on the live site, and its signed-in pages were not opened.

**Deployed** API and UI 0.1.19 healthy, no errors in the logs; PostgreSQL stays 0.1.1. The 0.1.18 images, scratch database and test container removed.

**Status** Deployed, not committed.

## 2026-12-23 18:48 ICT — Share a file by link (release 0.1.18: API and UI)

**Prompt** “can also add share file with share link.thank”

**Changed**
- **Files**: **Share link** on a file makes a link that opens it for anyone, without signing in, until it expires or is stopped; then **Copy link** is on the row. For files in My files, files the person added to a team or client folder, and every file there for Administrators. Not for folders, files a client sent, or files others shared.
- New page `/file/<token>`: name, size, date, a picture when it is one, and **Download**. It shows the file's current name, never who added it or where it is.
- New place **Files → Shared by link**: working links the person may stop, newest first, with invoices and receipts for billing staff. Selecting several there offers **Stop sharing**, not Delete.
- The invoice link settings cover file links too: same lifetime (7, 30 or 90 days), and turning sharing off pauses them. Deleting the file or its folder ends the link; so does an inactive account for its My files.
- New table `drive_links`; `crm/receipt_links.py` serves all three kinds; nginx keeps `/file/` out of search engines and Referer headers. On phones the buttons of a file fit on one line.

**Checks** 67 backend tests pass, one new. Browser checks on a scratch database: 24 for file links (three languages, phone to desktop, dark mode), 36 for invoices and receipts in Files, 9 for order. Lint clean, font complete. On the live site only the public page's headers and the answers to an unknown link were checked; no link was made there.

**Deployed** API and UI 0.1.18 healthy, no errors in the logs; PostgreSQL stays 0.1.1. The 0.1.17 images, scratch database and test container removed.

**Status** Deployed, not committed. The stray text in `.env` is gone (removed by someone else at 18:45), so Compose reads the file directly again.

## 2026-12-23 18:35 ICT — Newest first (release 0.1.17: API and UI)

**Prompt** “can you make sure to sort by new please.”

**Changed**
- Files: every place lists folders, then files, each newest first (was A–Z). In **Invoices and receipts** the last document exported or shared is on top, also when it was already listed, and the row shows that date.
- Shared links are newest first (were oldest first).
- Receipts: the client portal lists them by date instead of by invoice, and on the same day the payment recorded last is on top, in Billing too. Payments carry `position` for this (0 = recorded last among those returned).
- Left as they were: Clients, Services, Documents, Contacts and User accounts by name; Tasks and follow-ups by due date; Clients to collect by most overdue. Invoices, notes, History, reports and messages were newest first already.

**Checks** 66 backend tests pass. Browser checks on a scratch database: 9 for the order, 36 for invoices and receipts in Files, 25 for filters. Lint clean, font complete. The signed-in pages were not opened on the live site.

**Deployed** API and UI 0.1.17 healthy, no errors in the logs; PostgreSQL stays 0.1.1. The 0.1.16 images, scratch database and test container removed.

**Status** Deployed, not committed. `.env` still has the stray text on lines 1 and 3; deployed with a temporary cleaned copy again.

## 2026-12-23 18:26 ICT — Exported and shared invoices and receipts in Files (release 0.1.16: API and UI)

**Prompt** “can you save the signed pdf in file tab on the system so it easier to share link. all link to data make sure it always up to date. but only for the one that is exported/shared. thank”

**Changed**
- **Files → Invoices and receipts** (Administrators, Finance), and the same documents in each client's folder: only invoices and receipts that staff downloaded or signed, or that anyone shared by link. Copy or share the link, sign again, download, remove; type choice, search and bulk actions.
- No PDF is stored. `crm/billing_files.py` and the new `billing_files` table keep which record it is and its signature; Files and the share link print the live record, so payments, balances and client details are always current. An open Files list or shared page refreshes when someone returns to its tab.
- Share links (page and PDF) now show the signature; before, they were always unsigned. A signed document that changed afterwards says “Updated after signing”, because the signer did not approve the new figures; signing again clears it.
- Removing one from Files drops its signature and stops its link; the invoice or payment stays in Billing.
- After a download, the PDF window offers **Open in Files** and **Share link**.
- Invoice lists for clients and PDFs load their lines and payments in one query each instead of one per invoice.
- Documents with a working link were added at the first start (2 on the live site). PDFs signed before this release were never kept and need signing again. Exported tables are not kept. **Download PDF** in Billing and the portal stays unsigned.

**Checks** 66 backend tests pass, one new. Browser checks on a scratch database: 36 new ones for this feature, 29 for billing, 35 for navigation, 25 for filters and 38 across six logins pass, in three languages, phone to desktop, and dark mode; the PDF from Files and from the link were identical. The upgrade was rehearsed on a database with links and no new table. Lint clean, font complete. The signed-in pages were not opened on the live site.

**Deployed** API and UI 0.1.16 healthy, no errors in the logs; PostgreSQL stays 0.1.1; db, redis and stalwart not restarted. The UI 0.1.15 and API 0.1.12 images, scratch database and test container removed.

**Status** Deployed, not committed. `.env` still has the stray text on lines 1 and 3; deployed with a temporary cleaned copy again.

## 2026-12-23 18:30 ICT — Application walkthrough and function reference

Completed the request “Read our entire app and tell me what each function and page does...” Added Helot-pages.md, Helot-functions.md and the offline Helot-guide.html in Agent. Reviewed the current working tree, mapped all 33 page routes and indexed 1,918 named definitions across 164 files, including scripts and tests. Verified source line links and checked the guide in headless Chromium at 390px and 1280px. Updated the three Agent records. Documentation only. Refresh the reference after route or function changes.

## 2026-12-23 18:01 ICT — Filters for every role (release 0.1.15: UI only)

**Prompt** “errr, can you recheck and add filter to all role view. thank”

**Changed**
- Client portal (company admin and user): the shared filter bar on Services, its document checklist, Documents, Invoices, Receipts, Reports, Files and History; event type and service in Calendar; status for service requests; a conversation search in Messages from two conversations. The user guide lists them all.
- A client's page: each tab's list has the filters of its records, so Agents and Finance have them there too. The tab and its filters are in the address and are still there after opening a record and coming back.
- Drafts to review, shared links, colleagues and Telegram subscribers get a search and filters above five rows.
- `useListFilters` gained `prefix` (several lists on a page) and `local` (windows, Settings), and keeps the #section and router state.
- Fixed on the way: the delete button in the portal's Files was cut off on phones; service names in **Your service requests** floated in the middle of the row.

**Checks** Every page of six logins (Administrator, Manager, Agent, Finance, company admin, company user) opened and its filters listed. Every choice on 16 portal lists and 13 client-page lists compared with counts worked out separately from the API's data. This caught a crash when filtering the portal's Receipts, fixed before release. Staff lists rechecked. Phone, tablet and desktop widths in three languages. Dark mode on 25 pages, including text contrast. All on a scratch database. The Telegram subscribers window was not opened in a browser. 65 backend tests pass (backend unchanged).

**Deployed** UI 0.1.15 healthy; API stays 0.1.12, PostgreSQL 0.1.1; no other container restarted. The 0.1.14 UI image, scratch database and test containers removed.

**Status** Deployed, not committed. `.env` still has the stray text on lines 1 and 3; deployed with a temporary cleaned copy again.

## 2026-12-23 15:50 ICT — Filters on every list (release 0.1.14: UI only)

**Prompt** “now that i look at it. it kinda missing on the other tab too. can you add filter to other tab that fit the context.thank”

**Changed**
- The Clients filter bar is now shared and used on Tasks, Services, Documents, Consultations, Contacts, Billing (all three views), Call & meeting notes, History and User accounts, each with filters for its own records. Calendar gained client and team member, Files a type filter, and staff Messages a conversation search. The full list is in the user guide.
- `lib/listFilters.js` (definitions), `lib/useListFilters.js` (address), `components/ui/FilterBar.jsx`; replaces `clientFilters.js` from 0.1.13.
- Filters, search, page and the Billing and User accounts view are in the address: kept after opening a record, going back or reloading. Closing a record opened from a link no longer resets the page.
- Files: search and type moved to their own row under the folder name. The dashboard's **Documents to collect** opens the outstanding ones.
- Left alone: Reports and Campaigns (already had theirs), the client portal, and the tabs inside a client's page.
- English, Khmer and Chinese (“Portal Reservation” was untranslated); no new font characters.

**Checks** Every choice of every filter on 12 lists compared with counts worked out separately from the API's data (257 comparisons, more after adding variety to the sample data). Navigation, History, Calendar, Files and Messages checked, plus 14 pages in five language and width combinations, on a scratch database. (Correction: those runs were all in light mode; dark mode was checked in 0.1.15.) 65 backend tests pass (backend unchanged). Lint clean, font complete.

**Deployed** UI 0.1.14 healthy; API stays 0.1.12, PostgreSQL 0.1.1; no other container restarted. The 0.1.13 UI image, scratch database and test containers removed.

**Status** Deployed, not committed. `.env` still has the stray text on lines 1 and 3; deployed with a temporary cleaned copy again.

## 2026-12-23 15:32 ICT — More filters in Clients (release 0.1.13: UI only)

**Prompt** “can you add more filter in Clients tab.thank”

**Changed**
- **More filters** beside status and service: Agent, Business type, Contract, Billing, Needs attention, Client portal, Client since, Last activity. They combine, the button counts them, and **Clear filters** resets everything. Each role gets only the filters whose records it receives; a filter without a real choice is hidden. Definitions in `ui/src/lib/clientFilters.js`.
- Search, filters and page are in the address: they survive opening a client, **All clients**, browser back and reload. The dashboard's **Active clients** number opens the list filtered to Active.
- Fixed in the shared `SearchInput`: on pages that keep the search in the address (Campaigns, now Clients), fast typing lost letters.
- Industry is not a filter: no page shows or edits it.
- English, Khmer and Chinese; no new font characters.

**Checks** Status, Contract, Billing, Needs attention, Client portal, Client since and Last activity compared with lists worked out separately from the workspace data, for four roles (84 comparisons); Agent and Business type tried once each; 27 browser checks pass on a scratch database, in three languages, dark mode and phone width. 65 backend tests pass (backend unchanged). Lint clean, font complete.

**Deployed** UI 0.1.13 healthy; API stays 0.1.12, PostgreSQL 0.1.1; no other container restarted. The 0.1.12 UI image, scratch database and test containers removed.

**Status** Deployed, not committed. `.env` still has the stray text on lines 1 and 3; deployed with a temporary cleaned copy again.

## 2026-12-22 20:16 ICT — Receipts list, paying chosen invoices, sharing from every billing list, signed PDFs (release 0.1.12: API and UI)

**Prompt** “in billing make it able select receipt and paid individually too and also a make it possible to share unpaid invoice and receipt. and can you add a way to sign pdf when exported. thank”

**Changed**
- **Billing → Receipts**: one row per payment, with download, sign and share. Selecting receipts or invoices offers one PDF of up to 30 and all their share links as one text.
- **Clients to collect** shows each open invoice with its own **Record payment** and **Share link**. The combined invoice has a checkbox per invoice; the others stay open. Read “paid individually” as per invoice: within one invoice, payments still settle the smallest service first.
- **Sign PDF** for invoices, receipts and exported tables: draw, upload or reuse a kept signature. It prints above the account's own name with the server's time; visible only, not cryptographic. New `crm/signatures.py`, table `user_signatures` (added at startup), `POST /api/invoices/documents/pdf`, `/api/me/signature`. Clients cannot sign. Share links stay unsigned.
- Shared UI fixes: Escape closes a window whose focused button disappeared; tabs scroll sideways when they do not fit a phone.
- English, Khmer and Chinese; no new font characters.

**Checks** 65 backend tests pass (four parallel parts), one new. 29 browser checks pass on a scratch database, in three languages, dark mode and phone width. Printed PDFs viewed. Lint clean, font complete.

**Deployed** API and UI 0.1.12 healthy. No signature, link or payment was made on the live CRM. db, redis and stalwart not recreated; 0.1.11 images and scratch databases removed.

**Status** Deployed, not committed. `.env` still has the stray text on lines 1 and 3; deployed with a temporary cleaned copy again.

**Next** Ask before removing that text from `.env`. If wanted: a signature kept on the record so share links show it, or a certificate-based signature.

## 2026-12-22 19:21 ICT — Telegram notifications with an on/off switch (release 0.1.11: API and UI)

**Prompt** “can you add push notification via telegram when new update, and add setting turn it off too.thank”

**Changed**
- The bot tells staff and clients about updates that concern them: tasks, messages, consultation, service and detail requests, uploaded and reviewed documents, invoices, payments, service progress, reports and shared files. Role and client scope decide who hears what (`crm/telegram_alerts.py`).
- **Settings → Telegram notifications** for every account: connect with a one-time link, switch on or off, disconnect. /stop and /start in the bot work the same switch. Accounts linked to the Mini App are connected already (one-time step `telegram-alerts`).
- The bot worker sends from a queue in its own thread. An **Open** button opens the record in the Mini App (`/tg?to=`) when its address is set.
- Schema (applied at startup): `telegram_alerts`, `telegram_alert_links`, `telegram_alert_queue`. The client scope rule moved to `access.sees_client`, shared with the API.
- English, Khmer and Chinese; Chinese font rebuilt for 4 characters.

**Checks** 64 backend tests pass (four parallel parts), two new. 22 browser checks pass with the API, the real worker and a stand-in for Telegram on a scratch database: connect, send, switch, /stop, disconnect, Open button. Lint clean, font complete.

**Deployed** API and UI 0.1.11 healthy, bot listening. The one account linked to the Mini App is now on. No test message was sent through the real bot. db, redis and stalwart not recreated; 0.1.10 images and scratch databases removed.

**Status** Deployed, not committed. `.env` still has the stray text on lines 1 and 3; deployed with a temporary cleaned copy again.

## 2026-12-22 18:59 ICT — Share links for invoices (release 0.1.10: API and UI)

**Prompt** “where is the share link button for share Invoice. can you add one. thank”

**Changed**
- Only receipts had share links. Invoices now have them too, under the same expiry, stop and permission rules and the same sharing setting. An invoice link shows the invoice with its latest payments and balance, and its PDF, without signing in.
- **Share link** is in the invoice window (staff and portal), on each row of Billing → All invoices and the client's Billing tab (icon), and on each portal invoice. Settings and client pages list both kinds as **Invoice and receipt links** / **Manage shared links**.
- API: `…/invoices/{id}/document/link[/stop]` for staff and portal, public `/api/public/invoices/{token}[/pdf]`; `kind` on listed links. Schema (applied at startup): `receipt_links.invoice_id`, `payment_id` nullable, exactly one of the two. nginx gives `/invoice/` the `/receipt/` headers.
- UI files renamed: `DocumentActions`, `ShareLinkDialog`, `SharedDocumentPage`, `SharedLinkSettings`. Windows opened from a table cell no longer take on its alignment and no-wrap (`Modal`).
- English, Khmer and Chinese.

**Checks** 62 backend tests pass (three parallel parts), one new for invoice links: roles, other companies, one link for simultaneous requests, public fields, balance after a payment, receipt and invoice tokens kept apart, stop, policy off, deleted client. 16 browser checks pass on a scratch database: staff, portal, public page in three languages, dark and phone, PDF, preview, stop. Lint clean, font complete.

**Deployed** API and UI 0.1.10 healthy; the 2 existing receipt links kept; no link was made on the live system; db, redis and stalwart not recreated; 0.1.9 images and scratch databases removed.

**Status** Deployed, not committed. `.env` still has the stray text on lines 1 and 3; deployed with a temporary cleaned copy again.

## 2026-12-22 18:43 ICT — Consultation form requires the company name (release 0.1.9: API and UI)

**Prompt** “i think company name shouldn't optional”

**Changed** The field is now **Company name** and required on the form. `POST /reservations` answers 400 without one, instead of making up “<name> Business”; the message is translated. Files: `AccessPage.jsx`, `crm/repository.py`, both dictionaries, `test_workspace_flows.py`, `docs/system_design.md`.

**Checks** 61 backend tests pass, with empty and blank names refused. On the live form an empty company name stops the submit (requests were blocked in the browser, so nothing was saved). Lint clean.

**Status** Deployed (0.1.8 images removed), not committed. `.env` still has the stray text on lines 1 and 3; deployed with a temporary cleaned copy again.

## 2026-12-22 18:23 ICT — Consultation form: Telegram username, hints, company types (release 0.1.8: API and UI)

**Prompt** “can update Request a consultation to ask to Telegram Username but make it optional, also add hint to text field, also add preconfig of most company type as a dropdown.thank”

**Changed**
- Form (`AccessPage.jsx`): optional **Telegram username**; a hint in every text field; optional fields marked “(optional)”; **Company type** list (`data/companyTypes.js`, 10 types plus **Other**, which opens a text field) replaces the free-text “Type of business”. English, Khmer and Chinese; Chinese font rebuilt for 7 new characters.
- API: `telegramUsername` on `POST /reservations`, checked and saved without `@` in the new column `reservations.telegram_username` (added at startup). It is unverified, so it is not saved on the contact.
- Staff: the consultation window shows the username as a `t.me` link; search and export include it; the export's “Profession” column is now “Company type”; client pages translate the listed types. Preview seed: a company type instead of a job title.

**Checks** 61 backend tests pass (in three parallel parts). Browser run on a scratch database, 18 checks: three languages, light and dark, 390 to 1440 px, wrong username, Other, optional fields empty, staff search, link and client record. Live form opened signed out; nothing submitted. Lint clean.

**Deployed** `helot-crm-api:0.1.8` and `helot-crm-ui:0.1.8` (= latest); API and UI healthy, no errors in the logs; db, redis and stalwart not recreated; 0.1.7 images and scratch databases removed.

**Open** `.env` gained two stray lines of sign-in page text at the top (18:18, not made by this work): line 1, and the start of line 3 in front of the first comment. Docker Compose refuses the file until they are removed. This release was deployed with a temporary copy without them, whose settings matched every running service. The file itself was not edited.

**Status** Deployed, not committed. Earlier work, including `install.sh`, is committed and pushed to `slop` (a14502d), so the `curl` install address now works.

## 2026-12-22 16:53 ICT — Install script for Ubuntu, Arch Linux and Alpine Linux (no image change)

**Prompt** “can you create bash set script for Ubuntu, Archlinux and Alpine linux. that use curl to fetch set, then it prompt to .env config set. run on machine directly. thank”

**Added** `install.sh`: `curl … | sudo bash` asks for the settings, writes `/opt/helot/.env`, installs PostgreSQL, a cache, nginx and Python from the distribution, builds the UI and runs Helot as systemd or OpenRC services, without Docker. Running it again updates. It also installs a `helot` command (status, restart, logs, admin). Guide: `docs/install.md`; linked from both READMEs.

**Checks** ShellCheck clean. In throwaway containers booting systemd or OpenRC (Ubuntu 24.04 and 26.04, Arch, Alpine 3.23), through `curl | bash` on a pseudo-terminal with wrong answers mixed in: install, sign-in, workspace, 30 MB upload, Khmer and Chinese PDF fonts, file permissions, refused broken update, update with a changed port, kept passwords and data, `.env` edit plus restart, and a restart of the machine all pass. Ubuntu 26.04 first installed the published `slop` branch from GitHub; the others the working tree. Found and fixed there: `su` refuses Arch's service accounts (now `runuser`). Not tested: real hardware, ARM, email sending, an external `HELOT_DATABASE_URL`.

**Status** Not committed or pushed, so the documented `curl` address does not work yet. No image changed, so nothing was rebuilt; test containers and images removed.

## 2026-12-22 16:23 ICT — Every setting in the root .env (release 0.1.7: API and UI)

**Prompt** “can you make sure all config is store in the .env”

**Before** `.env` set 7 of the stack's settings. About 25 more lived only as defaults inside `compose.run.yml` and `compose.yml`; `core-system/config.toml` named the variable holding the database URL; the API and Stalwart ports were tied to 127.0.0.1 in the Compose file with no setting (unlike the UI's `HELOT_UI_BIND`); and the Vite dev server read its API address only from the shell.

**Changed**
- `.env` now sets every setting, at the value in effect before, in commented groups: passwords, database, cache, addresses and ports, upload folder, web and sign-in, Telegram, email campaigns, images, UI dev server. The 7 existing lines were copied byte for byte (no value was printed), and the two admin notes, which no code reads, sit at the end. Still mode 600 and ignored by Git.
- `.env.example` (new, committed): the same 32 settings with defaults and comments, no secrets. README, deployment and build guides start from `cp .env.example .env`.
- `compose.run.yml`: `HELOT_API_BIND` and `HELOT_STALWART_BIND` (default 127.0.0.1); a header says settings come from `.env` and which fixed values are container wiring.
- `core-system/config.toml` removed: `crm/config.py` reads `HELOT_DATABASE_URL` directly (the legacy `SHALOM_DATABASE_URL` still works) and `HELOT_DB_CONFIG` is gone. `test_project_names.py` updated; it also checks the startup error when no connection is configured.
- `ui/vite.config.js` reads its `VITE_` settings from the root `.env` (`envDir` + `loadEnv`). Only `VITE_` names are loaded, so no password can reach the UI; a value set in the shell still wins; Docker builds have no `.env`, so the defaults apply there.
- Left out on purpose, and documented in system_design “Where settings live”: wiring between containers, tuning that ships with the images (Gunicorn workers, nginx size limits, Redis memory cap), settings admins change in the CRM (Telegram bot token, email sender), Stalwart's own configuration, and test or direct-run values.

**Proof nothing changed** Fingerprints of every service's resolved Compose configuration (run and build files, all profiles) were identical before and after. The new API container sees the same settings (cache on, PostgreSQL password set, database URL empty). The UI build produces the same bundle as 0.1.6.

**Files** `.env` (local, not in Git), `.env.example` (new), `compose.run.yml`, `compose.yml`, `core-system/crm/config.py`, `core-system/config.toml` (deleted), `core-system/tests/test_project_names.py`, `ui/vite.config.js`, `ui/package.json` and lockfile.

**Docs** `docs/system_design.md` (“Where settings live”, variable table, database settings without TOML, Vite proxy, file lists), `README.md`, `docs/deployment.md`, `docs/build.md`, `core-system/README.md`, `core-system/api/README.md`, `ui/README.md`, `Agent/DOCUMENTATION.md` (settings rule, variables, versions).

**Version** API and UI 0.1.7: built `helot-crm-api:0.1.7` and `helot-crm-ui:0.1.7` (= latest) and recreated `core-system`, `telegram-bot`, `tax-calendar-sync` and `ui`: all running, API and UI healthy, labelled 0.1.7, no restarts and no errors in their logs; `/api/health` 200 direct and through the UI; published ports unchanged (127.0.0.1:5001 and 127.0.0.1:80). `db`, `redis` and `stalwart` are the same containers as before (not recreated). Removed `helot-crm-api:0.1.1` and `helot-crm-ui:0.1.6`. The PostgreSQL image stays 0.1.1.

**Checks**
- Backend suite on a scratch database: 60 tests pass. UI lint of the changed config and production build.
- The computer rebooted during the first test run (16:15 ICT); every container came back healthy by itself. The leftover `helot_tests` database was dropped, the run repeated on a fresh one, and that was dropped afterwards.

**Status** Completed and deployed. Not committed: the 0.1.1–0.1.7 work is all uncommitted on `slop`.

**Next**
- Add new settings the way `Agent/DOCUMENTATION.md` (“Settings”) describes.
- Waiting on the user: whether to back up the live database and fix its old sample rows (24 task names, one repeated contact), and whether to commit.

## 2026-12-22 08:44 ICT — Language and dark mode on the sign-in pages, sign-in redesign (UI release 0.1.6)

**Prompt** “please add language and dark mode in the log in form and redesign the UI and look. thank”

**How it was checked** Headless Chromium against a scratch API and database (`helot_e2e`, preview seed): sign-in, invitation, consultation request and the Telegram page at 1440, 1280×720, 1024, 768 and 390 px, light and dark, in English, Khmer and Chinese; a new end-to-end test of the preferences; the earlier suites; then the live page on port 80, signed out only.

**Added: language and dark mode on the sign-in pages**
- `AuthPreferences` (new, `components/layout/AuthPreferences.jsx`) at the top right of sign-in, invitation and consultation request: a language menu with each language's own name (English, ខ្មែរ, 简体中文) and the moon/sun button.
- Signed out, a choice applies at once and stays after a reload (`rememberLanguage` → `helot-language`, `rememberTheme` → `helot-theme`; `index.html` paints the theme before first draw).
- Signing in (password or invitation) saves the choice to the account, so the workspace opens the way the sign-in page looked, with no flash of the old language or theme. Picks are held per tab (`sessionStorage` `helot-signin-picks`, `lib/signinPicks.js`): a choice left on a shared computer is not saved into the next person's account, and nothing a previous account left in the browser is copied into another account.
- The top-bar and Settings language menus now switch the page at once and save in the background (`chooseLanguage`), as the theme already did; the account's language comes back if the save fails.
- Language store in `locales/language.js` (`useBrowserLanguage`, `rememberLanguage`, `useLanguageChoice`, `chooseLanguage`); `lib/theme.js` adds `useStoredTheme`, and `rememberTheme` now tells listeners; `LanguageProvider` reads both and gives menus `selected`.

**Redesigned: sign-in pages**
- From 960 px: a brand panel (the photo under a plum gradient, the wordmark, the headline “Everything for your tax and business services, in one place.” and three points) beside a centred form. Narrower: the form alone under the wordmark, with a soft plum glow at the top.
- Form: larger title and lead line, 44 px fields and button, a clear focus ring, one line under the form to switch page (“New client? Request a consultation”, “Already have an account? Sign in”) and a copyright footer. The consultation request form is wider, in two columns; its confirmation shows a check tile.
- Khmer headings get taller lines; the Chinese headline breaks at its comma instead of inside a word. The Telegram page (`/tg`) keeps its look.
- Khmer and Chinese for the 6 new texts.

**Fixed: Chinese characters in mixed typefaces**
- The Chinese font subset (`public/fonts/noto-sans-sc-ui.woff2`) lacked 257 of the 665 characters the Chinese translation uses (站, 英, 棉, 这, 是, 国 …), so browsers drew them in a system font beside Noto Sans SC. Rebuilt from the same OFL source (Noto Sans SC 2.004, variable weight 100–900): all 822 characters the interface uses, 194 kB (was 117 kB).
- `ui/scripts/subset-chinese-font.py` (new) rebuilds it from the translations and the code and stops if a character is missing; the command is in `ui/README.md` (“Fonts”). The Khmer font already holds the whole Khmer block.

**Files** UI: `pages/AccessPage.jsx` (rewritten), `components/layout/AuthPreferences.jsx` (new), `lib/signinPicks.js` (new), `lib/theme.js`, `locales/language.js`, `locales/LanguageProvider.jsx`, `locales/LanguageSelect.jsx`, `components/layout/QuickPreferences.jsx`, `pages/SettingsPage.jsx`, `index.css` (sign-in block), `km.json` and `zh-CN.json` (6 keys), `public/fonts/noto-sans-sc-ui.woff2`, `scripts/subset-chinese-font.py` (new), `package.json` and lockfile.

**Docs** `docs/system_design.md` (sign-in pages, choosing the language, language store, fonts, sync rule now 2,258 keys, theme), `docs/user-guide.md` (sign-in page preferences, personal settings), `ui/README.md` (where to choose the language; Fonts), `Agent/DOCUMENTATION.md` (sign-in preferences rule, Chinese font, chunk size, sign-in layout, versions).

**Version** UI only: `ui/package.json` and lockfile 0.1.6; built `helot-crm-ui:0.1.6` (= latest) and recreated the UI container: healthy, labelled 0.1.6, `/api/health` 200 direct and through the UI, the live bundle carries the new styles and script and serves the new Chinese font, and the live sign-in page renders in light, dark and Chinese with no errors. API, workers, PostgreSQL, Redis and Stalwart untouched (API and PostgreSQL images stay 0.1.1). Removed `helot-crm-ui:0.1.5`.

**Checks**
- UI lint and production build (main chunk 380 kB, 114 kB gzipped); translation scan: none missing.
- New preferences test, all 17 checks pass: language and theme switch at once on the sign-in page and survive a reload; signing in opens the workspace in them with no frame of English or light and saves them to the account; the top-bar language switches at once and saves; after sign-out the sign-in page keeps the last language and theme; a pick in one tab is not carried to another, and someone who picked nothing keeps their own settings. The Settings language also switches at once (56 ms) and saves.
- Earlier suites pass: release checks, connection notice, glitch probe, tab switching (47 switches clean), selection, upload progress and motion. One motion timing check measured 51 ms against its 50 ms limit once and passed on three reruns (the swap measures 34–46 ms). The selection test now deletes the service request it creates; one left by an earlier run had made it fail.
- Backend suite not rerun: no backend code changed.
- Scratch API, database and dev server removed afterwards.

**Status** Completed and deployed. Not committed: the 0.1.1–0.1.6 work is all uncommitted on `slop`, which is level with `origin/slop` at the 0.1.0 commit `e02f79b`.

**Next**
- Commit or push when the user asks.
- After adding Chinese text, rebuild the Chinese font (`ui/README.md`, “Fonts”).
- Waiting on the user: whether to back up the live database and fix its old sample rows (24 task names, one repeated contact).

## 2026-12-22 08:01 ICT — Restyle, label fixes and smooth page changes (UI release 0.1.5)

**Prompt** “ui is a glitchy when move between tab. can you restyle the UI and fix context of label using UI design philosophy like a UI professional. it just doesn't feel like right. everything is all over the place.not sort.thank”

**How it was checked** Headless Chromium against a scratch API and database (`helot_e2e`) loaded with the corrected preview seed: full-page screenshots of all 27 staff and portal pages at 1440 px, then at 390 px, 768 px, in the dark theme and in Khmer (`audit.mjs`); every page, tab, folder and settings section switched while recording remounts, view transitions, layout shift, loading placeholders and page height (`tabs.mjs`); a scan for anything wider than the screen (`overflow.mjs`), all in the session scratchpad.

**Fixed: moving between pages and tabs**
- **Two pages showed through each other.** The page sat in a React `<ViewTransition>`, which cross-faded old and new pages on every change, tab and folder clicks included. Now the old page goes at once and the new one fades in (`.page-enter`, 0.16 s; none with reduced motion).
- **Messenger tabs and Files folders restarted their page**, blanking and redrawing it. `FOLLOWED_PARAMS` in `App.jsx` lists the parameters those pages follow themselves (`view`, `thread`, `tab`, `client`; `place`, `folder`). The messenger's panes load with the page, not on the first tab click.
- **"Loading…" replaced pages you had just seen.** `useWorkspaceData` keeps the last answer per address for the session (`CrmContext` clears it on sign-in and sign-out), so a page opened again shows at once and refreshes quietly. Files keeps the current folder on screen until the next one arrives and dims it only after 0.2 s. Loading lines show only when nothing is on screen (`loading && !data`).
- **Ticking rows pushed the list down.** The selection actions float at the bottom of the screen (`.bulk-bar`), and tables select all from a checkbox in their header (`SelectAllCheck`) instead of a "Select all N results" line above the rows.
- Result: no switch remounts a page within itself or runs a view transition; layout shift at most 0.006; no loading placeholders.

**Restyled: one layout everywhere**
- Shared parts in `components/ui/Primitives.jsx`: `PageHeader`, `KpiRow`/`KpiCard` (icons that match their figure instead of letter badges), `Card`, `CardHeader`, `Toolbar` (search, filters and the result count on one line), `Pagination` and the new `SegmentedTabs`. One `.data-table` style serves every record table: sentence-case 12 px headers, right-aligned tabular amounts, row actions in one column. One set of radii, shadow (`shadow-card`) and spacing; section headings `text-base font-semibold`; the 650 font weight, which Inter does not load and so rendered bold, is 600.
- Rebuilt on it: Clients, Services, Documents, Tasks (toolbar card, board and list), Billing (one card with **Clients to collect** / **All invoices** tabs), Contacts (one ⋯ menu per row), Consultations, Campaigns, History (a records table and an activity list), User accounts (**Staff** / **Portal logins** tabs, access roles as cards), client detail (key numbers, tables for services, documents and billing, real tabs, rows aligned on Tasks and Notes), Reports (a filters card; the trend chart runs full width, so its last month is no longer cut off), Settings (left-aligned like every other page), Calendar (**Dates this month** shows 12 with **Show all**: the page was 10,630 px tall), the Messages notes log, Dashboard tiles, portal Invoices (Invoices / Receipts tabs, an **Overdue** filter and badge) and portal Documents.
- Phones: key numbers two a row without icons, tighter table cells, and the status under the name on Clients and User accounts. Nothing is wider than the screen at 390 px or 768 px (User accounts was 2 px wider: screen-reader-only header labels escaped the scrolling table, so `.data-table` is now `position: relative`).
- Chart legend swatches had no size since the 0.1.1 palette change and did not show; restored.

**Fixed: order and alignment**
- Billing's total row sat one column to the right of the amounts above it.
- All invoices newest first; Contacts by company with the primary contact first; staff by name and portal logins by company; recent interactions newest first.
- Message, consultation update, campaign history and Telegram times read "20 Dec 2026, 9:30 AM" like every other date, or only the time for today (`formatDateTime`).

**Fixed: labels**
- Form labels in sentence case ("Due date", "Payment history", "Business type"), and clearer names: "Engagement Status" → "Service status", "Contract Expiration Date" → "Contract end date", "Target Due Date" → "Due date", "Reminder Status" → "Reminder".
- Words that did not fit the page: "Manage reservations" → "Manage consultations"; Campaigns' "Current" status → "Not archived"; "Mailbox server (Stalwart)" → "Email server"; client detail's "approaching deadline" (it counted high-priority or overdue tasks) → "n high priority or overdue"; History's follow-up "Date" → "Logged"; Reports' uppercase filter captions removed.
- English counts say "1 invoice", not "1 invoices" (`language.js`: a singular noun after a placeholder whose value is 1).
- Khmer and Chinese for every new or changed label: 1,214 keys, none missing.

**Preview seed** (`database/seeds/preview.sql`; no image contains it)
- Each active company's second contact (`SAMPLE-CONTACT-N`) repeated its primary contact, so Contacts listed nine people twice. Each is now a different person (`finance@sample-N.example`).
- Activities were inserted in client order, but History and the dashboard list them by insert order (`created_seq DESC`), so they were jumbled. They are now inserted oldest first.
- Task titles lower-cased the service name ("Reconcile moc filing inputs"); now "Reconcile MOC Filing inputs".

**Files** UI: `App.jsx`, `index.css`, `lib/useWorkspaceData.js`, `context/CrmContext.jsx`, `locales/language.js`, `LanguageProvider.jsx` (`formatDateTime`), `km.json`, `zh-CN.json`; components `ui/Primitives.jsx`, `ui/SelectableList.jsx`, `ui/DeleteAction.jsx` (a controlled mode for row menus), `ui/DataCharts.css`, `files/FileBrowser.jsx`, `dashboard/DashboardParts.jsx`, `modals/CrmModals.jsx`, `modals/BillingModals.jsx`, `consultations/ConsultationUpdate.jsx`, and heading and shadow clean-ups in `transfer/ExportDialog.jsx`, `transfer/ImportDialog.jsx`, `ui/InvoiceServices.jsx`, `ui/ServiceProgress.jsx`; pages Overview, Clients, ClientDetail, ClientUsersTab, ClientProfileRequest, Services, Documents, Tasks, TaskReportPanel, Billing, DraftInvoices, Contacts, Reservations, Campaigns, Archive, UsersAccess, Reports, Settings, ReceiptLinkSettings, Calendar, Communications (and its CSS), TelegramChat; portal Invoices, Records, Messages, Calendar, Files and Reports. No API or schema change.

**Docs** `docs/system_design.md` (page remount, page layout, tables, `SegmentedTabs`, motion, `formatDateTime`, `/users`), `docs/user-guide.md` (Billing and User accounts tabs, renamed labels, portal Overdue filter, Contacts delete), `docs/deployment.md` (Email server), `Agent/DOCUMENTATION.md` (page restarts, layout and label rules, seed notes, versions).

**Version** UI only: `ui/package.json` and lockfile 0.1.5; built `helot-crm-ui:0.1.5` (= latest) and recreated the UI container: healthy, labelled 0.1.5, `/api/health` 200 direct and through the UI, the live stylesheet carries the new rules, and the sign-in page renders in light and dark with no errors. API, workers, PostgreSQL, Redis and Stalwart untouched (API and PostgreSQL images stay 0.1.1). Removed `helot-crm-ui:0.1.4`.

**Checks**
- UI lint and production build; translation scan: none missing.
- Backend suite on a scratch database with the new seed: 60 tests pass.
- Switching probe above, and screenshots at every width, theme and language reviewed.
- Earlier suites updated for the new markup (client tabs are `role="tab"`, select-all is a header checkbox, page changes fade instead of crossing over, the import check now waits for the dialog) and all pass: connection notice, glitch probe, selection, motion, release checks and upload progress.
- Scratch API, database and dev server removed afterwards.

**Status** Completed and deployed. Not committed: the 0.1.1–0.1.5 work is all uncommitted on `slop`. `slop` is level with `origin/slop` at the 0.1.0 commit `e02f79b` (pushed 2026-12-21 21:40 ICT, not from an agent session); nothing newer is pushed.

**Next**
- Commit or push when the user asks.
- New pages follow the layout rules in `Agent/DOCUMENTATION.md` (“Page layout and labels”).

## 2026-12-22 04:06 ICT — Upload progress fixes (UI release 0.1.4)

**Prompt** “Can you fix UI for uploading file the progress bar is glitchy. The file name too long make it glitchy. Thank”

**How it was checked** Headless Chromium against a scratch API and database, uploading files with names of about 160 characters over an upload throttled to 400–600 KB/s, sampling every frame (the bar, the elements around it, overflow) and counting React renders through a stand-in DevTools hook (`upload.mjs`, `khmer.mjs` in the session scratchpad).

**Fixed**
- **The bar stuttered: every progress tick re-rendered the whole app** (115–370 components per tick; progress was `CrmContext` state). New `lib/uploadProgress.js` keeps the upload in a small store; only the bars that show it render (13–74 components per tick, mostly the page's own). It publishes only a new whole percent.
- **Files: the bar vanished and came back between files**, so the list jumped up and down and the bar restarted at 0 for each file. Now one bar covers all the files: it fills once by bytes across them, stays up between files and reads "2 of 3 · 45% uploaded".
- **Add a document: a long file name spilled out of the dashed box** (266 px past it, with a sideways scrollbar in the window). The box (`UploadField`) keeps the name on one line and shows the upload inside it, without changing size.
- **Client portal on a phone: the bar under the upload button pushed the page 608 px wider** with a long name. The bar now has a line of its own under the document row.
- **The portal's upload button wobbled** as its label counted "Uploading 9%", "Uploading 10%"… It now keeps one size and reads "Uploading…"; the percent is on the bar.
- **A document's details window showed no progress** (only the card in the corner). Its dashed box shows it in place now.
- **Messages: the attachment row was swapped for a bar while sending**, and came back for a moment before the message went. The row stays, with the percent beside the name and a thin bar under it.
- **Task report: a plain browser progress bar**, unlike the others; it uses the shared bar now, and a long report file name stays inside its button.
- **Bars appeared and vanished abruptly**, pushing the content. They open and close their space smoothly (`.upload-spot`), the fill glides (a transform rather than a width), and a sheen runs across it while the server saves the file. The corner card slides out when done, and it no longer flashes after a window closes with a finished upload.
- **Long names in general**: `FileName` keeps a name on one line and drops its middle rather than its end, so the type stays visible ("Quarterly_VAT_Reconcil…D_v12.pdf"). It never splits a letter from its marks or a Khmer subscript, shows the full name on hover and gives screen readers the whole name. Percent labels have a fixed width, so nothing shifts as the digits change.

**Files** `lib/uploadProgress.js` (new), `components/ui/UploadProgress.jsx` (rewritten: `FileName`, `UploadStatus`, `UploadTrack`, `UploadSpot`, `UploadField`, `UploadProgress`), `context/CrmContext.jsx` (`changeWithFile`; `uploadProgress`, `inlineUploads`, `showUploadAt` and `driveUpload` removed), `components/files/FileBrowser.jsx`, `components/modals/CrmModals.jsx`, `pages/DocumentsPage.jsx`, `pages/portal/PortalRecords.jsx`, `pages/portal/PortalMessagesPage.jsx`, `pages/TaskReportPanel.jsx`, `index.css` (upload rules in the Motion section), `locales/km.json` and `zh-CN.json` (two unused strings removed). No API or schema change.

**Docs** `docs/system_design.md` (upload progress, Files route, motion), `docs/user-guide.md` (File uploads), `Agent/DOCUMENTATION.md` (upload progress rules, versions).

**Version** UI only: `ui/package.json` and lockfile 0.1.4; built `helot-crm-ui:0.1.4` (= latest) and recreated the UI container: healthy, labelled 0.1.4, `/api/health` 200 direct and through the UI; the live stylesheet has the upload rules and sign-in is fine in light and dark. API, workers, PostgreSQL, Redis and Stalwart untouched (API and PostgreSQL images stay 0.1.1). Removed `helot-crm-ui:0.1.3`.

**Checks**
- UI lint and build.
- Upload walk-through, all pass: Files (no blinking between files, the list glides at most 6 px a frame, no overflow, one bar width), Add a document (long name inside the box, bar inside the window, no corner card even as it closes), details window (progress in place), portal desktop and phone (button holds still, row opens smoothly, no overflow), messages desktop and phone (long name inside the composer, which changes size once, when the message is sent), the corner card after leaving Files (fits, stays up between files, slides away), dark theme, reduced motion (nothing animates), every bar visible; Khmer labels and a Khmer file name.
- Earlier suites: connection notice, selection, import, glitch probe and motion all pass; release checks 28 with the one known script issue.
- Scratch API, database and dev server removed afterwards.

**Status** Completed and deployed. Not committed (the 0.1.1–0.1.4 work is all uncommitted on `slop`, 1 commit ahead of origin, not pushed).

**Next**
- Commit or push when the user asks.
- New upload spots: `startUpload` plus `UploadSpot`/`UploadField`; never progress in React context state.

## 2026-12-22 02:41 ICT — UI glitch fixes and animation (UI release 0.1.3)

**Prompt** “Can you find and fix UI bugs it a little glitchy. Also add animation.thank”

**How the bugs were found** Code review plus a headless Chromium walk-through of the staff workspace, the phone layout and the portal against a scratch API and database, with React development warnings, layout-shift entries, placeholder flashes, scroll positions, remounts and timings recorded (`glitch.mjs`, `probe.mjs` in the session scratchpad).

**Fixed**
- **Every page remounted whenever anything in its address changed.** Effects: the Campaigns search kept only the first character typed (each keystroke remounted the page and dropped focus); the Contacts client filter remounted the page; closing a task, document, consultation, service progress or note opened from search reset the page (search, filters, scroll); choosing a conversation remounted the messenger and reloaded its inbox. Now `usePageKey` (`App.jsx`) restarts a page only for another path or, in the staff workspace, a push or back/forward with a new query; a replace keeps it, and the messenger's `thread`/`tab`/`client` never count. The Contacts filter now replaces (as the campaign filters do).
- **“Opening your workspace…” flashed on every first visit to a page.** The page key sat outside the `Suspense` boundary, so each navigation mounted a new boundary and showed its placeholder. The key now sits inside it (`<ViewTransition key>`), so the current page stays until the next is ready; and `usePreloadedPages` downloads the workspace's other pages in idle time after sign-in, so navigation does not wait.
- **Staff pages could open scrolled down** (hidden until now by that flash). Both layouts scroll a new path to the top in a layout effect, before it is drawn.
- **The page jumped sideways by the scrollbar's width when a dialog opened or closed** (Modal locks body scroll). `:root` keeps `scrollbar-gutter: stable`.
- **The theme switched only after the server answered**, re-rendering the whole workspace, with elements that have colour transitions fading at their own pace. New `lib/theme.js`: `chooseTheme` shows the theme at once and saves in the background (reverts if the save fails), used by the top-bar toggle and Settings; `paintTheme` cross-fades the page with `document.startViewTransition` and `.theme-switching`.
- **A reload flashed the other theme** for anyone whose choice differs from their device (the app used the device setting until the account loaded). The account's theme is remembered in `localStorage` `helot-theme`; an inline script in `index.html` applies it before first paint and `LanguageProvider` uses it until the account loads.

**Animation** (all off with reduced motion; Motion section at the end of `index.css`)
- Pages cross over: React's `<ViewTransition enter="page-enter" exit="page-exit" update="none">`: the old page fades out, the new one fades and rises in; changes inside a page (filters, typing, conversations) do not animate.
- Dialogs fade in and rise (`.modal-overlay`, `.modal-panel`); popovers and menus pop in (`.workspace-popover`, `.menu-pop` on RowMenu and TransferMenu); toasts and the upload card slide in, and toasts slide out (`dismissToast` marks them `leaving` for 180 ms); the phone navigation drawer slides in over a fading backdrop; theme changes cross-fade.
- Sidebar links, toolbar buttons, search results, messenger tabs and theme choices ease their hover and selected colours.

**Files** `App.jsx`, `lib/theme.js` (new), `index.html`, `index.css`, `locales/LanguageProvider.jsx`, `context/CrmContext.jsx`, `components/layout/WorkspaceLayout.jsx`, `PortalLayout.jsx`, `QuickPreferences.jsx`, `components/ui/Primitives.jsx`, `RowMenu.jsx`, `UploadProgress.jsx`, `components/transfer/TransferMenu.jsx`, `pages/ContactsPage.jsx`, `pages/SettingsPage.jsx`. No API or schema change.

**Docs** `docs/system_design.md` (lazy pages and preloading, page remount, theming, motion), `Agent/DOCUMENTATION.md` (page restarts, theme, motion, loading, versions).

**Version** UI only: `ui/package.json` and lockfile 0.1.3; built `helot-crm-ui:0.1.3` (= latest) and recreated the UI container: healthy, labelled 0.1.3, `/api/health` 200 direct and through the UI; the live page serves the theme script and the motion rules, and sign-in is fine in light and dark. API, workers, PostgreSQL, Redis and Stalwart untouched (API and PostgreSQL images stay 0.1.1). Removed `helot-crm-ui:0.1.2`.

**Checks**
- UI lint and build.
- Chromium against a scratch API and database (both removed), on the dev server and again on the production build: glitch walk-through clean apart from expected notes (the 401 before sign-in; clicking the page already open); targeted probe: no glitches (campaign search keeps “abc” and focus; Contacts, closing a task and switching conversations keep the page; the same task reopens from search); motion and theme: all pass (transitions on page changes only, not while typing or switching conversations; pages start at the top; no sideways jump; dialog, popover, menu, toast in/out and drawer animate; theme switches in about 60 ms even with a 2 s server and survives a reload with no flash; reduced motion: nothing moves and the theme swaps at once; pages preload; the portal never downloads staff pages; no console warnings); connection notice 32/32; release checks 28 with the one known script issue; selection and import checks pass.

**Status** Completed and deployed. Not committed (the 0.1.1–0.1.3 work is all uncommitted on `slop`, 1 commit ahead of origin, not pushed).

**Next**
- Commit or push when the user asks.
- New filters or address tidying must use `setParams(…, { replace: true })`; new pages register with `page(…)` in `App.jsx`; new animations go in the Motion section, inside the reduced-motion guard.
- Not changed: Inter still loads from Google Fonts (`display=swap`), so a first visit can reflow text when it arrives; self-hosting it like the Noto fonts would remove that.

## 2026-12-22 02:07 ICT — Connection lost notice at the top centre (UI release 0.1.2)

**Prompt** “Can you move the reconnect notification to top, middle. Thank”

**Change** The Connection lost notice (signed-in session, server lost, changes locked) moves from the bottom-right toast stack to the top centre of the page, just under the top bar. Its card and wording are unchanged.
- `components/layout/ConnectionNotice.jsx` renders its own holder: an always-present live region (`.connection-notice`), so the notice is still announced once when it appears; the countdown stays `aria-live="off"`. Both layouts (`WorkspaceLayout.jsx`, `PortalLayout.jsx`) render it right after the header instead of inside the toast stack.
- `index.css`: the holder is sticky at `top: 70px` (the header's height) with zero height and `display: flow-root`, so the card's 12px margin cannot push the page down. The card is 26rem wide (full width less 16px a side on phones), centred over the page beside the sidebar, stays under the top bar as the page scrolls, and slides in (no motion with reduced motion).
- Layers: the notice is z-70, above dialogs. `.workspace-toolbar:has(.workspace-popover)` raises the header to z-80 while one of its menus is open, so search results, reminders and the account menu draw over the notice.
- Dialogs open below the notice: while it shows, it sets `--connection-notice-bottom` on `<html>` (ResizeObserver, offsets so the slide-in does not skew it). `.modal-overlay` (added to the `Modal` backdrop in `components/ui/Primitives.jsx`) pads its top to that + 12px, and the dialog is capped to the space left (`max-h-[90vh]` → `max-h-[min(90vh,100%)]`). Without the notice, dialogs are where they were.
- Found while checking: at the top centre, the notice had covered the title and close button of tall dialogs such as New client; the dialog change above fixes it.

**Docs** `docs/user-guide.md` (When the server is unavailable). `docs/system_design.md`: layout, `Modal` primitive, ARIA list, and the backend-offline and local-development passages, which still described the 503 page for every outage (out of date since the 18:26 change on 21 December). `Agent/DOCUMENTATION.md`: connection notice and versions.

**Version** UI only: `ui/package.json` and its lockfile 0.1.2; built `helot-crm-ui:0.1.2` (= latest) and recreated the UI container: healthy, labelled 0.1.2, `/api/health` 200 direct and through the UI. The API, workers, PostgreSQL, Redis and Stalwart were not restarted; the API and PostgreSQL images stay at 0.1.1. Removed the superseded `helot-crm-ui:0.1.1`.

**Checks**
- UI lint and build; `git diff --check` clean.
- Chromium against a scratch API and database (both removed afterwards): 30 notice checks pass, no page errors. Covered: position at 1440, 1280 and 390 px, light and dark, staff and portal; no page shift; stays under the top bar on scroll; search box uncovered; reminders and account menus over it; dialogs below it with their close button clear, including a dialog already open when the connection drops (typed text kept); save locked; on reconnect the notice goes, the restored toast shows bottom right and dialogs are back in place.
- Release checks 28 pass with the one known script issue; selection and import checks pass.
- Live: the served CSS has the new rules; sign-in page fine in light and dark, no page errors.

**Status** Completed and deployed. Not committed (branch `slop` is 1 commit ahead of origin, not pushed; the 0.1.1 palette work is also uncommitted).

**Next**
- Commit or push when the user asks.
- New overlays above z-50 should keep clear of the notice the way `Modal` does, or sit under it.

## 2026-12-21 23:26 ICT — Colour scheme redesign that keeps the purple (release 0.1.1)

**Prompt** “can you redesign the the color scheme bu keep the purple. thank”

**Objective** A fresh, consistent palette around the brand plum `#401457`, with one source of truth for both light and dark mode.

**Design** Values chosen in OKLCH (hue 311 for plum, 75 for the neutrals), every text colour checked for WCAG AA on its backgrounds:
- plum kept for buttons, links, selection and the sidebar, which is now a plum gradient (`#45175E` → `#2C0C3D`);
- warm “porcelain” neutrals (canvas `#F8F5F2`, lines `#E6E1DB`) replace the lavender greys;
- a gold accent (`#ECB84E` on `#2C1D36`) for sidebar badges, a marker on the current page and the portal greeting's button;
- status colours retuned (success, teal, warning, danger, info, orange), each as text, soft background, line and solid;
- a dark mode with plum-tinted surfaces; large plum panels use separate `banner` tokens, so they stay deep there.

**How**
- `ui/src/index.css`: `@theme static` with 68 colour tokens (plus `white` and `black`). Tailwind's default palette is switched off (`--color-*: initial`). Component CSS uses `var(--color-…)`.
- `ui/src/appearance.css`: rewritten as the dark values of the same tokens; the 82 `[class~="…"]` overrides for chosen hex classes are gone, so dark mode now covers every colour.
- 69 UI files and `ui/index.html`: about 2,200 hex classes (`text-[#766E84]`, `bg-white`, `plum-*`, chart `amber-500`…) replaced with token classes (`text-muted`, `bg-surface`, `bg-brand-soft`, `bg-warning-solid`…) by a role-aware script. No hex or default-palette colour classes remain.
- `DataCharts.css`, `CommunicationsPage.css`, `PortalMessagesPage.css`: on tokens, and their dark-mode blocks removed.
- `lib/telegramWebApp.js` reads `--color-surface`/`--color-canvas` for Telegram's header, and skips painting until the stylesheet has applied.
- Portal greeting (`PortalRecords.jsx`): `banner` gradient and a gold **Message your team** button. The reminder dot ring is `border-surface`.

**Server**
- `crm/repository.py` writes token classes for avatars and badges (`PLUM_BG`, `PLUM_TEXT`, `TEAL_BG`, `TEAL_TEXT`; the service catalogue too). `index.css` keeps them generated with `@source inline`.
- New one-time data step `palette-tokens` (`repository.use_palette_tokens`, registered in `crm/database.py`) renames stored hex classes in `clients`, `activities` and `communications`: teal stays teal, amber becomes warning, anything else plum. Live database: 19 + 52 + 14 rows renamed.
- PDF templates `crm/document_assets/billing.html` and `export.html` use the light palette's hex values.
- Seed `database/seeds/preview.sql` uses token classes.
- New test `test_stored_colours_are_palette_tokens`.

**Docs** `docs/system_design.md` “Theming and dark mode” rewritten (token families, no default palette, server classes, data step), plus the portal header and messenger lines. `ui/README.md` brand colours. `Agent/DOCUMENTATION.md` “Colours” rule.

**Version** `ui/package.json` and its lockfile 0.1.1. Built API, UI and PostgreSQL 0.1.1 (= latest) and redeployed API, Telegram and tax-calendar workers and UI: all labelled 0.1.1, `/api/health` 200 direct and through the UI. db, redis and stalwart left running. Removed the superseded 0.1.0 tags.

**Checks**
- UI lint and build. A scan found no colour class that is not a token. pyflakes and `git diff --check` clean.
- Backend: 60 tests OK in a scratch database.
- Chromium against a scratch API and database (both removed): before and after screenshots of 22 pages and states in light and dark (staff pages, portal, sign-in, registration, modal, reminders, connection notice, 503 page), no page errors. Release checks 28 pass; the one failing check is the known script issue (import window opened from a different menu item; `importcheck.mjs`, which checks that wording, passes). Selection checks all pass.
- Invoice and export PDFs rendered and reviewed.
- Live sign-in page: canvas `#F8F5F2` and plum button in light mode, dark canvas and lighter plum button in dark mode, no page errors.

**Status** Completed and deployed. Not committed (branch `slop` is 1 commit ahead of origin, not pushed).

**Next**
- Commit or push when the user asks.
- New UI colours must use the token classes; add a token in both `index.css` and `appearance.css` when no existing one fits.
- If the db container fails to start, `docker compose -f compose.run.yml up -d db` recreates it on helot-crm-postgres:latest (now 0.1.1, same PostgreSQL) with the same volume.

## 2026-12-21 21:30 ICT — Cleanup, faster loading, new seed data, docs, version reset to 0.1.0

**Prompt** “can you optimize and clean up code, update new database seed, update documentation, revert version back to v1 and clean up UI to context. prepare for push but do not push. also clean up docker container and images just keep the project anything else remove.” Answers: v1 means 0.1.0; delete unused Docker volumes.

**Optimization**
- `ui/src/App.jsx`: the 11 eagerly imported staff pages are now `React.lazy` too. Main chunk 587 → 375 kB (160 → 111 kB gzipped); the build's 500 kB warning is gone.
- Translations load on demand: `locales/language.js` (`loadLanguage`, `languageReady`, `useLanguageReady`, `preferredLanguage` moved here), `LanguageProvider.jsx` (keeps the last language until a new one arrives; remembers a signed-in user's language), `main.jsx` (fetches the expected language before the first render), `lib/useConsultationUpdate.js` (Send waits for the message language), `vite.config.js` (dropped the single `languages` chunk). English pages no longer download 94 kB gzipped of dictionaries; km is 53 kB and zh-CN 47 kB, each only when used.

**Cleanup** Removed `core-system/create_admin.py` (an undocumented shim for `scripts/create_admin.py`); dropped two placeholder-free f-strings in `crm/repository.py`. Checks found no unused UI files or exports and no Python unused imports (pyflakes clean); vulture's remaining hits are framework callbacks.

**UI context** The import review and a billing hint showed staff the internal project name: “Already in Helot” and 7 other strings now say “the CRM” (`ImportDialog.jsx`, `lib/dataTransfer.js`, `crm/imports.py`, km and zh-CN keys renamed in place, test, user guide, system design).

**Seed** `database/seeds/preview.sql`: colleague login `colleague@email.com` / `colleague` (Sokun Chea, company User at Lantern Supply), one `invoice_lines` row and `subtotal` per seeded invoice, and a pending service request `SAMPLE-SRQ-6` on Silver Reed Design. Still one transaction and safe to rerun (checked twice on an empty database). `test_client_users_tab_lists_portal_accounts_of_visible_companies` now also checks the colleague signs in as a User with Malis Heng as admin. The live preview database was not reseeded.

**Docs** README, database/README (six logins), docs/README, docs/system_design.md (code splitting, on-demand translations, seed, key count 2,200), user guide wording; 0.1.x “since” notes removed from current docs, the Agent documentation and a code comment.

**Version** Reset to 0.1.0: `ui/package.json` and its lockfile 0.0.0 → 0.1.0 (Compose and Dockerfile defaults were already 0.1.0). Rebuilt API, UI and PostgreSQL as 0.1.0 (= latest) and redeployed API, Telegram and tax-calendar workers and UI: all labelled 0.1.0, health 200 on 5001 and through the UI. Older entries below name 0.1.1–0.1.24; those local builds no longer exist.

**Docker cleanup** Removed 77 image tags (helot-crm 0.1.1–0.1.24 and `local`, old shalom-crm images, mysql, four onlyoffice images, curl), dangling build cache and 68 unused volumes (66 anonymous, `helot_shalom_data`, `shalom-test_shalom_data`; 4.4 GB). Docker went from about 14 GB to 2.9 GB. Kept: helot-crm-api/ui/postgres `0.1.0` and `latest`, `python:3.12-slim` (API build base), redis, stalwart, the 7 project containers and volumes `helot_crm_secrets`, `helot_pgdata`, `helot_stalwart_config`, `helot_stalwart_data`. The db container was left running, but its untagged original image record (aa65afccfff9) was removed by the prune; its container layer is intact and PostgreSQL 18.7 serves normally.

**Checks** UI lint and build, pyflakes, `git diff --check`. Backend: 59 tests OK in a scratch database. Chromium against a scratch API and database (both removed): 29 checks: no dictionary on English pages, 13 staff pages open, seeded invoice line and request shown, consultation message in Khmer while the workspace stays English, switching to Khmer, remembered and first painted in Khmer after reload, import wording, no “Helot” on the page, portal fetches no staff page code, colleague signs in as User and cannot invite, no page errors.

**Status** Completed. Committed on branch `slop`, not pushed.

**Next** Push when the user asks. If the db container ever fails to start, `docker compose -f compose.run.yml up -d db` recreates it on helot-crm-postgres:latest (0.1.0, same PostgreSQL 18.7) with the same `helot_pgdata` volume. To show the new sample rows in the live preview, run the seed import from database/README.md (it adds a login with a public password).

## 2026-12-21 21:03 ICT — Selection only where bulk actions fit (UI 0.1.24)

Completed “can you remove selection on some list that doesn't fit the context of the system.” Rule: keep checkboxes only on lists whose selection can change or export records (status, archive and restore, delete, stop sharing, end conversations, staff exports); a list without a `kind` offered only Copy and a summary CSV, so those lost selection.

Removed from: dashboard widgets (`DashboardParts`, two lists), chart data and breakdown rows (`DataCharts`), staff Calendar agenda, client page Overview services summary and Recent activity, client Users tab, Services catalog and staff service requests, Billing clients-to-collect balances (checkbox column and colSpan 6 → 5), History activity log, Telegram subscribers and Telegram chat list, campaign recipients, and every read-only portal list (`PortalRecords` five lists, Invoices and Receipts, Reports, Files, Calendar). New `off` prop on `SelectableList` (renders the rows with no selection; `RowCheck` then draws nothing) turns it off for the portal file browser and the portal and colleague chat inboxes, which kept it only for staff. Kept: Clients, Services, Documents, Tasks, Notes and follow-ups, Consultations, Contacts, Campaigns, User accounts, History records, Billing invoices and drafts, receipt links, staff Files, staff Messages, client page tabs, portal service requests. User guide “Working with several records” lists where selection appears.

UI lint and build passed. Chromium against the 0.1.23 API on a scratch database (dropped afterwards): 32 page checks (selection present or absent as intended for staff and portal, no page errors) plus ticking a client and opening a bulk action. Deployed UI 0.1.24 (only the UI changed); health 200 directly and through the UI. No API or schema change.

## 2026-12-21 20:37 ICT — Company admin and portal colleagues (release 0.1.23)

Completed “can you start build docker after each change. also make primary contact of the client company be able to add their Colleagues. add role for them like primary contact is admin and Colleagues is user.” The first part is saved as a standing preference: rebuild the images and restart the local stack after every change.

**Rules (decided, not asked).** The company admin is the portal login explicitly linked to the primary contact (`client_contacts.portal_user_id` on the row `clients.primary_contact_id` names), never a name or email match, because users can change their own sign-in email. Only the admin invites and manages colleagues, changes company details and logo, withdraws change requests and hands the role on (portal primary-contact switch). Everyone else is a User: normal portal use, read-only company details, the colleague list without Inactive people and without sign-in times. Colleagues join through a one-time link (seven days) the admin copies and sends. At most 50 portal logins per company. Addresses already in use get one generic message. The admin cannot turn off their own sign-in. A staff invitation for a company without an admin links the new login when its email is the client record's email, or its name is the primary contact's and unique at the company. A one-time startup step (`data_migrations` row `company-admins`) linked each company's unlinked primary contact to its one matching active login.

**Files.** Schema: table `data_migrations`. New `core-system/crm/company_members.py`; changed `crm/primary_contacts.py` (`_link_primary`, `link_new_login`, `backfill_admins`, admin-only portal `choices`/`switch`), `crm/repository.py` (`company_admin`, `is_company_admin`, bootstrap `companyAdmin`, portal `companyRole` and `company.adminName`, staff invitation link), `crm/database.py` (`_apply_data_migrations`), `crm/cache.py` (key v4), `api/routes.py` (`/api/portal/colleagues…`, 403 `Only your company admin can do this.` on portal company routes), `database/seeds/preview.sql` (client@email.com is Lantern Supply's admin), `tests/test_workspace_flows.py` (helper `company_admin`, four tests updated, two new). UI: new `pages/portal/PortalColleagues.jsx` (Settings → Colleagues); `SettingsPage.jsx`, `CrmContext.jsx` (`makeCompanyAdmin`), `PortalCompanyDetails.jsx` (read-only for users, portal picker removed), `PortalMessagesPage.jsx` (empty-colleagues text by role), `ClientUsersTab.jsx` and `PrimaryContactPicker.jsx` (Company admin badge, hint, no-admin warning), `UsersAccessPage.jsx`, `Primitives.jsx` (Admin, User, Company admin badges), `index.css`/`appearance.css` (`.read-only-fields`), km and zh-CN (44 strings, one obsolete removed). Docs: user guide (new section “Colleagues in the client portal”), API README, Agent documentation.

**Checks.** Backend suite 59 tests OK (57 before, two new) in temporary schemas. UI lint and build passed. Headless Chromium against the new API on a scratch database (`helot_e2e`, dropped afterwards): 32 checks of the full flow (invite, generic collision message, renewed link, accept, read-only user views, handover, turn off and back on, staff badge, Khmer) passed three runs in a row, plus 13 checks of no-admin companies, the Messages empty state, staff warning and light and dark read-only fields.

**Release.** 0.1.23 (API, UI, PostgreSQL images) deployed; it also carries the 18:26 offline lock. The machine rebooted during the first build and left containerd with image snapshots whose files were missing (snapshots 2694/2695): the half-built `helot-crm-ui:latest` could not start and every UI build failed at unpack. Fixed by pointing `latest` back to 0.1.22, deleting the two broken UI images (no container used them), clearing build cache and rebuilding; all three 0.1.23 images were then started once to prove they unpack. After the reboot `helot-ui-1` had exited (255) at boot and was started again before the release. Recreated core-system, telegram-bot, tax-calendar-sync and ui only (`--no-deps`); db, redis and stalwart untouched. Verified: API and UI health 200, all four containers report 0.1.23, `data_migrations` has `company-admins` once, 3 companies have portal logins and 2 now have an admin, no errors in the logs.

**Status / next.** Completed. One company with portal logins has no admin: staff choose the right login as primary contact on Client → Users, which shows a warning there. Invited addresses are not verified, as with staff invitations and sign-in email changes. During browser testing (19:19–19:21) the live API health check timed out for about 45 s under disk pressure from the scratch database resets on this SATA disk; it recovered without a restart.

## 2026-12-21 18:26 ICT — Lock changes instead of the 503 page while signed in

Completed “Can you switch from using page 503 to a small notification and locked change until connect is back. when ready logged in. Keep 503 for not log in yet.” Signed-in sessions that lose the server keep their page, show a small Connection lost notice in the toast corner (countdown, Retry now) and lock changes until the connection is back; signed-out sessions still get the 503 page. Changed App.jsx, context/CrmContext.jsx (`changesLocked`, `useChangesLocked`, unlock toast, immediate health check after a network failure), lib/workspaceApi.js (`lockChanges`, `assertChangesAllowed`, `CHANGES_LOCKED_MESSAGE`: non-GET requests refused before sending), lib/crmFiles.js (uploads refused), components/ui/Primitives.jsx (submit buttons disabled with a reason), both layouts, ServiceUnavailablePage.jsx (clock moved to the new lib/useNow.js). New components/layout/ConnectionNotice.jsx. Five strings in km and zh-CN. Updated user guide and Agent documentation. No API or schema change.

UI lint and build passed. Headless Chromium against a mock API (13 checks): typed text kept and Save disabled while offline, no write reached the server (including a direct `requestWorkspace` PATCH), notice gone and Save working after reconnect, 503 page when signed out. Deployed in 0.1.23 (20:37 entry). Reads such as GET pages and downloads are still allowed while locked and simply fail until the server is back.

## 2026-12-21 18:11 ICT — Select and update multiple records

Completed “can you add seletion to all of the list so it easier manipulate a lot data. thank” with option 1. Added SelectableList.jsx and listActions.js, connected staff, client detail and portal pages, dashboard and report components, file browser, calendar and inbox lists. Updated index.css, km and zh-CN locales, user guide and Agent records. Scoped selection to filtered results and added copy, permitted exports, eligible status changes, archive and restore, link revocation and confirmed soft deletion. No schema or API changes.

UI lint, build and diff checks passed. Isolated Chromium checks covered desktop and phone sizes, three roles, filtering, pagination, export scope, CSV download, task changes, archive and restore, partial failure, campaign deletion, protected accounts and chat closure and reopening. Deployed UI 0.1.22 locally and verified the image and health. For very large batches, monitor processing time as each change uses the existing single-record API.

## 2026-12-21 16:54 ICT — Telegram conversations in Messages

Completed the request for direct bot conversations. Updated PostgreSQL schema, telegram_bot, new telegram_chat module, routes, workspace tests, CommunicationsPage, TelegramChat, Khmer and Chinese labels, API and user guides and Agent documentation. Incoming private texts and captions are captured from deployment forward, staff replies use the connected bot. Verified 57 tests, UI lint/build, and desktop and phone browser exchanges with a simulated provider. Deployed 0.1.21, verified health and live listener. No real subscriber was messaged during testing.

## 2026-12-21 16:14 ICT — Preview shared receipts

Completed the request to show what each receipt link shares. Updated receipt_links, routes, flow tests, ReceiptLinkSettings and SharedReceiptPage with payment summaries and scoped inline previews. Updated user, API and agent documentation. Deployed 0.1.20. Receipt integration test, build, lint, and Chromium checks on mobile and desktop passed.

## 2026-12-21 16:10 ICT — Compact Settings and toolbar preferences

Completed the request for compact settings and quick language and dark mode access. SettingsPage uses hash navigation with a desktop menu and phone select. React Activity preserves form drafts within Settings. QuickPreferences and LanguageSelect serve both layouts. Updated index.css, translations, campaign and message sending shortcuts, and user guide. UI 0.1.19 deployed locally. Lint, build, health and Chromium tests passed for both roles at mobile and desktop widths including saved theme and language, receipt navigation and draft retention.

## 2026-12-21 16:05 ICT — Receipt link discoverability

Completed the request to check the missing client shortcut. PortalInvoicesPage shows Manage receipt links beside Refresh on either tab. ClientDetailPage opens ReceiptLinkSettings inside Billing for authorized staff. API routes intersect the optional clientId filter with staff scope. Updated flow tests, API README, user guide and agent documentation. Deployed 0.1.18. Receipt flow test, lint, Docker build, health and Chromium checks of the deployed UI with isolated test data passed at 390 and 1280 px for portal users and 1280 px for staff.

## 2026-12-21 15:30 ICT — Client receipt link management

Completed “can also add link management for client too.” Portal users can list and stop links for their linked company in Settings, with a shortcut on the Receipts tab. The API checks company membership inside the transaction and permits revocation of paused or staff-created links. Workspace policy changes remain restricted to billing roles.

Updated the receipt link service, API route and integration tests, portal Invoices and shared Settings components, Khmer and Chinese labels, and user and API documentation. Verified 56 backend tests, UI lint and build, and the mobile Chromium portal workflow including cancellation and permanent revocation. Released 0.1.17 to the local Docker app and verified both health endpoints. No pending steps.

## 2026-12-21 00:56 ICT — Company primary contacts, clear search and receipt sharing

Resumed the 00:41 request and the choices recorded there. Staff with client editing access can select another contact or active company user on the client's Users tab. Portal users select an active member of their own company from Settings. Switching materializes the previous primary under its original ID, preserves Telegram invites, campaign recipients and messages, and refreshes the company profile. The picker handles legacy duplicates and separate sign-in addresses. The workspace header and chat recipient picker now have clear buttons alongside the shared search fields.

Administrators and Finance manage receipt links in Settings. The list and individual revocations respect existing client visibility. Both roles can set the workspace-wide sharing audience and the lifetime for future links (7, 30 or 90 days). Off pauses public access to existing links and PDFs. Re-enabling sharing resumes unexpired links except ones stopped individually.

**Files**. Database schema, API routes, CRM primary_contacts, campaigns, deletion, telegram_bot, consultation_messages and receipt_links, workspace flow tests, CrmContext, WorkspaceLayout, PrimaryContactPicker, companyPeople, ClientUsersTab, PortalCompanyDetails, PortalMessagesPage, ReceiptShareDialog, SharedReceiptPage, SettingsPage, ReceiptLinkSettings, index.css, Khmer and Chinese dictionaries, API README, user guide, system design and Agent documentation.

**Status**. Completed and deployed locally as 0.1.16. All 56 backend tests passed in isolated PostgreSQL schemas. UI lint and build passed. Chromium exercised the header search, staff and company switches, policy save and individual revocation. Both local health endpoints passed after recreating the API, UI and workers. The live default remains 30 days with both billing staff and portal users allowed to share. No outstanding steps.

## 2026-12-21 00:41 ICT — Primary contact switch, search clear ×, share link settings (IN PROGRESS, stopped at usage limit)

**Request**
> "can you add ability to switch primary person of the company with other user in the company. also add a clear x to search bar and add link share management setting. thank"
Answers: Primary = "Staff and the company"; Share links = "See and stop links (Recommended), Set how long links work, Turn sharing on or off"; Who manages = "Administrators and Finance".

**Changes**
- Clear × on search boxes: `SearchInput` (Primitives.jsx, used by about 19 pages) shows an × button while it has text; it clears the box and keeps focus there. Escape clears the box and closes a surrounding window only when the box is already empty. The portal New chat search (PortalMessagesPage.jsx) gets the same ×, with the browser's own × hidden (`.search-clearable`, index.css). Locale key "Clear search" was added (km, zh-CN).
- Not started: the primary contact switch and share link management.

**Files**
ui/src/components/ui/Primitives.jsx, ui/src/pages/portal/PortalMessagesPage.jsx, ui/src/index.css, ui/src/locales/km.json, ui/src/locales/zh-CN.json

**Verification**
ESLint was run on the changed files only. There was no browser test, build or deploy.

**Deployment**
Not deployed. Live is still 0.1.15.

**Status**
Partial.

**Next**
- Header search (WorkspaceLayout.jsx:196, `type="search"`): it still relies on the browser's own clear button. Add a custom × there and hide the native one.
- Primary switch, design notes from the investigation:
  - The primary contact is `clients.contact_person/email/phone`, with the alias ID `primary-<clientId>`. That alias is stored in `telegram_subscribers.contact_id`, `telegram_invites.contact_id` and `contact_messages.contact_id`.
  - On a switch, A's alias links must move to A's saved contact. Without this, B's messages reach A's Telegram chat.
  - If B was a saved contact `CT-…`, decide whether to merge B into the primary or keep both. Both campaigns.py `_contacts` and ContactsPage list the primary and the saved row separately.
  - Staff route (clientsEdit plus `_visible_clients`): POST /api/clients/{id}/primary-contact.
  - Portal: a picker of the company's Active accounts, like the chat directory (`chat.staff_inbox` with a company). Don't expose colleagues' emails or phones before the switch.
- Share links: settings table (lifetime 7/30/90 days, sharing everyone/staff/off), `receipt_links.share` reading those settings, a list and stop route (Admin all, Finance scoped), and a Settings section.
- Then tests, docs, deploy 0.1.16 and logs.

## 2026-12-21 00:20 ICT — Export window, PDF export and one Import / Export button

**Request** “can you update export to have select to export, and add export to pdf. also put export and import buttons under one button. thank” Asked through AskUserQuestion:
- what to choose: “Rows and columns (Recommended)”;
- where to choose: “In the export window (Recommended)”.

**Changes**
- **One button** (`components/transfer/TransferMenu.jsx`, replacing `ExportMenu.jsx` and `ImportButton.jsx`) on Clients, Contacts, Services, Tasks, Billing and Consultations:
  - **Import / Export** for Administrators and Managers on the four pages with import; **Export** on Billing and Consultations, and for Finance; Agents see none. With import alone, it opens the import window directly.
  - The menu groups **Export** (Excel workbook, a CSV per sheet, PDF document) and **Import** (Import from Excel or CSV). It works with the keyboard (arrows, Home, End, Escape, Tab) and opens upwards when there is no room below.
- **Export window** (`ExportDialog.jsx`, loaded on first use), the same on all six pages:
  - Format: Excel, CSV or PDF, changeable in the window; for Billing CSV, **Table** picks Invoices or Payments.
  - Rows: every row the page shows after its search and filters, all ticked, with a search; **Select all** and **Clear** change only the matching rows; the first 300 are listed. On Billing the rows are invoices, and their payments follow.
  - Columns: all ticked; one group per sheet for Billing's workbook and PDF.
  - The footer counts the rows and columns. Download is disabled, with the reason, when nothing is chosen or a PDF would pass 1,000 rows; a hint suggests 10 columns or fewer for a PDF.
  - Excel and CSV are still made in the browser with English headers, so they import again.
- **PDF export:** `POST /api/exports/pdf` (`reportsExport`).
  - The browser sends the chosen table as the page shows it, in the UI language: dates, amounts, translated statuses and headers (`pdfRequest` in `lib/dataTransfer.js`).
  - `crm/export_documents.py` checks it (kind, 1–2 sections, 1–20 columns, at most 1,000 rows, cells cut at 1,000 characters; otherwise 400 with a message) and prints `crm/document_assets/export.html`. The letterhead has the logo, the title and “Exported … by … · N rows”; the header row repeats on each page, rows never split, and the footer numbers the pages.
  - The layout comes from the text. Widths are measured with the Noto fonts' metrics, long text is spread over a few lines, and words stay whole when they all fit. The page is portrait at 9 pt when everything fits on one line, otherwise landscape at 9 down to 6 pt. IDs, phone and invoice numbers, dates and amounts never wrap; amounts are right-aligned.
  - Khmer wraps between syllables: a zero-width space goes before each letter cluster with a vowel. Before this, the printer split Khmer anywhere, even under a letter.
  - `crm/printing.py`: the WeasyPrint printer, Jinja setup and logo, moved out of `billing_documents.py` and now shared by receipts, invoices and exports.
- **Modal:** a window now focuses the chosen format rather than the first radio button.
- **Locales:** km and zh-CN have 2,105 keys each, 53 more than 0.1.14.
- **Docs:**
  - user guide: Import and export;
  - `system_design.md`: where to change what, modules, the new route, the Import and export section, printing, the Dockerfile, and the test table and count (45);
  - `core-system/api/README.md`, `core-system/README.md`, `Agent/DOCUMENTATION.md`.

**Files**
- New:
  - `core-system/crm/export_documents.py`, `core-system/crm/printing.py`, `core-system/crm/document_assets/export.html`;
  - `ui/src/components/transfer/TransferMenu.jsx`, `ui/src/components/transfer/ExportDialog.jsx`.
- Removed: `ui/src/components/transfer/ExportMenu.jsx`, `ui/src/components/transfer/ImportButton.jsx`.
- Changed:
  - backend: `core-system/crm/billing_documents.py`, `core-system/api/routes.py`, `core-system/tests/test_workspace_flows.py`;
  - UI: `ui/src/lib/dataTransfer.js`, `ui/src/lib/workspaceApi.js`, `ui/src/components/ui/Primitives.jsx`;
  - pages: `ClientsPage`, `ContactsPage`, `ServicesPage`, `TasksPage`, `BillingPage`, `ReservationsPage`;
  - locales: `ui/src/locales/km.json`, `ui/src/locales/zh-CN.json`;
  - docs: `docs/user-guide.md`, `docs/system_design.md`, `core-system/api/README.md`, `core-system/README.md`, `Agent/DOCUMENTATION.md`.

**Verification**
- **Backend:** all 55 tests passed. The new `test_exported_tables_print_as_pdf_for_roles_that_export` covers:
  - 401, 403 and 404, and PDFs for Administrator, Manager and Finance;
  - 13 malformed requests, and the 1,000-row limit, also across two Billing sections;
  - escaping, cut cells and languages;
  - portrait and landscape layouts and section headings;
  - Khmer syllable breaks and whole email addresses.
- **PDFs viewed:**
  - a 16-column client table, Billing with both sections, and Chinese tasks;
  - Khmer clients, billing, services and consultations, taken from the browser. Khmer clients went from 4 pages with words split mid-word to 2 pages with none.
- **Timing:** 1,000 rows × 12 columns print in 12–21 s, with layout under 0.5 s. nginx allows 14 MB and 300 s.
- **Chromium, 56 checks:**
  - the combined button and its keyboard menu;
  - search, Clear and unticked columns carried into the CSV; the Excel file parsed; the PDF request's contents and the download;
  - import from the menu; Services, Tasks and Consultations;
  - Finance Billing: payments follow invoices, blocked downloads, a Payments-only PDF;
  - Manager and Agent buttons;
  - phone width, dark mode, and Khmer and Chinese PDFs;
  - no console errors.
- **Crawler:** all 10 role and viewport runs clean (only the expected 401s on the login page). Lint, build and the key checks passed.

**Deployment** Built release **0.1.15** (core-system, db and ui images) and recreated the API, the Telegram and tax-calendar workers, and the UI.
- The DB container was not touched (same image `aa65afccfff9`, same start time). No schema change.
- `/api/health` is 200 on 5001 and 80, all four services are labelled 0.1.15, and `POST /api/exports/pdf` returns 401 without a session.
- The served bundle has the new labels and the export window, and the logs have no errors.
- The test containers, network, image and files, the test Vite and the scratch files were removed.

**Status** Completed and running locally as 0.1.15.

**Next**
- A PDF holds 1,000 rows because printing takes about 1 ms a cell; larger exports go to Excel. Printing in the background would lift the limit.
- Khmer wraps between syllables, not words, so a word can still split across lines in a narrow column. A Khmer dictionary would fix that.
- On Billing, you choose invoices; payments cannot be chosen one by one.

## 2026-12-20 23:20 ICT — Receipt PDFs, share links and logos

**Request** “the receipt, when download turn it to a pdf also make it can share with link to the receipt. and please redesign the receipt to have company logo. thank” Asked through AskUserQuestion:
- link access: “Anyone with link, 30 days”;
- who shares: “Clients and staff (Recommended)”;
- logo: “Our logo and the client's”.
The user then said “keep going”.

**Changes**
- **PDF receipts and invoices** (`crm/billing_documents.py`, template `crm/document_assets/billing.html`): downloads are now PDFs printed with WeasyPrint 70, replacing the HTML files. Invoices use the same design, since they share the generator.
  - Letterhead: the Shalom Solution logo (`document_assets/shalom-logo.png`, a 9.5 KB copy of `ui/src/assets/logo.webp`), with the client's logo beside its name when it has one, plus client code, VAT TIN and address.
  - A receipt shows:
    - the amount received and the payment date, type, method and reference;
    - the services this payment paid and what is still owed on each;
    - invoice total, paid before this receipt, this payment and balance after it;
    - the balance today when later payments changed it;
    - for preview payments, a notice that no money was charged.
  - An invoice shows its lines, subtotal, VAT (now only when charged), total, paid, balance due and every receipt.
  - A4, with the document number and “Page X of Y” in the footer. The text is in English. Khmer and Chinese names print correctly with the bundled fonts.
  - Values are autoescaped, and only `data:` images load. One document prints at a time.
- **Share links** (`crm/receipt_links.py`, new table `receipt_links`, additive):
  - a 32-character random token that works for 30 days unless stopped;
  - a payment has at most one working link, the same for the company and billing staff; two people pressing Share at once still make one;
  - **Stop sharing** turns it off for everyone and keeps the row (`stopped_at`, `stopped_by`); a new link gets a new address;
  - making and stopping are recorded on the client's activity, which Managers do not see, like other payment activities.
- **Routes:**
  - portal: `GET /api/portal/invoices/{id}/document`, `…/receipts/{paymentId}`, `GET|POST …/link`, `POST …/link/stop`;
  - staff: the same under `/api/invoices/{id}/…`, with `billingManage` (else 403) and only for clients the person can see (else 404);
  - public, no sign-in: `GET /api/public/receipts/{token}` (receipt JSON) and `/pdf`. Anything that is not a working link returns 404 with one message: expired, stopped, malformed, a POST, or a deleted invoice or client. These responses send `noindex` and `no-referrer`.
  - `FileBody` gained a content type, so PDFs are served as `application/pdf`.
- **UI:**
  - `components/billing/ReceiptActions.jsx` adds **Download PDF** and **Share link**. `ReceiptShareDialog.jsx` covers Create link, the link with “Works until … · Made by …”, Copy link, Share… (on devices that have it), Open link, and Stop sharing with a confirmation.
  - Portal **Invoices**: on the Receipts tab and in the invoice window, whose receipt list now shows each receipt number; **Download invoice PDF**.
  - Billing's invoice window: **Download invoice PDF**, and each payment's receipt number with the two actions.
- **Public page** `/receipt/:token` (`pages/SharedReceiptPage.jsx`, lazy, outside the workspace):
  - the receipt with both logos, the services and figures, the preview notice and **Download PDF**;
  - shown in the browser's language, in light or dark;
  - a “Receipt unavailable” page for expired or stopped links; malformed tokens never reach the server.
  - nginx sends `X-Robots-Tag: noindex, nofollow` and `Referrer-Policy: no-referrer` for `/receipt/`.
- **API image:**
  - WeasyPrint and its dependencies, pinned in `requirements.txt`;
  - Pango and HarfBuzz-Subset;
  - from a `pdf-fonts` build stage, five font files: Noto Sans and Noto Sans Khmer (regular and bold), and Droid Sans Fallback for Chinese.
  - The image is 348 MB, 106 MB more than 0.1.13.
- **Locales:** 53 new keys in km and zh-CN (2,052 each).
- **Docs:**
  - user guide: portal Invoices and the Billing invoice window;
  - `system_design.md`: routes, PDFs, share links, `receipt_links`, the frontend routes, the Dockerfile, and the test table, whose count was also corrected;
  - `core-system/api/README.md`, `core-system/README.md` (Pango for direct runs), `Agent/DOCUMENTATION.md`.

**Files**
- New:
  - `core-system/crm/billing_documents.py`, `core-system/crm/receipt_links.py`;
  - `core-system/crm/document_assets/billing.html`, `core-system/crm/document_assets/shalom-logo.png`;
  - `ui/src/components/billing/ReceiptActions.jsx`, `ui/src/components/billing/ReceiptShareDialog.jsx`, `ui/src/pages/SharedReceiptPage.jsx`.
- Changed:
  - backend: `core-system/crm/client_delivery.py`, `core-system/crm/files.py`, `core-system/api/server.py`, `core-system/api/routes.py`, `core-system/tests/test_workspace_flows.py`;
  - build and schema: `core-system/requirements.txt`, `core-system/Dockerfile`, `database/schema/postgresql.sql`;
  - UI: `ui/src/App.jsx`, `ui/src/pages/portal/PortalInvoicesPage.jsx`, `ui/src/components/modals/BillingModals.jsx`, `ui/docker/nginx.conf.template`, `ui/src/locales/km.json`, `ui/src/locales/zh-CN.json`;
  - docs: `docs/user-guide.md`, `docs/system_design.md`, `core-system/api/README.md`, `core-system/README.md`, `Agent/DOCUMENTATION.md`.

**Verification**
- **Backend:** all 54 tests passed, run in the new image.
  - The new `test_receipts_print_as_pdf_and_open_from_a_link_for_30_days` uses a new company with a Khmer name, a logo, a VAT TIN and an address, a two-line VAT invoice and two part payments. It covers:
    - PDFs for the portal and staff;
    - Finance gets 404 outside its clients, Manager and Agent 403, and another company 404;
    - both logos and the paid-before and balance figures;
    - one link under simultaneous requests, its 30-day lifetime, and the same link for everyone;
    - the activities, hidden from Managers;
    - public JSON and PDF without a session, with `noindex`;
    - malformed tokens; stop, expiry and client deletion; stopping twice records nothing.
  - The two older receipt tests now check PDFs, and that an invoice without VAT does not mention it.
- **PDFs:**
  - viewed a receipt and an invoice for the sample client with its logo, and Khmer and Chinese samples with a preview notice and an overdue invoice;
  - the API logged no WeasyPrint warnings;
  - the PDF's text map contains the Khmer characters, so text copied from it is Khmer.
- **Chromium, 41 checks:**
  - the portal downloads the receipt and invoice PDFs, makes and copies a link, and opens the share dialog over the invoice window (Escape closes only it);
  - at phone width, everything fits;
  - signed out, the link shows the receipt with both logos, the right figures, tab title and robots tag, and downloads the PDF;
  - Khmer, Chinese, and dark mode at phone width;
  - Finance sees the same link and both PDFs, and stops sharing with a confirmation, after which the link shows “Receipt unavailable”;
  - an Administrator's new link has a new address and works.
- **Production UI image:** the receipt page and PDF work through nginx, with the new headers.
- **Crawler:** all 10 role and viewport runs clean (only the expected 401 on the login page). Lint and build passed, and every new key is in both dictionaries.

**Deployment** Built release **0.1.14** (core-system, db and ui images) and recreated the API, the Telegram and tax-calendar workers, and the UI.
- The DB container was not touched (same image `aa65afccfff9`, same start time). The API created the empty `receipt_links` table at startup.
- Health is 200 on 5001 and 80, and all four services are labelled 0.1.14.
- Without a link, the public receipt route returns 404; the new staff and portal routes answer 401 without a session.
- `/receipt/` sends both headers. The served bundle has the new English, Khmer and Chinese labels, and the logs have no errors.
- The test containers, network and images, Vite, the prototype image and the scratch files were removed.

**Status** Completed and running locally as 0.1.14.

**Next**
- Managers have no Billing access, so they cannot download or share receipts. Giving them `billingManage` or a read-only billing view would change that.
- PDFs are always in English. A Khmer or Chinese PDF would need translated template text.
- Each PDF is printed on request, one at a time. If downloads get busy, printed PDFs could be kept until the invoice changes.

## 2026-12-20 19:56 ICT — Client folders in Files

**Request** “In the Files tab can you also add client folder for admin . thank” Asked through AskUserQuestion:
- what goes in it: “Their files + our folder (Recommended)”;
- whether the client sees it: “Yes, view only”;
- who opens it: “Staff who work with the client”.

**Changes**
- **Clients place in Files** (`crm/drive.py`): a new **Clients** entry in the Files rail (and the phone menu) lists a folder for each client you work with, with its code and item count.
  - Administrators and Managers see every client.
  - Agents and Finance see the clients they already see everywhere else.
  - The new space is `client:<id>`; there is no schema change.
- **Inside a client folder** it works like a team folder:
  - everyone who works with the client can add files (up to 1 GB, drop too) and folders;
  - people rename, delete and share what they added; Administrators manage everything;
  - an amber banner says the company can see it;
  - adding and removing is recorded on the client's activity: “added a file/folder for” and “removed a file/folder for”, with “<company> · <name>”.
- **The client sees it, view only.** The company's portal accounts see the folder's contents at the top of **Files → Shared with you**. They can open folders and download, but cannot add, rename or delete, and never see which colleagues an item is shared with.
- **Sent by the client** is a read-only folder at the top of each client folder. It lists what the client sent through the portal, from the same list as the portal's own Files page:
  - checklist uploads, for roles that open documents (Administrators, Managers);
  - attachments in Messages, for roles that answer client messages (Administrators, Managers, Agents);
  - Finance sees neither, so its client folders have no Sent by the client.
  - Each file shows what it was for (“For <document> · <service>” or “Sent in Messages”), who sent it and when. Images preview, and every file downloads through the new `GET /api/drive/sent/{client}/{document|message}/{id}`.
- **Sharing:** items in a client folder can be shared with people, roles or all staff, but not with client companies. The folder already reaches its own company, and no other company may see it; the server refuses with an explanation. The share dialog leaves out Client company, says why, and shows the company as shared through the folder above.
- **Deleted clients:** the folder of a client marked deleted disappears for everyone, including colleagues it was shared with and the company's portal. Its rows stay.
- **Backend:** `repository.list_customer_files` now shares its query (`customer_files`) with Files and also reports sizes in bytes. `routes._drive_viewer` gives Files each viewer's clients and document and message rights.
- **UI** (`FileBrowser.jsx`, `ShareDialog.jsx`, `FilesPage.jsx`):
  - the Clients place, company rows with code and count, and Sent by the client, each with its own icon;
  - the path Clients › company, with Clients kept selected; hints for each; search uses the translated names;
  - previews and downloads use a file's own address when it has one;
  - the Files subtitle now mentions client folders.
- **Locales:** 11 new keys in km and zh-CN, and the old Files subtitle removed: 1,999 keys each.
- **Docs:**
  - user guide: Files, and the portal's Your files;
  - `system_design.md`: the Files section, routes, the Files page row, `drive_items`, and both Files tests in the test table (the 0.1.8 one had been missing);
  - `core-system/api/README.md`, `Agent/DOCUMENTATION.md`;
  - the schema comment above `drive_items` (comment only).

**Files** Changed: `core-system/crm/drive.py`, `core-system/crm/repository.py`, `core-system/api/routes.py`, `core-system/tests/test_workspace_flows.py`, `ui/src/components/files/FileBrowser.jsx`, `ui/src/components/files/ShareDialog.jsx`, `ui/src/pages/FilesPage.jsx`, `ui/src/locales/km.json`, `ui/src/locales/zh-CN.json`, `database/schema/postgresql.sql` (comment), `docs/user-guide.md`, `docs/system_design.md`, `core-system/api/README.md`, `Agent/DOCUMENTATION.md`.

**Verification**
- **Lint and build:** passed. Every literal `t()` key in the changed files is in both dictionaries. ESLint caught a missing dependency in the new image preview code; the preview now depends on the file address only.
- **Backend:** all 53 tests passed. The new `test_client_folders_reach_staff_who_work_with_the_client_and_the_company` covers:
  - Clients per role, add and manage rights, and the activity;
  - the portal's view-only access; another company gets 404;
  - client shares refused;
  - Sent by the client per role, with downloads;
  - a deleted client's folder hidden, with its rows kept.
  The existing Files test now expects the Clients place.
- **Chromium, 43 checks on a fresh seeded database:**
  - the client sends a checklist file and a photo in Messages;
  - Administrator:
    - Clients in the rail, 12 clients with code and count, search;
    - the path Clients › company with Clients still selected, hint and amber banner, Sent by the client first with 3 items;
    - new folder and uploads (also in the subfolder), recorded on the client's activity;
    - the share dialog without Client company, with the explanation and the company shown above; shared with Finance;
    - Sent by the client is read only and shows what each file was for and who sent it; photo preview and checklist download work;
  - Agent: only its three clients; cannot rename the Administrator's folder; sees only the message attachment; another client's folder is not available;
  - Finance: only its three clients, and no Sent by the client;
  - portal: the folder's contents under Shared with you, view only and without the staff sharing; opens the folder and downloads;
  - Khmer and Chinese labels; the phone place menu with no overflow; readable in dark mode; no console errors.
- **Files release checks:** the 37 checks from 0.1.8 passed again, with Clients added to the expected rail.
- **Crawler:** all 10 role and viewport runs clean (only the expected 401 on the login page).

**Deployment** Built release **0.1.13** (core-system, db and ui images) and recreated the API, the Telegram and tax-calendar workers, and the UI.
- The DB container was not touched (same image `aa65afccfff9`, same start time). There is no schema change, only a comment.
- Health is 200 on 5001 and 80, and all four services are labelled 0.1.13.
- The new routes answer 401 without a session, the served bundle has the new English, Khmer and Chinese labels, and the logs have no errors.
- The test containers and network, Vite and the scratch files were removed.

**Status** Completed and running locally as 0.1.13.

**Next**
- The client page could link straight to the client's folder in Files.
- Deleted files and folders are kept but cannot be brought back from the UI. An Administrator “Recently deleted” view could restore them.

## 2026-12-20 19:02 ICT — "Owner" labels renamed to "Agent", showing every agent

**Request** “can you rename all the "owner" label to "Agent", because it suppose to show all agent that work on the service they requested. thank”

**Changes**
- Service engagements have said **Agent** since 2026-12-19 22:45. The owner labels left were all for the client's own agent (`clients.assigned_manager`): **Account Owner** in the client form, **Owner:** in the client page header, and the **Account owner** column in Clients spreadsheets.
- **Client page header** (`ClientDetailPage.jsx`): “Owner: <one name>” is now **Agent:** or **Agents:** followed by person chips.
  - The client's agent comes first, then everyone working on the client's services that are not Completed. Each name appears once, in the Services tab's order.
  - Agents of completed services still show in the Services tab. On phones the names wrap.
- **Client form** (`CrmModals.jsx`, used by New client and Edit details): **Account Owner** is now **Agent** (field id `client-agent`).
- **Spreadsheets** (`lib/dataTransfer.js`, `crm/imports.py`): the Clients export column and import field are now **Agent**. Import still accepts **Account owner** (files exported before 0.1.12), **Owner** and **Manager**. The Services import hint now says “Empty: the client’s agent.”
- **Unchanged:**
  - the API and database fields (`assignedManager`, `owner`, `owners`);
  - what an Agent account can see;
  - the Files wording, where “owner” means the person a folder belongs to.
- **Locales:** added “Agent:”, “Agents:” and the new hint. Removed “Account Owner”, “Owner:”, “Account owner” and the old hint, which nothing uses any more. km and zh-CN have 1,989 keys each.
- **Docs:**
  - user guide: the Agent field, the header, and search “by client, service or agent”;
  - `system_design.md`: the client route row, and a Renamed column note under Import and export;
  - `Agent/DOCUMENTATION.md`.

**Files** Changed: `ui/src/pages/ClientDetailPage.jsx`, `ui/src/components/modals/CrmModals.jsx`, `ui/src/lib/dataTransfer.js`, `ui/src/locales/km.json`, `ui/src/locales/zh-CN.json`, `core-system/crm/imports.py`, `docs/user-guide.md`, `docs/system_design.md`, `Agent/DOCUMENTATION.md`.

**Verification**
- **Lint and build:** passed. Every literal `t()` key in the changed files is in both dictionaries.
- **Backend:** all 52 tests passed.
- **Chromium, 27 checks on a fresh seeded database:**
  - the header lists three agents and leaves out the agent of a completed service, who still shows in the Services tab;
  - adding an agent in the service form, or changing the client's Agent in Edit details, updates the header without a reload;
  - it shows a singular “Agent:” with one name when the client's agent also runs its only service;
  - the Agent role sees the same header;
  - the export header has Agent, and an old file with Account owner and a new one with Agent both import with the right agent;
  - no “owner” text on any staff page, client tab or portal page;
  - Khmer and Chinese header and field labels; no overflow at phone width; readable in dark mode; no console errors.
- **Crawler:** all 10 role and viewport runs clean (only the expected 401 on the login page).
- **Found while testing, not changed:** the preview seed gives its sample clients no phone number, and the client form requires one. Edit details on a sample client therefore asks for a phone number before it saves.

**Deployment** Built release **0.1.12** (core-system, db and ui images) and recreated the API, the Telegram and tax-calendar workers, and the UI.
- The DB container was not touched (same image `aa65afccfff9`, same start time).
- Health is 200 on 5001 and 80, and all four services are labelled 0.1.12.
- The served bundle has the new labels and none of the old ones, the live importer uses “Agent”, and the logs have no errors.
- The test containers and network, Vite and the scratch files were removed.

**Status** Completed and running locally as 0.1.12.

**Next**
- The client portal has never shown who works on a service. If agents should appear there too, the portal's service data would need to include `owners`.

## 2026-12-20 18:31 ICT — Let the person who booked a consultation know

**Request** “in Consultations tab, can update to have a way to send/ notify the client about the update.” Asked through AskUserQuestion:
- channel: “Email and Telegram (Recommended)”;
- when: “Ask each time I save (Recommended)”;
- details: “Date only”;
- Telegram: “Yes, after booking (Recommended)”.

**Changes**
- **Let the client know** in the consultation window (`components/consultations/ConsultationUpdate.jsx`, state in `lib/useConsultationUpdate.js`):
  - saving a new status (Contacted, Scheduled, Converted, Closed) or a new date for an open consultation shows a ready-made message for that change, ticked by default; **Message client** writes one from scratch;
  - **Send by** Telegram when the person is connected, otherwise Email to the booking address. **Language** starts in the booking's language (older bookings: the workspace language), and changing it rewrites the text. Staff can edit the subject and message;
  - **Save and send** saves, then sends, with one toast. If the send fails, the window stays open with the reason; if the result is unknown, the text locks and **Check send status** replaces a resend;
  - when Helot cannot send (no mailbox settings, person not on Telegram), the tick box is off and the reason is shown (administrators also get **Sending settings**). **Send it yourself** opens the text in the staff member's email or SMS app, or copies it. **Copy Telegram link** is on the Telegram option;
  - **Updates sent** lists earlier updates in the window, and each list row shows the latest one (“Email sent · 20 Dec”, red when not sent or not confirmed).
- **Ready-made messages** (`lib/consultationMessages.js`) in English, Khmer and Chinese: greeting, one paragraph per change (with the weekday date for Scheduled and Rescheduled), the reference number and the staff member's name.
  - Dates come from fixed word tables (“Tuesday, 12 January 2027”, “ថ្ងៃអង្គារ ទី12 ខែមករា ឆ្នាំ2027”, “2027年1月12日星期二”), because the test browser had no Khmer date data.
  - The text says “please contact us”, not “reply”, because replies to the Telegram bot are not stored anywhere.
- **Telegram after booking:** the public booking stores the form's language and returns a one-time Start link for the booking's own new contact, and the confirmation shows **Get updates on Telegram**.
  - The link uses only the bot name the worker already knows, so the public form never waits on Telegram, and a Telegram problem never fails a booking.
  - Every booking creates its own new lead client, so the link cannot connect anyone to an existing client.
- **Server:** new `crm/consultation_messages.py` and routes `GET`/`POST /api/reservations/{id}/messages`, `GET …/messages/{requestId}` and `POST …/telegram-link`, all behind `reservationsManage`.
  - Sends reuse the contact composer's checks and delivery, now shared as `contact_messages.validate`, `deliver` and `linked_subscriber`: a `Sending` claim is committed first, a repeated request ID returns the first result, and a chat that blocked the bot fails with a reason and is marked stopped.
  - A sent update records “sent a consultation update by email” or “… by Telegram”. Responses never include the chat ID, bot token or mail password.
  - `telegram_bot.booking_link`, with an invite helper shared with `invite_link`.
- **Schema (additive):** `reservations.language` and the `reservation_messages` table with its index. Reservation rows add `language` and `lastMessage`; the portal still gets only ID, status, date and service.
- **Smaller changes:** the toast “Reservation updated.” is now “Consultation saved.”; an empty Type of business shows “Not specified” in the reader's language; the window cannot be closed while it is saving or sending.
- **Tests:** new `test_consultation_updates_reach_the_person_who_booked`. `test_portal_colleagues_chat_only_within_their_company` now creates its own two companies: it picked clients by list position and failed once another test added a client.
- **Locales:** 58 keys added and 1 removed (km and zh-CN have 1,990 keys each).
- **Docs:** system_design (where to change what, routes, activity, `reservations.language`, `reservation_messages`, a Consultations paragraph, the test table), user guide (Letting the person know, Telegram after booking), the API README and Agent/DOCUMENTATION.md.

**Files**
- New: `core-system/crm/consultation_messages.py`, `ui/src/components/consultations/ConsultationUpdate.jsx`, `ui/src/lib/consultationMessages.js`, `ui/src/lib/useConsultationUpdate.js`.
- Changed:
  - server: `core-system/crm/contact_messages.py`, `core-system/crm/telegram_bot.py`, `core-system/crm/repository.py`, `core-system/api/routes.py`, `database/schema/postgresql.sql`, `core-system/tests/test_workspace_flows.py`;
  - UI: `ui/src/pages/ReservationsPage.jsx`, `ui/src/pages/AccessPage.jsx`, `ui/src/context/CrmContext.jsx`, `ui/src/locales/km.json`, `ui/src/locales/zh-CN.json`;
  - docs: `docs/system_design.md`, `docs/user-guide.md`, `core-system/api/README.md`, `Agent/DOCUMENTATION.md`.

**Verification**
- **Lint and build:** passed. Every literal `t()` key in the changed files is in both dictionaries.
- **Backend:** all 52 tests passed (one new), with sends mocked.
- **Real sending code, nothing leaving the machine:** a local stand-in answered as an implicit-TLS mail server and as `api.telegram.org` (a Docker network alias, trusted only through a throwaway CA), so nothing reached Telegram or a real mailbox.
- **Chromium, 67 checks on a fresh seeded database:**
  - booking in English and Khmer shows the Telegram box and stores the language; pressing Start through the link connects the person;
  - Contacted: ticked, Telegram chosen, the exact text reached the linked chat, and the list shows “Telegram sent”;
  - Scheduled: weekday date and email subject; Khmer text and subject; an edited message arrived intact by email;
  - refused mail login: reason shown, window stays open, history says “Not sent”, and a retry sends;
  - dropped connection: “Not confirmed”, text locked, status check, and the list says “Email not confirmed”;
  - blocked bot: reason shown, chat stopped, and a fresh Telegram link copied;
  - not ready (like the live server): tick box off, reason, Sending settings for administrators only, email and SMS links carry the text, Copy message, Save changes;
  - a Manager can send and an Agent gets 403; phone width, dark mode, the Khmer screen and the Chinese list; no console errors.
- **Crawler:** all 10 role and viewport runs clean (only the expected 401 on the login page).

**Deployment** Built release **0.1.11** (core-system, db and ui images) and recreated the API, the Telegram and tax-calendar workers, and the UI. The DB container was not touched (same image `aa65afccfff9`, same start time); the API added the `language` column and the `reservation_messages` table at startup. `/api/health` returns 200 on ports 5001 and 80, the new routes return 401 without a session, the served bundle has the new screens and translations, all four services report 0.1.11, and their logs show no errors since the restart.

**Status** Completed and running locally as 0.1.11.

**Next**
- Email updates need the mailbox server: save the username and sender email under Settings → Sending settings → Mailbox server (Stalwart), with `HELOT_STALWART_SMTP_PASSWORD` set on the server. Until then, Telegram (for people who pressed Start) and Send it yourself work.
- Messages sent with Send it yourself are not recorded in Helot.
- Telegram replies to the bot are not stored; email replies go to the sender mailbox.
- Bookings made before 0.1.11 have no language and got no Telegram link; staff can copy the link from the consultation.

## 2026-12-20 15:40 ICT — Simpler layout, role dashboards and plain names

**Request** “can you redesign the UI layout, Dashboard, and update the Label naming to context. to make it less complicate and easy to use please. but keep the same color scheme.thank”. Asked through AskUserQuestion:
- scope: “Staff and portal (Recommended)”;
- navigation: “Simpler sidebar (Recommended)”;
- dashboard: “My work today (Recommended)”;
- names: “Use plain names (Recommended)”.

**Changes**
- **Colours unchanged:** plum sidebar, `#f6f3f8` background and the existing accents; every new tone uses classes that `appearance.css` already maps for dark mode.
- **Staff sidebar** (`WorkspaceLayout.jsx`): three groups, most used first, each role seeing only the pages it can open:
  - **My work**: Dashboard, Tasks, Messages, Calendar, Files;
  - **Clients**: Clients, Services, Documents, Consultations, Contacts;
  - **Business**: Billing, Reports, Campaigns, History, User accounts.
  - An Agent now sees 2 groups and 8 links, and Finance 8 links. Settings moved to the account menu, the breadcrumb is gone, and search is wider, with the placeholder “Search clients, tasks, invoices…”.
- **Portal sidebar** (`PortalLayout.jsx`): Dashboard, Services, Documents, Messages, Calendar, Invoices, Reports, Files. A new account menu (name, email, Settings, Sign out) replaces the sign-out icon. Telegram tabs read Dashboard.
- **Renamed labels** (routes unchanged, so links and bookmarks still work):
  - Overview → Dashboard, Tasks & Deadlines → Tasks, Communications → Messages, Reservations → Consultations, Billing & Invoices → Billing, Users & Access → User accounts, Archive → History;
  - Messages tabs: Client messages, Team messages, Call & meeting notes; the client page tab Communication → Notes;
  - portal: My files → Files, Invoices & receipts → Invoices, Archive → History;
  - buttons in plain sentence case: New client, New task, New service, Add document, Mark as received, Add note / Save note, Record payment, Edit details, Invite staff / Invite client, Mark as done, Overdue only, Missing only;
  - shorter page subtitles and modal titles (for example “Give someone a piece of work and a deadline.”);
  - the client page heading is the company name on its card, with an **All clients** back button;
  - consultation exports are now `helot-consultations-<date>` with a Consultations sheet.
- **Staff Dashboard** (`OverviewPage.jsx`, rewritten): one page that adapts to permissions and replaces the separate management and agent overviews:
  - a greeting in Cambodia time and “You have N things to do.”;
  - **Key numbers**: Active clients, Open tasks, Documents to collect and Unpaid invoices for managers; My clients, My open tasks, Services in progress, Ready to bill and Unpaid invoices otherwise. Red notes flag overdue or missing items;
  - **To do**, most urgent first, with Tasks, Documents, Billing and Requests chips: overdue and soon-due tasks, follow-ups, client uploads to review, clients to bill (one row per client), draft bills, overdue invoices (one row per client), new consultations, service requests and company detail changes. Each row links to the record;
  - **Coming up** for 14 days by day, leaving out what is already in To do: government tax deadlines, consultations, other tasks, documents due from clients, invoice due dates and contract ends;
  - **Recent activity** for roles with `historyView`; **New task** and **New client** in the header.
- **Client Dashboard** (`PortalOverviewPage`): plum header with the company name and “We need N things from you.”; tiles for Services in progress, Documents to send and Amount due; **What we need from you** (documents with their upload buttons, invoices to pay); **Coming up** (including government tax deadlines); **Your services**; Consultation requests.
- **Shared parts:** new `components/dashboard/DashboardParts.jsx` (header, tiles, to-do panel, agenda panel) and `lib/dashboard.js` (greeting, urgency order, due chips).
- **Reports:** the dashboard charts moved here. New clients now shows service starts too, a new **Tasks by status** chart shows every task by status with the overdue count, charts sit in a two-column grid, and **Export Report** is now **Export summary**.
- **Locales:** 140 keys added (km and zh-CN have 1,933 keys each).
- **Docs:**
  - system_design: a new Dashboards section, sidebar groups and account menus, routes with their new labels, data loading, where to change what, and the lint pattern;
  - user guide: new Getting around and Dashboard sections, with every renamed page and button;
  - deployment (Mini App tabs) and Agent/DOCUMENTATION.md.

**Files**
- New: `ui/src/components/dashboard/DashboardParts.jsx`, `ui/src/lib/dashboard.js`.
- Changed:
  - layout: `ui/src/components/layout/WorkspaceLayout.jsx`, `ui/src/components/layout/PortalLayout.jsx`, `ui/src/index.css`;
  - dashboards and reports: `ui/src/pages/OverviewPage.jsx`, `ui/src/pages/portal/PortalRecords.jsx`, `ui/src/pages/ReportsPage.jsx`;
  - labels: `ui/src/pages/TasksPage.jsx`, `CommunicationsPage.jsx`, `ReservationsPage.jsx`, `BillingPage.jsx`, `UsersAccessPage.jsx`, `ArchivePage.jsx`, `ClientDetailPage.jsx`, `ClientsPage.jsx`, `ServicesPage.jsx`, `DocumentsPage.jsx`, `ContactsPage.jsx`, `CampaignsPage.jsx`, `FilesPage.jsx`, `CalendarPage.jsx`, `ui/src/pages/portal/PortalFilesPage.jsx`, `PortalInvoicesPage.jsx`, `ui/src/components/modals/CrmModals.jsx`, `BillingModals.jsx`, `ui/src/components/ui/ServiceProgress.jsx`, `ui/src/context/CrmContext.jsx`, `ui/src/lib/dataTransfer.js`;
  - locales: `ui/src/locales/km.json`, `ui/src/locales/zh-CN.json`;
  - docs: `docs/system_design.md`, `docs/user-guide.md`, `docs/deployment.md`, `Agent/DOCUMENTATION.md`.

**Verification**
- **Lint and build:** passed. Every literal `t()` key in the changed files is in both dictionaries.
- **Backend:** all 51 tests passed (no server change).
- **Chromium on a fresh seeded database:**
  - sidebar per role: Administrator 15 links in 3 groups, Manager 13, Agent 8 in 2 groups, Finance 8, portal 8;
  - headings of 14 staff pages, 3 portal pages and the client page;
  - both account menus: Settings and Sign out, Settings opens `/portal/settings`, an outside click closes the menu;
  - no sideways scrolling on 14 phone pages (Manager, Finance, client), and the phone menus;
  - dark mode on both dashboards; Khmer and Chinese dashboards and Reports show no English labels;
  - no console errors.
- **Import and export:** the 35 browser checks from 0.1.9 pass again.
- **Crawler:** all 10 role and viewport runs clean (only the expected 401 on the login page).
- This machine has no Chinese font, so some Chinese characters show as boxes in screenshots; the text itself is correct.

**Deployment** Built release **0.1.10** (core-system, db and ui images) and recreated the API, the Telegram and tax-calendar workers, and the UI. The DB container was not touched (same image, still up 13 hours), and no schema or API changed. `/api/health` reports ok on ports 5001 and 80, and the live bundle and its language chunk contain the new labels and translations.

**Status** Completed and running locally as 0.1.10.

**Next** Possible follow-ups:
- URLs keep their old paths (`/overview`, `/communications`, `/reservations`, `/archive`, `/users`); renaming them would need redirects.
- Some form labels and table headers are still in Title Case (for example “Due Date”, “Payment Method”).
- Locale keys that are no longer used (for example “Tasks & Deadlines”, “Welcome, {0}”) are still in the dictionaries.

## 2026-12-20 14:34 ICT — Import and export: Excel and CSV on each page

**Request** “can you add import and export data.thank”. Asked through AskUserQuestion:
- scope: “Buttons on each page”;
- duplicates: “Skip and list it (Recommended)”;
- format: “Excel and CSV (Recommended)”;
- who: “Follow existing permissions (Recommended)”.

**Changes**
- **Export** (`components/transfer/ExportMenu.jsx`):
  - on Clients, Contacts, Services, Tasks, Billing & Invoices and Reservations, for roles with `reportsExport` (Administrator, Manager, Finance Employee), each limited to the records it can see;
  - takes the rows the page shows after its search and filters; Billing exports every issued invoice and payment as two sheets, Invoices and Payments;
  - one Excel workbook (bold frozen header, filters, real date and money cells) or a CSV per sheet (UTF-8 with BOM; text starting with = + - @ gets a leading ' so spreadsheet programs never run it as a formula);
  - the menu shows row counts, works with the keyboard, and stays inside the window on phones. It replaces the old Clients CSV export.
- **Import** (`ImportButton.jsx`, which loads `ImportDialog.jsx` on first use):
  - on Clients (`clientsEdit`), Contacts (`contactsManage`), Services (`contractsManage`) and Tasks (`tasksAssign`), so Administrators and Managers;
  - lists the columns, which are required, and what an empty cell means; offers Excel and CSV templates;
  - reads the first sheet of an .xlsx, or a CSV (comma, semicolon or tab; UTF-8, UTF-16 or Windows-1252), in the browser, up to 2,000 rows and 10 MB. Columns match by name, alias or translated name; other columns are named as not imported;
  - the server checks every row before anything is saved. The review shows Ready to import, Already in Helot and Need fixing, with a reason for each row, problems first;
  - **Import N rows** checks again under table locks and adds only the ready rows, in one transaction. The toast gives the counts and the page reloads.
- **Duplicates are skipped and listed, never changed:**
  - clients: same client ID, registration number or name;
  - contacts: same ID or email, else the same name at the same client;
  - services: same ID, or the same client and service starting the same day or both open;
  - tasks: same ID, or the same client, title and due date;
  - rows repeated within the file.
  - A row for a record already in Helot is skipped even when it is incomplete, so importing an exported file adds nothing.
- **Import options:**
  - clients start their first service and document checklist, as Register New Client does (can be turned off);
  - services create checklists for open services;
  - completed services stay out of Ready to bill unless “Add completed services to Ready to bill” is ticked.
- **Messages** are translated in the browser, including field names and dates in Khmer and Chinese; lists read naturally in English and Chinese. A file too large for the server's 14 MB request limit is explained before sending.
- **Server:**
  - new `crm/imports.py` and `POST /api/imports/{clients|contacts|engagements|tasks}`, after the `clientsView` gate;
  - `create_client(start_service=)` and `create_engagement(stamp_completion=)`; `create_task`, `list_clients` and `campaigns.save_contact` accept a shared connection;
  - no schema change.
- **Bundle:** the file reader and writer (14 kB) and the import window (10 kB) load on first use. The main bundle grows by 16 kB.
- **Locales:** 118 keys added, including every server message. km and zh-CN have 1,793 keys each.
- **Docs:**
  - system_design: files, where to change what, routing diagram and table, known gaps, lib helpers, and a new Import and export section;
  - user guide: Import and export;
  - API README: Imports;
  - Agent/DOCUMENTATION.md.

**Files**
- New: `core-system/crm/imports.py`, `ui/src/lib/spreadsheet.js`, `ui/src/lib/dataTransfer.js`, `ui/src/components/transfer/ExportMenu.jsx`, `ui/src/components/transfer/ImportButton.jsx`, `ui/src/components/transfer/ImportDialog.jsx`.
- Changed:
  - server: `core-system/api/routes.py`, `core-system/crm/repository.py`, `core-system/crm/campaigns.py`, `core-system/tests/test_workspace_flows.py` (new `test_spreadsheet_imports_check_rows_skip_existing_records_and_add_the_rest`);
  - UI: `ui/src/pages/ClientsPage.jsx`, `ContactsPage.jsx`, `ServicesPage.jsx`, `TasksPage.jsx`, `BillingPage.jsx`, `ReservationsPage.jsx`, `ui/src/appearance.css`, `ui/src/locales/km.json`, `ui/src/locales/zh-CN.json`;
  - docs: `docs/system_design.md`, `docs/user-guide.md`, `core-system/api/README.md`, `Agent/DOCUMENTATION.md`.

**Verification**
- **Backend:** all 51 tests passed on a throwaway PostgreSQL. The new test covers:
  - 401 without a session; 403 for Agent, Finance and portal users; 404 for GET and unknown kinds; request validation;
  - clients: a 12-row check (2 ready, 4 duplicates, 6 errors with exact messages) writes nothing; import with and without the first service; re-importing adds nothing; a deleted client no longer blocks; incomplete rows for existing companies are skipped;
  - contacts;
  - services: day-first dates, checklists only for open services, Ready to bill only when chosen;
  - tasks: internal tasks, and duplicate messages with dates.
- **Lint and build:** passed.
- **Chromium, 35 checks on a fresh seeded database, all passing:**
  - export: menu keyboard use, file names, toast, CSV BOM;
  - clients import with errors, duplicates and options;
  - round trip of an exported workbook (12 of 12 already in Helot), with ignored columns named;
  - a workbook written the way Excel writes them (numbers, real dates, other column names);
  - a file without the columns; template download;
  - contacts from a semicolon CSV; services;
  - tasks from a workbook with Khmer text and dates;
  - Billing's two sheets;
  - roles: Agent sees neither button; Finance exports but cannot import;
  - phone width and dark mode.
- **Export files** opened with openpyxl: every workbook opens, every part is well-formed XML, headers are frozen and filtered, and dates and money are real cells. Imported tasks read back exactly.
- **Khmer and Chinese:** the window, server messages, field names, dates and lists.
- **2,000 rows:** check 0.1 s, import 3.2 s (including first services and checklists), re-check 0.2 s. An oversize workbook is stopped in the browser with a clear message.
- **Crawler:** all 10 role and viewport runs clean.

**Deployment** Built release **0.1.9** (core-system, db and ui images) and recreated the API, the Telegram and tax-calendar workers, and the UI. The DB container was not touched, and no schema changed. `/api/health` reports ok on ports 5001 and 80, the four import routes answer 401 without a session, and the bundle and its lazy chunks contain the new strings.

**Status** Completed and running locally as 0.1.9.

**Next** Possible follow-ups:
- updating existing records from a file (imports only add today);
- importing invoices and payments (export only);
- choosing a sheet when a workbook has several (the first is read);
- accepting Khmer or Chinese status values in imported files.

## 2026-12-20 13:16 ICT — Files: My files, team folders, and sharing across the system

**Request** “can you add file folder for roles and no just client. so they can store data on the system and share around the system. thank”. Asked through AskUserQuestion:
- who staff can share with: “Staff and client companies” (clients view and download only, in the portal's My files);
- Administrators' reach: “Only shared + deleted accounts (Recommended)”.

**Changes**
- **Spaces (new `crm/drive.py`):**
  - every staff member gets **My files** (`user:<id>`);
  - every staff role gets a team folder (`role:<Role>`: Administrators, Managers, Agents, Finance);
  - **All staff** (`team`) is shared by everyone on the team.
  - Administrators see every role folder, and under **Former members** the My files of deleted accounts. Portal accounts have no space.
- **Access rules,** worked out on every request from the item and every folder above it:
  - **My files:** private to the owner, Administrators included, until the account is deleted.
  - **Team folders:** members view, upload and create folders; people rename, delete and share what they added; Administrators manage everything there.
  - **Shares:** `view` opens and downloads. `edit` also adds files and folders inside, and people rename or delete what they added. Only the owner shares further. Sharing a folder shares everything in it, including files added later.
  - **Client companies:** view only (validated, forced in code, and a database check). They never see who else has an item. Shares must target clients in the sharer's scope and staff roles only.
  - Hidden items return 404; changes to view-only items return 403.
- **API:** `GET /api/drive?place=|folder=`, `POST /api/drive/folders`, `POST /api/drive/files` (attaches a `POST /api/uploads` upload, up to 1 GB, through `files.claim`), `PATCH /api/drive/items/{id}`, `POST /api/drive/items/{id}/delete`, `GET /api/drive/items/{id}/download`, `GET|PUT /api/drive/items/{id}/shares`, `GET /api/drive/share-targets`.
  - Names are up to 255 characters, without slashes. Folders nest up to 20 levels.
  - Sharing with a client company, or stopping, is written to that client's activity.
- **Schema (additive):**
  - `drive_items`: soft-deleted with `deleted_at`/`deleted_by`; folders never move; the file stays on disk.
  - `drive_shares`: user/role/staff/client targets, view/edit; one active row per target; a removed or changed share is marked `removed_at`, never deleted.
- **UI:**
  - New **Files** page (`/files`, sidebar under Workspace, every staff role), built on `components/files/FileBrowser.jsx`.
  - The page has a places rail (a menu on phones), a clickable path, folder search, **New folder**, **Upload files** (several at once, or drop them on the list, with progress), image preview, download, rename, delete and share.
  - Each item shows who it is shared with. An open folder shows a banner listing who it is shared with, in amber when a client company can see it.
  - `ShareDialog.jsx` adds a person, a role, all staff or a client company (view only) with Can view / Can edit. It shows shares inherited from folders above and warns when clients are included.
  - The portal's **My files** gains a view-only **Shared with you** section with folder navigation.
  - The address holds the place or folder, so a link opens the same spot.
- **Locales:** 99 keys added, including all new server messages; km and zh-CN have 1,675 keys each.

**Files**
- New: `core-system/crm/drive.py`, `ui/src/lib/drive.js`, `ui/src/components/files/FileBrowser.jsx`, `ui/src/components/files/ShareDialog.jsx`, `ui/src/pages/FilesPage.jsx`.
- Changed: `core-system/api/routes.py`, `database/schema/postgresql.sql`, `core-system/tests/test_workspace_flows.py` (new `test_files_keep_my_files_private_and_share_with_people_roles_and_clients`), `ui/src/App.jsx`, `ui/src/components/layout/WorkspaceLayout.jsx`, `ui/src/context/CrmContext.jsx` (`driveUpload`), `ui/src/pages/portal/PortalFilesPage.jsx`, `ui/src/locales/km.json`, `ui/src/locales/zh-CN.json`, `docs/system_design.md`, `docs/user-guide.md`, `core-system/api/README.md`, `Agent/DOCUMENTATION.md`.

**Verification**
- **Backend:** all 50 tests passed on a throwaway PostgreSQL. The new test covers:
  - places per role;
  - My files hidden from the manager, the administrator and finance (404 for listing, download, rename and upload);
  - invalid names and places; uploads attach once and only for their uploader;
  - nine kinds of bad share refused;
  - person/view and role/edit sharing: the viewer can't add, rename or share; the editor adds and manages only their own file;
  - team folders: manager and finance can't see Agents; a non-creator can't manage; the creator and admin can share; admin deletes;
  - client sharing: portal view only, with no share details; another company gets 404; portal writes get 403; share targets are scoped; folder contents inherited; the activity entry text and client;
  - stopping a share is recorded (3 marked rows); deleting a folder hides its contents for everyone, with the row kept;
  - 20-level nesting limit; a deleted account's files are reachable only by an administrator.
- **Lint and build:** passed.
- **Chromium, 37 checks on a fresh seeded database, all passing:**
  - sidebar link, places and hints;
  - create folder; the path and address; two-file upload; image preview; rename keeps the extension; download name;
  - share dialog: person, role/edit, client view-only and only the agent's clients; warning; share chips;
  - team upload; the manager has no Agents folder; viewer banner and view-only actions; editor upload with own-file management;
  - portal "Shared with you": folder contents, view only, no staff details, path back;
  - admin manages the Agents folder;
  - delete confirmation says the data is kept; the recipient no longer sees the folder;
  - phone menu and no sideways overflow.
- **Crawler:** all 10 role and viewport runs clean.
- **Screenshots** reviewed in light, dark, phone and portal layouts. They led me to widen the share-type menu and to order shares as people, roles, all staff, then clients.

**Deployment** Built release **0.1.8** (core-system, db and ui images) and recreated the API, Telegram and tax-calendar workers and the UI. The DB container was not touched. On startup the API created `drive_items` and `drive_shares` in the live database (both empty). `/api/health` reports ok, `/api/drive` answers 401 without a session, and the bundle contains the new strings. Files are stored on disk in `~/helot-data` like other uploads. The test containers, network, env files, cache folder and Vite server were removed.

**Status** Completed and running locally as 0.1.8.

**Next** Possible follow-ups:
- moving items between folders (left out, so a folder chain can never loop);
- a restore view for deleted items (the rows are kept);
- notifying people when something is shared with them;
- storage totals per space.

## 2026-12-20 06:01 ICT — Combined invoice for companies with several open invoices

**Request** “Billing & Invoices if there are 2 or more invoice in Open invoices under the same company please sum it into one invoice. thank” (asked through AskUserQuestion: “Combined entry + one payment (Recommended)”, so issued invoices are kept as they are, like a statement of account, rather than merged into a new invoice).

**Changes**
- **Clients to collect:** when a company has two or more open invoices, the expanded row shows one **Combined invoice · N invoices** card instead of separate cards. It has the summed balance, the earliest due date and day count, each invoice number with its balance (selecting one opens that invoice), every service still owed, and one **Record Payment**. The row's own **Record Payment** opens the combined invoice too. A company with one open invoice works as before.
- **Combined invoice window** (`CombinedPaymentModal`): lists the invoices in the bill (Invoice, Issued, Due, Total, Paid, Balance; phones fold the due date under the number), the remaining services with their invoice numbers, and Invoiced / Paid / Balance due. Payment options:
  - **Full payment** settles all invoices.
  - **Partial payment** previews how the money spreads: the invoice due soonest first, each one "Paid in full" or "$X remaining".
  - `PaymentForm` (payment type, amount, method, date) is now shared with the single-invoice window.
- **Server:** new `POST /api/clients/{id}/payments` → `repository.record_client_payment`. It needs `billingManage` and the client in scope (404 otherwise), and takes `{invoiceIds (2+), paymentType, amount?, method, date}`.
  - **Refused:** fewer than 2 or duplicate IDs, a wrong type, an amount over or (for Partial) equal to the total, a future date, a draft or settled invoice (400), or an unknown or other company's invoice (404).
  - **Applied:** under the invoices lock, earliest due date first, then invoice number. Each invoice reached gets its own payment row (`Full` when settled, otherwise `Partial`) with one shared reference and a new `batch_id`.
  - **Activity:** one entry, "recorded a $X full/partial payment across N invoices".
  - **Unchanged:** issued invoice lines and totals.
- **Schema (additive):** `payments.batch_id TEXT NOT NULL DEFAULT ''`. Bootstrap and portal payments include `batchId`. An invoice's payment history notes "Part of one $X payment across INV-…, INV-…".
- **Locales:** 14 keys added, including the two new server errors; km and zh-CN have 1,576 keys each.

**Files** `core-system/crm/repository.py`, `core-system/crm/client_delivery.py`, `core-system/api/routes.py`, `database/schema/postgresql.sql`, `core-system/tests/test_workspace_flows.py` (new `test_one_payment_across_a_companys_open_invoices_pays_oldest_first`), `ui/src/lib/receivables.js` (`openInvoicesOf`, `combinedPlan`), `ui/src/pages/BillingPage.jsx` (`CombinedInvoice`), `ui/src/components/modals/BillingModals.jsx` (`PaymentForm`, `BilledTo`, `CombinedPaymentNote`, `CombinedPaymentModal`), `ui/src/components/modals/CrmModals.jsx`, `ui/src/context/CrmContext.jsx` (`recordClientPayment`), `ui/src/locales/km.json`, `ui/src/locales/zh-CN.json`, `docs/system_design.md`, `docs/user-guide.md`, `core-system/api/README.md`, `Agent/DOCUMENTATION.md`.

**Verification**
- **Backend:** all 49 tests passed on a throwaway PostgreSQL. The new test covers:
  - every refusal case; Finance outside its clients gets 404; agent and manager get 403; GET gets 404;
  - a $70 partial on invoices of $100 (due later) and $50 (due sooner) settles the $50 and leaves $80, with the same batch and reference and the method kept;
  - the activity text and actor; lines and totals unchanged; a settled invoice can't be paid again;
  - a full payment across a new invoice and the rest;
  - a single-invoice payment has an empty batch.
- **Lint and build:** passed.
- **Chromium, 16 checks on a freshly seeded database, all passing:**
  - the combined card's total, invoice numbers and a single Record Payment;
  - the row button opens the combined window, which lists both invoices and the full-payment hint;
  - the partial preview pays the oldest first, then the toast; the server confirms $625 settled the 15 Nov invoice and $1 went to 15 Dec; the row balance updates;
  - the "Part of one $626.00 payment across …" note;
  - a full payment from the card settles another company;
  - the single-invoice window and payment still work through the shared form;
  - Finance opens the combined window;
  - no sideways overflow on a 390 px phone, after I folded the due date under the invoice number.
- **Crawler:** all 10 role and viewport runs clean.
- **Screenshots** reviewed in light, dark and phone layouts.

**Deployment** Built release **0.1.7** (core-system, db and ui images) and recreated the API, Telegram and tax-calendar workers and the UI. The DB container was not touched. On startup the API added `payments.batch_id` to the live database. `/api/health` reports ok, `POST /api/clients/{id}/payments` answers 401 without a session, and the bundle contains the new strings. The test containers, network, env files, cache folder and Vite server were removed.

**Status** Completed and running locally as 0.1.7.

**Next** The client portal still lists each invoice separately: combining is a staff billing view. A combined payment's receipts are per invoice (each shows its share), linked by the shared reference and batch.

## 2026-12-20 05:09 ICT — Company logos, everyone's profile pictures, and a role filter

**Request** “can you add profile pic to company and display all account profile in all views. and Users & Access tab Workspace members, can you add filter by roles.thank”

**Changes**
- **Company logos:** new table `client_logos` (additive). Uploads are JPG, PNG or WebP up to 5 MB; Pillow fits the whole logo into 224 × 224 on a white 256 × 256 WebP, so wide logos aren't cropped.
  - Staff with `clientsEdit` set or remove it in **Edit Profile** (`POST /api/clients/{id}/logo`, client in scope). The company's portal users set it in **Settings → Company details** (`POST /api/portal/company/logo`, saved at once, not reviewed). Both are recorded in the activity log.
  - Shown in the Clients list, the client page header, the Interaction log and the portal header.
- **Everyone's profile pictures:** pictures (and logos) are served by `GET /api/photos/{users|clients}/{id}?v=<version>` from the new `crm/photos.py`. They are WebP downloads like every stored file (the API still never renders content), cached for a day, with the version taken from a hash of the image.
  - **Access:** staff pictures are visible to anyone signed in. A portal account's picture and a company logo follow company access: staff who can open that client, or the company's own portal users. Anything else returns 404.
  - **Bootstrap:** carries versioned paths: `users[].photo` (also in Managers' reduced list), `portalAccounts[].photo`, `staffPhotos` (name → path), `clients[].logo`, and portal `company.logo` / `clients[0].logo`. Chat messages carry `senderPhoto`.
  - **Activity entries:** they now store `actor` (new column), so the feed can show the right person. Older entries keep initials.
  - **UI:** `lib/avatars.js` loads each path once, checks the bytes are an image, and shares a blob URL. `AvatarMonogram` takes `src` and now renders a `<span>`. Pictures appear in:
    - Users & Access and the client Users tab
    - task cards and the Team List
    - service agents (new `PersonChip`) on Services and the client page
    - the Overview activity feed and Archive history
    - next to the sender in every messenger (client messages, internal messages, portal team and colleague chats)
  - Initials show whenever there's no picture.
- **Role filter:** Users & Access → **Workspace members** gets a "Filter by role" select: All roles (N), Administrator, Manager, Agent, Finance Employee and User, each with its count. It combines with search and shows "No members match these filters." when empty. The header now wraps on narrow cards.
- **Locales:** 12 keys added; km and zh-CN have 1,562 keys each.

**Files** `core-system/crm/photos.py` (new), `core-system/crm/repository.py`, `core-system/crm/chat.py`, `core-system/api/routes.py`, `database/schema/postgresql.sql`, `core-system/tests/test_workspace_flows.py` (new `test_profile_pictures_and_company_logos_follow_access`; the helper accepts the picture cache header; `portalAccounts` fields include `photo`), `ui/src/lib/avatars.js` (new), `ui/src/components/ui/LogoPicker.jsx` (new), `ui/src/components/ui/Primitives.jsx`, `ui/src/context/CrmContext.jsx`, `ui/src/components/modals/CrmModals.jsx`, `ui/src/components/layout/PortalLayout.jsx`, `ui/src/pages/UsersAccessPage.jsx`, `ui/src/pages/ClientsPage.jsx`, `ui/src/pages/ClientDetailPage.jsx`, `ui/src/pages/ClientUsersTab.jsx`, `ui/src/pages/CommunicationsPage.jsx`, `ui/src/pages/OverviewPage.jsx`, `ui/src/pages/ArchivePage.jsx`, `ui/src/pages/TasksPage.jsx`, `ui/src/pages/ServicesPage.jsx`, `ui/src/pages/portal/PortalMessagesPage.jsx`, `ui/src/pages/portal/PortalCompanyDetails.jsx`, `ui/src/locales/km.json`, `ui/src/locales/zh-CN.json`, `docs/system_design.md`, `docs/user-guide.md`, `core-system/api/README.md`, `Agent/DOCUMENTATION.md`.

**Verification**
- **Backend:** all 48 tests passed on a throwaway PostgreSQL. The new test covers: pictures processed to 256 × 256 WebP; staff and portal paths in the bootstrap; agent and other-company portal users get 404 for a hidden company's account picture and logo, while staff pictures stay visible; agents can't upload logos (403); invalid or missing logo data returns 400; a wide logo is padded white; the activity `actor` is set; portal logo set and remove; staff can't use the portal route; chat `senderPhoto`.
- **Lint and build:** passed.
- **Chromium, 23 checks with pictures drawn on a canvas and uploaded as each role, all passing:** logo via Edit Profile (dialog, header, Clients row); member pictures; role filter options, counts, Agent / User filtering and the empty state; task, service-agent, activity and client Users tab pictures; message pictures for staff and portal; portal header logo; portal logo change and remove; agent has no logo upload but sees the logo; phone at 390 px has no sideways overflow.
- **Crawler:** all 10 role and viewport runs clean, after it caught (and I fixed) a `<div>`-in-`<p>` warning from avatars in message headers.
- **Screenshots** reviewed, including dark mode.

**Deployment** Built release **0.1.6** (core-system, db and ui images) and recreated the API, Telegram and tax-calendar workers and the UI. The DB container was not touched. On startup the API created `client_logos` and `activities.actor` in the live database. `/api/health` reports ok, `/api/photos/...` answers 401 without a session, and the bundle contains the new strings. The test containers, network, env files, cache folder and Vite server were removed.

**Status** Completed and running locally as 0.1.6.

**Next** Activity entries from before 0.1.6 have no `actor`, so they keep initials. Task assignees, service agents and activity actors are matched to pictures by account name, so two accounts with the same name would share a picture.

## 2026-12-20 04:37 ICT — Task board card limit and client-editable company details

**Request** “in Tasks & Deadlines board can you add limit to amount to display and can you let client to update their company information. thank” (the user chose: contact details save right away, legal details need staff approval)

**Changes**
- **Task board limit:** a "Cards per column" select next to Board / List offers 5, 10 (default), 20, 50 or all. The choice is kept in `localStorage` (`helot-task-board-limit`). Each column header reads "10 of 34" when cut off. **Show N more** / **Show fewer** expands one column. Open columns sort by nearest deadline and Completed by latest, so overdue work stays on top. A card moved on the page stays visible in its new column even past the limit. The List view is unchanged.
- **Company details in the portal:** a new **Settings → Company details** section (`#company`) for portal users.
  - Contact person, phone, contact email, company email and business address save straight away through `repository.apply_client_update`, the same write path staff use, now split out of `update_client` so it runs inside a caller's transaction.
  - Company name, registration number, Tax / VAT TIN and business type become one waiting request per company in the new table `client_profile_requests` (additive schema, partial unique index on pending, client row locked on submit).
  - The form shows the requested values marked "Waiting for review". The button reads **Save and send for review** when a legal field changes. The customer can **Withdraw request**, and later sees the approval, or the decline with staff's reply.
- **Staff review:** Administrators and Managers (`clientsEdit`) get bootstrap `profileRequests` (scoped). They see a **Company detail change requested** card (Field / Current / Requested) above the client page tabs, an **Update requested** badge in the Clients list and a **Company update** entry in the bell. **Approve changes** applies the request in one transaction (a new company name also carries over to the company's records and staff assignments). **Decline** takes an optional reply. Agents and Finance don't see requests, and the portal can't reach the staff routes.
- **API:** `PATCH /api/portal/company`, `POST /api/portal/company/cancel-request`, `POST /api/profile-requests/{id}/approve|decline`. The portal workspace adds `company` and `profileRequest`.
- **Locales:** 43 keys added; km and zh-CN have 1,550 keys each.

**Files** `core-system/crm/profile_requests.py` (new), `core-system/crm/repository.py`, `core-system/api/routes.py`, `database/schema/postgresql.sql`, `core-system/tests/test_workspace_flows.py` (new `test_portal_company_details_save_contacts_and_queue_legal_changes`), `ui/src/pages/TasksPage.jsx`, `ui/src/pages/portal/PortalCompanyDetails.jsx` (new), `ui/src/pages/ClientProfileRequest.jsx` (new), `ui/src/lib/companyDetails.js` (new), `ui/src/pages/SettingsPage.jsx`, `ui/src/pages/ClientDetailPage.jsx`, `ui/src/pages/ClientsPage.jsx`, `ui/src/components/layout/WorkspaceLayout.jsx`, `ui/src/context/CrmContext.jsx`, `ui/src/locales/km.json`, `ui/src/locales/zh-CN.json`, `docs/system_design.md`, `docs/user-guide.md`, `core-system/api/README.md`, `Agent/DOCUMENTATION.md`.

**Verification**
- **Backend:** all 47 tests passed on a throwaway PostgreSQL. The new test covers: contacts saved and legal fields queued; validation (bad email, empty name, wrong type, too long); a partial resubmit keeping or dropping waiting fields; only Admin and Manager see and answer; Agent, Finance and portal get 403 on approve, and staff get 403 on the portal route; approval renames the company everywhere; withdraw; decline with reply leaves the record unchanged; answered requests return 400.
- **Lint and build:** passed.
- **Board in Chromium:** default 10, "10 of N", Show more and Show fewer, limit 5 on every column, the choice survives a reload, a card moved by keyboard stays visible past the limit, Show all cards works, and overdue cards come first.
- **Company flow in Chromium:** contact save, legal request banner, agent sees no card, Clients badge, bell entry, review card, approve, phone at 390 px with no overflow, manager decline with reply, portal shows the decline, and Withdraw works. Dark mode reviewed after switching the new cards to dark-mapped colours.
- **Crawler:** all roles, desktop and phone, no page errors.

**Deployment** Built release **0.1.5** (core-system, db and ui images) and recreated the API, Telegram and tax-calendar workers and the UI. The DB container was not touched. On startup the API created `client_profile_requests` in the live database (0 rows). `/api/health` reports ok, the new routes answer 401 without a session, and the bundle contains the new strings. The test containers, network, env files, cache folder, Vite server and a stray `__pycache__` from a compile check were removed.

**Status** Completed and running locally as 0.1.5.

**Next** None required. Staff Edit Profile still edits every field directly, and a waiting portal request is applied as asked even if staff changed the same field in the meantime: the review card always shows the record's current value next to the requested one.

## 2026-12-20 04:04 ICT — Contact persons moved into the client Users tab

**Request** “can you take contact person of the company and move it to user. it easier to know how many user or login a company has.thank” (the user chose to merge contacts into the Users tab)

**Changes** The client **Users** tab is now one list of everyone at the company: contact persons (the primary contact from the client record plus saved contacts) together with portal accounts. A contact and a login count as the same person when the email matches, or failing that the name. If the login email differs, the row says "Signs in as …". Logins without a contact still appear, marked "Portal account, not saved as a contact". Archived contacts are left out, and the primary contact and a saved copy of the same person merge into one row. Counts at the top show **People**, **Can sign in**, **Invited** and **No login**. Each row shows the name (with a Primary contact badge), job title, email and phone, last sign-in or "No portal login", and the status or a "No login" badge. Order: primary contact, then active, invited and inactive logins, then contacts without a login. Administrators can invite the whole company with **Invite user**, or invite one contact with **Invite to portal** (name, email and company filled in), and open access settings from the status. Everyone gets a Manage contacts / Contacts link. The profile header's Primary contact box is replaced by a "N portal logins · N invitations pending" button that opens the tab. The new component is `ClientUsersTab.jsx`, and the merge lives in `lib/companyPeople.js`. Locales: 17 keys added and 5 unused keys removed; km and zh-CN have 1,507 keys each. Only the UI changed, with no backend or schema changes.

**Files** `ui/src/pages/ClientUsersTab.jsx` (new), `ui/src/lib/companyPeople.js` (new), `ui/src/pages/ClientDetailPage.jsx`, `ui/src/locales/km.json`, `ui/src/locales/zh-CN.json`, `docs/system_design.md`, `docs/user-guide.md`, `Agent/DOCUMENTATION.md`.

**Verification** ESLint and the production build passed. A Node check of the merge covered: primary and saved contact deduped, email match ignoring case, name fallback, archived contact skipped, contact without email, account-only row, and the counts. Chromium on an isolated seeded stack ran 16 checks, all passing:
- Header: the primary-contact box is gone, the login count is shown and opens the tab.
- Counts: correct for Lantern Supply and for Canopy Foods before and after an invite.
- Merging: the primary contact merges with its login (job title and "Signs in as" shown).
- Invite to portal prefills Dalin Sok, the email and SAMPLE-CL-2. After inviting, the row and header show the pending invitation.
- Agent: read-only, no Invite or edit.
- Finance: contact shown with No login, header shows 0 portal logins.
- Manager: has the Manage contacts link.
- Phone at 390 px: no sideways overflow. Dark mode reviewed. No page errors or React warnings.

**Deployment** Built release **0.1.4** (core-system, db and ui images, so the tags stay in step) and recreated the API, Telegram and tax-calendar workers and the UI. The DB container was not touched. Live `/api/health` reports ok, and the served bundle contains the new tab. The test containers, network, env files, cache folder and Vite server were removed.

**Status** Completed and running locally as 0.1.4.

**Next** Name matching links a contact to a login when the emails differ, so two different people with the same name would be shown as one. Giving the contact the login email avoids this.

## 2026-12-20 03:52 ICT — Users tab on the client page

**Request** “in client tab can add user tab which list account of the company in this tab row "OverviewServicesDocumentsTasksCommunicationBilling"”

**Changes** The client page tab row now ends with **Users**: Overview · Services · Documents · Tasks · Communication · Billing · Users. It lists the company's portal accounts (role User, linked through `portal_memberships`). Each row shows the avatar, name, email, last sign-in ("Awaiting acceptance" for invitations, "Never signed in" when empty) and a status badge. Active accounts come first, then invited, then inactive. Every staff role sees the tab for clients it can open. Administrators (`userAdmin`) also get **Invite user**, which opens the member invitation with role User and this company preselected, and each status badge opens Edit member access (status, new invite link, delete). The tab opens from `?tab=users` and lays out as stacked rows on phones. The backend adds `portalAccounts` to each staff bootstrap: only portal accounts whose company is in that person's visible client set, and only `id, initials, name, email, status, lastLogin, clientId`. It is never sent to the portal, and Managers' `users` list stays staff-only. 8 locale keys were added; km and zh-CN have 1,495 keys each.

**Files** `core-system/api/routes.py`, `core-system/tests/test_workspace_flows.py` (new `test_client_users_tab_lists_portal_accounts_of_visible_companies`), `ui/src/pages/ClientDetailPage.jsx`, `ui/src/context/CrmContext.jsx`, `ui/src/locales/km.json`, `ui/src/locales/zh-CN.json`, `docs/system_design.md`, `docs/user-guide.md`, `core-system/api/README.md`, `Agent/DOCUMENTATION.md`.

**Verification** All 46 backend tests passed against a throwaway PostgreSQL container. The new test covers exact fields, Admin's full list, Agent and Finance seeing only their companies' accounts (with `/users` still 403), Managers seeing all accounts while their `users` stays staff-only, nothing in the portal workspace, and a deleted account leaving the tab. ESLint and the production build passed. Chromium on an isolated seeded stack:
- Admin: tab row order correct; Invite user preselects the company and creates an invitation that appears as Invited / Awaiting acceptance; the badge opens Edit member access.
- Agent and Manager: read-only lists without Invite or edit.
- Finance: tabs are Overview | Billing | Users, with the empty state on a company without accounts.
- Phone: 390 px with no sideways overflow. Dark mode checked. No page errors.

**Deployment** Built release **0.1.3** (`HELOT_VERSION=0.1.3 docker compose --profile docker-ui build core-system db ui`, which also moves `latest`). Recreated only the API, Telegram and tax-calendar workers and the UI (`compose.run.yml … up -d --no-build --no-deps --wait`); the DB container was not touched. Live `/api/health` returns 200, the served bundle and the running API contain the new code. Test containers, network, env files, cache folder and the test Vite server were removed.

**Status** Completed and running locally as 0.1.3.

**Next** None required. On phones the tab row scrolls sideways, so Users is the last tab off-screen until scrolled.

## 2026-12-20 03:39 ICT — Fix and refine every role's views

**Request** “can you fix and refine all the roles views. it a little broken on some roles. thank”

**Changes** Signed in as each role (Administrator, Manager, Agent, Finance Employee, client User) on an isolated seeded stack. Crawled every page on desktop (1360 px) and phone (390 px) and reviewed screenshots of each, then fixed what was broken or misleading:
- **Calendar bug:** events were grouped by day without sorting. A day could form several agenda groups (React duplicate-key warnings for Admin, Manager and Agent) and "Dates this month" was out of date order. Events now sort by date. The event-type filter lists only types the role loads (`TYPE_ACCESS`). Finance's subtitle names invoice due dates and tax deadlines.
- **Controls a role cannot use:** Clients **Export** now needs `reportsExport` (hidden for Agents). The Clients row menu appears only with `clientsEdit` or `contractsManage`; Agents and Finance only got "View Profile". Reports shows and exports pending documents only with `confidentialDocs`, deadlines and completed tasks only with `tasksManage`, and active services only with `servicesManage`. Finance used to see "0 pending docs • 0 upcoming deadlines".
- **Agent wording:** Tasks reads "Assigned to you", with its own subtitle and search hint. It has no team-member filter (Agents load only their tasks) and a **List** view without assignee or Remind columns. The Services KPI reads "Across your assigned clients" without `clientsAll`.
- **Phones:** tables squeezed columns and pushed status and actions off-screen, and the Contacts email column wrapped one letter per line. Clients, Contacts, Services, Documents, Billing (both views), Reservations, Campaigns, the Tasks list and client detail Services, Documents and Billing now hide secondary columns below `sm`–`xl` and show those values as small lines under the row name. Billing's actions move into the client cell on phones; Services shows the progress bar there. Desktop Contacts keeps the email and actions on one line.
- **Row menus:** the Clients and Documents "⋯" menus on the last rows were clipped by the table's scroll box. The new `components/ui/RowMenu.jsx` is fixed to the window, flips upward near the bottom, and closes on a choice, an outside click, Escape, scroll or resize. A stray divider in the Documents menu is gone.
- **Client detail:** the primary contact line no longer ends in "•" when no phone is saved. Money uses `formatMoney` (e.g. $1,250.00, matching Billing). The Agent column lists every agent on the engagement. Managers can open the contract editor from the status badge on phones.
- **Billing tabs** no longer wrap at tablet width. Locales gained 11 keys; unused `{0} pending docs • {1} upcoming deadlines` and `Client actions` were removed; `Total outstanding balance: ${0}` was renamed to `{0}`. km and zh-CN have 1,487 keys each.

**Files** `ui/src/pages/CalendarPage.jsx`, `TasksPage.jsx`, `ServicesPage.jsx`, `ReportsPage.jsx`, `ClientsPage.jsx`, `ClientDetailPage.jsx`, `ContactsPage.jsx`, `DocumentsPage.jsx`, `BillingPage.jsx`, `ReservationsPage.jsx`, `CampaignsPage.jsx`, new `ui/src/components/ui/RowMenu.jsx`, `ui/src/locales/km.json`, `ui/src/locales/zh-CN.json`, `docs/system_design.md` (role-aware controls, RowMenu, small-screen tables, calendar sort), `docs/user-guide.md`, `Agent/DOCUMENTATION.md`. No backend changes.

**Verification** ESLint and the production build passed. Chromium crawler, all five roles at desktop and phone width: no page errors, no React warnings, no failed API calls except the expected pre-login 401. Scripted role checks, 22 passed:
- Manager row menus open in view on the last row, close after a choice and on Escape; the test client was restored.
- Agent: no Export or row menu, calendar types, Tasks labels and list columns are correct.
- Finance: Export shown, calendar shows invoices only, no docs or deadlines line, and the report CSV leaves out document and task rows.
- Phone: Services progress and Billing Record Payment work, and Contacts cells don't overflow.
Screenshots reviewed at 390, 820 and 1360 px, light and dark.

**Deployment** Built release **0.1.2** (`HELOT_VERSION=0.1.2 docker compose --profile docker-ui build core-system db ui`, which also moves `latest`). Recreated only the API, Telegram and tax-calendar workers and the UI (`compose.run.yml … up -d --no-build --no-deps --wait`); the DB container was not touched. Live UI and `/api/health` return 200 and the served bundle contains the new strings. The isolated test containers, network, temporary files and test Vite server were removed.

**Status** Completed and running locally as 0.1.2.

**Next** Optional: other phone tables could use the same column-folding pattern (campaign recipients, Telegram subscribers).

## 2026-12-20 02:55 ICT — End conversation and New chat in Communications

**Request** “ChatGPT updated the file. read it first. in the Communication tab can you add and end conversation button and button to create new chat window.thank”

**Changes** Read the Agent records and ChatGPT's changes first (Helot renaming, versioned images with build/run Compose files, billing allocations, contact composer). Client messages and Internal messages now have **End conversation** / **Reopen conversation** in the conversation header and a **New chat** button that opens a window with a searchable client or team-member list and an optional topic (up to 120 characters). End replaces the former Archive button and reuses `archived_at`; it also stores `ended_by`. An ended conversation refuses new messages ("This conversation has ended. Start a new conversation to continue."), keeps its history, shows "{name} ended this conversation · time", moves to the **Ended** filter and offers Reopen and **Start a new conversation** (New chat with the same person preselected). A client or a pair of staff can now have several conversations: the `chat_threads.client_id` and `staff_chat_threads` pair UNIQUE constraints were dropped (data kept), with lookup indexes added. New chat (`new: true`) reuses an open, still-empty conversation with the same topic, so double clicks start one; plain `POST` without `new` still returns the latest open conversation, so the portal, colleague chats and older callers keep working. Thread creation takes `lock_writes`. The inbox shows each topic, or "Started {date}" when there are several conversations with the same person. A `?client=ID` link with no open conversation opens New chat for that client. Portal customers see ended conversations read-only with Start a new conversation; portal colleague chats cannot be ended. The portal My files delete now finds a customer's file in any of the company's conversations. The preview seed's chat inserts now conflict on `id`.

**Files** `core-system/crm/chat.py`, `core-system/api/routes.py`, `database/schema/postgresql.sql`, `database/seeds/preview.sql`, `core-system/tests/test_workspace_flows.py` (new `test_conversations_end_and_new_chats_start_fresh`), `ui/src/pages/portal/PortalMessagesPage.jsx`, both locale files (18 new keys, 5 unused archive keys removed; 1,478 each, in sync), `docs/system_design.md`, `docs/user-guide.md`, `core-system/api/README.md` and the three Agent records.

**Verification** All 45 backend tests passed against a throwaway PostgreSQL container. ESLint and the production build passed. Chromium on an isolated seeded stack: Admin started a topic chat with Lantern Supply from New chat, sent a message, ended it (Ended filter, notice, footer, no composer); the client portal showed it read-only with Start a new conversation; Start a new conversation preselected the client and opened a fresh thread; Reopen restored the composer; Internal messages New chat → message → End, and the agent saw it ended with Reopen; `/communications?client=SAMPLE-CL-2` opened New chat for Canopy Foods and Cancel removed the parameter; 390 px dialog fits without overflow; dark mode checked; no page errors. Test containers, network, images, password file and caches removed.

**Deployment** Built release **0.1.1** (`HELOT_VERSION=0.1.1 docker compose --profile docker-ui build core-system db ui`, which also moves `latest`) and recreated only the API, Telegram and tax-calendar workers and UI with `compose.run.yml --no-build --no-deps`. Health checks pass on ports 5001 and 80. The database container was not recreated; it keeps running the 0.1.0 PostgreSQL image (same engine; the API applied the schema). Live checks (flags/counts only): both old UNIQUE constraints are gone, all 5 new columns exist, the 4 existing conversations are unchanged. No messages were sent from the main database.

**Status** Completed in the local preview.

**Next** Images older than 0.1.1 use `ON CONFLICT (client_id)` and cannot start conversations on this database, so do not roll the API back below 0.1.1. The database container switches to the 0.1.1 image the next time it is started through `compose.run.yml`. Note for the record: Claude's earlier entries dated 2026-12-20 00:20 to 06:40 ICT carry estimated times that run ahead of the real clock (this entry and ChatGPT's 00:25–02:05 entries use the system clock); their order in this file is the true order.

## 2026-12-20 02:05 ICT — Versioned Docker images with latest runtime tags

**Request** “can you update docker file to have versioning tag for each image and set to latest. thank”

**Changes** The API, UI and PostgreSQL Dockerfiles accept `HELOT_VERSION` (initial/default `0.1.0`) and add OCI title/version labels after dependency/build steps to preserve caching. `compose.yml` builds release-version primary tags and adds version plus `latest` aliases for each project image. `compose.run.yml` defaults to `latest`, supports `HELOT_IMAGE_TAG` for a pinned runtime, and keeps full image overrides. The build destination is independent of the runtime selector so building another version does not overwrite a pinned release accidentally. Both workers use the same selected API image. Project services use `pull_policy: never` for locally built images; registry overrides require an explicit pull. Redis and Stalwart retain their existing upstream versions; Redis now also has `HELOT_REDIS_IMAGE`. Updated current Docker naming, release instructions, architecture and agent documentation. No application logic changed.

**Files** `compose.yml`, `compose.run.yml`, `core-system/Dockerfile`, `ui/Dockerfile`, `database/Dockerfile`, root README, `docs/build.md`, `docs/deployment.md`, `docs/project-naming.md`, `docs/system_design.md`, and the three Agent records.

**Verification** Both Compose files validate with all profiles. Configuration assertions cover default tags, future release versions, a pinned runtime, a new build with an older pinned runtime, and custom full image overrides. Built all three images and verified each `:0.1.0` / `:latest` pair resolves to the same image ID with OCI version `0.1.0`. PostgreSQL remains engine 18.7. Recreated the existing database, API, UI and two workers with `latest` tags; all are running and API/UI/database health checks pass, with Redis ready. The same `helot_pgdata` volume remains mounted and client/user/engagement/task/invoice/payment/report/document counts match before and after. Existing local port 80 UI and port 5001 API remain available. Redis and Stalwart were not recreated; old local images were retained. Removed the temporary build log after recording the result. No database seeding, business-record changes, public publishing or image pushes.

**Status** Completed in the local preview.

**Next** Use a new `HELOT_VERSION` for each changed release; build through `compose.yml` and run through `compose.run.yml`. `HELOT_IMAGE_TAG` selects a runtime image only; it does not reverse database schema changes. See `docs/build.md#image-versions` before changing image sources or selecting an older release.

## 2026-12-20 01:56 ICT — Combined-service invoices and remaining service balances

**Request** “Billing & Invoices.can you make it able to sum more than 1 service to 1 invoice, because client can have more than 1 services and they want to pay as total or partial just remove the already paid service with minimum  and leave a other services with remaining pay. thank”

**Changes** Kept the existing completed-service bill builder and made multi-selection explicit with selected counts and Select all / Clear selection. Added `crm/billing_allocations.py` to derive per-service gross total, VAT share, paid amount, remaining balance and status. Payments clear the smallest outstanding charge first with original-line ties; VAT uses proportional whole cents and largest-remainder rounding. Paid services leave collection lists and default invoice views, with Show paid services retaining access to the original lines. Staff and portal windows share `InvoiceServices.jsx`, payment previews and per-payment allocations; printable invoices retain every line, and receipts show the original payment allocation alongside labelled current balances. Client preview Pay now supports Full and Partial. Added durable payment request IDs plus a unique user/request index; concurrent/retried partial requests record once, and uncertain browser retries preserve the intent. Existing Full callers remain compatible. Corrected decimal input validation for values such as 0.29. Redis workspace cache version increased to v3 for the new payload shape.

**Files** Added `core-system/crm/billing_allocations.py`, `core-system/tests/test_billing_allocations.py`, `ui/src/components/ui/InvoiceServices.jsx` and `ui/src/lib/paymentPlan.js`. Updated repository, client delivery, routes, cache, PostgreSQL schema, workspace integration tests, BillingModals, BillingPage, PortalInvoicesPage, money helpers, both locale dictionaries, compose.run.yml, API/user/deployment/system-design/project-naming documentation and Agent handoff files. Preserved all unrelated workspace changes.

**Verification** All 44 PostgreSQL/backend tests passed. Coverage includes multi-service bills, partial/full settlement, exact VAT cent rounding, stable ties, legacy opening credits, historical receipt allocation, overpayment rejection, company/role scope and concurrent partial request deduplication. ESLint, production build, money/allocation assertions, locale parity, Compose validation and diff checks passed. Chromium against an isolated seeded schema combined three completed services into a $600 invoice, recorded staff partial $250, verified the $100 service disappears from collection while history stays available, then client partial $50 and full $300 settlement. An intercepted successful partial response was lost and retried with no duplicate payment; receipt allocation and mobile layout also passed without browser runtime errors. Test container, Vite server, schema and temporary artifacts were removed. API/UI images rebuilt and recreated on the existing local ports 5001/80. Live Finance/client reads verified existing line balances reconcile; health reports PostgreSQL production mode and Redis ready. Verification made no invoice/payment changes in the main database and sent no messages.

**Status** Completed in the local preview. Client Pay remains a simulation and moves no funds. Issued financial lines and payment records are retained; paid items are hidden only from outstanding views.

**Next** Keep invoice lines immutable: receipt allocations are derived by replaying payment record order. Any future invoice-edit, refund or payment-reversal feature must introduce explicit ledger rules before changing this calculation. Real payments still require provider settlement verification.

## 2026-12-20 01:36 ICT — Compose and send Email/Telegram from Contacts

**Request** Open a message box when choosing a contact channel, then send Email through the email server and Telegram through the subscriber's bot connection.

**Changes** Email and Telegram in the Contact client chooser now open `ContactMessageComposer.jsx`. Email has a subject/body and sends with the saved recipient and Stalwart SMTP settings. Telegram has a body and resolves only the linked Active subscriber; phone numbers, usernames and manually entered chat IDs do not bypass subscription checks. Subscriber-only contacts also get the Telegram composer. Added sending-options, POST send and GET status endpoints in `crm/contact_messages.py`/routes, available to `communicationsManage` or `billingManage` staff within their visible companies. Finance can send to assigned contacts without contact-editing or company-chat permissions. Archived contacts cannot receive new direct sends. The additive `contact_messages` table stores a unique sender/request claim before the provider call and records Sending, Sent, Failed or Unknown. Repeated/concurrent requests do not redispatch; changed-content reuse is rejected. Unknown/interrupted deliveries keep the payload locked and use GET status; definite refusals can be retried explicitly. Sender/recipient values and credentials are server-controlled, provider errors are sanitized, and subject/body lengths are validated. Added stable field labels, configuration/subscription explanations, localized success/errors, and current API/user/system/Agent documentation. Phone/SMS and the company-messenger link retain their existing behavior.

**Files** New `core-system/crm/contact_messages.py` and `ui/src/pages/ContactMessageComposer.jsx`; changed `core-system/api/routes.py`, `database/schema/postgresql.sql`, `core-system/tests/test_workspace_flows.py`, `ui/src/lib/contactChannels.js`, `ui/src/pages/ContactsPage.jsx`, both locale files, `core-system/api/README.md`, `docs/user-guide.md`, `docs/system_design.md`, and Agent records.

**Verification** All 38 PostgreSQL tests passed. New coverage checks role/company scope, saved recipients instead of forged addresses/chat IDs, concurrent/repeated sends, subject header injection, empty/oversized messages, primary and archived contacts, sender-private status lookup, missing configuration, subscriber opt-in/unsubscribe/block handling and uncertain SMTP delivery without redispatch. UI ESLint/build, locale parity and diff checks passed. Chromium against an isolated seeded schema with fake SMTP/Bot API providers verified Email and Telegram composers for Admin, Manager, Agent and Finance, confirmed status views, unknown delivery, an aborted successful send response recovered through GET status without another POST, subscription gating, stable labels after typing, and 390 px/dark layout without page errors. Removed the test API container, Vite server and schema. Built/recreated the local API and UI; healthy on ports 5001/80. Live read-only checks confirmed the composer/options endpoint and setup explanation. No real messages were sent, and no test contacts or message records were added to the main database.

**Status** Implemented in the local preview. The current Stalwart sending credentials are not configured; the form explains this and disables sending until the mailbox is ready. Telegram direct sending requires the contact's active linked subscription.

**Next** Configure the Stalwart mailbox username/sender and server SMTP password through the existing Settings/operator setup before using real Email delivery. Real provider delivery was deliberately not exercised against client contacts.

## 2026-12-20 01:16 ICT — Contact client channel chooser

**Request** Add a button in Contacts that shows the available channels for contacting the client.

**Changes** Added Contact client to every visible contact, including primary contacts, archived entries and read-only staff views. Its accessible modal lists usable Email, Phone call, SMS and Telegram destinations from saved contact data; missing/invalid channels are omitted. Telegram prefers a saved username, with the existing normalized phone destination as fallback and a privacy explanation. Email addresses are encoded and link schemes are fixed. Staff with `communicationsManage` also get Client messages, which opens or preselects the company in the existing Communications flow. Finance sees the available external contact links without a client-chat shortcut. Links open a channel for composition; they do not automatically send a message. Added the empty state, Khmer/Chinese labels and user/system/Agent documentation.

**Files** `ui/src/pages/ContactsPage.jsx`, new `ui/src/lib/contactChannels.js`, `ui/src/locales/km.json`, `ui/src/locales/zh-CN.json`, `docs/user-guide.md`, `docs/system_design.md`, and the three Agent records.

**Verification** UI ESLint and Vite build passed; locale keys match; `git diff --check` passed. Ad hoc channel assertions checked eligibility, fixed schemes, malformed values, Cambodian digits and international phone destinations, username preference, missing data and permission filtering. Chromium checked Administrator, Manager, Agent and Finance primary/read-only contacts; browser-only fixtures covered email-only, phone-only, username-only and no-channel contacts, exact links, company-messenger navigation, focus return, Close/Escape, 390 px modal fit and dark appearance. No JavaScript page errors occurred; no messages were sent and no external channels were launched by verification. Rebuilt/recreated only the UI; healthy on the existing local port 80. Backend and database changes were unnecessary.

**Status** Complete in the local preview.

**Next** No follow-up required. Email/telephone/SMS actions use the device's configured apps; Telegram number lookup remains subject to the recipient's privacy settings.

## 2026-12-20 01:06 ICT — Rename internal project identifiers to Helot

**Request** Rename all internal Shalom code names to Helot, the project's name.

**Changes** Canonical application variables now use `HELOT_*`; Docker image names, health service, cache namespace, session cookie, browser preference/Telegram launch keys, CSV export names, default direct-run credential folder and project documentation use Helot. PostgreSQL defaults are now database `helot_crm` and role `helot`. Renamed the existing local database and role in place, preserving their objects, data, password and existing volumes; rebuilt/recreated the database, API, UI and existing workers with Helot image names. The ignored root `.env` was migrated without printing credential values; port 80 and preview-payment settings were retained. Added a central backend environment adapter and explicit cookie, storage and credential compatibility. The fixed historical password prefix stays intact so existing accounts remain valid. Shalom Solution's customer-facing company branding, legal invoice identity and messages remain as business data. Earlier Agent logs retain their historical names.

**Files** `compose.run.yml`, local ignored `.env`, `.gitignore`, `core-system/config.toml`, backend configuration/cache/file/secret/Telegram/SMTP modules, new `core-system/crm/environment.py`, API routes/package documentation, tax-calendar user agent, renamed test environment variables and test bot fixture, new `core-system/tests/test_project_names.py`, session compatibility coverage, schema comments, `ui/src/lib/projectStorage.js`, browser language/Telegram helpers, health checks, CSV exports, billing logo variable, root/module READMEs, current docs and Agent records. Added `docs/project-naming.md` with identifiers, compatibility boundaries and existing-installation guidance.

**Verification** All 35 backend tests passed, covering Helot/legacy environment precedence, explicit empty values, older custom database configuration, default credential-folder compatibility, owner-only replacement/clear, existing session acceptance and canonical-cookie priority. UI ESLint, Vite build, Compose configuration and diff checks passed. Browser-storage assertions covered migration and canonical-value priority. A real Chromium session created before maintenance remained valid afterward; all five role accounts signed in with `helot_session`, the old browser language preference migrated, and no page errors occurred. Business-table counts for clients, users, tasks, invoices, payments, reports, uploaded files and engagements were unchanged after the PostgreSQL rename. The health endpoint now reports `helot-crm` with database and Redis ready; the local UI is healthy on port 80.

**Backup** A private custom-format public-schema database backup was taken and checked with `pg_restore --list` before maintenance: `/home/helot/helot-data/backups/helot-before-project-rename-1797703404741.dump`. The temporary maintenance database role was dropped after the rename.

**Status** Complete in the local preview.

**Next** Refresh existing browser tabs to load the Helot frontend. For another existing installation, follow `docs/project-naming.md`; merely changing PostgreSQL container environment defaults cannot rename its stored database/role. Remaining former names in live code are compatibility constants and tests, the fixed historical password format, or the company's display name.

## 2026-12-20 00:56 ICT — Client reports, invoices, receipts and preview Pay

**Request** Add client reports shared by an agent after task completion, client invoices and receipts, and a Pay button that marks invoices paid without a payment API.

**Changes** Added the portal Reports and Invoices & receipts tabs. Assigned agents/task managers publish a completed client task's title, work results, optional next steps and attachment through a new Client report panel; published reports are immutable snapshots, separate from internal notes. The new `crm/client_delivery.py` module scopes reports, attachments, issued invoices and receipts to the signed-in company. Clients can view invoice lines, VAT, due dates, balances and payment history, and download escaped, printable HTML invoices/receipts. Every payment has a stable receipt number derived from its ID. Added `task_reports` and `payments.is_preview` with additive schema changes. The local preview enables `SHALOM_PREVIEW_PAYMENTS=1` in the ignored `.env`; Compose defaults it off. An explicit client confirmation records only the server's remaining balance as a full preview payment under the existing invoice lock. Retry clicks are idempotent. Preview labels are present in the client confirmation, receipt and Finance/Admin payment history. No payment provider or funds transfer is involved. Added Khmer/Chinese strings and updated API/user/deployment/system/Agent documentation.

**Files** New `core-system/crm/client_delivery.py`, `ui/src/pages/TaskReportPanel.jsx`, `ui/src/pages/portal/PortalReportsPage.jsx`, `ui/src/pages/portal/PortalInvoicesPage.jsx`; changed `core-system/api/routes.py`, `core-system/crm/repository.py`, `core-system/tests/test_workspace_flows.py`, `database/schema/postgresql.sql`, `compose.run.yml`, local ignored `.env`, `ui/src/App.jsx`, `ui/src/components/layout/PortalLayout.jsx`, `ui/src/pages/TasksPage.jsx`, `ui/src/components/modals/BillingModals.jsx`, both locale files, `core-system/api/README.md`, `docs/user-guide.md`, `docs/system_design.md`, `docs/deployment.md` and Agent records.

**Verification** All 31 PostgreSQL tests passed. New tests cover completion/assignee restrictions, explicit reporting without internal-note leakage, immutable retry behavior, attachment/company scope, portal-only invoice reads, disabled/unconfirmed preview payment refusal, server-controlled full settlement of a partial balance, idempotency, receipt ownership and HTML escaping. The test suite's Telegram poll advisory lock now uses a test-specific ID so it cannot conflict with the live worker. UI lint/build, Compose configuration, locale parity and diff checks passed. A real Chromium flow on an isolated seeded schema completed a task as Agent, published a streamed attachment, read/downloaded the report as Client, issued/part-paid a bill as Finance, paid the remaining balance in preview as Client, downloaded its receipt, and verified Finance saw Paid with a preview marker. Both portal pages fit 390 px; no page errors. Removed the temporary API container, Vite server and test schema. Rebuilt/recreated only the local API and UI; both are healthy, and the new portal pages/APIs were checked on port 80. No reports, invoices or payments were added to the main preview database during verification.

**Status** Complete in the local preview.

**Next** A real deployment must keep preview payments disabled and integrate verified provider settlement before accepting real online payments. Agents share reports from a completed task; Finance continues issuing invoices for completed services.

## 2026-12-20 00:34 ICT — Single Due column in Billing & Invoices

**Request** In Finance and other billing views, replace the multiple due-date categories with one Due field and a day count from the invoice due date.

**Changes** Replaced the Current/1–30/31–60/61–90/90+ aging columns in Clients to collect with one Due column showing the earliest unpaid invoice's date and its exact day count. The client expansion, All invoices and invoice/payment window share `InvoiceDue`: days overdue, Due today, or days until due. Paid invoices keep the date without a running count; unbilled-only clients show a dash. The calendar-day calculation uses Cambodia's current date, handles leap/year boundaries, and returns no count for missing/invalid dates. Removed the unused aging ranges and their locale keys, kept monetary totals and collection priority, updated Khmer/Chinese labels and billing documentation. The shared billing view covers Administrator and Finance Employee permissions.

**Files** `ui/src/pages/BillingPage.jsx`, `ui/src/lib/receivables.js`, new `ui/src/components/ui/InvoiceDue.jsx`, `ui/src/components/modals/BillingModals.jsx`, `ui/src/locales/km.json`, `ui/src/locales/zh-CN.json`, `docs/user-guide.md`, `docs/system_design.md`, and the three Agent records.

**Verification** ESLint, Vite production build, locale parity and `git diff --check` passed. Ad hoc Node assertions checked today/future/overdue dates, leap and year boundaries, missing/invalid dates, earliest open invoice selection, paid/draft exclusion and cent totals. Chromium checked the real Finance/Admin billing views and then used browser-only fixtures to verify all date states, multi-invoice clients, expansions, paid/unbilled states, the payment dialog and a 390 px layout without page overflow or JavaScript errors. No invoices or payments were created or changed by verification. Rebuilt/recreated only the local UI; healthy on the configured port 80.

**Status** Complete in the local preview.

**Next** No follow-up required; invoice creation/payment rules and API permissions remain in force.

## 2026-12-20 00:25 ICT — Match staff calendars to the client portal style

**Request** Read the project first, then copy the client portal calendar style to calendars across all roles.

**Changes** Reworked the shared staff `CalendarPage` to use the portal's full-width month grid, adjacent-month days, event chips (dots on small screens), event-type legend, and grouped agenda below the grid. Kept the staff event-type, completed-event, and GDT filters, role-scoped data, event status badges, source links and record links. Selecting a date now toggles the agenda filter and adjacent dates switch months. Corrected the agenda to show the visible month rather than all dated records from every month. Administrator, Manager, Agent and Finance Employee share this staff view; portal accounts continue using the existing company-scoped view.

**Files** `ui/src/pages/CalendarPage.jsx`, `docs/user-guide.md`, `docs/system_design.md`, `Agent/DOCUMENTATION.md`, `Agent/CHANGELOG.md`, and `Agent/PROMPT_HISTORY.md`.

**Verification** UI ESLint and Vite production build passed. Chromium verified all five preview accounts (Administrator, Manager, Agent, Finance Employee and portal client); every route rendered the calendar without page errors. At 390 px, both staff and client portal calendars had no horizontal overflow. Built and recreated only the UI service; it is healthy on the existing port 80. `git diff --check` passed.

**Status** Complete in the local preview.

**Next** No follow-up required. The role-access rules and event scopes are unchanged.

## 2026-12-20 06:40 ICT — Finance bills completed services; Clients to collect with aging, VAT and payment types

- **Billing source.** Tasks no longer create invoices; the per-task drafts billed the full service fee for every task. An engagement's completion is now stamped (`engagements.completed_on`) when its status becomes Completed or its last milestone completes. `_unbilled_services` lists completions not on any invoice line; the bootstrap carries them as `unbilledServices`, only for `billingManage` roles and scoped to a Finance Employee's clients.
- **Bills with line items.** `create_invoice` takes `{clientId, lines, vat, dueDate}`. Service lines (`{engagementId, amount?}`) must be this client's completed, unbilled services; extra lines are `{description, amount}`. The new `invoice_lines` table has a unique index on (`engagement_id`, `completion_key`), so each completion is billed once. Optional 10% VAT stores `subtotal`, `vat_rate` and `vat_amount`. The legacy one-line payload still works.
- **Payment types.** `record_payment` takes `paymentType` Full (settles the balance) or Partial (must be under the balance), stored in `payments.payment_type`. Future payment dates and payments on a paid invoice are refused.
- **Billing page.** It opens on **Clients to collect**: only clients with an open balance or services to bill, with Ready to bill, an aging split (Current, 1–30, 31–60, 61–90, Over 90 days), Balance due, a totals row, and expandable open invoices and services. **All invoices** is the second tab. KPIs: Ready to bill, Outstanding, Overdue amount, Paid with % collected. New `BillingModals.jsx`: a bill builder with a live Subtotal / VAT / Total, and an invoice view with lines and a Full or Partial payment form. New `lib/money.js` (cents) and `lib/receivables.js` (aging).
- **Reminders.** The Billing badge counts clients with services to bill (plus old drafts); the bell lists "Ready to bill" per client, linking to `/billing?bill=ID`.
- **Schema (additive):** `engagements.completed_on`; `invoices.subtotal`, `vat_rate`, `vat_amount`; `payments.payment_type`; table `invoice_lines`. Services completed before this change were not backfilled, so nothing already invoiced is offered for billing again. The one existing per-task draft stays under Drafts to review.
- **Translations:** 59 new keys in km and zh-CN (1,349 each, in sync), including the new backend messages. The backend amount error is now a fixed, translatable sentence.
- **Verified:** 29 backend tests pass (the per-task draft test was replaced by `test_finance_bills_completed_services_once_with_vat_and_payment_types`). In a browser on an isolated stack: completed two services; Finance saw the badge, the bell entry and the aging table; issued a bill of $762.50 + $76.25 VAT = $838.75 with an extra line; recorded a $100 partial, then a full payment (status Paid); checked dark mode; no page errors. Deployed; the live database has the new table and all 5 new columns.

## 2026-12-20 05:50 ICT — 503 page shows reconnect status and a connection log

**Request** On the 503 unavailable page, also display logs and the reconnect status.

**Changes**
- `lib/workspaceApi.js`: `checkHealth` replaces `backendIsAvailable` and says why a check failed:
  - `offline`, `network`, `timeout`;
  - `proxy` (502), `gateway-timeout` (504);
  - `database` (503 unavailable), `not-crm`, `http`.
- `context/useBackendStatus.js`:
  - the next check is scheduled 5 s after each one ends (skipped while the tab is hidden), and checks also run on visibility change;
  - exposes `checking`, `nextCheckAt` and `checkCount`;
  - keeps a per-tab `connectionLog` (50 entries): failures always, successes only on recovery; `logConnection`.
- `CrmContext`:
  - a failed bootstrap is logged as a workspace entry;
  - while the workspace is unavailable, `refresh` reruns after each passing health check;
  - a "Connection restored." toast appears on recovery.
- `ServiceUnavailablePage.jsx`:
  - live status: "Checking the connection…", a countdown to the next attempt, or "Waiting for this device to come back online.";
  - failed attempts, time unavailable, last connected, and server state;
  - **Retry now**;
  - collapsible **Connection log** (time, source, cause, HTTP status, duration) and **Copy log for support**;
  - wider card (520 px).
  Server logs are not exposed: the page is public.
- `crm/database.py`: `healthy(wait=2.0)` probes in a single background thread. A missing database host made `/api/health` take 4–8 s (DNS lookup), longer than the browser's 3 s limit, so the page reported "timeout" instead of "database not ready". Health now answers in about 2 s with 503.
- Test: the health test covers a stalled probe (not ready within `wait`, one shared probe thread, then ready again).
- 31 translation keys (1,291, in sync). Docs: system_design (routing, polling table, context, health, tests), user guide, `Agent/DOCUMENTATION.md`.

**Verification**
- 29 backend tests pass. Lint is clean and the build passes.
- Browser on an isolated stack, against real failures:
  - **API not responding** (nginx 502): the log showed the cause; a countdown from 5 s; 4 failed attempts after about 11 s.
  - **Database stopped:** "database is not ready (HTTP 503)", with health answering in about 2 s; Retry now added an entry right away; restarting the database brought back the Overview with the toast.
  - **API frozen** (paused): "did not answer in time", then recovered.
  - **Device offline:** the offline status and cause showed, then it recovered.
  - **Copy log** copied the expected text, and the phone, dark mode and Khmer layouts render.
- The test stack and images were removed.
- Redeployed `core-system`, `telegram-bot` and `ui`. Health is 200 in 0.02 s, and the live bundle and API contain the change.

## 2026-12-20 05:20 ICT — Draggable task board, draft invoices on completion, inline upload progress

**Request** Make Tasks & Deadlines draggable; when a task is marked Completed, generate a bill; add upload progress. The user chose "Draft for Finance" (an unpaid draft Finance reviews before issuing) and "a bar on the upload spot".

**Changes**
- Task board drag and drop (`ui/src/pages/useTaskDrag.js`, `TasksPage.jsx`):
  - uses pointer events for mouse, pen and touch; mouse drags start after 5 px, touch drags after a 320 ms press, so swipes still scroll;
  - the page auto-scrolls at the screen edges while a card is held there;
  - a ghost card shows the target column ("Move to …"), and the drop column is highlighted;
  - Escape cancels, and the click that ends a drag does not open the task;
  - the card moves right away while the change saves;
  - Shift + ←/→ moves a focused card one column;
  - only `tasksAssign` roles or the task's assignee can move a card;
  - new context action `moveTask`.
- Draft invoices (backend):
  - `_draft_invoice_for_task` runs when a task first becomes Completed (in `update_task` and `create_task`); it skips tasks with no client;
  - the amount is the client's engagement fee for the service, else the service type's default fee, else 0;
  - drafts use a `DRF-…` ID with status `Draft`;
  - schema (additive): `invoices.task_id` with a unique partial index (one draft per task, even after a reopen or a discard), plus `deleted_at` and `deleted_by`;
  - `issue_invoice` gives the draft the next `INV-YYYY-###` number with status Unpaid; it checks that the amount is above 0 and the due date is not in the past;
  - `record_payment` refuses drafts;
  - drafts are never overdue, and the bootstrap omits discarded invoices and adds `taskId`, `taskTitle` and `invoiceDrafted` on tasks.
- Routes:
  - `POST /api/invoices/{id}/issue`;
  - `POST /api/invoices/{id}/delete` discards a draft (soft, through `deletion.discard_draft_invoice`); issued invoices still give 400;
  - the payments route returns 404 for unknown invoices.
- Draft invoices (UI):
  - `draftInvoices` is kept apart from `invoices`, so drafts stay out of every total;
  - new `pages/DraftInvoices.jsx`: a "Drafts to review" list on Billing and a Review dialog (amount, due date, Issue invoice, discard);
  - the sidebar Billing link shows a count badge, and the bell lists each draft, linking to `/billing?draft=ID`;
  - completion toasts say when a draft was sent to Finance.
- Upload progress:
  - `uploadProgress.target`; `InlineUploadProgress` and `ProgressBar` in `UploadProgress.jsx`;
  - bars in the portal checklist row (the button reads "Uploading N%"), the staff document dialog, and the chat composer;
  - the corner card hides while an inline bar is on screen.
- Dark-mode rules for the bar and drop ring; nav badge CSS; 30 translation keys (1,260, in sync).
- Docs: system_design (new "Task board and draft invoices" section, routes, repository table, data model, tests, upload progress), user guide, API README, `Agent/DOCUMENTATION.md`.

**Verification**
- 29 backend tests pass, including the new `test_completed_tasks_draft_one_invoice_for_finance_review`. Lint is clean and the build passes.
- Browser checks on an isolated stack:
  - **Board:** the agent dragged a client task to Completed, the toast confirmed the draft, a plain click still opens a task, Shift+← and Shift+→ work, completing again creates no second draft, and a drop on the same column does nothing.
  - **Phone:** a manager long-pressed a card, held it at the bottom edge to auto-scroll, and dropped it in In Progress; a quick swipe scrolls.
  - **Billing:** Finance saw badge 1 and the bell reminder, and the dialog was prefilled with $450. Issuing gave INV-2026-001 and cleared the badge. Admin discarded a draft. Dark mode looks right.
  - **Upload bars:** a 150 MB upload showed the portal row bar with no corner card, the chat composer bar, and the staff dialog bar.
- The test stack, images and files were removed.
- Redeployed `core-system`, `telegram-bot` and `ui`. Health is 200. The live database has the 3 new invoice columns and `invoices_task_idx`, and the live bundle contains the new UI.

## 2026-12-20 04:10 ICT — 1 GB file uploads stored in ~/helot-data

**Request** Increase the file upload limit to 1 GB, and use `~/helot-data` on the host as the file directory.

**Why it needed a redesign** Files used to travel as base64 inside JSON (10 MB), live in PostgreSQL BYTEA columns, and download as base64 JSON. PostgreSQL cannot store a 1 GB value, and base64 JSON that size would exhaust memory. Files are now streamed and stored on disk.

**Changes**
- New `crm/files.py`:
  - `SHALOM_FILE_DIR`, default `~/helot-data`; files are written as `YYYY/MM/<uuid>` via `.part`, fsync and rename;
  - checks: 1 GiB max, 2 GiB free-space reserve, 50 unattached uploads per account per day;
  - `receive` writes outside any transaction; `claim` attaches an upload once, by its uploader only;
  - `FileBody` for streamed responses.
- Schema (additive):
  - new table `file_uploads`;
  - `document_files.storage_key` and `byte_size`;
  - `chat_messages` and `staff_chat_messages` get `file_key` and `file_bytes`;
  - `deleted_document_files.storage_key`.
- Repository and chat:
  - `_attachment` accepts `uploadId`; small base64 `fileData` is still accepted and also written to disk;
  - downloads return `FileBody`, and legacy BYTEA files still download;
  - messages include `fileBytes`.
- API:
  - `routes.upload` handles `POST /api/uploads` (raw body plus `X-File-Name`): 401, 415, 413, or 400 for an interrupted body;
  - the session's `uploaderId` is injected into every authenticated payload;
  - attachment routes return files;
  - the own-task edit check allows `uploaderId`.
- `api/server.py`:
  - Flask upload route with a per-request 1 GiB limit;
  - streamed file responses (`send_file`, with Range) forced as downloads, with `nosniff`, a sandbox CSP and `private, no-store`;
  - the standard-library server does the same.
- Deploy:
  - gunicorn runs with `--threads 8 --timeout 300`, and the image creates `/app/data`;
  - Compose bind-mounts `${SHALOM_FILE_DIR_HOST:-$HOME/helot-data}` at `/app/data` with `create_host_path: false`;
  - nginx has `location = /api/uploads` (1025m, 300 s timeouts) and `proxy_max_temp_file_size 1100m` for downloads;
  - `.env` sets `SHALOM_FILE_DIR_HOST=/home/helot/helot-data`;
  - created `~/helot-data` (mode 700).
- UI:
  - `uploadFile` streams with `XMLHttpRequest` and reports progress; `filePayload` returns `{uploadId}`;
  - downloads are anchor links, so nothing is held in memory;
  - `imageBlob(path)` previews images up to 25 MB;
  - `UploadProgress` appears with the toasts, and the messenger status shows "Uploading N%" then "Finishing upload…"; a retry reuses the uploaded file;
  - "1 GB" text updated; 18 translation keys (1,230, in sync).
- Tests:
  - new `test_large_files_stream_to_disk_and_attach_once`;
  - the test helper converts streamed files back to base64 for the older assertions;
  - files go to a temporary directory during tests;
  - the deletion test reads the archived file from disk.
- Docs: system_design (overview, limits, security headers, routing, data model, files section, nginx, Dockerfile), API README, deployment guide, user guide, `Agent/DOCUMENTATION.md`.

**Verification**
- 28 backend tests pass. Lint is clean and the build passes.
- End to end on an isolated nginx and gunicorn stack, built from these images:
  - 1 GiB upload: 201, stored as exactly 1,073,741,824 bytes; about 35 s locally, most of it gunicorn's roughly 30 MB/s request reader;
  - 1 GiB + 1 byte: 413;
  - 1 GiB download: 1.4 s, byte-identical, forced-download headers; a Range request returns 206;
  - health stayed fast during a slow download.
- Browser on that stack:
  - a 150 MB chat file showed progress and downloaded byte-identical;
  - PNG preview works;
  - a portal checklist upload showed the progress toast;
  - My files and staff document downloads work; no page errors.
- The test stack, its images and the files under `~/.cache` were removed.
- Redeployed `core-system`, `telegram-bot` and `ui`. Health is 200. The live container has `SHALOM_FILE_DIR=/app/data`, which is writable, and runs gunicorn with threads. The `file_uploads` table exists. An upload without a session gets 401 through nginx.

## 2026-12-20 03:00 ICT — Soft deletion across the workspace and portal

**Request** Add deletion, but don't delete data: mark records for deletion in the database and hide them from the UI. The user chose all four areas: chat messages, staff records, client portal items, and users.

**Changes**
- Schema (additive):
  - `deleted_at` (nullable) and `deleted_by` on 11 tables: clients, engagements, documents, tasks, communications, client_contacts, campaigns, users, service_requests, chat_messages, staff_chat_messages;
  - `chat_messages.sender_user_id`;
  - new table `deleted_document_files`.
- New `crm/deletion.py`:
  - `delete_record` (with an activity entry);
  - `delete_user`: also sets the account `Inactive` and removes its sessions and invitations;
  - `delete_contact`, `delete_campaign`;
  - `delete_service_request`: cancels a pending request first;
  - `delete_customer_upload`: archives the bytes, then resets the checklist item.
- Reads hide deleted rows everywhere:
  - `get_bootstrap` also drops the records of a deleted client;
  - `list_clients`, the portal company lookup, My files;
  - campaigns, contacts and Telegram contact matching;
  - service requests;
  - chat threads, messages, previews, quotes, drafts, attachments; resending a deleted message is refused.
- Access: new permission `recordsDelete` (Administrator, Manager). User deletion needs `userAdmin` and is never allowed on your own account. Chat messages can be deleted only by their author (`canDelete`). Invoices cannot be deleted (400).
- Routes: `POST …/{id}/delete` on the generic modules, users, contacts and campaigns, client chat and internal chat messages, portal files, and portal service requests.
- UI:
  - new `DeleteAction`: inline confirmation inside edit dialogs, a confirmation dialog elsewhere; the copy says the data is kept;
  - Delete added to the edit dialogs for client, service, task and user, the document view dialog, the interaction dialog, contact rows, campaign detail, chat messages (bin next to Reply), portal My files and portal service requests;
  - the "Delete records" permission is listed in Users & Access;
  - the messenger poll now drops loaded messages that the newest page no longer contains, so other viewers stop seeing a deleted message;
  - a dark-mode hover rule;
  - 30 translation keys (1,212, in sync).
- Tests: new `test_deleted_records_stay_in_the_database_but_leave_every_view`. Two older chat tests now expect `canDelete: false` for the other viewer.
- Docs: `system_design.md` (roles, conventions, routing, tests), API README, user guide, `Agent/DOCUMENTATION.md`.

**Verification**
- 27 backend tests pass. Lint is clean and the build passes.
- Browser (isolated stack):
  - admin deleted a task, document, contact, campaign and client (client deletion returns to /clients), and saw Delete in the user dialog except on their own account;
  - a client deleted their own message at 390 px, and staff no longer saw it;
  - a client deleted a service request;
  - My files shows Delete for the client's own message file;
  - dark-mode confirmation checked;
  - an agent sees no Delete; no page errors.
- Redeployed `core-system`, `telegram-bot` and `ui`. Health is 200. The live database has the 12 `deleted_at` columns and `deleted_document_files`.

## 2026-12-20 01:50 ICT — Client portal: chat with colleagues from the same company

**Request** Let clients from the same company chat with each other in the portal.

**Changes**
- `crm/chat.py`: one-to-one chat (the `staff_chat_*` tables) now serves two groups that never mix: staff with staff, and portal users of one company with each other.
  - `_eligible_peer` decides who can be reached;
  - the thread select adds the peer's company;
  - `staff_inbox` lists colleagues for a portal user;
  - `open_staff_thread`, `read_staff_thread` and `send_staff_message` take the caller's company. "This colleague is no longer available." is shown when the colleague is deactivated or leaves the company.
- `routes.py` `_staff_chat_route`: staff keep `internalChat`. Portal users with a company membership are allowed with that company as their scope; anyone else gets 403.
- UI:
  - new `PortalChatPage.jsx` on `/portal/messages` with tabs **Shalom Solution team** and **Colleagues** (`?view=colleagues`), styled with `CommunicationsPage.css` (purple and teal);
  - `PortalMessagesPage` adds a `colleagues` mode: colleague picker ("Search by name"), empty-state text, one-to-one API;
  - on phones the picker hides while a conversation is open, which also helps staff;
  - 6 translation keys (1,182, in sync).
- Tests:
  - new `test_portal_colleagues_chat_only_within_their_company`;
  - two older tests expected 403 when a customer opened a staff conversation; they now expect 404, since customers have colleague chat but staff threads stay hidden.
- Docs: `system_design.md` (roles note, route section and rows, portal route, messenger modes, tests), API README, user guide, `Agent/DOCUMENTATION.md`.
- No schema change.

**Verification**
- 26 backend tests pass. UI lint is clean and the build passes.
- Browser (isolated stack): a second portal user was invited to the sample company.
  - The first user found the colleague with the picker (1 option), started a chat and sent a message.
  - The colleague, at 390 px, saw it and replied; the first user saw the reply.
  - Tabs, the phone picker behaviour and dark mode checked; no page errors.
- Redeployed `core-system`, `telegram-bot` and `ui`. Health is 200.

## 2026-12-20 01:15 ICT — Government tax deadlines in the client portal calendar

**Request** Add government due dates to the client portal calendar.

**Changes**
- `routes.py`: `GET /api/calendar/tax-deadlines` now runs before the `clientsView` gate and allows staff (`clientsView`) and portal customers (`portalAccess`). The GDT schedule is public; sign-in is still required (401 without a session).
- `PortalCalendarPage.jsx`:
  - loads the deadlines and adds them as orange "Government tax deadline" events: chips in day cells, dots on phones, legend entry;
  - agenda rows open the official GDT page in a new tab (external-link icon);
  - a **Tax deadlines** toggle (on by default) hides or shows them;
  - "GDT last checked" date; a notice when the calendar fails to load (with Retry) or has not been imported.
- `appearance.css`: dark-mode colours for the new orange chip, toggle and text.
- Translation key "Tax deadlines" (1,176 keys, in sync).
- The portal files test now also checks that portal customers can read the deadlines.
- Docs: `system_design.md`, API README, user guide.

**Verification**
- 25 backend tests pass. UI lint is clean and the build passes.
- Browser (isolated stack, two sample GDT rows):
  - the legend includes the government type; the "GDT last checked" date shows;
  - government rows link to the GDT page with `target=_blank`; the agenda goes from 7 to 9 items with them on;
  - the toggle hides them (`aria-pressed=false`, 0 chips);
  - 390 px has no overflow; dark mode is readable; no page errors.
- Redeployed `core-system`, `telegram-bot` and `ui`. Health is 200. The live database holds 181 GDT deadlines (2020 to January 2027).

## 2026-12-20 00:50 ICT — Client portal calendar redesign

**Request** The client portal calendar is too small; make it look clean.

**Changes** Rewrote `ui/src/pages/portal/PortalCalendarPage.jsx`:
- **Layout:** the month is one full-width panel, no longer squeezed beside the list. The day grid has proper weeks, including the greyed leading and trailing days from adjacent months, which select and switch month.
- **Day cells:** 132×128 px on desktop (was about 60 px). Each shows up to three colour-coded event chips, then "+N more"; phones show coloured dots.
- **Today and selection:** today is a filled circle, and the selected day is tinted.
- **Navigation and legend:** larger arrows and a Today button; a legend of the event types in the month.
- **Agenda:** grouped by date with a Today tag, each row with a colour bar, title, type and service, status badge, and a link.
- Colours come from classes `appearance.css` already maps for dark mode.
- Added 2 translation keys (1,175, in sync). Docs: `system_design.md` route row and the user guide's calendar section.

**Verification**
- UI lint is clean and the build passes.
- Browser (isolated stack, preview seed):
  - 35 cells at 132×128; the legend shows the month's 3 types; the agenda lists 7 events;
  - selecting a day filters to 1; next month and Today work;
  - at 390 px the cells are 47×64 with dots and no overflow; dark mode is readable; no page errors.
- Redeployed the `ui` container only (no backend change). `/portal/calendar` returns 200.

## 2026-12-20 00:20 ICT — 8-character passwords and the portal My files tab

**Request** Return the password minimum to 8 characters, and add a tab that stores every file clients uploaded.

**Password**
- The minimum is now 8 (was 12) in `repository.accept_invitation` and the password change, `scripts/create_admin.py`, the invitation and Settings forms (`minLength`), and their hints.
- Locale keys renamed to the 8-character wording (km/zh updated). Docs: `system_design.md`, `deployment.md`.

**My files**
- Schema (additive): nullable `documents.customer_uploaded_at`. `_store_attachment` writes the customer's upload time on portal uploads and `''` on staff uploads, so a staff replacement leaves the list. NULL (older files) falls back to matching the uploader against the company's portal members.
- Repository: `list_customer_files` (checklist files plus customer chat attachments, newest first, with sizes) and `get_customer_file` (download, only for listed files).
- Routes: `GET /api/portal/files` and `GET /api/portal/files/{document|message}/{id}` (portal only, own company).
- UI: new `PortalFilesPage` at `/portal/files` and a **My files** link in the portal menu. Filters: All, Checklist uploads, Sent in messages. Search, review status badge, Download. 19 translation keys added (1,173 total, in sync).
- Tests: `test_passwords_need_at_least_eight_characters`, `test_portal_files_list_only_the_companys_own_uploads`. The second caught a bug in the first draft: a staff replacement kept the customer's name, so the file stayed listed. Fixed with the NULL / `''` distinction.
- Docs: `system_design.md` (routes, diagram, layout, data model, tests), API README, user guide, `Agent/DOCUMENTATION.md`.

**Verification**
- 25 backend tests pass (23 flow + 2 tax). UI lint is clean and the build passes.
- Browser (isolated stack):
  - the seed upload is listed; after a checklist upload and a message attachment, both appear;
  - filters and search work; the download matches the uploaded bytes;
  - 390 px has no overflow after a layout fix; staff are redirected away from `/portal/files`; no page errors.
- Redeployed. Health is 200 and the live column exists (nullable).

## 2026-12-19 23:30 ICT — Client portal: request more services

**Request** Let clients request more services from the portal.

**Changes**
- Schema (additive): `service_requests` table with status checks, 2,000-character limits on the note and reply, a client index, and a partial unique index (one Pending request per company and service).
- New `crm/service_requests.py`:
  - `submit`: locks the company row; rejects an invalid service, a duplicate waiting request, or more than 10 waiting;
  - `cancel`, `decline`;
  - `approve`, called by `repository.create_engagement` when the payload has `requestId`, so the engagement and the approval commit together.
- Routes:
  - `POST /api/portal/service-requests` and `…/{id}/cancel` (portal only, own company);
  - `POST /api/service-requests/{id}/decline` (`contractsManage`, client in scope).
- Snapshots:
  - staff `serviceRequests`, only for `contractsManage`, scoped to visible clients;
  - portal `serviceRequests` for its own company, without staff names;
  - the portal now gets the service catalog without fees.
- Portal UI (`PortalServiceRequests.jsx`):
  - **Request a service** window showing the documents usually needed and an optional note;
  - **Your service requests** list with status (Waiting for reply / Approved / Declined / Cancelled), the team's reply, and Cancel request.
- Staff UI:
  - amber **Service requests** panel on `/services` with Decline (reply window) and Assign service (engagement form with the client fixed, the service preselected, and an optional reply);
  - waiting requests appear in the reminders bell.
- Also: `timestampKey` date helper; Approved/Declined/Cancelled badge styles; dark-mode colours for the new panel; 37 translation keys (UI and backend errors), now 1,156 keys in sync; test `test_portal_customers_request_services_and_staff_answer`.
- Docs: `system_design.md` (routes, diagram, module, table, portal route, flow section, tests), API README, user guide, `Agent/DOCUMENTATION.md`.

**Verification**
- 23 backend tests pass (21 flow + 2 tax). UI lint is clean and the build passes.
- Browser (isolated stack):
  - the client at 390 px requests a service (8 options, documents shown); the requested service is disabled in the next request; cancel works; no overflow;
  - the admin sees the bell alert and the panel; assigning with a reply removes the panel, and the client sees Approved with the reply and the new service;
  - decline with a reply shows Declined and the reply;
  - the agent sees no panel; dark mode is readable; no page errors.
- Redeployed. Health is 200 and the live `service_requests` table exists (empty).

## 2026-12-19 22:45 ICT — Engagement "Owner" renamed to "Agent"

**Request** Change "owner" to "agent" on service engagements.

**Changes**
- UI labels:
  - the Services table column and the client page's services column now read **Agent**;
  - the engagement form uses **Agents**, **Add agent**, "Remove agent {0}";
  - the cell button reads "Change agents for {0} · {1}".
- The three backend validation messages now say "agent". The client's "Account Owner" and "Owner:" (the client's assigned manager) are a different field and were left unchanged.
- Locales:
  - reused the existing "Agent"/"Agents" keys (km ភ្នាក់ងារ, zh 业务专员);
  - replaced the owner keys with agent keys, with zh using 业务专员 for consistency;
  - removed "Owner", which nothing uses any more;
  - 1,120 keys, in sync.
- The API field and column stay `owners` (internal). Docs updated: user guide, `system_design.md`, `Agent/DOCUMENTATION.md`.

**Verification** Lint is clean, the build passes and `repository.py` compiles. Redeployed. Health is 200, the served bundle contains the agent labels and none of the owner labels, and the API has the new messages. Tests don't compare message text, so the backend logic is unchanged since the 22-test run.

## 2026-12-19 22:30 ICT — Services: catalog window and multiple owners

**Request** On the Services tab, hide the service catalog behind service management, and allow changing owners and adding more owners on client service engagements.

**Changes**
- `ServicesPage.jsx`:
  - removed the Service catalog side panel, so the engagements table is full width;
  - a **Service type** filter next to the search box replaces the panel's filter;
  - a **Service catalog** button (`contractsManage` only) opens a window listing the types, with edit buttons and **Add service type**; the separate header button is gone;
  - the Owner column lists every owner. For `contractsManage`, the cell is a button that opens the engagement form;
  - search matches any owner.
- `CrmModals.jsx`: the engagement form uses a new `OwnerPicker` instead of one Responsible Employee select. Owners show as chips with remove buttons (the last one can't be removed), plus an **Add owner** select of active staff, up to 10.
- Backend:
  - additive column `engagements.owners`, a JSON list (`ALTER TABLE … ADD COLUMN IF NOT EXISTS`). `owner` keeps the names joined with ", ", so the client page, search and older readers keep working;
  - `_owner_names` checks the list: 1 to 10 names, trimmed and de-duplicated, each an active staff member or already an owner;
  - `_engagement_owners` falls back to `[owner]` for older rows;
  - `create_engagement` now names its columns. A single `owner` is still accepted.
- Locales: added 9 keys (UI text and the three backend errors), removed "Responsible Employee" and "Show all" (no longer used). Both files have 1,122 keys and match.
- Test: `test_service_engagements_keep_several_owners`.
- Docs: `system_design.md` (data model, invariant note, route row, tests), API README, user guide, `Agent/DOCUMENTATION.md`.

**Verification**
- 22 backend tests pass (20 flow + 2 tax). UI lint is clean and the build passes.
- Browser (isolated stack):
  - the catalog panel is gone; the filter narrows to 2 rows;
  - the catalog window lists 8 types and opens Add service type;
  - the owner picker keeps one owner and adds two; after saving, the table shows the names; search by owner works;
  - the agent sees the filter but no catalog or owner buttons;
  - 390 px has no overflow; no page errors.
- Redeployed `core-system`, `telegram-bot` and `ui`. Health is 200. The live database now has the `owners` column, and existing rows keep their owner.

## 2026-12-19 21:50 ICT — Docker UI moved from port 8081 to 80

**Request** Serve the Docker UI on port 80 instead of 8081.

**Changes** Port 80 was free and Docker runs as root. Changed only `SHALOM_UI_PORT` in the ignored `.env` from 8081 to 80; the file stays mode 600 and no other value was read or changed. Recreated `helot-ui-1` with `docker compose --profile docker-ui up -d --no-deps --wait ui`. No code or Compose change was needed, because the port comes from `SHALOM_UI_PORT`. The docs keep 8081 only as an example port in commands.

**Verification** `helot-ui-1` is healthy on `127.0.0.1:80`. `http://127.0.0.1/` and `/api/health` return 200, and port 8081 is free.

## 2026-12-19 21:40 ICT — File cleanup and documentation update

**Request** Clean up files and update documentation.

**Cleanup**
- Removed the empty `deploy/` and `ui/scripts/` folders and regenerable build output (`ui/dist/`, `__pycache__/`). `.ovis/` (the user's pasted attachments) was left alone.
- Removed dead code:
  - the unrouted portal Reports page (`PortalReportsPage`) and its now-unused `csvValue` helper and imports;
  - `repository.get_client` (no callers, already dead in HEAD);
  - the unused `telegramInitData` export.
  - `postEvent` is now module-private.
- Routed `/portal/archive`. The **Completed services** link on the portal Services page pointed at the unrouted Archive page and bounced back to the overview.
- Removed 41 translation keys that nothing references, mostly old screen text and the Reports page (km and zh-CN, 1,115 keys, in sync).
- **Bug fix:** `compose.run.yml` gave the `SHALOM_STALWART_SMTP_*` variables to the `ui` (nginx) service instead of `core-system`, so the API could never see the SMTP password and Send email could not work. They now go to `core-system` only.

**Documentation**
- `system_design.md`:
  - where-to-change rows and module table (Telegram, Mini App, Stalwart, secret files, tax calendar);
  - routing diagram and tables (Mini App sign-in, admin settings, campaign send, Telegram subscribers);
  - session cookie and Mini App sign-in;
  - frame-ancestors header;
  - `/tg` and `/portal/archive` routes, portal links (six), and the Telegram tab bar;
  - lib helpers (images, `telegramWebApp.js`) and inline images;
  - locale count, variable reference and test coverage (19 + 2 tests).
- README (campaigns, Mini App, `telegram-bot` worker), docs hub, `core-system/README.md` (Telegram and Stalwart variables), `ui/README.md` (`/tg`), user guide (portal archive), and the deployment guide (Stalwart variables go to `core-system`; delivering to outside inboxes needs DNS, port 25 or a relay).
- `Agent/DOCUMENTATION.md`: portal archive, Sending settings, variables.

**Verification**
- 21 backend tests pass. UI lint is clean, the build passes, and `docker compose config` validates.
- Browser: portal **Completed services** opens `/portal/archive` with its three panels and no page errors.
- Redeployed `core-system`, `telegram-bot` and `ui`. API health is 200. `core-system` has the Stalwart variables and `ui` has none.

## 2026-12-19 21:00 ICT — Removed Cloudflare email; Stalwart sends Email campaigns

**Request** Cloudflare only sends to verified recipients, so remove it and default to Stalwart.

**Changes**
- Backend:
  - Deleted `crm/email_settings.py` (Cloudflare REST) and `crm/mail_delivery.py` (default-mailer choice).
  - `EMAIL` and `SendRefused` moved into `crm/stalwart_settings.py`.
  - `campaigns.send_email_campaign` always uses Stalwart SMTP. The history reads "… via Stalwart" and the response no longer has `provider`.
  - Removed the routes `/api/admin/email/default` and `/api/admin/email/cloudflare*`. Only `/api/admin/email/stalwart*` remains.
- Schema and Compose:
  - Removed the `cloudflare_email_settings` and `email_delivery_settings` definitions from `postgresql.sql`. Nothing is dropped, so the two tables still exist, unused, in the live database.
  - Removed the `SHALOM_CLOUDFLARE_*` variables from `compose.run.yml`.
- UI:
  - Settings keeps only **Mailbox server (Stalwart)** for email. The Cloudflare section and the Default mailing service picker are gone.
  - `EmailConnectionSettings.jsx` is Stalwart-only.
  - The Campaigns hint and toast no longer mention a provider.
  - Removed 33 unused locale keys and added 3 (km and zh-CN, 1,156 keys, in sync).
- Tests: removed the two Cloudflare tests. The Stalwart campaign test now also covers draft refusal, agent 403, no re-send to delivered recipients, SMS refusal, and 404 for the removed routes.
- Docs: deployment (removed the Default mailing service and Cloudflare sections), user guide, API README, system_design and DOCUMENTATION.

**Verification**
- 21 backend tests pass. UI lint is clean and the build passes.
- Browser check: Settings lists Telegram bot, Telegram Mini App and Mailbox server (Stalwart), with no Cloudflare text and no page errors.
- Deployed `core-system`, `telegram-bot` and `ui`; health 200.
- Live flags: no saved Cloudflare token file and no Cloudflare environment variables. Stalwart is not configured for sending yet (no SMTP password in the environment, no saved mailbox settings).

## 2026-12-19 20:30 ICT — Telegram Mini App

**Request** Build a Telegram Mini App with the existing bot token. The user chose one app for both clients and staff, and to build it locally without exposing the CRM yet.

**Changes**
- Backend: added `crm/telegram_app.py` and the additive tables `telegram_app_links` and `telegram_app_settings`.
  - `initData` is verified with the bot token (HMAC-SHA256 with the `WebAppData` key), within 24 hours and with no repeated fields.
  - `POST /api/telegram/app/session` opens a session for a linked account. Otherwise it returns `{linked: false, firstName}`.
  - `POST /api/telegram/app/link` checks the CRM password and links the accounts, one to one.
  - `POST /api/telegram/app/unlink` unlinks and signs out.
  - Admin `GET/PUT /api/admin/telegram/app` and `POST …/disconnect` save the public `https://` domain and call `setChatMenuButton`, which opens `<url>/tg` or restores the default menu.
  - Mini App cookies are `SameSite=None; Secure; Partitioned` when cookies are secure, so Telegram Web's frame keeps the session, and `SameSite=Lax` otherwise. Normal sign-in cookies are unchanged.
- Frontend:
  - `/tg` entry page with the link form.
  - `lib/telegramWebApp.js` talks to Telegram through its web events without loading Telegram's script: ready, expand, header and background colours that follow light and dark mode, Back button, and no swipe-to-close.
  - `TelegramTabBar` in both layouts: the portal gets Overview, Services, Documents and Messages; staff get Overview, Tasks, Messages and Clients, filtered by role. The chat fits exactly above the tabs.
  - In the app, signing out unlinks Telegram, and a signed-out workspace redirects to `/tg`.
  - **Settings → Telegram Mini App** panel with status and linked-account count.
- nginx now sends `frame-ancestors 'self' https://web.telegram.org`.
- Added km and zh-CN translations, including the new backend errors (1,186 keys, in sync).
- Updated the deployment guide (new "Telegram Mini App" section with publishing steps), the user guide, the API README, system_design and DOCUMENTATION.

**Verification**
- 23 backend tests pass, 2 of them new. They cover tampered data, a wrong token, expired data, repeated fields, link, relink, link replacement, unlink, cookie attributes, settings URL validation, and menu button set and restore with stubbed Telegram.
- UI lint is clean and the build passes.
- Browser check on an isolated seeded stack, with a stand-in token and Telegram calls recorded instead of sent:
  - outside Telegram the page explains itself;
  - a client linked once and later reopened straight to the portal;
  - a wrong password was refused;
  - the Back button appeared on the service detail page and returned to the list;
  - staff tabs appeared, and signing out unlinked;
  - the settings panel rejected localhost, then saved and recorded one `setChatMenuButton`;
  - there were no page errors and no horizontal overflow at 390 px.
- The test stack was removed.
- Deployed `core-system`, `telegram-bot` and `ui`: `/tg` returns 200 with the CSP header, and the new tables exist and are empty.
- Nothing was published, because no public URL is set.

## 2026-12-19 19:10 ICT — Images display in conversations

**Request** Show images that are sent in the Communications tab.

**Changes**
- Added [ChatImage.jsx](../ui/src/components/chat/ChatImage.jsx). Image attachments (.png, .jpg/.jpeg, .gif, .webp, .bmp, .avif) now display inside the message bubble in Client messages, Internal messages and the portal, because they share `PortalMessagesPage.jsx`. Each loads lazily from the existing attachment route. Selecting it opens a full-size dialog with Download. The download link stays under every attachment.
- `crmFiles.js` adds `looksLikeImage` and `imageBlob`. The blob type comes from the file's magic bytes, not its name, so a renamed non-image never renders, and SVG is excluded because it can carry scripts. `downloadFile` shares the base64 decoder.
- The transcript stays at the newest message when an image finishes loading. The composer previews a picked image and falls back to the paperclip if the browser cannot draw it.
- Added translations for "Loading image…", "Open image {0}" and "The image could not be shown." (km and zh-CN in sync). Updated the user guide and DOCUMENTATION. No backend change.

**Verification** UI lint clean and build passes. Browser check on an isolated seeded stack:
- a PNG rendered at its natural size with a blob URL, and the dialog opened and downloaded receipt.png;
- a fake .png and a PDF showed only download links;
- internal messages rendered for both sender and recipient;
- the portal (desktop and 390 px mobile, no overflow) showed the image staff sent;
- no page errors.

The test stack was removed. The Docker UI on 127.0.0.1:8081 was rebuilt with the change.

## 2026-12-19 18:15 ICT — Docker UI back on port 8081

**Request** Rebuild the Docker UI and serve it on port 8081 again.

**Changes**
- `helot-ui-1` had exited at about 15:12 ICT, and a Vite dev server (`npm run dev --host 0.0.0.0 --port 8081`) was holding port 8081.
- Rebuilt `shalom-crm-ui:local` with `docker compose --profile docker-ui build ui`, stopped only that Vite process (verified on 8081), then started the container with `docker compose --profile docker-ui up -d --wait --no-deps ui`.
- `helot-ui-1` is healthy on `127.0.0.1:8081` (`SHALOM_UI_PORT=8081` in `.env`). `/` and `/api/health` return 200, and the bundle includes the latest Settings changes. No code changed.

## 2026-12-19 17:40 ICT — Cloudflare API token entry in Settings

**Request** The user could not use Check connection under Email sending (Cloudflare).

**Diagnosis** The account ID and sender were saved, but no API token existed. `SHALOM_CLOUDFLARE_EMAIL_TOKEN` was absent from `.env` and the container, so the button stayed disabled, and the only explanation was a small note about a server variable.

**Changes**
- Added `crm/secret_files.py` (atomic owner-only secret files) and moved Telegram token storage onto it.
- The Cloudflare token can now be pasted in Settings. `save_settings` accepts an optional `token`, verifies it against `GET …/email/sending/limits` for the account, and stores it only if Cloudflare accepts it. It goes to `SHALOM_CLOUDFLARE_TOKEN_FILE` (`/app/secrets/cloudflare-email-token` in Compose). A saved token takes precedence over the environment variable. **Clear settings** removes it. Responses add `tokenSaved` and never include the token.
- UI: a masked **Cloudflare API token** field with a replace placeholder after saving, "API token saved and verified.", and clearer guidance when no token exists. Added translations and retired the old server-variable messages.
- Updated the deployment guide, user guide, API README and Agent documentation.

**Verification**
- 21 PostgreSQL tests passed. The Cloudflare test now covers token format rejection, a refused token not being stored, verification with the pasted token, trimming, 0600 file mode, the token never appearing in GET, and Clear removing the file.
- Lint and build passed, and the locale keys match.
- In Chromium with a stand-in Cloudflare: Check connection was disabled with guidance, then paste and save succeeded, the field cleared, Check connection worked, and the selector showed Ready. GET did not leak the token, and the file mode was 600.
- Redeployed `core-system` and `telegram-bot`. They are healthy, and the secrets directory is writable.

**Status** Completed. The user still needs to paste their real token.

## 2026-12-19 17:20 ICT — Default mailing service selector and Stalwart SMTP sending

**Request** Add a default mailing selector.

**Changes**
- Added the additive `email_delivery_settings` table (no row means Cloudflare) and `crm/mail_delivery.py`, which provides default provider, readiness and `default_sender()`. Added `GET/PUT /api/admin/email/default`, for administrators only.
- Stalwart can now send. `sending_config`, `ready` and `sender()` reuse one verified TLS or STARTTLS session per campaign. The envelope is pinned to one recipient, and each message gets Date and Message-ID headers. Refused recipients and dropped connections stay Pending, and a dropped connection reconnects. A bad login, an untrusted certificate, an unreachable server or a refused sender stops the send. Connection validation is shared with the login check.
- Cloudflare gained a matching `ready` and `sender()`. `send_email_campaign` sends through the default provider, flattens line breaks in the subject, accepts only single addresses (strict pattern), records "… via Cloudflare/Stalwart" and returns `provider`.
- Settings: a new **Default mailing service** section with radio cards and a Ready or Not set up badge for each service. The choice switches immediately, rolls back on error, and refreshes after either service's settings are saved. The Cloudflare and Stalwart descriptions now say they send when chosen. The campaign editor hint and the results toast name the service.
- Added Khmer and Simplified Chinese strings for the new UI, and for the backend send errors from this and the previous change, which were missing translations. Updated the deployment guide, user guide, API README, system design and Agent documentation.

**Verification**
- 21 PostgreSQL tests passed against a throwaway database. The new test covers role checks, an invalid provider, readiness, the missing-settings message, the SMTP host, port, timeout and verified context, a single envelope recipient, headers, a flattened subject, refused and dropped recipients with one reconnect, the "via Stalwart" history entry, a bad login stopping the send, and resetting to Cloudflare.
- Lint and build passed, and the locale keys match.
- In Chromium with an isolated API and stand-in Cloudflare and SMTP, the selector, readiness refresh, the saved message, and Send email gave "1 sent, 0 failed via Stalwart" with the correct SMTP envelope.
- Rebuilt the local API and bot. They are healthy and the new table exists. No real email was sent.

**Status** Completed. The local default remains Cloudflare.

## 2026-12-19 16:55 ICT — Clearer sending settings and Send email via Cloudflare REST API

**Request** Rename the confusing settings and add a send email button.

**Changes**
- Renamed the Settings sections and added a one-line purpose to each:
  - Telegram → **Telegram bot**
  - Cloudflare Email → **Email sending (Cloudflare)**
  - Stalwart Mail → **Mailbox server (Stalwart)**, which states that campaigns are not sent through it.
- Renamed the Campaigns Configuration button to **Sending settings** and updated the save and clear messages.
- Added `email_settings.sending_config`, `send_email` and `SendRefused`. `send_email` makes a REST `POST https://api.cloudflare.com/client/v4/accounts/{id}/email/sending/send` with a bearer token, sends a plain-text body, and uses the saved sender. Permanent bounces and suppressed recipients count as failed. It retries 429 with Retry-After, and 401, 403 and 404 stop the send.
- Added `campaigns.send_email_campaign`. It sends one message per pending recipient with the campaign name as the subject, holds the per-campaign lock, commits each Sent recipient separately, and records an "Email send finished" summary. `campaigns.send_campaign` routes `POST /campaigns/{id}/send` by channel; SMS and Phone return 400.
- Campaign page: a **Send email** button for running Email campaigns, a pending-count hint, a confirm prompt and a results toast. The editor explains that the campaign name is the subject.
- Added Khmer and Simplified Chinese strings and retired the replaced keys. Updated the deployment guide (the token needs Email Sending Write), user guide, API README, system design and Agent documentation.

**Verification**
- 20 PostgreSQL tests passed against a throwaway database. The new test covers the request method, URL, authorization header and exact JSON body; a delivered, bounced and failed mix; one email per recipient; resend skipping Sent recipients; a 403 stopping the send; the role check; draft and SMS refusal; and the missing-settings message.
- UI lint and build passed, and the locale keys match.
- In Chromium with an isolated API and a stand-in Cloudflare: the renamed Settings, save and check, the email hint, Select shown, Start tracking, and Send email gave "1 sent, 1 failed", with the bounce left Pending and the correct REST payloads.
- Rebuilt the local `core-system` and `telegram-bot`. Both are healthy, and the bot is listening. No real email was sent.

**Status** Ready. The local preview still needs `SHALOM_CLOUDFLARE_EMAIL_TOKEN` (Email Sending Write) and the account ID and sender address before it can send.

## 2026-12-19 16:35 ICT — Cloudflare Email REST API check

**Request** Check that Cloudflare mailing uses the REST API.

**Findings**
- `crm/email_settings.py` makes one Cloudflare call: `GET https://api.cloudflare.com/client/v4/accounts/{account_id}/email/sending/limits` with a bearer token. Cloudflare's API reference confirms that this is the documented REST endpoint (Email Sending Read or Write), and that it returns `recipient_mode`. No SMTP or Workers binding is used for Cloudflare; `smtplib` is only in the Stalwart check.
- The CRM never sends email through Cloudflare. Email campaigns only track outcomes recorded by staff. Sending would use `POST /accounts/{account_id}/email/sending/send`, which needs Email Sending Write.
- In the local preview, `SHALOM_CLOUDFLARE_EMAIL_TOKEN` is empty in the API container and no Cloudflare settings row is saved.

**Changes** None.

**Status** Reported to the user. Sending email through the REST API is offered as a follow-up.

## 2026-12-19 16:20 ICT — Colored statuses and recipient channel filter

**Request** Add color to statuses and a channel filter for recipients.

**Changes**
- Added shared badge colors in `Primitives.jsx`: Sent and Subscribed are green, Skipped and Archived grey, Draft purple, Unsubscribed red. `StatusSelect` accepts `aria-label` and `className`.
- Campaign recipient outcomes use the colored dropdown while running and colored badges otherwise. "Started the bot" is a green pill and "Has not pressed Start yet" an amber pill. Contacts show "Started the Telegram bot" as a green pill. The Telegram subscribers panel uses the new Subscribed and Unsubscribed colors.
- The New and Edit campaign recipient picker has a channel filter: All channels, Has email, Has phone, Has Telegram username, Started the Telegram bot, Not started the Telegram bot. It also has a Select or Clear shown button.
- The Telegram hint about pending recipients is hidden when nobody is pending.
- Added Khmer and Simplified Chinese strings and removed the unused "Use a Cambodian local number…" key.

**Verification** UI lint and build passed, and the locale files have matching keys. On the local preview in Chromium, each filter narrowed the list and Select shown selected only the visible contacts. The outcome colors rendered. Nothing was saved.

**Status** Completed.

## 2026-12-19 16:05 ICT — Telegram subscribers only on Telegram campaigns

**Request** Remove the Telegram subscribers button from the Campaigns list and keep the one on Telegram campaigns.

**Changes** Removed the button from the Campaigns list header in `ui/src/pages/CampaignsPage.jsx`. Telegram campaign pages still open the Telegram subscribers panel.

**Verification** UI lint and build passed. In Chromium on the local preview, the list has no button, a Telegram campaign shows it, and campaigns on other channels do not.

**Status** Completed.

## 2026-12-19 15:55 ICT — Telegram /start subscriptions and Send to Telegram

**Request** Add a send button in Campaigns that pushes Telegram messages, and fix whatever stopped messages from being pushed. People should only need to press /start in Telegram.

**Diagnosis** The token was saved and the API was current. Nothing read the bot's incoming messages, so a /start never produced a chat ID. Auto send then skipped every recipient as "needs chat ID", unless someone typed the ID in by hand.

**Changes**
- Added `crm/telegram_bot.py` and the `telegram-bot` Compose service (`python -m scripts.telegram_bot`). The service long-polls `getUpdates` under a PostgreSQL advisory lock and needs no webhook or public URL.
- /start saves the chat in `telegram_subscribers` and replies. It links the chat to a contact through a one-time invite link (`telegram_invites`), the saved username, or a phone number shared through the bot's button. Primary contacts are included.
- Automatic matching never takes a contact from another active chat. /stop and blocking the bot stop delivery. `telegram_bot_state` keeps the update offset and bot identity.
- Send to Telegram first applies waiting /start messages and holds a per-campaign lock. It commits each delivery separately, splits messages longer than 4,096 characters, retries rate limits, marks blocked chats Stopped, and stops on an invalid token.
- Any contact can be a Telegram recipient, because staff can send an invite link to people who have not pressed Start yet.
- Campaigns has a **Send to Telegram** button, a **Telegram subscribers** panel (status, bot link, Check for new /start, link people to contacts), recipient status, and **Copy invite link**. Contacts show who started the bot, and Settings shows whether the bot is listening.
- Added APIs: `GET /telegram/subscribers`, `POST /telegram/sync`, `PUT /telegram/subscribers/{chatId}`, `POST /telegram/invites`.
- Saving or removing the token updates the bot identity.
- Added translations and removed the replaced strings. Updated the deployment guide, user guide, API README, system design, and Agent documentation.

**Verification**
- All 19 PostgreSQL tests passed against a throwaway database. The new end-to-end test covers username, invite, and phone matching; ignored group messages and messages that are not commands; /stop; replay protection; one-time invites and no takeover; manual linking, including primary contacts; scoped access; and send results with blocked and failed chats and a resumed send. Existing Telegram tests were updated for the intended changes.
- A worker check confirmed that a second poller waits, /start is answered within the poll cycle, and conflicts are recorded and clear.
- UI lint and build passed.
- In Chromium with a stand-in Telegram API, the full flow worked: subscribers panel, manual link, copy invite, the invitee pressing Start, Send to Telegram (3 sent, 1 not connected), the English date, and the Khmer layout.
- Rebuilt the local API and started `telegram-bot`. It is listening on the configured bot. One earlier /start was applied and is waiting to be linked to a contact. No campaign messages were sent.

**Status** Working in the local preview. Bot replies to /start are in English.

## 2026-12-19 15:10 ICT — Automatic Telegram campaign delivery

**Request** Add an Auto send button to Telegram campaigns.

**Changes** Added a Telegram chat ID field to contact records and schema migration. Campaigns snapshot the chat ID for each recipient. The campaign send endpoint uses Bot API `sendMessage` for pending recipients that have opted in by starting the bot; phone/username recipients remain manual. Success updates recipient status and campaign history; failures and missing chat IDs remain pending. Added a confirmation dialog, delivery readiness labels, translations, and user/deployment documentation.

**Files** `core-system/crm/telegram.py`, `core-system/crm/campaigns.py`, `core-system/api/campaign_routes.py`, `core-system/tests/test_workspace_flows.py`, `database/schema/postgresql.sql`, `ui/src/pages/ContactsPage.jsx`, `ui/src/pages/CampaignsPage.jsx`, `ui/src/locales/km.json`, `ui/src/locales/zh-CN.json`, `docs/user-guide.md`, `docs/deployment.md`, and this Agent log/documentation/history.

**Verification** All 18 PostgreSQL integration tests passed, including a mocked Telegram delivery through the API. UI ESLint and production build passed, locale JSON parsed, `git diff --check` passed, and Chromium signed in and loaded Campaigns with no page errors. Applied the additive schema migration to the preview PostgreSQL database, rebuilt/restarted only the API, and left the UI on npm/Vite at port 8081. No Telegram messages were sent.

**Status** Implemented in the preview; direct delivery requires the configured bot token and a recipient chat ID. Do not send to preview contacts without explicitly clicking the send confirmation.

**Next** Recipient onboarding may benefit from a future admin-only workflow to discover chat IDs from incoming bot updates. Telegram bot privacy and opt-in rules still apply.

## 2026-12-19 14:56 ICT — Phone recipients for Telegram campaigns

**Request** Allow phone numbers as Telegram campaign recipients.

**Changes** Telegram campaigns now select recipients by phone number on a client’s primary or additional contact and fall back to a saved username. The backend normalizes international and Cambodian local numbers, including Khmer digits, and rejects duplicate destinations. The picker displays and searches the destination, and clicking a phone number opens Telegram’s official phone link. Existing username-based campaign snapshots still open.

**Verification** All 17 PostgreSQL tests passed, including phone-only contacts, primary contacts, duplicate-number normalization, invalid extensions and scope checks. UI lint and Docker builds passed. Chromium verified eligibility, phone search, and both link formats without opening chats or sending messages.

**Status** Updated in the local preview. Number lookup still depends on the recipient’s Telegram settings.

## 2026-12-19 14:47 ICT — Paste a Telegram bot token in Settings

**Request** Enable token entry directly in the administrator Telegram settings.

**Changes** Added a masked input and Save and verify. The administrator-only API validates the token with Telegram first, then stores it atomically in the private CRM secret volume. The API never returns the token. Admins can check, replace, or remove the saved credential. The environment token remains an operator fallback. Updated the Docker volume wiring and the setup guides.

**Verification** Rebuilt and updated the local API and UI. All 16 backend tests passed, including provider rejection preserving the previous token, file permissions, and admin-only changes. Chromium verified the password field, save and verify, clearing the display, and removal using simulated provider responses. The live API can write its owner-only secret directory.

**Status** Updated in the local preview. The user's own Telegram token is entered through the CRM.

## 2026-12-19 14:38 ICT — Telegram and Campaigns configuration

**Request** Add Telegram, administrator settings for the existing bot token, and an administrator-only Configuration button in Campaigns.

**Changes** Added the Campaigns Configuration shortcut to the workspace connection settings. Telegram verifies the backend token through the Bot API `getMe` method and returns the bot ID and available username. Added Telegram usernames to client contacts and Telegram to the campaign editor and channel filter. Telegram campaigns link recipients to their Telegram chats and use the existing manual outcome tracking. The bot token comes from `SHALOM_TELEGRAM_BOT_TOKEN`.

**Verification** Rebuilt the local backend and UI. Verified UI lint, Compose configuration, all 16 backend tests, and Chromium checks for Telegram settings, channel selection, recipient links and manager access. Provider responses were simulated for the bot check. The app did not send messages.

**Status** Updated in the preview. The actual bot can be verified once its token is set in the API environment.

## 2026-12-19 14:27 ICT — Stalwart mail server and administrator settings

**Request** Add Stalwart Mail Server in Docker and provide CRM settings for administrators.

**Changes** Added the optional Compose `mail` profile with the official Stalwart image, persistent configuration and mail volumes, and localhost setup and HTTPS ports. Added the administrator-only Stalwart settings API and SMTP form. The form saves the mailbox username and sender email, while the backend environment controls the SMTP host, port, TLS mode, password, and optional private CA. The check verifies TLS before SMTP authentication and sends no message. Reused the email connection form for Cloudflare and Stalwart. Documented setup and credentials in deployment and user guides.

**Verification** Stalwart v1.3 is healthy and its localhost setup page responds with HTTP 200. The UI and API rebuilds, UI lint, Compose configuration, and all 15 backend tests passed. Chromium verified access restrictions, mobile layout, and simulated form save and SMTP verification. The backend test checked STARTTLS before authentication, confirmed the host cannot be set by the request payload, and confirmed no message commands run.

**Status** Local preview is updated. Stalwart awaits initial domain, certificate, and mailbox setup in its wizard before a live SMTP login can be verified.

## 2026-12-19 14:22 ICT — Campaign filters and Cloudflare Email settings

**Request** Update the Campaigns tab filter and add a Cloudflare email connection setting for administrators.

**Changes** Added channel and planned date to the Campaigns list filters, kept filters in the URL, and provided a match count and clear action. Added an administrator-only Cloudflare Email form and API. PostgreSQL stores the workspace account ID and sender address. The backend reads the API token from `SHALOM_CLOUDFLARE_EMAIL_TOKEN` and checks Cloudflare’s sending limits without requesting delivery. Documented the configuration in the deployment and user guides.

**Verification** All 14 backend tests passed. The connection test used a mocked Cloudflare response and covered admin access, invalid IDs, missing credentials, and the public API response shape. Docker builds, UI lint, and Compose configuration passed. Chromium checked combined Campaigns filters, retained filters on return, archive and date views, and settings visibility. A quick filter transition revealed a stale URL read, which was fixed and verified. The local preview was updated on port 8081.

**Status** Complete in the local preview. A real Cloudflare account and server token are needed to verify the live connection.

## 2026-12-19 14:06 ICT — Calendar for the client portal

**Request** Give clients a calendar for relevant due dates, service dates, and progress tracking dates.

**Changes** Connected `/portal/calendar` to the existing portal calendar component and added a portal menu entry. The Overview calendar shortcut now opens it. The calendar derives events from the company’s existing portal payload: contract start and end, milestone due dates or actual completion dates, document deadlines for unreceived items, and scheduled consultations. Entries show their status and link to service progress, a checklist, or consultations. Updated Khmer and Simplified Chinese labels and the user and system guides. Rebuilt the local UI on port 8081.

**Verification** UI lint, Docker build, and `git diff --check` passed. Chromium verified portal navigation, seeded service and milestone dates, submitted document status, progress anchors, day and month selection, mobile layout, and the staff route guard.

**Status** Completed in the local preview.

## 2026-12-19 14:00 ICT — Government tax deadlines on the calendar

**Request** Scrape the official Cambodian General Department of Taxation upcoming dates and show them on the CRM calendar.

**Changes** Added `core-system/scripts/sync_tax_deadlines.py`, PostgreSQL snapshot storage in `core-system/crm/tax_calendar.py` and `database/schema/postgresql.sql`, and the staff-only `GET /api/calendar/tax-deadlines` route. Added the optional Compose worker that refreshes daily and retries errors hourly. The calendar gives government dates their own filter and links to the official source. The UI localizes its labels in all three supported languages and displays published titles as supplied. Updated the API, user, deployment, system design, and Agent guides.

**Verification** The live dry run and local worker each read 181 deadlines across 10 pages. PostgreSQL stored 181 distinct IDs. All 13 backend tests passed, including two parser checks. The Docker builds and UI lint passed. Chromium confirmed the staff filter, official links, day and month navigation, mobile layout, and authorization for the feed. The local preview is running on port 8081 with the daily sync worker.

**Status** Completed in the local preview.

## 2026-12-19 13:45 ICT — PostgreSQL only and new preview seed

**Request** Remove SQLite and the old seed. Create realistic preview data and use the role name as the email prefix and password for the test logins.

**Changes** Removed the SQLite database branches, schema, fixture, initializer scripts, Compose override, and old split PostgreSQL seeds. PostgreSQL now serves the API and the existing flow suite. The test suite creates and drops a dedicated schema and loads `database/seeds/preview.sql`. The seed has 12 fictional companies, 12 engagements, 38 checklist entries, 24 tasks, 15 invoices, 9 payments, consultations, outreach, chats, and five role accounts. The seed is an explicit local import and is excluded from deployment images. Updated operational guides and fixed PostgreSQL pattern binding for the Manager history view.

**Verification** The 11 flow tests passed against PostgreSQL. Compose config passed with and without the UI profile. Rebuilt and recreated the local API only. Applied the seed twice and verified counts and all five logins through port 8081, including customer scope and seeded chat, the Agent and Finance assignments, and Manager history. Existing PostgreSQL rows were preserved. Moved the unused local SQLite file to `/home/helot/helot-legacy-db.QTGIE8/shalom_crm.db` as a backup and retained unused Docker volumes.

**Status** Completed in the local preview.

## 2026-12-19 13:25 ICT — Documentation, cleanup, and production preparation

**Request** Fix the documentation, remove old or unused files, and prepare the project to production level without publishing it.

**Changes** Rewrote the root README and build/deployment guides to match the current Docker API/PostgreSQL/Redis stack, npm/Vite workflow, optional Docker UI, preview accounts, and first-admin setup. Added a production-readiness checklist that clearly lists outstanding launch work: TLS and edge security headers, rate limiting, managed secrets, versioned migrations, encrypted/restorable backups, monitoring, and privacy/incident procedures. Corrected PostgreSQL preview seed instructions and called out that their public credentials are local-only. Corrected Agent architecture notes and system-design run/rebuild guidance to avoid accidental backend dependency recreation during UI-only builds. Removed the unused archived prototype and wipe placeholder, the superseded single-agent PostgreSQL preview seed, and the unreferenced `core-system/dependencies.txt` alias.

**Files** Updated `README.md`, `docs/README.md`, `docs/build.md`, `docs/deployment.md`, `docs/system_design.md`, `database/README.md`, `core-system/README.md`, `Agent/DOCUMENTATION.md`, `database/seeds/postgresql-test-accounts.sql`, `.dockerignore`, this log, and `Agent/PROMPT_HISTORY.md`. Deleted `archive/`, `database/seeds/postgresql-test-account.sql`, and `core-system/dependencies.txt`.

**Verification** `git diff --check` passed. Searched docs and source for references to removed files; none remain. Application tests and builds were not run because this task changed documentation and repository cleanup only. No deployment or database changes were made.

**Status** Completed. Public production launch remains blocked on the checklist in `docs/deployment.md`; no deployment was performed.

**Next steps** Before a public launch, complete the documented operational/security gates, including versioned database migrations, rate limiting, edge TLS/security headers, tested backups/restores, monitoring, and an application security review.

## 2026-12-19 12:10 ICT — System design document

**Request** Create `system_design.md` in docs to document how the system works, because the system has become hard to keep track of.

**Changes** Added `docs/system_design.md` and linked it from `docs/README.md`. It contains:
- an overview with an architecture diagram, the request flow, the core rules, and a "where to change what" table;
- backend service and API: startup, server adapters, request limits, sessions, roles, client scoping, the routing table, errors, headers, auditing, and known gaps;
- data model and persistence: SQLite and PostgreSQL, `init_db`, concurrency guards, entity groups, the chat body format, attachments, the Redis cache, and seeds;
- the frontend application: routing and guards, data loading, the messenger and formatting editor, portal uploads, localization, theming, and accessibility;
- running, deploying and testing: containers, configuration precedence, local runs, rebuilds, the first admin, tests, and the Agent workflow.

**Verification** Four parallel readers each drafted one subsystem from the code on disk. Key figures were spot-checked against the source: the 14 MiB request cap, nginx `client_max_body_size`, the 10 MB file limit, 2 gunicorn workers, the advisory lock ID, PBKDF2 at 600,000 iterations, the 30 s refresh, and the query field limit. Drafts were scanned so that no secret values were included.

**Status** Completed.

## 2026-12-19 11:45 ICT — Edge-to-edge messenger

**Request** Remove the remaining padding so the messenger sits flush.

**Changes** `.workspace-main:has(.chat-page)` in `ui/src/index.css` removes the page padding and width cap on the portal Messages page and on Communications. The tab bar is a full-width strip with a bottom border, and the conversation panes have no card corners or outer border. They fill the space down to the bottom of the window. The Interaction log content keeps the normal page padding through `.chat-page-body`. Other pages keep their padding.

**Verification** npm lint and build passed. Chromium confirmed that the tab bar and messenger start at the edge of the content area and below the top bar on desktop and mobile, with no page scroll on the messenger, and that other pages still have 26px padding.

**Status** Completed.

## 2026-12-19 11:30 ICT — Start Communications at the tab bar

**Request** Remove the Communications title and Interaction log link above the tabs so the view starts at the tab bar.

**Changes** Removed the page header from `ui/src/pages/CommunicationsPage.jsx`. The heading remains available to screen readers. Interaction log is now a third tab beside Client messages and Internal messages, and its Log Interaction button sits on the right of the tab bar.

**Verification** npm lint and build passed. Chromium confirmed that all three tabs start at the tab bar, the correct tab is marked current, the messenger tabs fit the viewport without page scroll, and Log Interaction opens its dialog.

**Status** Completed.

## 2026-12-19 11:25 ICT — Formatting toolbar, autosaved drafts, and full-height portal messages

**Request** Remove the portal Messages header so the messenger fills the page. Replace the Save draft button with autosave. The drafting tools should format messages with options such as font styles, titles, and links. Fix replies, which were not working properly.

**Diagnosis** The user's Vite dev server on port 5173 served the new UI but proxied to the Docker API on port 5001, which was built at 09:51 before replies and drafts existed. The old API ignored `replyToId` and rejected draft saves. The API and Docker UI containers were rebuilt with `docker compose --profile docker-ui up -d --build --wait core-system ui`. Compose also recreated the database container from the existing `pgdata` volume. Record counts were unchanged, and the five new tables were created.

**Files** `ui/src/lib/richText.js` (new), `ui/src/components/chat/MessageEditor.jsx` (new), `ui/src/components/chat/RichText.jsx` (new), `ui/src/pages/portal/PortalMessagesPage.jsx`, `ui/src/pages/portal/PortalMessagesPage.css`, `ui/src/lib/workspaceApi.js`, `ui/src/locales/km.json`, `ui/src/locales/zh-CN.json`, and the Agent records.

**Changes** Added a formatting toolbar with bold, italic, underline, strikethrough, title, subtitle, bulleted and numbered lists, quote, inline code, links, and clear formatting. Messages render that formatting safely. Paste inserts plain text, and only https, http, and mailto links are allowed. Drafts, including the reply target, save automatically. The draft buttons were removed, and a status shows Saving draft or Draft saved. The portal Messages page has no header and fills the viewport. The Reply action now has a label.

**Verification** npm lint and build passed. Chromium tested the formatting library against a real DOM. The tests covered round trips of all formats, literal punctuation and line starts typed by users, injection attempts, and pasted styled HTML. They found and fixed a numbered-line escape bug. End-to-end Chromium checks covered toolbar formatting, link validation, plain-text paste, autosave and reload restore, replying with Ctrl+Enter, the stored markup, staff rendering, a hostile message rendered as text, and the mobile layout. Fixed bugs found during testing: the link panel was a nested form that could submit the message, a list applied in a title nested inside it, and Enter did not leave a quote.

**Review round** A two-dimension review with adversarial verification confirmed 16 findings, and all were fixed:
- The format was redesigned. Bodies start with a U+2063 marker, so older plain-text messages render verbatim. Styles use one toggle character each, which fixes corruption of adjacent styles in Khmer and Chinese text. The parser is a single linear pass, and the worst case on a 5,000-character body dropped from about 90 ms to under 4 ms.
- Link addresses percent-encode parentheses. Link markup inside a styled run no longer breaks.
- Empty list items are dropped. Numbered lists keep their start number. Quotes can contain titles and lists. Line breaks inside list items and backticks inside code are preserved.
- Leading spaces before `# ` no longer become a title after trimming.
- Reply previews no longer strip characters by running `plainText` twice.
- The link panel's saved selection is used once, and later toolbar actions no longer apply to an old selection.
- Quotes can be turned off on restored drafts and leave through Enter on an empty line.
- A failed draft save now shows an error and retries every 5 seconds.
- Autosave resumes after a failed send or archive.
- The toolbar is one tab stop with arrow-key navigation. Action buttons no longer announce a pressed state.
- `RichText` is memoized.
- Verified in Chromium with 40 round-trip and safety checks against a real DOM, and with editor flows: quote toggling on a restored draft, toolbar keys, the stale-selection case, draft error and retry, saving after a failed send, and the full send-and-reply flow.

**Status** Completed.

## 2026-12-19 11:05 ICT — Full-page messenger with replies and saved drafts

**Request** Make the Messages tab a full-page layout with conversations on the left and the message box on the right. Add replies to a selected message and a button for drafting messages. The user chose server-saved drafts and single-message quoted replies.

**Files** `core-system/crm/chat.py`, `core-system/api/routes.py`, `core-system/api/README.md`, `core-system/tests/test_workspace_flows.py`, `database/schema/sqlite.sql`, `database/schema/postgresql.sql`, `ui/src/pages/portal/PortalMessagesPage.jsx`, `ui/src/pages/portal/PortalMessagesPage.css` (new), `ui/src/pages/CommunicationsPage.css`, `ui/src/locales/km.json`, `ui/src/locales/zh-CN.json`, and the Agent records.

**Changes** The shared messenger now fills the viewport in the portal and in both Communications tabs. The conversation list is on the left, and the transcript scrolls above a pinned composer. Small screens switch between the list and the conversation with a back button and browser history. Each message has a Reply action. The composer previews the quoted message, sent replies show the quote, and selecting the quote highlights the original. Save draft keeps the text and reply target for the account and conversation. The draft is restored when the conversation reopens and labelled in the list, and Discard draft removes it. Sending discards it automatically. New tables `chat_message_replies`, `staff_chat_message_replies`, `chat_drafts`, and `staff_chat_drafts` have supporting indexes. New strings are translated in Khmer and Simplified Chinese.

**Verification** All eleven API tests passed. A new test covers replies across client and internal chat, cross-company and cross-thread refusals, draft privacy per account, inbox labels, discarding by sending, malformed reply IDs, and drafts on archived conversations. The same flow passed against a disposable PostgreSQL container with repeated schema initialization and index checks. npm lint and build passed. Headless Chromium checked the full-height layout without page scroll, replies, quote navigation, draft saving and restoring, staff and portal views, the teal dark palette, mobile list and conversation switching, focus handling, the system back gesture, and discarding a draft on an archived conversation. A multi-agent review confirmed eight issues: mobile scroll position, drafts that could not be discarded, NUL bytes in reply IDs on PostgreSQL, missing foreign key indexes, focus, history, the unsaved-changes label, and the dark reply outline. All eight were fixed before completion.

**Status** Completed.

**Next steps** Consider autosaving drafts and showing shorter relative times in the conversation list.

## 2026-12-19 10:40 ICT — Let portal customers upload required documents

**Request** Update the user portal so customers can upload their required documents themselves.

**Files** `core-system/api/routes.py`, `core-system/crm/repository.py`, `core-system/tests/test_workspace_flows.py`, `core-system/api/README.md`, `ui/src/pages/portal/PortalRecords.jsx`, `ui/src/context/CrmContext.jsx`, `ui/src/App.jsx`, `ui/src/components/layout/PortalLayout.jsx`, `ui/src/components/ui/Primitives.jsx`, `ui/src/locales/km.json`, `ui/src/locales/zh-CN.json`, and the Agent records.

**Changes** Added `POST /api/portal/documents/{id}` for the User role. It accepts files only for checklist items visible in the customer's portal, refuses items already Received, sets the item to Pending for staff review, and records the upload in client activity. A new `document_submissions` table in both schemas marks an unreviewed customer upload. Staff verification, rejection (Missing), or a staff attachment clears it. The customer workspace reports `submitted` and the file name, and staff documents carry `clientSubmitted` with a Client upload badge. The upload holds the documents write lock and uses a conditional update, so it cannot overwrite a concurrent staff verification. Verifying an existing file keeps its uploader's name. The portal has a new Documents page with To upload, Awaiting review, and Received sections. Upload and Replace file buttons also appear in the Overview outstanding list and the service checklists. The Overview counts only documents that still need a file. New strings are translated in Khmer and Simplified Chinese.

**Verification** All ten API tests passed. Two new tests cover cross-company and staff-role refusals, invalid payloads, replacement, rejection, the kept uploader, the lock after Received, and a staff verification committed between the customer's read and write. The race test fails when the conditional update is removed. The same flow passed against a disposable PostgreSQL container, including repeated schema initialization. npm lint and build passed. Headless Chromium against a temporary SQLite API checked customer upload, replacement, staff rejection, the staff badge, the Overview, and the mobile layout. A multi-agent review found the race and the rejected-upload state, and both were fixed before completion.

**Status** Completed.

**Next steps** Consider a staff filter for client uploads that are awaiting review, and an optional allowlist of file types.

## 2026-12-19 09:49 ICT — Correct the Overview and Reports charts

**Request** Improve how the charts represent the underlying data.

**Changes** Added zero-based scales, exact values, and expandable data tables for time charts. The Overview separates Review from In Progress and shows overdue tasks as a separate count. Reports counts unique clients per service, compares completed and remaining work on a common task-count scale, and shows amounts and proportions for invoices issued in the selected period. Filtering by service uses invoice service names, including historical names for the same service.

**Verification** npm lint and build passed. Date aggregation checks covered year boundaries, leap years, future dates, and longer histories. Chromium checked chart totals, filters, empty states, and mobile sizing with controlled data, and preview screenshots were reviewed.

## 2026-12-19 09:37 ICT — Refresh the Communications colors

**Request** Make the Communications colors more lively.

**Changes** Applied plum accents to Client messages and teal accents to Internal messages. The active tab, toolbar, selected conversation, message bubbles, and actions follow each palette in light and dark mode.

**Verification** npm lint and build passed. Chromium verified both palettes, theme colors, search placement, and mobile sizing using sample conversations.

## 2026-12-19 09:34 ICT — Move recipient search beside the message tabs

**Request** Place the Communications search close to Client messages and Internal messages.

**Changes** Moved the staff recipient search and Start conversation action into the same toolbar as the tabs. The search stacks below the tabs on smaller screens and opens its results below the field.

**Verification** npm lint and build passed. Chromium verified placement, keyboard and touch selection, and client links that preselect the recipient.

## 2026-12-19 09:31 ICT — Remove the staff sidebar footer

**Request** Remove the Shalom Solution and CRM Workspace label at the bottom left.

**Changes** Removed the footer from the shared staff navigation and deleted its unused CSS.

**Verification** npm lint and build passed. Chromium verified the footer was gone from the desktop sidebar and mobile drawer.

## 2026-12-19 09:29 ICT — Edit service types from the catalog

**Request** Add an edit action for service types in the Services tab.

**Changes** Administrators and managers can edit the name, cycle, default fee, and document checklist for a built-in or custom service type. Updates keep the service ID and apply to new assignments. Existing engagements retain their terms and checklist templates, and historical labels remain available in related filters.

**Verification** npm lint and build and all eight API tests passed. Chromium verified editing a built-in type and assigning it with the updated defaults. API coverage verifies permission checks, duplicate names, and preservation of earlier client checklists.

## 2026-12-19 09:19 ICT — Tint the task board columns

**Request** Apply the progress color to the container as well.

**Changes** The Tasks & Deadlines board now tints each column background and border with its status color. Task cards keep their own surface for readability.

**Verification** npm lint and build passed. Chromium confirmed four distinct column colors in light and dark mode and the stacked layout on mobile.

## 2026-12-19 09:16 ICT — Add color indicators to Tasks & Deadlines

**Request** Add color indicators to the Tasks & Deadlines tab.

**Changes** The Board and Team List use the same colors for task status, priority, and deadline urgency. Overdue and upcoming deadline labels appear separately from workflow status. The detail buttons identify the saved status, and the task editor previews status and priority colors.

**Verification** npm lint and build passed. Chromium verified both layouts, deadline labels, saved changes, and dark mode against a temporary SQLite API.

## 2026-12-19 09:11 ICT — Add an internal messenger tab

**Request** Provide separate tabs for client and internal communication.

**Changes** Communications now includes Client messages and Internal messages. Active staff can search for coworkers, exchange messages and files in private conversations, and read message history. Internal chat uses separate SQLite and PostgreSQL tables and participant-scoped API routes. Finance staff can use internal chat through the same workspace navigation. Existing client conversations and the interaction log remain accessible.

**Verification** npm lint and build and all seven API tests passed. Chromium verified the tabs, colleague search, messages, replies, attachment downloads, and Finance access. The rebuilt preview API is healthy. A rolled back PostgreSQL transaction verified the internal chat writes and participant checks.

## 2026-12-19 09:04 ICT — Add color indicators to Users & Access

**Request** Apply color indicators to the Users & Access tab.

**Changes** The member list and role cards use the same five role colors. The account status button opens the access editor, where the status selector previews the chosen color. The role permission dialog shows Allowed and Restricted as labeled badges.

**Verification** npm lint and build passed. Chromium verified the five role colors, saved account changes, permission badges, dark mode, and mobile layout against a temporary SQLite API.

## 2026-12-19 08:56 ICT — Color service status controls

**Request** Make status changes visible through button color.

**Changes** The Services table uses the status palette on the edit button. The engagement and milestone selectors preview the chosen status color, and saved rows continue to show the status label.

**Verification** npm lint and build passed. Chromium verified saved color changes, dark mode, and the Agent's read-only engagement status against a temporary SQLite API.

## 2026-12-19 08:47 ICT — Add custom service types

**Request** Let staff add types from the Services tab.

**Changes** Administrators and managers can save a name, cycle, default USD fee, and optional checklist. The SQLite and PostgreSQL schemas store custom types alongside the built-in catalog returned by the staff API. Staff screens and forms load that catalog. Assignments use the default fee and can generate the checklist, which the client can see in their assigned engagement. Public consultation choices continue to use the built-in list.

**Verification** npm lint and build and all six existing API tests passed. Chromium verified catalog creation, reload, and assignment through a temporary SQLite API. Verified client checklist visibility and role restrictions. The rebuilt preview API is healthy, and a rolled back PostgreSQL transaction verified catalog and assignment writes.

## 2026-12-19 08:40 ICT — Show all events beside the staff calendar

**Request** Put the calendar on the left and list all events on the right.

**Changes** Updated `CalendarPage.jsx` to show a chronological list of dated events beside the monthly grid and below it on narrow screens. The list includes completed events by default. Selecting a day narrows the list, and All dates restores it. Updated the empty state translations and fixed the link from a follow-up to its interaction record in `CommunicationsPage.jsx`.

**Verification** npm lint and build passed. Chromium confirmed the desktop and mobile layouts, chronological sorting, filters, date selection, and follow-up links.

## 2026-12-19 08:32 ICT — Add account profile pictures

**Request** Add profile pictures for signed-in users.

**Changes** Added upload, replacement, and removal to Personal profile in both workspaces. The account header uses the image when one is saved and initials otherwise. The settings API validates JPG, PNG, and WebP files up to 5 MB and stores a square WebP without the source metadata in `user_profile_photos`. Both database profiles create the table at startup. Updated the Khmer and Simplified Chinese strings and documented the optional Pillow dependency for direct runs.

**Verification** Rebuilt the preview API. Chromium verified upload, replacement, removal, persistence after reload, and account isolation against PostgreSQL. SQLite checks covered dimensions, metadata, upload size, rollback, and removal. The six existing API tests, npm lint, and npm build passed. The standard-library server also started without Pillow.

## 2026-12-19 08:26 ICT — Add client search to the messenger

**Status** Completed in the npm preview UI.

**Request** Make the messenger’s Client field searchable.

**Changes** Replaced the staff dropdown in `ui/src/pages/portal/PortalMessagesPage.jsx` with a searchable picker that matches client names, codes, and IDs from the signed-in workspace. Added keyboard and touch selection, retained client links that preselect a company, and translated the search and empty state in Khmer and Simplified Chinese.

**Verification** npm lint and build passed. Chromium verified name and code filtering, empty results, selection by keyboard, mouse, and touch, the client portal view, and preselection. The start action sent the selected client ID and opened the resulting thread with simulated chat responses.

## 2026-12-19 — Make the Communications workspace a client messenger

**Status** Completed in the running npm preview UI on port 8081.

**Request** Redesign Communications as an internal client messenger with file uploads.

**Files** Updated `ui/src/pages/CommunicationsPage.jsx` and Khmer and Chinese translations. The existing shared messenger component and chat API already supported file attachments, polling, message history, and client-scoped access.

**Changes** Made the messenger the default Communications view, labeled it Client messenger, and kept interaction tracking available as a secondary tab. The messenger includes a client conversation list, create conversation action, attachment picker, file download, and chat history.

**Verification** npm lint and production build passed. Chromium signed in as the preview Administrator and confirmed the messenger and new conversation action render at `/communications`.

## 2026-12-19 — Clear and reseed the preview database

**Status** Completed against the local preview PostgreSQL database `shalom_crm`.

**Request** Clear the database and install the new sample seed after confirming the system is a preview build.

**Files** Updated `database/seeds/postgresql.sql`, `database/seeds/postgresql-test-accounts.sql`, and the database guide. The portal navigation was narrowed to services, messages, and settings in `ui/src/components/layout/PortalLayout.jsx` and `ui/src/App.jsx`.

**Changes** Truncated all application tables and restarted PostgreSQL identities. Applied the test role accounts, sample CRM data, and role accounts again to create the company membership. The account seed is repeatable and the sample seed assigns tasks to Preview Agent.

**Verification** Confirmed five active accounts across Administrator, Manager, Agent, Finance Employee, and User; six sample clients and services; eight tasks assigned to Preview Agent; and the client portal link to Lotus Trade (Sample). Authenticated successfully with all five preview credentials. API health reports production database mode with cache ready, and the npm UI returns HTTP 200.

**Preview credentials** `admin.preview@shalom.example` / `admin-preview`; `manager.preview@shalom.example` / `manager-preview`; `agent.preview@shalom.example` / `agent-preview`; `finance.preview@shalom.example` / `finance-preview`; `client.preview@shalom.example` / `client-preview`.

## 2026-12-18 21:34 ICT — Redesign sign-in

**Status** Completed in the running npm UI on port 8081.

**Request** Refresh the sign-in page with stock photography while keeping the Shalom theme.

**Files** Updated `ui/src/pages/AccessPage.jsx`, `ui/src/index.css`, `ui/src/appearance.css`, and both locale files. Added `ui/src/assets/signin-consultation.webp`.

**Changes** Added a desktop photo panel and a single-column mobile layout. Kept the plum palette and Shalom logo, added visible field labels and a password visibility control, and applied the layout to the consultation and invitation forms.

**Verification** npm lint and build passed. Chromium confirmed desktop and mobile layouts, system dark mode, the password toggle, consultation and invitation navigation, and sign-in and sign-out against the production API.

## 2026-12-18 21:26 ICT — Replace backend badges with an error page

**Status** Completed in the running npm UI.

**Request** Remove the online/unavailable badges and show a simple error page with a short message when the server is unavailable.

**Files** Replaced the badge component with `ui/src/pages/ServiceUnavailablePage.jsx`. Updated app routing, both layouts, sign-in, locale files, and development documentation.

**Changes** The UI now shows a 503 page with a retry button during an outage. Background health checks restore the same route on recovery.

**Verification** npm lint and build passed. Chromium confirmed sign-in and workspace outage states, retry, automatic recovery, and removal of the online badge.

## 2026-12-18 21:23 ICT — Run the UI with npm and show backend status

**Status** Completed. The npm UI is running on port 8081, and the Docker API is healthy on port 5001.

**Request** Stop building the UI in Docker, use npm for the UI, test the development code, and show whether the backend is available.

**Files** Updated Compose, Vite configuration, the shared API client and workspace context, sign-in and workspace layouts, translations, backend integration tests, and setup documentation. Added a shared status component and health polling hook. Removed the automatic Vite Python startup helper.

**Changes** Made the Docker UI an opt-in profile and removed the running UI container. Published the backend on loopback and started Vite on port 8081. The UI checks backend readiness before and after sign-in and shows online or unavailable status.

**Verification** Six backend tests passed. npm lint and build passed. Chromium confirmed live production status, invalid credentials without an offline indicator, and automatic status changes when an isolated SQLite development backend started and stopped.

**Next session** Use npm for UI work and Compose for the API and data services. Keep API readiness distinct from session or credential errors.

## 2026-12-18 21:12 ICT — Align the CRM with the original account roles

**Status** Completed and running in the local production stack on port 8081.

**Request** Update the CRM to use the roles from the initial design diagram, with additions that fit the existing workflows.

**Files** Added `core-system/crm/access.py`. Updated API authorization, role migration, chat, cache keys, account fixtures, integration tests, workspace navigation and dashboards, role administration, translations, and project documentation.

**Changes** Adopted Administrator, Manager, Agent, and User. Retained Finance Employee for assigned billing. The API supplies permissions to the UI, and separates contract changes and task assignment from progress and task updates. Existing Service Employee and Customer roles migrate to Agent and User. User portal accounts remain linked to one company. Added separate agent and finance overviews.

**Verification** Five integration tests passed along with UI lint and production builds. Rebuilt the API and UI containers, confirmed the existing employee migrated to Agent, and verified in Chromium that the Agent sees assigned work and the Administrator sees the permission matrix. PostgreSQL records and the Redis connection were verified after restart.

**Next session** Update the policy in `access.py` when adding an area or operation, then wire the same permission into route, navigation, and action controls.

## 2026-12-18 20:57 ICT — Confirm administrator access details

**Status** Completed.

**Request** Clarify the administrator account after adding the employee review login.

**Files** Updated the Agent changelog and prompt history.

**Verification** The original local production administrator is active. The local environment still contains the initial password entry.

## 2026-12-18 20:55 ICT — Add the review employee account

**Status** Completed in the running PostgreSQL database.

**Request** Corrected the prior request to include the test account.

**Files** Added `database/seeds/postgresql-test-account.sql` and updated the database guide and Agent records.

**Changes** Reused the SQLite review employee login with the Service Employee role. Assigned Lotus Trade and Mekong Retail and two of their sample tasks. The account script is applied explicitly and preserves an existing login on repeat runs.

**Verification** Signed in at port 8081 and confirmed the employee can load the two assigned clients and tasks. The production administrator is still present.

## 2026-12-18 20:47 ICT — Seed PostgreSQL with sample CRM records

**Status** Completed and applied to the running `shalom_crm` database.

**Request** Create a PostgreSQL sample SQL file and load it into the current database without adding test accounts.

**Files** Added `database/seeds/postgresql.sql` and updated the database guide and Agent records.

**Changes** Added six fictional clients and their services, milestones, checklist items, tasks, reservations, communications, invoices, payments, contacts, activity entries, and a campaign draft. The seed uses stable IDs, runs in one transaction, and is applied explicitly.

**Verification** The first import succeeded. A second run inserted zero rows. The backend returned the sample data, and the existing administrator was still the only user. No invitations were created.

**Next session** The production UI on port 8081 is already populated. Existing sample records keep their edits on repeat imports.

## 2026-12-18 20:41 ICT — Move production UI to port 8081

**Status** Completed. All four production containers are healthy.

**Request** Remove the old containers and run the UI on port 8081.

**Files** Updated the local `.env` and the Agent changelog and prompt history.

**Changes** Removed the `shalom-test` review containers and network. Recreated the production UI with `SHALOM_UI_PORT=8081`. Retained the SQLite review and production PostgreSQL volumes.

**Verification** The production login page returned HTTP 200 on port 8081. API health reported production mode with Redis ready. Port 8082 was released.

**Next session** The local production UI uses port 8081. If restarting the optional SQLite review stack, use a different UI port.

## 2026-12-18 20:38 ICT — Build and start the production stack

**Status** Completed. All four production containers are healthy.

**Request** Build and run Docker after the host session restart.

**Files** Created the local, Git-ignored `.env` with owner-only permissions. Updated the Agent changelog and prompt history.

**Changes** Built the UI, API, and PostgreSQL images, pulled Redis, and started the `helot` Compose project. Port 8080 was occupied, so the production UI uses `127.0.0.1:8082`. PostgreSQL started with a fresh `helot_pgdata` volume and an initial administrator. The separate SQLite review stack is running on port 8081.

**Verification** Loaded the production sign-in page and signed in through the proxied API. The API reported production mode and a ready cache, and repeated authenticated bootstrap reads incremented Redis's cache hit count. Verified the SQLite review health endpoint separately.

**Next session** Use the existing local environment and PostgreSQL volume for subsequent starts. Any SQLite data migration is a separate task.

## 2026-12-18 20:28 ICT — Diagnose Docker daemon access

**Status** Resolved in a shell started with the Docker group.

**Request** Explain how to enable Docker daemon access in this workspace.

**Files** Updated the Agent changelog and prompt history.

**Findings** The host account was already listed in the `docker` group, but the running session lacked that group. Running `docker info` in a `newgrp docker` shell reached Docker Engine 29.10.2. A new login session refreshes group membership for applications started from it.

**Next session** Use a shell with the `docker` group if asked to run the Compose stack.

## 2026-12-18 20:20 ICT — Configure the production database and Redis

**Status** Implementation and local integration checks completed. The Docker daemon socket rejected access from this workspace.

**Request** Update the backend to production mode and configure a Docker Redis cache with the database and API.

**Files** Updated `compose.yml`, `compose.run.yml`, the API Dockerfile, Python requirements, backend config and repository, health route, deployment guides, and the Agent records. Added `compose.test.yml` and `core-system/crm/cache.py`.

**Changes** Made PostgreSQL the default Docker database and added authenticated Redis on an internal Docker network. The API caches staff workspace data for up to 30 seconds per PostgreSQL snapshot. It continues using PostgreSQL during Redis outages. Kept a separate Compose override for the SQLite review stack.

**Verification** Validated both Compose configurations. Ran the workspace tests and checked cache hits, committed updates, expiry, customer access, session revocation, authenticated Redis, and fallback using isolated PostgreSQL 18 and Redis 8.4 processes.

**Next session** Use the deployment guide when starting the stack on a Docker-enabled host. Supply service passwords, provision the first administrator for a new database, and plan a separate migration if existing SQLite data is needed in PostgreSQL.

## 2026-12-18 20:07 ICT — Initialize the agent handoff

**Status** Completed.

**Request** Read the new `Agent/` folder and start documenting and logging agent work.

**Files** Created `Agent/CHANGELOG.md`, `Agent/DOCUMENTATION.md`, and `Agent/PROMPT_HISTORY.md`. Read the existing `Agent/RULES.md`.

**Changes** Captured the current architecture, startup commands, configuration names, workspace behavior, and earlier implementation decisions. Recorded the handoff workflow and the original scope of each task.

**Next session** Read the three handoff files at startup and update this record after the next task.

## 2026-12-18 — Expand the personal profile

**Status** Completed locally.

**Request** Add more personal details that staff and customers can edit in Settings.

**Files** Updated `ui/src/pages/SettingsPage.jsx`, the Khmer and Simplified Chinese locale files, `core-system/crm/repository.py`, both database schema files, and `docs/user-guide.md`.

**Changes** Added full name, job title, organization, contact email, and structured mailing address. The account settings endpoint validates and saves the fields for the signed-in account. Startup creates `user_profile_details` for existing databases.

**Verification** Lint and the production build passed. SQLite checks covered save, reload, clearing an optional field, account isolation, and upgrading a database with existing settings.

**Next session** For profile extensions, update validation, persistence, translations, and the user guide together.

## 2026-12-18 — Add account settings

**Status** Completed locally.

**Request** Add a Settings tab for personal updates and dark mode, and move the language selector there.

**Files** Added `ui/src/pages/SettingsPage.jsx` and `ui/src/appearance.css`. Updated app routes and providers, both workspace layouts, the sign-in screen, the CRM context, locale files, API routes, repository, schema files, README, and user guide.

**Changes** Added staff and customer Settings routes, profile editing, Light/Dark/System modes, account-specific language preferences, and password changes. Sign-in email and password changes require the current password and revoke other sessions.

**Verification** Chromium covered staff and mobile customer flows. SQLite and PostgreSQL checks, lint, and production build passed.

**Next session** Preserve the separation between editable display data and staff assignment references.

## 2026-12-18 — Implement the CRM scope and customer portal

**Status** Completed locally.

**Request** Implement the attached project scope for a tax consultant CRM and add customer workspace features that support service tracking.

**Files** Changed the staff navigation and workflow pages, CRM context and routes, Python API and repository, SQL schemas, localization, and CRM documentation. Added the customer portal, calendar, archive, reservations, contacts and campaigns pages, service progress components, chat and campaign persistence, and workspace integration coverage.

**Changes** Connected reservation intake and conversion, engagement milestones and customer checklists, calendar and activity history, staff contact and campaign tracking, and a company-scoped portal with file chat and service CSV reports.

**Verification** Chromium covered staff and customer workflows. SQLite and PostgreSQL API checks, SQLite schema upgrade, lint, and production build passed.

**Next session** Preserve company access checks when adding customer features. Campaigns record outreach outcomes and use existing delivery tools.
