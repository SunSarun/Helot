# Build

## Docker

[compose.yml](../compose.yml) defines builds for the UI, API, and PostgreSQL images. Run the following command from the project root to build all three.

~~~sh
docker compose --profile postgres build
~~~

Use `docker compose build` to build just the UI and API for local SQLite testing.

[compose.run.yml](../compose.run.yml) starts the prebuilt images using the same tags.

~~~sh
docker compose -f compose.run.yml up -d --no-build
~~~

Open `http://127.0.0.1:8080`. The default API uses the SQLite database in the `shalom_data` volume. PostgreSQL is optional and requires connection settings from the [deployment guide](deployment.md).

Use these commands to create containers and start them later.

~~~sh
docker compose -f compose.run.yml create --no-build
docker compose -f compose.run.yml start
~~~

Both files use the same default image tags. You can override them with `SHALOM_UI_IMAGE`, `SHALOM_API_IMAGE`, and `SHALOM_DB_IMAGE`. Use the same values for the build and run commands.

## Local build

Run the API from `core-system/` using Python 3.11 or newer. The default configuration selects SQLite test mode.

```sh
python3 -m api
```

The API also supports Flask when the dependencies in `requirements.txt` are installed.

In a separate terminal, run the UI from `ui/`:

```sh
npm ci
npm run lint
npm run build
npm run preview
```

Vite prints the preview URL and proxies requests to the local API. See the [root README](../README.md) for seeded accounts.
