# Build

## Docker

[compose.yml](../compose.yml) builds the API and PostgreSQL images by default. Run the following command from the project root.

~~~sh
docker compose build
~~~

For the SQLite review images, use `docker compose --env-file deploy/test.env -f compose.yml -f compose.test.yml build`.

[compose.run.yml](../compose.run.yml) starts the prebuilt images using the same tags and pulls Redis. Set the PostgreSQL and Redis passwords before starting the stack. [Deployment guide](deployment.md)

~~~sh
docker compose -f compose.run.yml up -d --no-build
~~~

The API listens on `http://127.0.0.1:5001`. PostgreSQL data is stored in the `pgdata` volume. Serve the UI with npm from `ui/`.

Use these commands to create containers and start them later.

~~~sh
docker compose -f compose.run.yml create --no-build
docker compose -f compose.run.yml start
~~~

Both files use the same default image tags. You can override them with `SHALOM_API_IMAGE` and `SHALOM_DB_IMAGE`. The optional `docker-ui` profile uses `SHALOM_UI_IMAGE`. Use the same values for the build and run commands.

## Local build

Run the API from `core-system/` using Python 3.11 or newer. The default configuration selects SQLite test mode.

```sh
python3 -m api
```

The API also supports Flask when the dependencies in `requirements.txt` are installed. When serving the API directly on port 5000, set `VITE_API_TARGET=http://127.0.0.1:5000` for the UI command.

In a separate terminal, run the UI from `ui/`:

```sh
npm ci
npm run lint
npm run build
npm run preview
```

Vite prints the preview URL and proxies requests to the local API. See the [root README](../README.md) for seeded accounts.
