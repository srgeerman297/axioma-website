# axioma-corp.com — how this repo works

Static site on **Cloudflare Pages**. It is not WordPress: the old WordPress install only still serves images, which `_redirects` sends to `69700.us8.myftpupload.com`.
- Pages project: `axioma-website`. It uses direct upload, with no Git integration. GitHub: `srgeerman297/axioma-website`.
- Working branch: `feat/ai-compliance-masterclass`. Use conventional commits (`feat:`, `fix:`, `docs:` …). **Never push unless Stephen asks.**

## Structure
- **Root `*.html`**: the main pages (home, about, compliance, risk-management, audit, fintech, courses, …).
  - All of them except `map-jurisdictions.html` are **design-tool bundles**: the page HTML lives inside `<script type="__bundler/template">` as a JSON string with `</` written as `</`, and there is a gzip `__bundler/manifest`.
  - **Do not edit these by hand.** Change them with a patch script that parses the JSON, checks that it re-encodes identically, edits it and re-encodes it. Copy the pattern in `scripts/patch-*.mjs`.
  - Nav links inside the bundles use the old `Axioma X.dc.html` names, which `_redirects` maps to the real pages.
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
  2. It runs these build-time patches on `dist/`. All of them are idempotent and abort if the markup changes.
     - `patch-preloader.mjs`: shows the animated preloader on the homepage only.
     - `patch-footer.mjs`: adds the PRESS link to every footer.
     - `patch-risk-intelligence.mjs`: adds card 07 and a link bar on risk-management, and a strip item on the homepage.
     - `patch-biometric-intelligence.mjs`: adds card 06 and a link bar on fintech, and a strip item on the homepage.
     - `patch-assets.mjs`: rewrites old WordPress image/PDF URLs to `/assets/img/*.webp` and `/assets/docs/`, loads three.js from `/assets/vendor/`, labels the leadership photos and hides decorative stock slots from screen readers. The build fails if a page references an old-host file that has no local copy: convert it into `assets/img/` (cwebp, sized to how it displays) first.
     - `patch-nav.mjs`: removes the dead "08 LOGIN" nav link.
     - `patch-contact-form.mjs`: makes the contact form post to `/api/contact`, adds the Service and Island fields, and offers a pre-filled email if sending fails.
     - `patch-preloader.mjs` also swaps the GIF for the MP4, skips the preloader for reduced-motion users, and shortens its timings (0.9 s minimum, 4 s ceiling).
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

## Adding a new section
Each new section needs all four of these:
1. Its own folder, reusing the shared CSS/JS (mf.css/mf.js, masterclass.css).
2. An entry in the `cp -R` list in `build-dist.sh`.
3. A CSP block in `_headers`. Copy an existing `/risk-intelligence/*` block. Baseline headers (nosniff, referrer, permissions, HSTS) come from the `/*` block, so don't repeat them: Pages joins duplicates with a comma. The main bundle pages each have their own CSP line at the bottom of `_headers`, and a new root page needs one too.
4. `sitemap.xml`, plus the `grep -q … || sed` line in `build-dist.sh` that adds the entry to the BASE_REF sitemap.

Links to the section from bundle pages are added by a build-time `patch-*.mjs`, wired into `build-dist.sh`.

## Masterclass back end ("AI in Compliance", held 19 Nov 2026)
- **Venue**: The Meeting Room, Dakota Shopping Paradise, Avenida Milo Croes 51, Unit 16, Oranjestad. It is set in `config.js` (`venueLines`, `venueLabel`, `directionsUrl`). The optional `VENUE_LABEL` env var overrides it in confirmation emails.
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
