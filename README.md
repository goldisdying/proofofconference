# Proof of Conference

Bitcoin conference directory. This rebuild is a static Astro site that deploys on Vercel.

## Add or update a conference

1. Edit `src/data/conferences.json`.
2. Run `npm run validate`.
3. Commit. The next build regenerates the homepage card, detail page, speaker index, sitemap entry, and Event JSON-LD.

Required fields: `id`, `slug`, `path` (`/conferences/{slug}.html`), `name`, `dateLabel`, `startDate`, `endDate`, `active`.

## Local development

```bash
npm install
npm run dev
```

## Production build

```bash
npm run build
npm run check:links
```

Vercel detects Astro automatically. `vercel.json` keeps the Astro framework preset and preserves legacy URLs.
