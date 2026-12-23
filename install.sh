#!/usr/bin/env bash
# Installs or updates Helot CRM directly on this machine, without Docker: Ubuntu 24.04+, Arch Linux, Alpine Linux.
#
#   curl -fsSL https://raw.githubusercontent.com/SunSarun/Helot/slop/install.sh | sudo bash
#
# It asks for the settings, writes them to /opt/helot/.env, installs PostgreSQL, a Redis-compatible cache, nginx and
# Python from the distribution, builds the UI, and starts Helot as systemd or OpenRC services. Run it again to update
# or to change a setting: the current values are the defaults. See docs/install.md.
set -Eeuo pipefail

REPO=SunSarun/Helot
REF=${HELOT_REF:-slop}
SOURCE=
YES=0
HOME_DIR=/opt/helot
ENV_FILE=$HOME_DIR/.env
STATE_DIR=/var/lib/helot
LOG_DIR=/var/log/helot
NODE_MAJOR=22
WORK=''
RELEASE=''
DONE=0

usage() {
  cat <<'EOF'
Usage: install.sh [--yes] [--ref BRANCH_OR_TAG] [--source DIR]

  --yes         Ask nothing. Settings come from the environment, then /opt/helot/.env, then the defaults.
  --ref REF     Branch or tag to download from GitHub (default: slop, or $HELOT_REF).
  --source DIR  Install from a local checkout instead of downloading.
EOF
}

say() { printf '\n\033[1m==> %s\033[0m\n' "$*"; }
note() { printf '    %s\n' "$*"; }
die() { printf '\nError: %s\n' "$*" >&2; exit 1; }

cleanup() {
  local status=$?
  [ -z "$WORK" ] || rm -rf "$WORK"
  # A release that never went live is removed; the running one was not touched.
  if [ "$DONE" = 0 ] && [ -n "$RELEASE" ]; then rm -rf "$RELEASE"; fi
  [ "$status" = 0 ] || printf '\nHelot was not fully installed. Fix the problem above and run the script again.\n' >&2
}

# --- Settings -------------------------------------------------------------------------------------------------------

# Keys this script manages, in the order .env lists them. Any other key already in .env is kept.
KEYS="POSTGRES_HOST POSTGRES_PORT POSTGRES_DB POSTGRES_USER POSTGRES_PASSWORD HELOT_DATABASE_URL REDIS_PORT
REDIS_PASSWORD HELOT_UI_BIND HELOT_UI_PORT HELOT_API_BIND HELOT_API_PORT HELOT_FILE_DIR_HOST HELOT_SECURE_COOKIE
HELOT_PREVIEW_PAYMENTS HELOT_TAX_CALENDAR HELOT_TELEGRAM_BOT_TOKEN HELOT_STALWART_SMTP_HOST HELOT_STALWART_SMTP_PORT
HELOT_STALWART_SMTP_SECURITY HELOT_STALWART_SMTP_PASSWORD HELOT_STALWART_SMTP_CA_PEM"

managed() { case " ${KEYS//$'\n'/ } " in *" $1 "*) return 0 ;; esac; return 1; }

declare -A CONF
EXTRA=()

load_settings() {
  local line key
  CONF=([POSTGRES_HOST]=127.0.0.1 [POSTGRES_PORT]=5432 [POSTGRES_DB]=helot_crm [POSTGRES_USER]=helot [REDIS_PORT]=6380
    [HELOT_UI_BIND]=127.0.0.1 [HELOT_UI_PORT]=8080 [HELOT_API_BIND]=127.0.0.1 [HELOT_API_PORT]=5001
    [HELOT_FILE_DIR_HOST]=$STATE_DIR/files [HELOT_PREVIEW_PAYMENTS]=0 [HELOT_TAX_CALENDAR]=0
    [HELOT_STALWART_SMTP_HOST]=127.0.0.1 [HELOT_STALWART_SMTP_PORT]=465 [HELOT_STALWART_SMTP_SECURITY]=tls)
  if [ -f "$ENV_FILE" ]; then
    while IFS= read -r line || [ -n "$line" ]; do
      case $line in '#'* | '') continue ;; *=*) ;; *) continue ;; esac
      key=${line%%=*}
      if managed "$key"; then CONF[$key]=${line#*=}; else EXTRA+=("$line"); fi
    done < "$ENV_FILE"
  fi
  for key in $KEYS; do
    if [ -n "${!key+set}" ]; then CONF[$key]=${!key}; fi
  done
}

random_password() { head -c 24 /dev/urandom | od -An -tx1 | tr -d ' \n'; }

is_port() { [[ $1 =~ ^[1-9][0-9]{0,4}$ ]] && [ "$1" -le 65535 ] || { echo "Enter a port from 1 to 65535."; return 1; }; }
is_name() { [[ $1 =~ ^[a-z_][a-z0-9_]{0,62}$ ]] || { echo "Use lower-case letters, digits and _."; return 1; }; }
is_path() { [[ $1 =~ ^/[^[:space:]]+$ ]] || { echo "Enter a full path without spaces, such as /srv/helot-files."; return 1; }; }
is_host() { [[ $1 =~ ^[A-Za-z0-9.-]+$ ]] || { echo "Enter a host name or an IP address."; return 1; }; }
is_flag() { [[ $1 =~ ^[01]?$ ]] || { echo "Use 1 or 0."; return 1; }; }
is_secure() { [[ $1 =~ ^(tls|starttls)$ ]] || { echo "Enter tls or starttls."; return 1; }; }
is_line() { [[ $1 != *[[:cntrl:]]* ]] || { echo "Enter a single line."; return 1; }; }
is_ipv4() {
  local part
  if [[ $1 =~ ^([0-9]{1,3})\.([0-9]{1,3})\.([0-9]{1,3})\.([0-9]{1,3})$ ]]; then
    for part in "${BASH_REMATCH[@]:1}"; do [ "$((10#$part))" -le 255 ] || { echo "Enter an IPv4 address."; return 1; }; done
    return 0
  fi
  echo "Enter an IPv4 address."; return 1
}
is_password() {
  [[ $1 =~ ^[][A-Za-z0-9!%*+,./:=?@^_~{}()-]{12,128}$ ]] ||
    { echo "Use 12 to 128 letters, digits or simple symbols: no spaces, quotes, \\, #, \$ or &."; return 1; }
}

port_busy() { (exec 9<> "/dev/tcp/127.0.0.1/$1") 2> /dev/null; }

# ask KEY "question" check   The current value is the default.
ask() {
  local key=$1 question=$2 check=$3 answer
  while :; do
    printf '%s [%s]: ' "$question" "${CONF[$key]:-}" >&2
    IFS= read -r answer <&3 || die "No answer was given."
    answer=${answer:-${CONF[$key]:-}}
    if "$check" "$answer" >&2; then CONF[$key]=$answer; return; fi
  done
}

ask_port() {
  local before=${CONF[$1]}
  while :; do
    ask "$1" "$2" is_port
    # On an update, Helot itself is listening on its current port.
    if [ "$FIRST" = 0 ] && [ "${CONF[$1]}" = "$before" ]; then return; fi
    port_busy "${CONF[$1]}" || return 0
    echo "Port ${CONF[$1]} is already in use on this machine. Choose another." >&2
  done
}

ask_password() {
  local key=$1 question=$2 answer hint="Enter = create a random one"
  [ -z "${CONF[$key]:-}" ] || hint="Enter = keep the current one"
  while :; do
    printf '%s (%s): ' "$question" "$hint" >&2
    IFS= read -rs answer <&3 || die "No answer was given."
    echo >&2
    [ -n "$answer" ] || return 0
    if is_password "$answer" >&2; then CONF[$key]=$answer; return; fi
  done
}

# A secret that may be empty and has its own format, such as a bot token.
ask_secret() {
  local key=$1 question=$2 answer
  printf '%s (Enter = %s): ' "$question" "$([ -n "${CONF[$key]:-}" ] && echo 'keep the current one' || echo skip)" >&2
  IFS= read -rs answer <&3 || die "No answer was given."
  echo >&2
  [ -z "$answer" ] || CONF[$key]=$answer
}

confirm() { # confirm "question" y|n
  local answer
  if [ "$YES" = 1 ]; then [ "$2" = y ]; return; fi
  while :; do
    printf '%s [%s]: ' "$1" "$([ "$2" = y ] && echo Y/n || echo y/N)" >&2
    IFS= read -r answer <&3 || die "No answer was given."
    case ${answer:-$2} in [Yy]*) return 0 ;; [Nn]*) return 1 ;; esac
  done
}

ask_settings() {
  say "Settings (press Enter to accept the value in brackets)"
  ask HELOT_UI_BIND "Address to open the CRM on (127.0.0.1 = this machine only, 0.0.0.0 = your network)" is_ipv4
  ask_port HELOT_UI_PORT "Port to open the CRM on"
  ask_port HELOT_API_PORT "Internal API port"
  if confirm "Will people open it over HTTPS (through a proxy you run)?" "$([ "${CONF[HELOT_SECURE_COOKIE]:-}" = 1 ] && echo y || echo n)"; then
    CONF[HELOT_SECURE_COOKIE]=1
  else
    CONF[HELOT_SECURE_COOKIE]=
  fi
  ask HELOT_FILE_DIR_HOST "Folder for uploaded files" is_path
  if [ -z "${CONF[HELOT_DATABASE_URL]:-}" ]; then
    ask POSTGRES_DB "Database name" is_name
    ask POSTGRES_USER "Database user" is_name
    ask_password POSTGRES_PASSWORD "Database password"
  fi
  ask_password REDIS_PASSWORD "Cache password"
  if confirm "Keep Cambodian tax deadlines up to date from the internet?" "$([ "${CONF[HELOT_TAX_CALENDAR]}" = 1 ] && echo y || echo n)"; then
    CONF[HELOT_TAX_CALENDAR]=1
  else
    CONF[HELOT_TAX_CALENDAR]=0
  fi
  ask_secret HELOT_TELEGRAM_BOT_TOKEN "Telegram bot token; you can also add it later in Settings"
  if confirm "Set up email campaigns now (needs a Stalwart mail server)?" n; then
    ask HELOT_STALWART_SMTP_HOST "Mail server address" is_host
    ask HELOT_STALWART_SMTP_PORT "Mail server port" is_port
    ask HELOT_STALWART_SMTP_SECURITY "Mail server security (tls or starttls)" is_secure
    ask_secret HELOT_STALWART_SMTP_PASSWORD "Mailbox password"
  fi
}

check_settings() { # Also covers --yes, and values edited by hand.
  local pair key message
  [ -n "${CONF[POSTGRES_PASSWORD]:-}" ] || CONF[POSTGRES_PASSWORD]=$(random_password)
  [ -n "${CONF[REDIS_PASSWORD]:-}" ] || CONF[REDIS_PASSWORD]=$(random_password)
  for pair in POSTGRES_HOST:is_host POSTGRES_PORT:is_port POSTGRES_DB:is_name POSTGRES_USER:is_name \
    POSTGRES_PASSWORD:is_password REDIS_PORT:is_port REDIS_PASSWORD:is_password HELOT_UI_BIND:is_ipv4 \
    HELOT_UI_PORT:is_port HELOT_API_BIND:is_ipv4 HELOT_API_PORT:is_port HELOT_FILE_DIR_HOST:is_path \
    HELOT_SECURE_COOKIE:is_flag HELOT_PREVIEW_PAYMENTS:is_flag HELOT_TAX_CALENDAR:is_flag \
    HELOT_STALWART_SMTP_HOST:is_host HELOT_STALWART_SMTP_PORT:is_port HELOT_STALWART_SMTP_SECURITY:is_secure; do
    key=${pair%%:*}
    message=$("${pair#*:}" "${CONF[$key]:-}") || die "$key: $message"
  done
  for key in $KEYS; do message=$(is_line "${CONF[$key]:-}") || die "$key: $message"; done
  [ "${CONF[HELOT_UI_PORT]}" != "${CONF[HELOT_API_PORT]}" ] && [ "${CONF[REDIS_PORT]}" != "${CONF[HELOT_UI_PORT]}" ] &&
    [ "${CONF[REDIS_PORT]}" != "${CONF[HELOT_API_PORT]}" ] || die "The CRM, the API and the cache need different ports."
  if [ "$FIRST" = 1 ]; then
    for key in HELOT_UI_PORT HELOT_API_PORT REDIS_PORT; do
      ! port_busy "${CONF[$key]}" || die "$key: port ${CONF[$key]} is already in use on this machine."
    done
  fi
}

write_settings() {
  local tmp key
  tmp=$(mktemp "$HOME_DIR/.env.XXXXXX") # mktemp makes it readable by root only
  put() { for key in "$@"; do printf '%s=%s\n' "$key" "${CONF[$key]:-}"; done; }
  {
    echo "# Helot settings for this machine, written by install.sh. After editing, run: helot restart"
    echo "# To change a port, the upload folder or a database setting, run install.sh again instead."
    printf '\n# PostgreSQL. A full HELOT_DATABASE_URL replaces the five settings above it.\n'
    put POSTGRES_HOST POSTGRES_PORT POSTGRES_DB POSTGRES_USER POSTGRES_PASSWORD HELOT_DATABASE_URL
    printf '\n# Cache, on this machine only.\n'
    put REDIS_PORT REDIS_PASSWORD
    printf '\n# Where the CRM opens (0.0.0.0 = every network), and the internal API behind it.\n'
    put HELOT_UI_BIND HELOT_UI_PORT HELOT_API_BIND HELOT_API_PORT
    printf '\n# Folder for uploaded files.\n'
    put HELOT_FILE_DIR_HOST
    printf '\n# 1 when people open the CRM over HTTPS. Leave it empty on plain HTTP, or every sign-in fails.\n'
    put HELOT_SECURE_COOKIE
    printf '\n# 1 lets portal customers record a simulated payment (preview only). Keep 0 in production.\n'
    put HELOT_PREVIEW_PAYMENTS
    printf '\n# 1 keeps government tax deadlines up to date.\n'
    put HELOT_TAX_CALENDAR
    printf '\n# Telegram bot token, used only while none is saved in Settings > Telegram bot.\n'
    put HELOT_TELEGRAM_BOT_TOKEN
    printf '\n# Email campaigns, through a Stalwart mail server. SECURITY is tls or starttls.\n'
    put HELOT_STALWART_SMTP_HOST HELOT_STALWART_SMTP_PORT HELOT_STALWART_SMTP_SECURITY HELOT_STALWART_SMTP_PASSWORD \
      HELOT_STALWART_SMTP_CA_PEM
    if [ "${#EXTRA[@]}" -gt 0 ]; then printf '\n# Other settings.\n'; printf '%s\n' "${EXTRA[@]}"; fi
  } > "$tmp"
  chown root:helot "$tmp"
  chmod 640 "$tmp"
  mv -f "$tmp" "$ENV_FILE"
}

# --- System ---------------------------------------------------------------------------------------------------------

detect_system() {
  local id like
  [ -r /etc/os-release ] || die "This system is not supported."
  id=$(. /etc/os-release && echo "${ID:-}")
  like=$(. /etc/os-release && echo "${ID_LIKE:-}")
  case " $id $like " in
    *" ubuntu "*) OS=ubuntu ;;
    *" arch "*) OS=arch ;;
    *" alpine "*) OS=alpine ;;
    *) die "This script supports Ubuntu, Arch Linux and Alpine Linux, not ${id:-this system}." ;;
  esac
  case $OS in
    alpine) command -v rc-service > /dev/null || die "OpenRC is needed to run the services." ;;
    *) [ -d /run/systemd/system ] || die "systemd is needed to run the services (on WSL, turn it on in /etc/wsl.conf)." ;;
  esac
}

install_packages() {
  local had_nginx=0 had_cache=0
  say "Installing packages"
  ! command -v nginx > /dev/null || had_nginx=1
  ! command -v redis-server > /dev/null || had_cache=1
  case $OS in
    ubuntu)
      export DEBIAN_FRONTEND=noninteractive
      apt-get update -qq
      local postgres=postgresql
      [ -z "${CONF[HELOT_DATABASE_URL]:-}" ] || postgres=
      # shellcheck disable=SC2086
      apt-get install -y -qq --no-install-recommends ca-certificates curl tar xz-utils python3 python3-venv nginx \
        redis-server libpango-1.0-0 libpangoft2-1.0-0 libharfbuzz-subset0 fontconfig fonts-noto-core \
        fonts-droid-fallback $postgres > /dev/null
      # Helot runs its own nginx and cache. Ubuntu also starts the packaged ones: stop them if they are new here.
      [ "$had_nginx" = 1 ] || systemctl disable --now nginx > /dev/null 2>&1 || true
      [ "$had_cache" = 1 ] || systemctl disable --now redis-server > /dev/null 2>&1 || true
      ;;
    arch)
      local packages=(ca-certificates curl tar python nginx pango harfbuzz fontconfig noto-fonts ttf-droid)
      [ "$had_cache" = 1 ] || packages+=(valkey)
      command -v node > /dev/null || packages+=(nodejs)
      command -v npm > /dev/null || packages+=(npm)
      [ -n "${CONF[HELOT_DATABASE_URL]:-}" ] || packages+=(postgresql)
      pacman -S --needed --noconfirm --noprogressbar "${packages[@]}" > /dev/null ||
        die "pacman could not install the packages. Bring the system up to date with 'pacman -Syu', then run this again."
      ;;
    alpine)
      local packages=(ca-certificates curl tar python3 nginx nodejs npm pango harfbuzz-subset fontconfig font-noto
        font-noto-khmer font-droid-nonlatin)
      [ "$had_cache" = 1 ] || packages+=(redis)
      [ -n "${CONF[HELOT_DATABASE_URL]:-}" ] || command -v postgres > /dev/null || packages+=(postgresql18)
      apk add --quiet --update-cache "${packages[@]}" ||
        die "apk could not install the packages. Turn on the community repository in /etc/apk/repositories, then run this again."
      ;;
  esac
  python3 -c 'import sys; sys.exit(sys.version_info < (3, 12))' || die "Helot needs Python 3.12 or newer (Ubuntu 24.04 or newer)."
  fc-cache -f > /dev/null 2>&1 || true
  if ! id helot > /dev/null 2>&1; then
    if [ "$OS" = alpine ]; then
      addgroup -S helot
      adduser -S -D -H -h "$STATE_DIR" -s /sbin/nologin -G helot helot
    else
      useradd --system --user-group --home-dir "$STATE_DIR" --shell /usr/sbin/nologin helot
    fi
  fi
}

as_user() { # as_user NAME "shell command". Arch marks service accounts as expired, which su refuses and runuser allows.
  cd /
  if [ "$OS" = alpine ]; then su -s /bin/sh "$1" -c "$2"; else runuser -u "$1" -- /bin/sh -c "$2"; fi
}

make_folders() {
  local files=${CONF[HELOT_FILE_DIR_HOST]}
  install -d -m 755 "$HOME_DIR" "$HOME_DIR/bin" "$HOME_DIR/releases"
  install -d -m 750 -o helot -g helot "$STATE_DIR" "$LOG_DIR"
  install -d -m 700 -o helot -g helot "$STATE_DIR/secrets" "$STATE_DIR/nginx"
  [ -d "$files" ] || install -d -m 700 -o helot -g helot "$files"
  export HELOT_CHECK=$files
  # shellcheck disable=SC2016
  as_user helot 'test -w "$HELOT_CHECK" && test -x "$HELOT_CHECK"' ||
    die "The user 'helot' cannot write to $files. Give it access, or choose another folder."
}

setup_database() {
  [ -z "${CONF[HELOT_DATABASE_URL]:-}" ] || { say "Using the PostgreSQL server in HELOT_DATABASE_URL"; write_settings; return; }
  say "Setting up PostgreSQL"
  case $OS in
    ubuntu) systemctl enable --now postgresql > /dev/null 2>&1 ;;
    arch)
      [ -s /var/lib/postgres/data/PG_VERSION ] ||
        as_user postgres 'initdb -D /var/lib/postgres/data -E UTF8 --locale=C.UTF-8 --auth-local=peer --auth-host=scram-sha-256' > /dev/null
      systemctl enable --now postgresql > /dev/null 2>&1
      ;;
    alpine) # Its service creates the database cluster on first start.
      rc-update add postgresql default > /dev/null
      rc-service --quiet postgresql status > /dev/null 2>&1 || rc-service --quiet postgresql start > /dev/null
      ;;
  esac
  local try taken
  for try in {1..30}; do
    ! as_user postgres 'psql -XAtqc "SELECT 1"' > /dev/null 2>&1 || break
    [ "$try" != 30 ] || die "PostgreSQL did not start."
    sleep 1
  done
  CONF[POSTGRES_HOST]=127.0.0.1
  CONF[POSTGRES_PORT]=$(as_user postgres 'psql -XAtqc "SHOW port"')
  taken=$(as_user postgres "psql -XAtqc \"SELECT 1 FROM pg_roles WHERE rolname = '${CONF[POSTGRES_USER]}'\"")
  if [ "$FIRST" = 1 ] && [ -n "$taken" ]; then
    confirm "PostgreSQL already has a user named ${CONF[POSTGRES_USER]}. Change its password and use it?" n ||
      die "Run the script again and choose another database user."
  fi
  # Saved first: if anything below fails, the next run still knows the password.
  write_settings
  # The password goes through the environment, so it never shows in the process list.
  export HELOT_SQL_DB=${CONF[POSTGRES_DB]} HELOT_SQL_USER=${CONF[POSTGRES_USER]} HELOT_SQL_PASSWORD=${CONF[POSTGRES_PASSWORD]}
  as_user postgres 'psql -Xq -v ON_ERROR_STOP=1' > /dev/null <<'SQL'
\getenv db HELOT_SQL_DB
\getenv role HELOT_SQL_USER
\getenv password HELOT_SQL_PASSWORD
SELECT format('CREATE ROLE %I LOGIN', :'role') WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = :'role') \gexec
ALTER ROLE :"role" PASSWORD :'password';
SELECT format('CREATE DATABASE %I OWNER %I TEMPLATE template0 ENCODING ''UTF8''', :'db', :'role')
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = :'db') \gexec
SQL
  unset HELOT_SQL_DB HELOT_SQL_USER HELOT_SQL_PASSWORD
}

# --- Helot ----------------------------------------------------------------------------------------------------------

fetch_source() {
  RELEASE=$HOME_DIR/releases/$(date +%Y%m%d%H%M%S)
  install -d -m 755 "$RELEASE"
  if [ -n "$SOURCE" ]; then
    say "Copying $SOURCE"
    tar -C "$SOURCE" -cf - core-system database ui/src ui/public ui/docker ui/index.html ui/package.json \
      ui/package-lock.json ui/vite.config.js | tar -C "$RELEASE" -xf -
  else
    say "Downloading $REPO ($REF)"
    curl -fsSL --retry 3 -o "$WORK/helot.tar.gz" "https://codeload.github.com/$REPO/tar.gz/$REF" ||
      die "Could not download '$REF' from github.com/$REPO."
    tar -xzf "$WORK/helot.tar.gz" -C "$RELEASE" --strip-components 1
  fi
  [ -f "$RELEASE/core-system/requirements.txt" ] && [ -f "$RELEASE/ui/package.json" ] || die "That version of Helot is not complete."
  chown -R helot:helot "$RELEASE"
}

node_ready() {
  command -v npm > /dev/null && node -e '
    const [major, minor] = process.versions.node.split(".").map(Number);
    process.exit(major > 22 || (major === 22 && minor >= 12) || (major === 20 && minor >= 19) ? 0 : 1)' 2> /dev/null
}

# Ubuntu's Node.js can be too old to build the UI. This copy is used for the build only, then deleted.
fetch_node() {
  local arch base file
  case $(uname -m) in x86_64) arch=x64 ;; aarch64) arch=arm64 ;; *) die "Install Node.js 22.12 or newer, then run this again." ;; esac
  note "Downloading Node.js $NODE_MAJOR for the build"
  base=https://nodejs.org/dist/latest-v$NODE_MAJOR.x
  curl -fsSL --retry 3 -o "$WORK/SHASUMS256.txt" "$base/SHASUMS256.txt"
  file=$(awk -v end="-linux-$arch.tar.xz" 'index($2, end) { print $2 }' "$WORK/SHASUMS256.txt")
  [ -n "$file" ] || die "Could not find Node.js $NODE_MAJOR for this machine."
  curl -fsSL --retry 3 -o "$WORK/$file" "$base/$file"
  (cd "$WORK" && grep " $file\$" SHASUMS256.txt | sha256sum -c - > /dev/null) || die "The Node.js download is damaged."
  mkdir "$WORK/node"
  tar -xJf "$WORK/$file" -C "$WORK/node" --strip-components 1
  PATH=$WORK/node/bin:$PATH
}

build_release() {
  say "Building Helot (this takes a few minutes)"
  node_ready || { [ "$OS" = ubuntu ] && fetch_node; } || true
  node_ready || die "Node.js 22.12 or newer is needed to build the UI."
  install -d -m 700 -o helot -g helot "$WORK/home"
  # Third-party install scripts run as the helot user, never as root.
  export HELOT_BUILD=$RELEASE HELOT_BUILD_HOME=$WORK/home HELOT_BUILD_PATH=$PATH
  # shellcheck disable=SC2016
  as_user helot 'set -e; umask 022; export HOME="$HELOT_BUILD_HOME" PATH="$HELOT_BUILD_PATH"
    python3 -m venv "$HELOT_BUILD/venv"
    "$HELOT_BUILD/venv/bin/pip" install --quiet --no-cache-dir --disable-pip-version-check -r "$HELOT_BUILD/core-system/requirements.txt"
    cd "$HELOT_BUILD/ui"
    npm ci --no-audit --no-fund --no-progress --no-update-notifier --loglevel=error > /dev/null
    npm run build --silent --no-update-notifier > "$HOME/build.log" 2>&1 || { cat "$HOME/build.log" >&2; exit 1; }
    rm -rf node_modules' || die "The build failed."
  chown -R root:root "$RELEASE"
}

install_command() {
  cat > "$HOME_DIR/bin/helot" <<'COMMAND'
#!/bin/sh
# Helot on this machine. Settings come from /opt/helot/.env each time a service starts.
set -eu
HOME_DIR=/opt/helot
STATE_DIR=/var/lib/helot
SERVICES="helot-redis helot-api helot-ui helot-telegram helot-tax-calendar"

usage() {
  cat <<'EOF'
Usage: helot COMMAND

  status                           Show the services
  restart                          Restart them (after editing /opt/helot/.env)
  stop | start                     Stop or start them
  logs                             Follow the logs
  admin --name NAME --email EMAIL  Add an administrator (asks for a password)
  reset-two-step --email EMAIL     Turn off two-step sign-in for someone who lost their phone
EOF
}

load_env() {
  [ -r "$HOME_DIR/.env" ] || { echo "Cannot read $HOME_DIR/.env. Use sudo." >&2; exit 1; }
  # Values are taken literally: nothing in .env is run or expanded.
  while IFS= read -r line || [ -n "$line" ]; do
    case $line in [A-Z]*=*) ;; *) continue ;; esac
    key=${line%%=*}
    case $key in *[!A-Z0-9_]*) continue ;; esac
    export "$key=${line#*=}"
  done < "$HOME_DIR/.env"
  export PGHOST="$POSTGRES_HOST" PGPORT="$POSTGRES_PORT" PGDATABASE="$POSTGRES_DB" PGUSER="$POSTGRES_USER" PGPASSWORD="$POSTGRES_PASSWORD"
  export HELOT_REDIS_URL="${HELOT_REDIS_URL-redis://127.0.0.1:$REDIS_PORT/0}" HELOT_REDIS_PASSWORD="$REDIS_PASSWORD"
  export HELOT_FILE_DIR="$HELOT_FILE_DIR_HOST" HELOT_TELEGRAM_TOKEN_FILE="$STATE_DIR/secrets/telegram-token"
  export HELOT_TWO_STEP_KEY_FILE="$STATE_DIR/secrets/two-step-key"
  export PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
}

enter_api() {
  RELEASE=$(readlink -f "$HOME_DIR/current")
  cd "$RELEASE/core-system"
}

run_redis() {
  exec redis-server - <<EOF
bind 127.0.0.1
port $REDIS_PORT
requirepass "$REDIS_PASSWORD"
save ""
appendonly no
maxmemory 128mb
maxmemory-policy allkeys-lru
dir $STATE_DIR
EOF
}

run_ui() {
  RELEASE=$(readlink -f "$HOME_DIR/current")
  mkdir -p /run/helot
  temp=$STATE_DIR/nginx
  {
    cat <<EOF
user helot helot;
worker_processes auto;
pid /run/helot/nginx.pid;
error_log stderr;
events { worker_connections 1024; }
http {
    include /etc/nginx/mime.types;
    default_type application/octet-stream;
    sendfile on;
    keepalive_timeout 65;
    server_tokens off;
    # A shared receipt's address carries its access token, so addresses are not logged.
    access_log off;
    client_body_temp_path $temp/body;
    proxy_temp_path $temp/proxy;
    fastcgi_temp_path $temp/fastcgi;
    uwsgi_temp_path $temp/uwsgi;
    scgi_temp_path $temp/scgi;
EOF
    # The same site as the Docker image, on this machine's address, folder and API.
    sed -e "s|listen 80;|listen $HELOT_UI_BIND:$HELOT_UI_PORT;|" -e "s|/usr/share/nginx/html|$RELEASE/ui/dist|" \
      -e "s|\${CRM_API_UPSTREAM}|${CRM_API_UPSTREAM:-127.0.0.1:$HELOT_API_PORT}|" "$RELEASE/ui/docker/nginx.conf.template"
    echo "}"
  } > /run/helot/nginx.conf
  exec nginx -e stderr -c /run/helot/nginx.conf -g 'daemon off;'
}

manage() {
  for service in $SERVICES; do
    if [ -d /run/systemd/system ]; then
      systemctl is-enabled --quiet "$service" 2> /dev/null || continue
      systemctl --no-pager --lines=0 "$1" "$service" || true
    else
      [ -e "/etc/runlevels/default/$service" ] || continue
      printf '%s:' "$service"
      rc-service "$service" "$1" || true
    fi
  done
}

case ${1:-} in
  run)
    load_env
    case ${2:-} in
      redis) run_redis ;;
      ui) run_ui ;;
      # Threads keep the API responsive while large files stream; the timeout covers 1 GB uploads.
      api) enter_api; exec "$RELEASE/venv/bin/python" -m gunicorn --bind "$HELOT_API_BIND:$HELOT_API_PORT" --workers 2 --threads 8 --timeout 300 api.server:app ;;
      telegram) enter_api; exec "$RELEASE/venv/bin/python" -m scripts.telegram_bot ;;
      tax-calendar) enter_api; exec "$RELEASE/venv/bin/python" -m scripts.sync_tax_deadlines --watch ;;
      *) usage >&2; exit 2 ;;
    esac ;;
  python) shift; load_env; enter_api; exec "$RELEASE/venv/bin/python" "$@" ;;
  admin) shift; load_env; enter_api; exec "$RELEASE/venv/bin/python" -m scripts.create_admin "$@" ;;
  reset-two-step) shift; load_env; enter_api; exec "$RELEASE/venv/bin/python" -m scripts.reset_two_step "$@" ;;
  status | start | stop | restart) manage "$1" ;;
  logs) if [ -d /run/systemd/system ]; then exec journalctl -f -n 50 -u 'helot-*'; else exec tail -n 50 -F /var/log/helot/*.log; fi ;;
  help | -h | --help) usage ;;
  *) usage >&2; exit 2 ;;
esac
COMMAND
  chmod 755 "$HOME_DIR/bin/helot"
  install -d -m 755 /usr/local/bin
  ln -sfn "$HOME_DIR/bin/helot" /usr/local/bin/helot
}

add_service() { # add_service NAME "description" user
  local name=$1 description=$2 user=$3
  if [ "$OS" = alpine ]; then
    cat > "/etc/init.d/helot-$name" <<EOF
#!/sbin/openrc-run
description="Helot CRM: $description"
supervisor=supervise-daemon
command=$HOME_DIR/bin/helot
command_args="run $name"
command_user=$user:$user
output_log=$LOG_DIR/$name.log
error_log=$LOG_DIR/$name.log
respawn_delay=3
respawn_max=0
depend() {
	use net
	after net postgresql helot-redis
}
EOF
    chmod 755 "/etc/init.d/helot-$name"
  else
    cat > "/etc/systemd/system/helot-$name.service" <<EOF
[Unit]
Description=Helot CRM: $description
Wants=network-online.target
After=network-online.target postgresql.service helot-redis.service
StartLimitIntervalSec=0

[Service]
User=$user
ExecStart=$HOME_DIR/bin/helot run $name
Restart=always
RestartSec=3
NoNewPrivileges=yes
PrivateTmp=yes
ProtectSystem=full

[Install]
WantedBy=multi-user.target
EOF
  fi
}

switch_service() { # switch_service on|off NAME
  if [ "$OS" = alpine ]; then
    if [ "$1" = on ]; then
      rc-update add "helot-$2" default > /dev/null
      rc-service --quiet "helot-$2" restart
    elif [ -e "/etc/runlevels/default/helot-$2" ]; then
      rc-service --quiet "helot-$2" stop || true
      rc-update del "helot-$2" default > /dev/null
    fi
  elif [ "$1" = on ]; then
    systemctl enable --quiet "helot-$2"
    systemctl restart "helot-$2"
  else
    systemctl disable --quiet --now "helot-$2" 2> /dev/null || true
  fi
}

show_logs() {
  if [ "$OS" = alpine ]; then tail -n 25 "$LOG_DIR/api.log" "$LOG_DIR/ui.log"; else journalctl --no-pager -n 40 -u helot-api -u helot-ui; fi >&2 || true
}

start_services() {
  local try host=${CONF[HELOT_UI_BIND]}
  say "Starting Helot"
  ln -sfn "$RELEASE" "$HOME_DIR/current"
  DONE=1
  add_service redis "cache" helot
  add_service api "API" helot
  add_service ui "web server" root
  add_service telegram "Telegram bot" helot
  add_service tax-calendar "tax deadline updates" helot
  [ "$OS" = alpine ] || systemctl daemon-reload
  switch_service on redis
  switch_service on api
  switch_service on ui
  [ "$host" != 0.0.0.0 ] || host=127.0.0.1
  for try in {1..45}; do
    ! curl -fsS -o /dev/null --max-time 3 "http://$host:${CONF[HELOT_UI_PORT]}/api/health" 2> /dev/null || break
    if [ "$try" = 45 ]; then show_logs; die "Helot did not start. The last log lines are above."; fi
    sleep 1
  done
  switch_service on telegram
  switch_service "$([ "${CONF[HELOT_TAX_CALENDAR]}" = 1 ] && echo on || echo off)" tax-calendar
}

remove_old_releases() { # Keeps the running release and the one before it.
  find "$HOME_DIR/releases" -mindepth 1 -maxdepth 1 -type d -name '20*' | sort -r | tail -n +3 | while IFS= read -r old; do rm -rf "$old"; done
}

create_admin() {
  local admins name email
  admins=$("$HOME_DIR/bin/helot" python -c '
from crm.database import get_connection
with get_connection() as conn:
    print(conn.execute("SELECT count(*) AS n FROM users WHERE role = ?", ("Administrator",)).fetchone()["n"])') || return 0
  [ "$admins" = 0 ] || return 0
  if [ "$YES" = 1 ]; then
    note 'No administrator yet. Add one: sudo helot admin --name "Your Name" --email you@example.com'
    return
  fi
  say "Create the first administrator"
  while :; do
    printf 'Full name: ' >&2; IFS= read -r name <&3 || return 0
    printf 'Email address: ' >&2; IFS= read -r email <&3 || return 0
    ! "$HOME_DIR/bin/helot" admin --name "$name" --email "$email" <&3 || return 0
    confirm "Try again?" y || { note 'Later: sudo helot admin --name "Your Name" --email you@example.com'; return 0; }
  done
}

main() {
  while [ $# -gt 0 ]; do
    case $1 in
      --yes | -y) YES=1 ;;
      --ref) [ $# -gt 1 ] || die "--ref needs a branch or tag."; REF=$2; shift ;;
      --source) [ $# -gt 1 ] || die "--source needs a folder."; SOURCE=$(cd "$2" && pwd) || die "No such folder: $2"; shift ;;
      --help | -h) usage; return ;;
      *) usage >&2; die "Unknown option: $1" ;;
    esac
    shift
  done
  [ "$(id -u)" = 0 ] || die "Run this as root, for example with sudo."
  detect_system
  # The script itself may arrive on standard input (curl | bash), so answers are read from the terminal.
  if [ "$YES" = 0 ]; then { exec 3< /dev/tty; } 2> /dev/null || die "There is no terminal to ask questions on. Use --yes."; fi
  trap cleanup EXIT
  FIRST=1
  [ ! -f "$ENV_FILE" ] || FIRST=0
  load_settings
  if [ "$YES" = 0 ]; then
    ask_settings
    check_settings
    confirm "Install Helot on this machine now?" y || { DONE=1; echo "Nothing was changed."; return; }
  else
    check_settings
  fi

  install_packages
  WORK=$(mktemp -d)
  chmod 755 "$WORK"
  make_folders
  fetch_source
  build_release
  setup_database
  install_command
  start_services
  remove_old_releases
  create_admin

  local shown=${CONF[HELOT_UI_BIND]}
  [ "$shown" != 0.0.0.0 ] || shown=$(python3 -c '
import socket
with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as probe:  # Sends nothing; only picks the outgoing address.
    probe.connect(("192.0.2.1", 9))
    print(probe.getsockname()[0])' 2> /dev/null || echo 127.0.0.1)
  say "Helot is running"
  note "Open:      http://$shown:${CONF[HELOT_UI_PORT]}"
  note "Settings:  $ENV_FILE (then: sudo helot restart)"
  note "Services:  sudo helot status | restart | logs"
}

# Everything runs from here, so a download cut short runs nothing.
main "$@"
