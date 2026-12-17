# Shalom Solution CRM — Frontend UI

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
npm run dev      # Start Vite and the local CRM API
npm run build    # Build production bundle into dist/
npm run preview  # Preview the production build through the same API proxy
```

Open the URL printed by Vite. Both `dev` and `preview` reuse a running local CRM API or start it through Python. The [core-system configuration](../core-system/config.toml) selects the database. The default test profile uses SQLite and the sample accounts listed in the root README.

Choose **English**, **ខ្មែរ**, or **简体中文** in the header or on the sign-in page. The browser remembers your selection. The Khmer and Simplified Chinese dictionaries are in `src/locales/`. The production build includes both dictionaries and locally hosted [Noto Sans Khmer](https://github.com/notofonts/khmer) and [Noto Sans SC](https://fonts.google.com/noto/specimen/Noto+Sans+SC) fonts.

## Environment Variables

- `VITE_API_TARGET` — Use an already-running API instead of starting the local SQLite API.
- `SHALOM_PYTHON` — Python executable used for automatic startup (default: `python3`).
- `VITE_API_BASE` — API base path used by `src/context/CrmContext.jsx` (default: `/api`).

See the full [Developer Guide](../docs/developer-guide.md) and [User Guide](../docs/user-guide.md) in `../docs/`.
