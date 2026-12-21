# Helot CRM — Frontend UI

<p align="left">
  <img src="src/assets/logo.webp" alt="Shalom Solution Co., Ltd" width="72" />
</p>

React + Vite + Tailwind CSS v4 frontend for **Shalom Solution CRM**.

## Theme & Brand Assets

- **Primary Plum**: `#3F1458` / `#401457`
- **Canvas**: `#F8F7FA`
- **Teal Accent**: `#0F6B66`
- **White Sidebar Logo**: [`public/logo-white.png`](public/logo-white.png)
- **Plum Brand Logo**: [`src/assets/logo.webp`](src/assets/logo.webp)

## Scripts

```bash
npm install      # Install dependencies
npm run dev      # Start Vite
npm run build    # Build production bundle into dist/
npm run preview  # Preview the production build through the same API proxy
```

Open the URL printed by Vite. Both `dev` and `preview` proxy requests to the independently running API at `127.0.0.1:5001` by default. The UI displays a service unavailable page if the API health check fails and restores the current route when it recovers. The [deployment guide](../docs/deployment.md) covers starting the PostgreSQL backend and the packaged UI.

Choose **English**, **ខ្មែរ**, or **简体中文** in **Settings**. The Khmer and Simplified Chinese dictionaries are in `src/locales/`. The production build includes both dictionaries and locally hosted [Noto Sans Khmer](https://github.com/notofonts/khmer) and [Noto Sans SC](https://fonts.google.com/noto/specimen/Noto+Sans+SC) fonts.

`/tg` is the Telegram Mini App entry. Inside Telegram, the app adds bottom tabs and uses Telegram's Back button. See the [deployment guide](../docs/deployment.md#telegram-mini-app).

## Environment Variables

- `VITE_API_TARGET` — API origin for the Vite proxy (default: `http://127.0.0.1:5001`).
- `VITE_API_BASE` — API base path used by the browser (default: `/api`).

See the full [Developer Guide](../docs/developer-guide.md) and [User Guide](../docs/user-guide.md) in `../docs/`.
