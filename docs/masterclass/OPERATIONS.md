# AI in Compliance masterclass — operator runbook

## Architecture (Cloudflare)
| Piece | Where |
|---|---|
| Public page | `ai-compliance-masterclass-2026/` → https://axioma-corp.com/ai-compliance-masterclass-2026/ |
| Registration API | `functions/api/masterclass/register.js` (Cloudflare Pages Function) |
| Back-office API | `functions/api/masterclass/admin/[[path]].js` (Bearer `ADMIN_TOKEN`) |
| Back-office UI | `/masterclass-admin/` (noindex, no-store, frame-deny) |
| Database (system of record) | Cloudflare D1 `axioma-masterclass-2026` (binding `MASTERCLASS_DB`) |
| Email | Microsoft Graph `sendMail` as info@axioma-corp.com (app-only) |
| Deploy | `scripts/deploy.sh preview` · `scripts/deploy.sh production` (asks for YES) |

The Pages project `axioma-website` uses **direct upload** (no Git integration). Preview deployments are protected by Cloudflare Access.

## Registration lifecycle
1. **payment_pending** — form submitted, reference issued (`AIC26-XXXXXX`), acknowledgment emailed. Not a seat.
2. **paid_confirmed** — operator records the payment in the back office. The server decides the final rate:
   AWG 275 only if registered and paid by 6 Nov 2026 23:59 AST **and** within the first 15 paid early-bird seats. Otherwise AWG 375. All fees exclude 7% BBO/BAZV/BAVP; enter the **tax-inclusive** amount received (e.g. AWG 294.25 / 401.25), and any shortfall is shown as a warning.
3. Then click **SEND CONFIRMATION**. This is only possible after payment is recorded.
4. **waitlisted** — automatic once `CAPACITY` is set and paid seats reach it; also settable manually.
5. **cancelled / refunded** — manual, with a note. Paid records can't be reverted to pending.

Consultation follow-up: **SEND CONSULT FOLLOW-UP** appears only for registrants who ticked the consultation box. Marketing opt-in is stored separately and is never used automatically.

## Daily routine
1. Open `/masterclass-admin/`. Get the token from Keychain: `security find-generic-password -a axioma -s "AXIOMA masterclass admin token (preview)" -w` (a separate "(production)" token is created at launch).
2. Reconcile bank/Zoho receipts against references, then **RECORD PAYMENT** → **SEND CONFIRMATION**.
3. Export CSV for attendance and certificates. Exports contain personal data: store them only in AXIOMA SharePoint and delete local copies after use.

## One-time setup still required
### A. Microsoft Graph sender (needs Entra ID admin)
1. Entra admin center → App registrations → New: `AXIOMA Website Mailer` (single tenant). Note the client ID and tenant ID, plus the **Enterprise application** object ID.
2. Certificates & secrets → New client secret (12 months; diary the expiry).
3. Do **not** add a tenant-wide Graph `Mail.Send` permission. Scope sending to info@ only with Exchange RBAC for Applications:
   ```
   Connect-ExchangeOnline
   New-ServicePrincipal -AppId <client-id> -ObjectId <enterprise-app-object-id> -DisplayName "AXIOMA Website Mailer"
   New-ManagementScope -Name "Website Mailer - info only" -RecipientRestrictionFilter "PrimarySmtpAddress -eq 'info@axioma-corp.com'"
   New-ManagementRoleAssignment -App <client-id> -Role "Application Mail.Send" -CustomResourceScope "Website Mailer - info only"
   Test-ServicePrincipalAuthorization -Identity <client-id> -Resource info@axioma-corp.com
   ```
4. (Steps renumbered.)
5. Put the secrets in Cloudflare yourself, so they never pass through chat:
   ```
   wrangler pages secret put GRAPH_TENANT_ID --project-name axioma-website --env preview
   wrangler pages secret put GRAPH_CLIENT_ID --project-name axioma-website --env preview
   wrangler pages secret put GRAPH_CLIENT_SECRET --project-name axioma-website --env preview
   ```
   Repeat without `--env preview` for production.

### B. DNS/SPF (recommended before launch)
The current SPF record is `v=spf1 include:secureserver.net include:sender.zohoinvoice.com ~all`. It does **not** include Microsoft 365 (`include:spf.protection.outlook.com`), and DMARC is `p=none`. Add the Microsoft include, and confirm DKIM is enabled for axioma-corp.com in Microsoft 365 Defender, so acknowledgments don't land in spam.

### C. Before publication
- Remove `<meta name="robots" content="noindex, nofollow">`, the draft bar and every `TBC` tag in `ai-compliance-masterclass-2026/index.html`.
- Set `CAPACITY` and `VENUE_LABEL` in `wrangler.toml`. Set production secrets `ADMIN_TOKEN`, `RATE_LIMIT_SALT` and the Graph secrets.
- Add the page to `sitemap.xml` and link it from `/courses`.
- `scripts/deploy.sh production`.

## Privacy and retention (proposed, needs approval)
- Registration records: 24 months after the event, then delete or anonymise. Invoices are kept per statutory requirements in Zoho, not in D1.
- Access/dietary notes: clear within 30 days after the event (`UPDATE registrations SET access_request = NULL WHERE event_code = 'AIC-2026-11';`).
- Rate-limit table: hashed IPs, auto-pruned.
- No card data, ID documents or biometrics are ever collected by this site.

## Test data
Records whose full name starts with `TEST` are flagged `is_test = 1`. They are excluded from counts, early-bird allocation and exports unless "include test" is ticked, and can be deleted from the back office.
