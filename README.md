# Proof of Conference

Bitcoin conference directory. This rebuild is a static Astro site that deploys on Vercel.

## Add or update a conference

1. Edit `src/data/conferences.json`.
2. Run `npm run validate`.
3. Commit. The next build regenerates the homepage card, detail page, speaker index, sitemap entry, and Event JSON-LD.

Required fields: `id`, `slug`, `path` (`/conferences/{slug}`), `name`, `dateLabel`, `startDate`, `endDate`, `active`.

Optional field: `addedAt` (`YYYY-MM-DD`) is the date the conference was first added to the directory. The homepage **Recently Added** filter uses it to sort upcoming events newest-first.

Optional hotel button override: set `hotelUrl` (and optionally `hotelLabel`) on a conference to replace the default Stay22 “Hotels near the venue” button. The Sovereign Summit editions use `https://thesovereignsummit.com/hotel` with the label `Exclusive hotel room rate`.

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

Vercel detects Astro automatically. `vercel.json` keeps the Astro framework preset and preserves legacy URLs. The static `dist/` output and the `/api/*` serverless functions are served together: pages stay static, and form posts go to `api/submit-event.js`, `api/submit-speaker.js`, `api/contact.js`, and `api/booking-request.js`.

## Form delivery

`/submit-event/`, `/submit-speaker/`, `/contact`, and the Neil Jacobs booking modal post to `/api/submit-event`, `/api/submit-speaker`, `/api/contact`, and `/api/booking-request`. Those handlers validate the payload, drop honeypot and timing spam, and then:

1. POST a structured JSON payload to `POC_WEBHOOK_URL` only when both `POC_WEBHOOK_URL` and `POC_WEBHOOK_SECRET` are set. The request uses `Content-Type: application/json` and `Authorization: Bearer …`.
2. If either environment variable is missing, forward the validated submission to the existing Formspree endpoints so the live forms keep working and never return 401 before the secret is added.

Speaker booking requests also attach four signed one-click reply links and a ready-to-send HTML email. Speakers can tap Yes, Let's set up a call, I need more information, or No, not available. Those links open `/api/booking-response?token=...`, which verifies a 30-day HMAC token and forwards a `booking_response` webhook.

No webhook secrets belong in this repository.
