# Dayspring Seraphic Church — website

Built with [Astro](https://astro.build). Deployed on Vercel (`vercel.json`).

```bash
npm install
npm run dev      # http://localhost:4321
npm run build    # outputs to dist/
```

## Where things live

| What | Where |
|---|---|
| Church facts (service times, branches, phone, socials, announcement strip) | `src/data/site.ts` — edit here only |
| Colours, fonts, spacing (design system) | `src/styles/global.css` |
| Top bar (back arrow, LIVE badge, menu) / footer | `src/components/Header.astro`, `Footer.astro` |
| Homepage | `src/pages/index.astro` |
| Plan-your-visit page | `src/pages/visit.astro` |
| Photos (auto-resized to WebP at build) | `src/assets/photos/` |
| Old pages not yet rebuilt | `public/` — served at their original URLs |

## Brand
- Orange `#FF6600`, purple `#423E61`, gold `#FFC93C` (logo)
- Headings: Libre Baskerville (web version of Baskerville Old Face). Body: DM Sans.
- Text on orange must be dark (white on `#FF6600` fails contrast).

## Live stream
No API key needed. During service windows (set in `site.ts`, Lagos time) the player loads
`youtube.com/embed/live_stream?channel=…`; otherwise it loads the channel's uploads playlist.
