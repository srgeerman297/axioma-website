# axioma-corp.com — how this repo works

Static site on **Cloudflare Pages**. It is not WordPress: the old WordPress install only still serves images, which `_redirects` sends to `69700.us8.myftpupload.com`.
- Pages project: `axioma-website`. It uses direct upload, with no Git integration. GitHub: `srgeerman297/axioma-website`.
- Working branch: `feat/ai-compliance-masterclass`. Use conventional commits (`feat:`, `fix:`, `docs:` …). **Never push unless Stephen asks.**

## Structure
- **Main pages** (home, about, name, compliance, risk-management, audit, fintech, solutions, case-studies, case-artificial-intelligence, courses, faq, contact, privacy-statement) are **static HTML built by Astro from `site/`**. Edit them there:
  - `site/src/pages/<page>.astro`: the page markup. It was converted on 2026-11-28 from the live design-tool pages by `site/tools/convert-bundles.mjs`, and the look is unchanged. Edit these files directly; re-running the converter would overwrite hand edits.
  - `site/src/layouts/Base.astro`: shared `<head>` (title, description, canonical, Open Graph/Twitter tags, JSON-LD for the organization and the page) and the script tags.
  - `site/src/site.config.mjs`: company facts used in metadata and structured data, plus `bookingUrl` (see Booking below).
  - `site/src/styles/`: `page-*.css` (the original per-page styles), `hover.css` (hover states), `global.css`.
  - `site/public/assets/site/js/`: the effect scripts kept from the original pages (preloader on the homepage only, WhatsApp button, sensor cursor, HUD with the mobile menu, tilt, parallax), plus `page-index.js` (3D hero and card tilt), `page-contact.js` (the enquiry form) and `page-faq.js` (the accordion).
  - `site/public/embed/coverage.html`: the coverage map shown in an iframe on the homepage.
  - `site/src/pages/og/[slug].png.ts` + `site/src/og/card.mjs`: **Satori share images**, `/og/<page>.png` at 1200×630, generated at build time. The headline for each page is in the `CARDS` table. House rules are applied: typed AXIOMA wordmark, the services line set as tracked type between thin rules, and info@ directly under the website.
  - New main page: add `site/src/pages/<name>.astro` (copy an existing one), a `CARDS` entry, a CSP line in `_headers` and a `sitemap.xml` entry.
- **Root `*.html` design-tool bundles**: legacy. The build no longer serves them for the 14 main pages. Their content lives on in `site/`. Unpublished edits in later commits (the ACU case study, the Web3Forms contact form) were not carried over; port them into `site/` if Stephen wants them live. `map-jurisdictions.html` is still a plain root page.
- `scripts/patch-preloader|footer|risk-intelligence|biometric-intelligence|nav|contact-form.mjs`: legacy. They edited the bundle pages before the conversion and are kept for reference (`tests/site-patches.test.mjs` still checks them), but they are no longer in the build.
- **Section folders**: each is plain HTML with its own CSS.
  - `ai-compliance-masterclass-2026/`: masterclass.css/js.
  - `masterclass-admin/`: the back office.
  - `press/`: press.css/js.
  - `managed-finance/`: mf.css/js plus the 30 s promo video.
  - `risk-intelligence/`: ri.css. Also loads masterclass.css and mf.css/mf.js.
  - `biometric-intelligence/`: bi.css. Also loads masterclass.css and mf.css/mf.js. Has a 60 s video and `.vtt` captions.
- `functions/api/masterclass/`: Pages Functions. `register.js` takes public sign-ups; `admin/[[path]].js` is the back-office API.
- `functions/api/contact.js`: the contact-page enquiry endpoint. It emails info@ through the same Graph mailer (reply-to = enquirer), stores nothing except a hashed-IP rate-limit row, and has no third-party form service. Validation and the email template live in `src/contact/enquiry.js`.
- `src/masterclass/`: `config.js` (event, venue, pricing and payment constants), `email.js`, `store.js` (D1), `validate.js`.
- `assets/img/` (WebP copies of every image the old WordPress host used to serve), `assets/docs/` (service booklets), `assets/vendor/` (three.js 0.160.0, same bytes as the unpkg copy), `assets/axioma-preloader.mp4` (replaces the 1 MB GIF), `404.html`, `favicon.ico`.
- Other folders:
  - `migrations/`: D1 schema.
  - `docs/masterclass/OPERATIONS.md`: the operator runbook.
  - `design/`: design sources (og image, press kit). These are not deployed.
  - `tests/`.

## Build (`scripts/build-dist.sh` → `dist/`)
Only what this script copies goes live.

- **With `BASE_REF=<commit>`** (how production is built):
  - The root pages, `_redirects`, `robots.txt`, `sitemap.xml` and `assets/` come from that commit.
  - It adds sitemap lines for the masterclass, press, managed-finance, risk-intelligence and biometric-intelligence pages, and copies `_headers` from the working tree.
  - It copies `LIVE_OVERRIDES` (default `courses.html`) from the working tree, plus named assets: the wordmark, og-aic26, `axioma-preloader.mp4`, `assets/press|img|docs|vendor/`, `404.html` and `favicon.ico`.
- **Without `BASE_REF`**: everything comes from the working tree.
- **In both cases**:
  1. It copies these section folders: `ai-compliance-masterclass-2026 masterclass-admin press managed-finance risk-intelligence biometric-intelligence`.
  2. It runs `patch-assets.mjs` on the section pages: old WordPress image URLs become `/assets/img/*.webp`. The build fails if a page references an old-host file with no local copy; convert it into `assets/img/` (cwebp, sized to how it displays) first.
  3. It builds `site/` with Astro and copies `site/dist/` over `dist/`, so the 14 main pages, `/og/` and `/embed/` come from Astro. On a fresh checkout it runs `npm ci` in `site/` first. The Astro build takes about 40 s, most of it the share images.
- `patch-courses.mjs` and `patch-courses-venue.mjs` are **one-off source patches**: they rewrite `courses.html` in the repo and are not build steps.

## Deploy
- Always use `scripts/deploy.sh preview|production`. It builds `dist/` first. **Never run `wrangler pages deploy .`**, because it would upload repo tooling and docs.
- Wrangler lives at `/Volumes/AXIOMA 4tb/claude code folder/Tools/wrangler/node_modules/.bin/wrangler`. You can override it with `WRANGLER=`.
- **Preview**: `BASE_REF=12c2d00 scripts/deploy.sh preview` goes to branch alias `masterclass-preview`, which sits behind Cloudflare Access. It uses the preview D1 database. Always preview and check a change there first. Use the same `BASE_REF` as production so the preview matches what will go live.
- **Local check without the Access sign-in**: build `dist/`, then start the `axioma-website-wrangler` server in the workspace `.claude/launch.json`, which runs `wrangler pages dev dist` on port 8792. It applies `_headers`, `_redirects`, `404.html` and the Functions. There are no Graph secrets locally, so the contact form shows its email fallback.
- **Production**: `BASE_REF=12c2d00 scripts/deploy.sh production`. It asks you to type `YES`. **Stephen runs this himself**; Claude prepares the change, previews it, then checks the live site afterwards.
- Live base is commit `12c2d00`. Later commits to root pages are **deliberately not live**:
  - the ACU case study (`9110272`, `5791994`: case-studies, case-artificial-intelligence, sitemap, PDF)
  - the Web3Forms contact form switch (`d907d70`: contact.html)
  - Only Stephen decides whether they go live. To put a reviewed root page live, add it to `LIVE_OVERRIDES` rather than moving `BASE_REF`.

- **Never request a new `/assets/` address on the live site before it has been deployed.** Before deploy, the old site answers with a copy of the homepage. Cloudflare then caches that answer under the `/assets/*` one-year `immutable` header, and the real file stays hidden until the cache is purged (this happened on 2026-11-28). Check new files on the preview or local server, and check the live site only after Stephen confirms the deploy. If a live asset is wrong, purge that URL in the Cloudflare dashboard (Caching → Configuration → Custom purge), or ship it under a new file name.

## Booking
- "Book a consultation" (homepage), "Request a scoping call" (risk, compliance, audit and FinTech pages) and the two booking buttons on Solutions carry `data-booking`. Their href is `booking('<old target>')` from `site/src/site.config.mjs`.
- To switch them to Microsoft Bookings, set `bookingUrl` to the public Bookings page URL Stephen gives you. They then open it in a new tab. Rebuild, preview, and ask Stephen to deploy.

## Professional Academy 2027 (/courses)
- Source: the programme brief v09 (28 Nov 2026, management draft) and `AXIOMA_2027_Website_Handoff.md`. The calendar is `site/src/components/Academy2027.astro`, fed by `site/src/data/academy-2027.json`; the track filter is `site/public/assets/site/js/page-courses-v2.js`.
- The JSON holds public fields only. Never add the internal marketing targets, the private 18 June reserve date or an IFRS course (MC-05 is retired).
- Only records with `status: "draft"` are listed. MC-06 (crypto, joint delivery) is `pending_partner_approval` and stays hidden until Stephen confirms written partner approval.
- Fees and the Academy package price are final (Stephen, 28 Nov 2026): never call them proposed or provisional on the page. `showFees` switches them on or off. Fees are shown excluding 7% BBO/BAZV/BAVP (added to the invoice), as for the 2026 masterclass; no tax-inclusive totals on the page.
- The registration, cancellation and refund terms (`#academy-terms`) follow the 2026 AI in Compliance masterclass terms (Stephen, 28 Nov 2026): cancel by email at least 3 business days before for a full refund, no refund later, full refund if AXIOMA cancels. The early-bird rule (first 10 paid seats or until 14 days before) is from the 2027 brief.
- Online registration is OPEN (Stephen, 28 Nov 2026: "Build and open it"). It reuses the 2026 masterclass system: same D1 table, bank transfer, mailer and back office. Each session is its own `event_code` (`ACAD27-IA-01` … and `ACAD27-PKG` for the full Academy), references are `AX27-XXXXXX`, so 2026 records are never touched and no migration was needed.
  - Rules: `src/academy/config.js` (reads the same JSON as the page). `ACADEMY_REGISTRATION_OPEN` is the switch. Early bird = first 10 PAID seats per session, payment received by 14 days before (end of day, Aruba time); decided when payment is recorded. Payment, cancellation and online sign-up close 3 business days before (weekdays only; Aruba public holidays are NOT counted). The package follows IA-01's dates. Group discounts are applied by hand in the back office. No capacity or waitlist is set for 2027 sessions.
  - Endpoint `functions/api/academy/register.js`; emails `src/academy/email.js` (location "To be determined and shared"; bank details only in the email); form in `Academy2027.astro` + `site/public/assets/site/js/page-courses-v2.js`.
  - Back office `/masterclass-admin/`: the course picker at the top switches between the 2026 masterclass (default) and each 2027 session. The admin API takes `?event=<code>`; `GET events` lists them. Payment uses the 2027 rule for `ACAD27-` records. `ACADEMY_LOCATION_LABEL` (optional var) fills the location in paid confirmations once the venue is known.
  - `/assets/*` is cached for a year: when a page script changes, give it a new file name (that is why the courses script is `page-courses-v2.js`).
  - Local end-to-end test: launch config `axioma-website-wrangler-d1` (:8793) runs with a throwaway local D1 (`--persist-to` a scratch folder; apply the migration there with `wrangler d1 migrations apply axioma-masterclass-2026 --local --persist-to <dir>`). The plain `axioma-website-wrangler` (:8792) has no database binding, so registrations there return 503.
- `tests/academy-registration.test.mjs` runs the endpoint and the back office against a real SQLite copy of the schema (Node's built-in `node:sqlite`), plus pricing, deadlines and email content.
- `tests/academy-2027.test.mjs` checks the data (ids, weekdays, allowed months, no internal notes) and the built page.

## AXIOMA Intelligence sign-up (/intelligence/, LIVE since 6 Dec 2026)
- One-screen landing page for social posts and ads: headline, first name, email, consent tick. `intelligence/` (index + `confirm/` + `unsubscribe/`, intelligence.css/js; reuses masterclass.css and mf.css). Stephen wants it as simple as possible: do not add sections back.
- Double opt-in: `POST /api/intelligence/subscribe` stores a `pending` row and emails a confirm link (from info@). The `/intelligence/confirm/` page needs a button press, so mail scanners that open links cannot subscribe anyone. A personal invitation link (`/intelligence/?i=<token>`) fills in the name and address and subscribes at once, but only for that address. Tokens are AES-GCM with `NEWSLETTER_SECRET`; without the secret, invitation links are ignored and everyone gets double opt-in. Generate links: `NEWSLETTER_SECRET=… node scripts/intelligence-invite-links.mjs people.csv > links.csv` (the output holds personal data: keep it out of git).
- Table `intelligence_subscribers` (`migrations/0002_…`, same D1 database), consent wording and version stored per person, audit trail in `audit_log`. Unsubscribe: `/intelligence/unsubscribe/?u=` (also accepts RFC 8058 one-click POST). Retention as promised in privacy statement section 11: pending removed after 30 days, unsubscribed after 2 years (purged on about 5% of sign-ups); unsubscribing clears last name, organisation and job title.
- Back office: NEWSLETTER SUBSCRIBERS CSV button (`GET /api/masterclass/admin/intelligence/export.csv`), confirmed subscribers only, with each person's unsubscribe link for the mailing tool.
- Privacy statement: new section 11 "AXIOMA Intelligence newsletter"; later sections renumbered 12–14; last updated 06 Dec 2026.
- Before going live (Stephen's steps): apply migration 0002 to preview, then production D1; set the `NEWSLETTER_SECRET` secret for production (if invitation links are wanted); preview; deploy. Preview status (6 Dec 2026): table created in the preview D1 (by `d1 execute --file`, because the preview's migration log wrongly lists 0001 as unapplied), `NEWSLETTER_SECRET` set for preview only, stored in Keychain as `axioma-newsletter-secret-preview`. Production (6 Dec 2026): table created in the production D1 the same way, own `NEWSLETTER_SECRET` set (Keychain `axioma-newsletter-secret-production`), deployed by Stephen. Never mix the two secrets. `tests/intelligence.test.mjs` covers the flow.

## Checking the main pages
- `cd site && node tools/compare-screens.mjs [old] [new]` takes full-page screenshots of every main page at desktop and phone width, with motion off, on the live site and on a local build (`axioma-website-wrangler` on :8792), and reports the share of pixels that differ. The output in `site/tools/compare-out/` is git-ignored. It uses the installed Google Chrome, headless.
- `tests/astro-pages.test.mjs` checks the built pages: readable HTML, metadata, share images, no inline scripts, structured data, the FAQ and contact markup, and the booking fallbacks.

## Adding a new section
Each new section needs all four of these:
1. Its own folder, reusing the shared CSS/JS (mf.css/mf.js, masterclass.css).
2. An entry in the `cp -R` list in `build-dist.sh`.
3. A CSP block in `_headers`. Copy an existing `/risk-intelligence/*` block. Baseline headers (nosniff, referrer, permissions, HSTS) come from the `/*` block, so don't repeat them: Pages joins duplicates with a comma. The main bundle pages each have their own CSP line at the bottom of `_headers`, and a new root page needs one too.
4. `sitemap.xml`, plus the `grep -q … || sed` line in `build-dist.sh` that adds the entry to the BASE_REF sitemap.

Links to the section from bundle pages are added by a build-time `patch-*.mjs`, wired into `build-dist.sh`.

## Masterclass back end ("AI in Compliance", held 19 Nov 2026)
- **Venue**: The Meeting Room, Dakota Shopping Paradise, Avenida Milo Croes 51, Unit 16, Oranjestad. It is set in `config.js` (`venueLines`, `venueLabel`, `directionsUrl`). The optional `VENUE_LABEL` env var overrides it in confirmation emails.
- **Status (2026-11-28)**: the event has been held. The public page shows it as held, with no form or prices. Public registration is **closed**: `REGISTRATION_OPEN = false` in `src/masterclass/config.js` makes `/api/masterclass/register` answer 410 before anything is read or stored. The back office and existing registrations are unchanged. Reopen registration only on Stephen's instruction.
- **Prices**: AWG 275 early bird (first 15 paid seats, paid by 6 Nov), AWG 375 regular, plus 7% BBO/BAZV/BAVP. The server decides the rate when payment is recorded.
- **D1 databases** (binding `MASTERCLASS_DB`): production `axioma-masterclass-2026` (`ab16c6c5-a628-477b-8b78-d7449f77101c`); preview `axioma-masterclass-2026-preview` (`639457bb-…`). Test sign-ups never mix with real ones.
- **Test records**: names starting with `TEST` are flagged `is_test`. AIC26-9XRJ76 is a test registration.
- **Admin**: `/masterclass-admin/`, using a Bearer `ADMIN_TOKEN`. The token is in Keychain; see OPERATIONS.md.
- **Email**: Microsoft Graph, through the Entra app "AXIOMA Website Mailer". It is limited to sending as info@axioma-corp.com.
- **Secrets**: set with `wrangler pages secret put`, never committed: `ADMIN_TOKEN`, `RATE_LIMIT_SALT`, `GRAPH_TENANT_ID`, `GRAPH_CLIENT_ID`, `GRAPH_CLIENT_SECRET`. Vars live in `wrangler.toml`; `CAPACITY` and `VENUE_LABEL` are not set.

## Tests
- Run `node --test tests/*.test.mjs` (pricing rules, venue in emails and on the courses page, the contact endpoint, and the build patches run on a temporary copy of the site).
- Node won't import `functions/**/*.js` directly, because there is no package.json `"type"`. `tests/contact.test.mjs` loads a `.mjs` copy instead. On Node 24, `node --test tests/` fails because it does not accept a bare directory.
- Run the tests before every commit that touches `src/`, `functions/` or `courses.html`.

## Do-nots (without Stephen's explicit instruction)
- Never change prices, registrations, payment statuses, production D1 records, env vars, secrets or the Pages/DNS configuration.
- Never email registrants, and never trigger confirmation or follow-up sends.
- Never deploy to production, push, or move `BASE_REF`.
- Never print bank details on public pages. They appear only in the acknowledgment email.

## Brand and copy rules
- Write in plain English.
- Stephen's signatory line: Stephen Richard Geerman MSc CIA CISA, Managing Director.
- Put info@axioma-corp.com directly under www.axioma-corp.com wherever both appear.
- Marketing names the team's CIAs, CISAs **and** CPAs.
- No stock photos of people.
- Nothing over the AXIOMA logo: no glow, overlay or effect. The typed wordmark uses 0.18em letter spacing.
- The services line is tracked type with thin blue rules, never filled chip boxes.
- Risk Intelligence page: under RISK, no prices, no licence claims for Aruba, launches 18 Jan 2027.
- Biometric Intelligence page: under FINTECH, no prices, no partner names.
- When testing, keep Stephen's apps in the background: don't bring windows to the front.
