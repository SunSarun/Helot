# Helot CRM — Frontend UI

<p align="left">
  <img src="src/assets/logo.webp" alt="Shalom Solution Co., Ltd" width="72" />
</p>

React + Vite + Tailwind CSS v4 frontend for **Shalom Solution CRM**.

## Theme & Brand Assets

- **Brand plum**: `#401457` (buttons, links, selection), with a plum gradient sidebar (`#45175E` to `#2C0C3D`)
- **Gold accent**: `#ECB84E` (sidebar badges, the current page marker)
- **Canvas**: `#F8F5F2`, a warm porcelain; cards are white
- **Palette**: every colour is a token in `src/index.css` (light) and `src/appearance.css` (dark). Use token classes such as `bg-surface`, `text-muted` or `bg-brand`, because Tailwind's default colours are switched off. See [Theming and dark mode](../docs/system_design.md#theming-and-dark-mode).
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

Choose **English**, **ខ្មែរ**, or **简体中文** on the sign-in page, from the globe in the top bar, or in **Settings**. The Khmer and Simplified Chinese dictionaries are in `src/locales/`. The production build includes both dictionaries and locally hosted [Noto Sans Khmer](https://github.com/notofonts/khmer) and [Noto Sans SC](https://fonts.google.com/noto/specimen/Noto+Sans+SC) fonts.

### Fonts

`public/fonts/noto-sans-sc-ui.woff2` is Noto Sans SC cut down to the characters the interface uses. After adding Chinese text, rebuild it, or the new characters appear in a system font. Download `ofl/notosanssc/NotoSansSC[wght].ttf` from [google/fonts](https://github.com/google/fonts/tree/main/ofl/notosanssc) into a folder of its own, then run the script from the repository root with the API image's fontTools:

```sh
docker run --rm --network none --user "$(id -u):$(id -g)" -v "$PWD/ui:/ui" -v "/path/to/font-folder:/font:ro" \
  helot-crm-api:latest python -I /ui/scripts/subset-chinese-font.py '/font/NotoSansSC[wght].ttf'
```

It prints how many characters the file holds and its size, and stops if the source font lacks one. The Khmer file already holds the whole Khmer block.

`/tg` is the Telegram Mini App entry. Inside Telegram, the app adds bottom tabs and uses Telegram's Back button. See the [deployment guide](../docs/deployment.md#telegram-mini-app).

## Environment Variables

- `VITE_API_TARGET` — API origin for the Vite proxy (default: `http://127.0.0.1:5001`).
- `VITE_API_BASE` — API base path used by the browser (default: `/api`).

Both are read from the project-root `.env`, like every other setting (see `../.env.example`). A value set in the shell wins.

See the full [Developer Guide](../docs/developer-guide.md) and [User Guide](../docs/user-guide.md) in `../docs/`.
