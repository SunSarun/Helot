# Build and run

Commands in this guide run from the repository root unless noted. The default Compose project runs a PostgreSQL API and offers an optional Docker UI profile. For environment setup and production-readiness limits, see [Deployment](deployment.md).

## Image versions

Every project image build creates a version tag and a `latest` tag pointing to the same image. `HELOT_VERSION` sets the build version (default `0.1.0`) and the OCI `org.opencontainers.image.version` label. `.env` lists it empty, so give it on the command line for each release, as below. The runtime uses `latest` by default; the Telegram and tax-calendar workers share the API image.

| Image | Initial version | Default runtime tag |
| --- | --- | --- |
| API and workers | `helot-crm-api:0.1.0` | `helot-crm-api:latest` |
| UI | `helot-crm-ui:0.1.0` | `helot-crm-ui:latest` |
| PostgreSQL with CRM schema | `helot-crm-postgres:0.1.0` | `helot-crm-postgres:latest` |

Build all three with an explicit release version:

```sh
HELOT_VERSION=0.1.0 docker compose --profile docker-ui build core-system db ui
```

For the next release, increment `HELOT_VERSION`, for example to `0.1.1`. Build only the changed services when appropriate; each built service updates its own `latest` alias. Keep earlier version tags for selecting an older image. Versions are supplied through Compose build arguments; raw `docker build` requires `--build-arg HELOT_VERSION=...` and explicit `-t` tags. The Dockerfiles' standalone version default is also `0.1.0`.

Set `HELOT_IMAGE_TAG=0.1.0` in the environment or ignored `.env` to run that version instead of `latest`. This applies to the API, workers, UI and PostgreSQL together. Existing full image overrides `HELOT_API_IMAGE`, `HELOT_UI_IMAGE` and `HELOT_DB_IMAGE` take precedence. Selecting an older image does not reverse database schema changes.

Build with `compose.yml` and run with `compose.run.yml`. Build destinations use `HELOT_VERSION`; runtime selection uses `HELOT_IMAGE_TAG`. Keeping these separate means a pinned runtime tag is not overwritten when building a different release.

These project images use `pull_policy: never`, so local `latest` starts use the images already built here. Build them before starting the runtime. For images hosted in your own registry, pull them explicitly before starting with full image overrides. Redis (`redis:8.4-alpine`, override `HELOT_REDIS_IMAGE`) and Stalwart (`stalwartlabs/stalwart:v1`, override `HELOT_STALWART_IMAGE`) keep their upstream version tags. Helot's release number identifies the CRM packaging and is separate from PostgreSQL's engine version.

Compose's [additional build tags](https://docs.docker.com/reference/compose-file/build/#tags) produce both aliases; Dockerfile labels record the version inside each image.

## Build backend images

Copy `.env.example` to the ignored project-root `.env` and set `POSTGRES_PASSWORD` and `REDIS_PASSWORD` in it, then build only the backend images:

```sh
docker compose build core-system db
```

Start the built API, PostgreSQL, and Redis images without triggering another build:

```sh
docker compose -f compose.run.yml up -d --no-build --wait core-system db redis
```

The API listens on `127.0.0.1:5001` by default. PostgreSQL data lives in the `pgdata` volume. The UI can run through npm or as a separate Docker image.

## Build the optional Docker UI

Build only the UI and start it after the API is already healthy. `--no-deps` avoids restarting backend dependencies during a UI-only update.

```sh
docker compose --profile docker-ui build ui
HELOT_UI_PORT=8081 docker compose --profile docker-ui -f compose.run.yml up -d --no-build --no-deps ui
```

The UI binds to `127.0.0.1:8081` for that command. The default is `127.0.0.1:8080`. Set `HELOT_UI_BIND` only when a deliberate host binding is needed.

## Run the frontend in development

```sh
cd ui
npm ci
npm run dev -- --host 127.0.0.1 --port 8081
```

Other UI commands are `npm run lint`, `npm run build`, and `npm run preview`. Vite proxies API requests to `http://127.0.0.1:5001`; set `VITE_API_TARGET` in the root `.env` to use another API.
