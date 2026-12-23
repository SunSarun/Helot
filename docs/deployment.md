# Deployment and production readiness

This guide describes the production-shaped Compose stack for **preview and deployment preparation**. The current workspace is still a local preview. Following these steps does not publish the CRM or make it internet-accessible.

## Local production-shaped preview

The default stack runs the API, PostgreSQL, and authenticated Redis. PostgreSQL and Redis are private to Docker networks. The API binds to `127.0.0.1:5001` (`HELOT_API_BIND`, `HELOT_API_PORT`); the optional nginx UI binds to `127.0.0.1:8080`. Local preview currently uses the Docker UI on `127.0.0.1:80`.

Every setting lives in the ignored root `.env`: copy `.env.example`, which lists them all with their defaults, to `.env` and set strong, unique `POSTGRES_PASSWORD` and `REDIS_PASSWORD` values. Keep them out of Git, logs, screenshots, and support tickets. If you reuse the existing PostgreSQL volume, its original database password must remain the value in `.env`; changing the variable does not rotate the password inside an initialized database.

Create the host folder for uploaded files before the first start. The API container stores every new file there (mounted at `/app/data`) and refuses to start if the folder is missing, rather than letting Docker create a root-owned one. The API runs as UID 1000, so the folder must be writable by that user (the first account on most Linux hosts):

```sh
mkdir -m 700 -p ~/helot-data
```

To use another location, set `HELOT_FILE_DIR_HOST=/absolute/path` in `.env`. Set it explicitly whenever Compose may run with a different `HOME`, for example under `sudo`.

Built Helot images carry both a release tag (`0.1.0` by default) and `latest`. The image-only runtime selects `latest` unless `HELOT_IMAGE_TAG` or a full image override is set. Build first: project images use `pull_policy: never`. See [image versions](build.md#image-versions) for release builds and selecting a specific version. Redis and Stalwart retain their upstream version tags.

Start or update only the backend services:

```sh
docker compose build core-system db
docker compose -f compose.run.yml up -d --no-build --wait core-system db redis
curl -fsS http://127.0.0.1:5001/api/health
```

Start the packaged UI separately after the backend is healthy. The `--no-deps` flag prevents a UI-only start/rebuild from recreating PostgreSQL or the API:

```sh
docker compose --profile docker-ui build ui
HELOT_UI_PORT=8081 docker compose --profile docker-ui -f compose.run.yml up -d --no-build --no-deps ui
```

Open `http://127.0.0.1:8081`. The API health response should report `databaseMode: production` and `cacheStatus: ready`. Redis is an optional cache for correctness, but it should be healthy in the normal preview. The database starts empty; create the first administrator interactively:

```sh
docker compose -f compose.run.yml exec core-system \
  python -m scripts.create_admin --name "CRM Administrator" --email "crm-admin@example.com"
```

The command prompts for an 8–256 character password. The optional preview seed includes public test accounts and fictional companies for local use; see the [database guide](../database/README.md).

### Two-step sign-in

Staff sign in with a password and a code from Google Authenticator or another TOTP app; clients may turn it on. Everyone on staff, the first administrator included, sets it up at their next sign-in, so tell them to have their phone ready. Codes depend on the time, so keep the server's clock synchronized (NTP).

The codes are checked with a key that the API creates on first use in the private `crm_secrets` volume (`/app/secrets/two-step-key`). It is not in the database, so a leaked database backup cannot be used to make codes. **Back it up with the database, and store the two apart.** Without it no code can be checked, and every account has to be reset:

```sh
docker compose -f compose.run.yml cp core-system:/app/secrets/two-step-key ./two-step-key
```

An administrator resets someone who lost their phone and recovery codes in **User accounts**. If no administrator can sign in, do it on the server:

```sh
docker compose -f compose.run.yml exec core-system \
  python -m scripts.reset_two_step --email "crm-admin@example.com"
```

## Production deployment gates

The portal's simulated **Pay** action is controlled by `HELOT_PREVIEW_PAYMENTS` (default `0`). The local preview `.env` sets it to `1`. Enabled, it records a full or partial payment against the customer's own issued invoice with `payments.is_preview=1`; it never charges or transfers funds. Partial payments require a durable request ID so retries do not duplicate the payment. Both the confirmation and receipts say this explicitly. Set the flag to `0` when preparing a real deployment; clients will retain invoice and receipt access without the simulated Pay action. A real payment provider must verify settlement on the backend before replacing this flow.

The application has production-shaped components, but this repository is **not cleared for public production use**. Complete and review these items before exposing it to customer data:

1. **Secure edge and network.** Put a maintained reverse proxy or ingress in front of the stack, terminate TLS there, set `HELOT_SECURE_COOKIE=1`, and ensure only the proxy can reach the application. Keep the API, PostgreSQL, and Redis off public interfaces. Configure security headers at the edge, including a tested Content Security Policy, frame protection, MIME sniffing protection, and HSTS when HTTPS is permanent. The bundled nginx template does not set these headers or terminate TLS.
2. **Secrets and credentials.** Replace preview passwords and local credentials. Use a managed secret store or orchestrator secrets, rotate database and Redis credentials using their supported rotation procedures, and keep the local preview seed out of the deployment database. Provision named staff accounts with the admin command or invitation flow. The Compose files interpolate secrets from environment variables and are intended for a single-host preview, not as a secret-management system.
3. **Database lifecycle.** Back up PostgreSQL, attachments and the `crm_secrets` volume, encrypt backups, retain them off-host, and test restoration. The application currently reapplies idempotent `CREATE ... IF NOT EXISTS` schema SQL at startup; it does not yet have versioned migrations or an operator-controlled migration/rollback workflow. Review every schema change and take a verified backup before upgrading.
4. **Operations.** Set up monitoring and alerting for API/database health, disk capacity, backups, and error logs. Define log retention and access controls. Test restart, restore, credential rotation, and upgrade procedures in a staging environment before customer traffic.
5. **Application security review.** Complete a focused security review and fix remaining controls before launch. The current app has no API rate limiting, and bundled nginx has no security headers. Validate authorization with each role, upload handling, invitation lifecycle, session revocation, and recovery paths against the actual deployment proxy and browser origins.
6. **Privacy and continuity.** Decide retention/deletion periods for client records, messages, uploads, and audit history. Document customer support and incident response procedures. Confirm applicable tax, privacy, and data-location requirements with the organization.

The checklist is intentionally explicit about known gaps. A healthy container or a successful health endpoint is an availability check, not a production-readiness or security certification.

## PostgreSQL and Redis configuration

The bundled Compose topology stores CRM rows in PostgreSQL's `pgdata` volume. Uploaded files are stored on the host in `~/helot-data` (`HELOT_FILE_DIR_HOST`), up to 1 GB each. Files uploaded before disk storage stay inside PostgreSQL and still download. Back up the database and `~/helot-data` together, because rows point at files by storage key. The API refuses uploads when the disk would have less than 2 GB free, so watch the disk that holds `~/helot-data`. Redis uses authenticated in-memory storage with a 128 MiB cap and no persistence; cache loss is safe. The API can fall back to PostgreSQL when Redis is unavailable.

Set `POSTGRES_PASSWORD` and `REDIS_PASSWORD` before starting Compose. Optional settings include `POSTGRES_DB`, `POSTGRES_USER`, `HELOT_API_PORT`, `HELOT_UI_BIND`, and `HELOT_UI_PORT`. `HELOT_DATABASE_URL` can replace the bundled PostgreSQL connection. For an externally managed PostgreSQL database, review Compose dependencies and network policy before starting only the API; do not publish the database URL in logs or shell history.

PostgreSQL is initialized from `database/schema/postgresql.sql` on a fresh volume and the API also applies the schema when it starts. The local PostgreSQL sample SQL is repeatable but is demo data, not a migration or production bootstrap.

## Government tax calendar

The staff calendar imports public deadlines from the [Cambodia General Department of Taxation](https://www.tax.gov.kh/en/upcoming-date). The import follows the official pagination and publishes a complete PostgreSQL snapshot. A failed fetch leaves the previous snapshot visible. The calendar shows the last successful check and links to the official schedule.

After building and starting the API, enable the optional sync worker:

```sh
docker compose -f compose.run.yml --profile tax-calendar up -d --no-build --no-deps tax-calendar-sync
docker compose -f compose.run.yml --profile tax-calendar logs --tail=20 tax-calendar-sync
```

The worker imports at startup, then once a day. It retries failed imports after an hour and needs outbound HTTPS access to `www.tax.gov.kh`. For an immediate import, or to use another scheduler:

```sh
docker compose -f compose.run.yml exec core-system python -m scripts.sync_tax_deadlines
```

Add `--dry-run` to check the public feed without writing to PostgreSQL.

## Stalwart mail server

Start the optional mail service on the local preview host:

```sh
docker compose -f compose.run.yml --profile mail up -d stalwart
```

Open the [local Stalwart setup wizard](http://127.0.0.1:8082/admin/). On the first start, Stalwart prints a temporary administrator password to its container output. Retrieve it from `docker compose -f compose.run.yml --profile mail logs stalwart` in a private terminal. Complete the wizard with your chosen hostname and mail domain, select console logging for Docker, and create a dedicated mailbox for the CRM. Use manual DNS in a local preview. The `stalwart_config` and `stalwart_data` volumes hold configuration and mail data. See the [official Docker setup](https://stalw.art/docs/install/platform/docker/).

The setup HTTP port defaults to loopback 8082 and the HTTPS administration port to loopback 8443 (`HELOT_STALWART_BIND`, `HELOT_STALWART_SETUP_PORT`, `HELOT_STALWART_HTTPS_PORT`). If you use the mapped HTTPS port for normal WebUI sign-in, configure Stalwart’s external URL for that hostname and port. SMTP is reachable on the Compose network. For public mail service, configure the domain, trusted certificates, DNS records and public ports as described in the [Stalwart documentation](https://stalw.art/docs/install/platform/docker/).

Configure the CRM backend with these settings in its environment. Compose passes them to `core-system` only. For local Compose, use the ignored root `.env` and recreate the API container after changing the values (`docker compose up -d core-system`).

| Variable | Purpose |
| --- | --- |
| `HELOT_STALWART_SMTP_HOST` | The certificate hostname for the SMTP endpoint. Defaults to `stalwart` and also sets the bundled service’s Docker alias |
| `HELOT_STALWART_SMTP_PORT` | The container SMTP port. Defaults to `465` |
| `HELOT_STALWART_SMTP_SECURITY` | `tls` for implicit TLS or `starttls` for a listener configured to upgrade |
| `HELOT_STALWART_SMTP_PASSWORD` | Password for the dedicated CRM mailbox |
| `HELOT_STALWART_SMTP_CA_PEM` | Optional trusted CA certificate in PEM format for a privately issued server certificate |

In the CRM, open **Settings → Email server**, save the mailbox username and sender email, then select **Check connection**. The check verifies the TLS certificate and authenticates with SMTP. It stops after authentication. The backend stores the SMTP password in its environment and the mailbox username and sender address in PostgreSQL. Stalwart is the only mail service for Email campaigns. **Send email** sends one plain-text message per pending recipient, with the campaign name as the subject, and saves each delivery as it succeeds, so a repeated send never emails anyone twice. It opens one authenticated SMTP session for the campaign, using TLS or STARTTLS with certificate verification. Messages come from the saved sender email, with a Message-ID on the sender’s domain, and each one is addressed to exactly one recipient. A refused recipient stays Pending. A dropped connection leaves that recipient Pending and reconnects for the next one. A rejected login, an untrusted certificate, an unreachable server or a refused sender address stops the send with an explanation.

To reach outside inboxes such as Gmail, Stalwart needs a real mail domain with MX, SPF, DKIM and DMARC records, and outbound port 25. Many home and office internet connections block port 25. In that case, configure Stalwart to relay outgoing mail through an SMTP relay provider. Without this, messages may be refused or land in spam even when the CRM reports them as sent.

## Telegram bot connection

As an administrator, open **Campaigns → Sending settings → Telegram bot**. Paste your BotFather token into **Telegram bot token** and choose **Save and verify**. The API calls [Telegram’s getMe method](https://core.telegram.org/bots/api#getme). If Telegram accepts the token, the CRM saves it and displays the bot’s verified ID or username. You can replace or remove a token from the same panel.

The API reads the token from its private `crm_secrets` Docker volume, where the file is restricted to the API user. The CRM never returns the token to the browser. If the volume has no saved token, the backend can use `HELOT_TELEGRAM_BOT_TOKEN` from its environment. Removing a token saved in the panel does not remove an operator-configured environment variable. A direct API run defaults to `~/.local/state/helot-crm/telegram-token` or uses `HELOT_TELEGRAM_TOKEN_FILE` when set. Keep the credential volume private and use HTTPS outside the loopback preview.

### Telegram /start and sending

The `telegram-bot` Compose service reads the bot's incoming messages with [getUpdates](https://core.telegram.org/bots/api#getupdates) long polling. It needs outbound HTTPS to `api.telegram.org`, but it does not need a public URL or webhook. It starts with `docker compose up -d` and idles until a token is saved. It reads the same `crm_secrets` volume as the API, with a read-only mount. A PostgreSQL advisory lock lets only one copy poll at a time. Use this bot only with the CRM. If another program polls the same token, or a webhook is set, Telegram rejects the CRM's polling. The CRM then shows a conflict message in **Telegram subscribers** and in Settings.

When someone sends **/start** to the bot, the CRM saves the chat in `telegram_subscribers` and replies. It links the chat to a client contact by one of these, in order:
1. a personal invite link (`t.me/<bot>?start=<token>`), which staff copy from a campaign recipient and which works once;
2. the Telegram username saved on the contact;
3. a phone number that the person shares through the bot's **Share phone number** button.

Automatic matching never moves a contact away from someone already connected. Staff can link anyone else through **Telegram subscribers** on a Telegram campaign. **/stop**, or blocking the bot, stops delivery.

Start a Telegram campaign and choose **Send to Telegram**. The CRM first applies any waiting /start messages, then sends to every pending recipient who is linked to an active subscriber. Chat IDs typed on a contact are still honoured. Each delivery is saved as it succeeds, so a repeated send never messages the same person twice. A second click while a send is running is refused. Messages longer than Telegram's 4,096-character limit are split at line breaks. If Telegram asks the CRM to slow down, it waits and retries. Recipients who have not pressed Start stay Pending. Confirm consent and the recipient list before sending.

If the `telegram-bot` service is not running, the CRM still picks up /start messages when staff choose **Check for new /start** or **Send to Telegram**. Replies to /start are delayed until then. `python -m scripts.telegram_bot --once` applies waiting messages from the command line.

The same service sends the [Telegram notifications](user-guide.md#telegram-notifications) that people connect in Settings. They wait while it is stopped, and are dropped after 12 hours. `--once` does not send them.

## Telegram Mini App

The Mini App opens the CRM inside Telegram. It uses the same bot token as campaigns. Customers see their client portal and staff see their workspace, with bottom tabs (portal: Dashboard, Services, Documents, Messages; staff: Dashboard, Tasks, Messages, Clients, by role), Telegram's own Back button on other pages, and the CRM's light or dark colours in Telegram's header.

Telegram opens a Mini App with signed launch data (`initData`). `POST /api/telegram/app/session` checks that signature with the bot token as [Telegram specifies](https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app), and rejects data older than 24 hours or with repeated fields. The first time, the person signs in once with their CRM email and password, which links that Telegram account to their CRM account in `telegram_app_links` (one Telegram account per CRM account and the reverse). Later launches open a normal session without a password, which lasts as long as **Settings → Sign-in expiry** says (12 hours by default); accounts with [two-step sign-in](#two-step-sign-in) enter a code for each new session, and are linked only once that code is right. Staff who have no authenticator app yet sign in with their password again to set one up. Deactivated accounts cannot sign in. Signing out inside the app unlinks Telegram, so the next person on that phone needs the password. The Mini App loads no Telegram script. It talks to the Telegram app through Telegram's documented web events.

Telegram loads Mini Apps only from a public HTTPS address on a domain name. Until the CRM is published, `/tg` works only for local testing. To publish it:

1. Serve the Docker UI on a public HTTPS hostname, for example with a [Cloudflare Tunnel](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/) to the UI port.
2. Set `HELOT_SECURE_COOKIE=1` in `.env` and restart `core-system`. Over HTTPS, the Mini App session cookie is then `SameSite=None; Secure; Partitioned`, so it also works in Telegram Web, which shows Mini Apps in a frame. Browsers that block all third-party cookies may still refuse it there. The Telegram apps for phones and desktops are not affected.
3. In **Settings → Telegram Mini App**, enter the public address (for example `https://crm.example.com`) and choose **Save and set menu button**. The CRM calls [setChatMenuButton](https://core.telegram.org/bots/api#setchatmenubutton) so the bot's menu button opens `<address>/tg`. **Remove from menu button** restores Telegram's default menu.

The UI's nginx sends `Content-Security-Policy: frame-ancestors 'self' https://web.telegram.org`, so only the CRM and Telegram Web can frame its pages.

## Frontend development

Use `npm run dev` in `ui/` for frontend development. The Vite proxy defaults to `http://127.0.0.1:5001`. Set `VITE_API_TARGET` in the root `.env` (or the shell) to point it to another local API.

See the [system design](system_design.md) for configuration and operational constraints and the [database guide](../database/README.md) for preview seeding.
