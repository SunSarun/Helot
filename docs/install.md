# Install without Docker

[`install.sh`](../install.sh) installs Helot directly on **Ubuntu 24.04 or newer**, **Arch Linux** or **Alpine Linux**. It asks for the settings, writes them to `/opt/helot/.env`, and starts Helot as system services that come back after a reboot. To run it in containers instead, see [Deployment](deployment.md).

## Install

```sh
curl -fsSL https://raw.githubusercontent.com/SunSarun/Helot/slop/install.sh | sudo bash
```

Alpine has no Bash or curl at first. As root:

```sh
apk add bash curl
curl -fsSL https://raw.githubusercontent.com/SunSarun/Helot/slop/install.sh | bash
```

Press Enter to accept the value in brackets. Leave a password empty to get a random one. At the end the script asks for the first administrator's name, email and password. They set up Google Authenticator the first time they sign in.

On Arch, bring the system up to date first (`pacman -Syu`). On Alpine, the `community` repository must be on. The build needs about 2 GB of memory.

To install another branch or tag, or from a checkout: `... | sudo bash -s -- --ref main`, or `sudo ./install.sh --source .`. With `--yes` it asks nothing and takes settings from the environment: `sudo env HELOT_UI_PORT=80 ./install.sh --yes --source .`.

## Everyday commands

| Command | Does |
| --- | --- |
| `sudo helot status` | Shows the services |
| `sudo helot restart` | Restarts them; use it after editing `/opt/helot/.env` |
| `sudo helot logs` | Follows the logs |
| `sudo helot admin --name "Name" --email you@example.com` | Adds an administrator |
| `sudo helot reset-two-step --email you@example.com` | Turns off [two-step sign-in](user-guide.md#two-step-sign-in) for someone who lost their phone, when no administrator can do it in the CRM |

**Update, or change a setting:** run the install command again. Current values are the defaults, and data and passwords are kept. If the build fails, the running version is left alone. Back up the database before an update, because a new version may change its tables, and keep a copy of `/var/lib/helot/secrets` too. Use this rather than a hand edit for the database settings and the upload folder. On Arch, also run it after a Python upgrade.

## What it sets up

| Item | Where |
| --- | --- |
| Settings | `/opt/helot/.env` (root and the `helot` user only) |
| Program | `/opt/helot/current`; the previous version is kept beside it in `releases/` |
| Uploaded files | `/var/lib/helot/files`, or the folder you chose |
| Private keys | `/var/lib/helot/secrets`: the Telegram token, and the key for two-step sign-in codes. Back it up with the records. |
| Records | The distribution's PostgreSQL. Set `HELOT_DATABASE_URL` to use another server. |
| Services | `helot-redis`, `helot-api`, `helot-ui`, `helot-telegram`, and `helot-tax-calendar` if you turned it on |

Helot runs its own nginx and cache (port 6380), so an nginx or Redis already on the machine is not changed. Arch provides Valkey in place of Redis.

## Limits

- **HTTPS is not set up.** On a network or the internet, put a proxy with a certificate in front and answer yes to the HTTPS question. Without HTTPS, passwords cross the network unencrypted.
- **The firewall is not changed.** Open the port yourself if other machines need it.
- **Mail server.** Email campaigns need a Stalwart server; the script can connect to one but does not install it.
- **Moving from Docker.** Records and files in an existing Docker setup are not copied.
