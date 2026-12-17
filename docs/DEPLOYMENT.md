# Deployment

This is the phase-by-phase procedure for putting the monorepo on the hosts named in the architecture plan. It covers the public firm website, the client portal, accounting connectors, year-end tools, and AI features.

Nothing in this repository creates a hosting project or starts a subscription. Do the steps below only after Stephen approves the specific project or charge. A callout that says **Needs Stephen's approval** sits immediately above every step that spends money or creates a project, including a free one.

Prices were checked against vendor pages in November 2026. They are **estimates in US dollars, before tax**. Confirm the current price on the vendor's site before approving anything. A quiet month can sit at the low end. Usage, storage, and extra seats move the high end.

The Phase 1 architecture note ([docs/adr/0001-architecture.md](adr/0001-architecture.md)), threat model ([docs/threat-model.md](threat-model.md)), and local runbook ([docs/runbooks/local-development.md](runbooks/local-development.md)) are already on `main`. This guide does not replace them. Local setup stays in the runbook and the root [README](../README.md).

Firm name, tagline, and contact details are edited only in `apps/web/config/firm.ts`. This guide does not repeat them.

## What the code can deploy today

The repository contains Phase 1 and the Phase 2 secure client portal (see the Phase 2 section below). The portal is implemented in the tree; it is not deployed until the Phase 2 go-live checks pass.

- `apps/web` — Next.js 15 public site, including contact and consultation forms, and the portal screens behind `/portal/*` with the `/api/portal/*` BFF routes.
- `services/api` — Django 5 API: `/health/`, `POST /api/contact/`, `POST /api/bookings/`, the portal identity, clients, documents, messaging, tasks, audit and tax-rules endpoints, editable tax rules, and Django admin. `services/api/config/settings/base.py` reads the firm identity through `services/api/config/firm.py`.
- `packages/brand` — colour and type tokens the site imports.
- `infra/render.yaml` — a free-tier Render blueprint for the API service. It does not create a database. Postgres is Neon, and `DATABASE_URL` is set by hand.
- `infra/vercel.json` — a blueprint of install commands and static security headers. Vercel does not load it from `infra/`. The live headers come from `apps/web/middleware.ts` and `apps/web/next.config.ts`.

`QuickBooksConnector`, `XeroConnector`, and `CsvConnector` raise `NotImplementedError`. There is no Sage package yet. The host allow-list for QuickBooks, Xero, and Sage is already in `services/api/integrations/base.py`. Phase 2 is implemented: identity with invite-only accounts, email verification, password reset, Argon2id, TOTP (`pyotp`) plus hashed recovery codes, passkeys (`py_webauthn`), custom lockout (5 failures, then 15 minutes — `django-axes` is not installed), server-side sessions with a 30-minute idle timeout, DRF throttling, and step-up password checks for factor changes; tenant-scoped clients with PostgreSQL row-level security (`clients/migrations/0002_row_level_security.py`); encrypted document storage on Cloudflare R2 (SSE plus AES-GCM/Fernet envelope encryption via `FIELD_ENCRYPTION_KEY`); messaging, tasks, appointments, and an append-only audit log. Still absent: a Sentry SDK, a job runner (`django-q2`), and an AI client.

Later phases below say what to deploy **after that phase is merged**. Do not point a production domain at a feature the code does not have.

## Cost summary

Estimates, November 2026, before tax. "Preview" means a non-production trial. "Production" means the practice is sending real visitors or real clients to it.

| Phase | What is live | Preview estimate | Production estimate |
|---|---|---|---|
| 1. Firm website | Public site and enquiry API | **$0–2 / month.** Vercel Hobby, the Render free web service, and Neon free are $0. A domain is about $1 / month if bought now ($10–15 / year). | **About $28 / month.** Vercel Pro $20, Render Starter web $7, Neon free $0, domain about $1, email $0 on a free tier. Neon Launch only if a free limit is hit. |
| 2. Client portal | Identity, documents, messages, tasks, audit | Do not put client data on the free tiers. | **About $28–30 / month.** Same compute as Phase 1 production. Neon stays free unless a limit is hit. Cloudflare R2 and Sentry stay on free tiers at this volume. |
| 3. Accounting connectors | QuickBooks first, then Xero, Sage, and CSV | Provider sandboxes are $0. | **About $28–31 / month.** No routine monthly fee for the provider APIs. A short token-refresh cron is about $0–1. Neon stays free unless a limit is hit. |
| 4. Year-end tools | Workpapers, tax computations, PDFs, reminders | — | **About $28–40 / month.** The extra over Phase 3 is a larger Render web instance if PDF rendering needs it. Neon Launch usage only if a free compute or storage limit is hit. There is no fixed database size to buy. No e-sign vendor is chosen. |
| 5. AI features | Opt-in assistance on one client's data | Do not send client ledgers to a consumer chatbot plan. | **About $40–80 / month** at low volume. The extra **$10–40** is AI usage and can jump in a busy month. |

The production line for Phases 1–3 is about **$28 / month** if the site is on Vercel Pro, the API is on Render Starter, Neon stays on the free tier, and AI is still off. Do not add Render's workspace Pro plan ($25 / workspace) or Cloudflare Pro to hit that number. Those are separate purchases. Neon Launch is also a separate approval, and only after a free-tier limit is actually hit. Launch has no monthly minimum.

## Rules that apply to every phase

1. Stephen approves the project or the spend first. Free projects count.
2. Production deploys come from `main` after the CI and Security workflows are green.
3. Preview and production use different Neon branches. A pull-request preview never receives production secrets.
4. Secrets are generated on the operator's machine, stored in the host's secret UI and a password manager, and never committed. `.env` stays gitignored.
5. The browser talks to Next.js only. `API_URL` is server-side. Do not create a `NEXT_PUBLIC_` alias for it.
6. Leave `infra/render.yaml` on `plan: free` until a reviewed change is approved. A Blueprint sync applies the file and can start billing if the plans are raised there.
7. The public name, address, phones, and partner details in `firm.ts` are the real firm identity. The live origin is set in `firm.url`. Keep any production `NEXT_PUBLIC_SITE_URL` override aligned with it, with no trailing slash. Do not copy the firm details into any other file. CI rejects copies.

Generate secrets with:

```bash
python3 -c "import secrets; print(secrets.token_urlsafe(48))"
```

Use a separate value for `DJANGO_SECRET_KEY` and for `BFF_SHARED_SECRET`.

---

## Phase 1 — Firm website

### What gets deployed

- The public pages: home, about, services, industries, insights, property opportunities, tax calendar, contact, book a consultation, privacy, terms, cookies, and the client-login placeholder.
- The Next.js routes `POST /api/contact/` and `POST /api/bookings/`, which proxy to Django.
- The Django service: health check, enquiry storage, rate limit, Turnstile check, and notification email addressed to the mailbox in `firm.ts`.
- Django admin at the non-default path in `ADMIN_URL`, for reading enquiries and maintaining tax rules. The login page on the site does not accept a password.

The contact form and the consultation form both need the API. If the API cannot be reached, both forms explain the failure and show an email link.

### Prerequisites

- Stephen's approval for each project below.
- A GitHub account that can read this repository. CI on `main` is green.
- Node.js 22 and Python 3.12 available locally if you need to reproduce a failure. The hosts pin these (Vercel Node 22; Render `PYTHON_VERSION` `3.12.3` in the blueprint).
- The public wording in `firm.ts` agreed, including the mailbox that will receive enquiries.
- Supply approved property details and photos using the [listing schema in the README](../README.md#property-listings).
- Resolve the confirmation markers in the privacy notice and terms. Check the deployed Turnstile widget's pre-clearance setting against the cookie notice.
- A decision that this deployment is either a non-commercial preview (Hobby + free Render) or the commercial launch (Pro + paid Render). A firm site used to advertise the practice is commercial. Vercel's Hobby terms (section 4, updated 19 October 2026) allow personal or non-commercial use only, and Vercel may pause a commercial Hobby deployment.

### Vercel

> **Needs Stephen's approval.** Creating the Vercel project, connecting GitHub, and any later move from Hobby to Pro ($20 / month). Do not click Create, and do not start the Pro trial, until he agrees. A 14-day Pro trial is a new team and still needs that approval.

1. In Vercel, add a project and import this GitHub repository. Framework preset: Next.js.
2. Set **Root Directory** to `apps/web`.
3. Enable **Include source files outside of the Root Directory in the Build Step**. The site imports `@accounts/brand` from `packages/brand`, and the npm lockfile and workspaces field live at the repository root. With this switch off, the build cannot see them.
4. Set the Node.js version to 22.x.
5. Set the commands so they run from the repository root, where `package-lock.json` lives. With Root Directory `apps/web`, the shell starts in that folder:
   - Install command: `cd ../.. && npm ci`
   - Build command: `cd ../.. && npm run build --workspace @accounts/web`
   - Leave the output directory empty. Vercel manages the Next.js output.

   `infra/vercel.json` records the same commands without the `cd` (`npm ci` and `npm run build --workspace @accounts/web`). Use that form only if the install working directory is the repository root. Do not copy that file onto the app to "add CSP". It has no content-security policy. The nonce policy is set per request in `apps/web/middleware.ts`. A static CSP header would drop the nonce.
6. Add the environment variables in the Phase 1 table below to **Production**. For **Preview**, use the dev API and a Turnstile widget that allows `*.vercel.app`, not the production secret set.
7. Deploy and open the `*.vercel.app` URL. Confirm a page renders and the response includes the headers in the security checklist.
8. Use the live origin in `firm.url` for any production `NEXT_PUBLIC_SITE_URL` override, with no trailing slash. Redirect the apex to `www` if it is not already. `NEXT_PUBLIC_*` values are baked in at build time, so changing the variable requires a redeploy. If the domain records ever need to be recreated, Vercel shows them. Use the host people already use.

**Hobby and Pro.** Hobby is $0 and is acceptable for a personal technical preview. It is the wrong plan for the firm's public site. Pro is $20 / month for one deploying seat and includes $20 of usage credit; extra deploying seats are $20 each; usage past the credit is billed. A brochure site should stay inside the credit. Viewer seats are free. Budget for Pro before the commercial launch, as a separate approval from creating the project.

### Neon

> **Needs Stephen's approval.** Creating the Neon account and the project, even on the free plan. Also needs approval, separately, before moving that project to Launch. Launch has no monthly minimum, but it meters compute and storage. Do not click Create until he agrees.

Postgres is Neon (neon.tech). Render does not host the database. Prices below were checked against Neon's plans page in November 2026.

1. Create a Neon project in a region close to the Render service. Use **AWS eu-central-1 (Frankfurt)** unless the Render service is somewhere else. The Render region should match (Frankfurt on Render). Confirm both dashboards. A distant region adds latency on every request.
2. Leave the project on the **Free** plan. It is $0. It includes 100 CU-hours per project per month, 1 GB of storage per project, and scale to zero after 5 minutes idle. It does not expire after 30 days. Move to **Launch** only if a free limit is hit, and only after the separate approval. Launch has no monthly minimum: compute is about **$0.106 / CU-hour**, storage about **$0.35 / GB-month**. There is no Render Postgres line item.
3. In the Neon console, open **Connect** for the production branch (`production` when the project was created in the console, `main` when it was created with the API or CLI). Copy two strings for the same database and role:
   - **Pooled** (connection pooling on). The host contains `-pooler`. This is `DATABASE_URL` on Render. It must include `sslmode=require`.
   - **Direct** (connection pooling off). The host has no `-pooler`. This is `DIRECT_DATABASE_URL` on Render.
4. Keep `channel_binding=require` when Neon includes it. The parameter ties SCRAM authentication to the TLS session. Production settings pass the query string through to psycopg 3, which accepts it, and they also set `sslmode=require` when the URL omits it. If a client errors with an unknown `channel_binding` option, remove only that parameter and keep `sslmode=require`.
5. Create a **separate Neon branch** for staging and previews. Give that branch its own pooled URL and its own direct URL. The production Render service uses the production branch. A preview or staging API uses the other branch. A pull-request preview never receives the production URL. Do not copy production enquiries into the preview branch.
6. Store both URLs in the password manager, with the branch name next to them. They are secrets. They do not go in git.

**Migrations.** `python manage.py migrate` runs in the Render build, before the new release starts. The build command sets `DATABASE_URL` to `DIRECT_DATABASE_URL` for that command when the direct string is present. Django takes a session advisory lock, and Neon's pooler is PgBouncer in transaction mode, which does not support that lock. Do not run migrations through the pooled host. A failed migration fails the deploy and leaves the previous release in place. The Phase 1 migration only creates tables. Later phases must not assume a destructive migration can be rolled back by redeploying the old code; restore first (see Backups).

**What production settings do with the URL.** `config.settings.prod` parses `DATABASE_URL` with `dj-database-url` (`ssl_require=True`). It sets `CONN_MAX_AGE` to 300 seconds and `CONN_HEALTH_CHECKS` to true, because a free Neon compute suspends after 5 minutes and drops open connections. When the host contains `-pooler.`, it sets `DISABLE_SERVER_SIDE_CURSORS`, which Django requires for PgBouncer transaction pooling. The running service uses the pooled URL. The migrate command uses the direct URL, so cursors stay available for that process.

**Backups.** Neon point-in-time restore (instant restore) is the first copy. On the free tier the history window is **6 hours**, capped at **1 GB** of changes, and it is not charged. That window is too short to be the only backup. Schedule a `pg_dump` **at least daily** while the project is on the free tier. Use the **direct** connection string. Encrypt the file (`gpg --symmetric --cipher-algo AES256`), store it outside Neon and outside git, and keep the passphrase in the password manager. Once R2 exists (Phase 2), upload the ciphertext to the private backup bucket. On Launch the history window can be extended up to 7 days (the default is 1 day, about $0.20 / GB-month of retained history). Keep the dump even then.

Restore drill, before calling production ready, and again each quarter:

1. Create a **new** Neon branch from a timestamp inside the history window, or restore a `pg_dump` into a new branch. Do not rewind the production branch. Instant restore on the live branch would roll production back.
2. From a shell that is not the production web service, connect with the new branch's direct URL and run `SELECT count(*) FROM contact_enquiry;`.
3. Delete that branch when the count matches what you expect.
4. Write down the date. A backup that has never been restored is not yet a backup.

### Render

> **Needs Stephen's approval.** Creating the Render workspace and applying `infra/render.yaml`, even on the free web plan. The free web service sleeps. Also needs approval, separately: moving the web service to Starter (about $7 / month). Do not upgrade the Render workspace itself to Pro ($25 / month). Before you confirm a Blueprint sync, read the plan. This file no longer declares a Render database. If an older sync created `accounts-concern-db`, do not let the sync delete it until Neon has a copy and Stephen approves the deletion.

1. Create or open a Render workspace on the free Hobby workspace plan.
2. New → Blueprint. Point it at this repository and at `infra/render.yaml`.
3. The file creates one resource: web service `accounts-concern-api`, Python, **free** plan, root directory `services/api`. It does not create a database.
4. Put the service in the **same region as the Neon project**. Frankfurt on Render matches Neon AWS eu-central-1. Confirm the region list in the dashboard.
5. The blueprint sets `PYTHON_VERSION` `3.12.3`, `DJANGO_SETTINGS_MODULE` `config.settings.prod`, `WEB_CONCURRENCY` `2`, `ADMIN_URL` `manage-internal/`, `RESEND_TIMEOUT` `10`, and a generated `DJANGO_SECRET_KEY`. `DATABASE_URL` and `DIRECT_DATABASE_URL` are `sync: false` secrets. Paste them from the Neon step. `config.settings.prod` refuses to boot if `DJANGO_SECRET_KEY` is shorter than 32 characters, `ALLOWED_HOSTS` is empty or malformed, `DATABASE_URL` is empty, `TURNSTILE_SECRET_KEY` is empty or is Cloudflare's published test secret, or the Resend settings below are missing. Fill the `sync: false` variables before expecting a healthy service:
   - `DATABASE_URL` — the Neon **pooled** string, including `sslmode=require` and, when Neon shows it, `channel_binding=require`.
   - `DIRECT_DATABASE_URL` — the Neon **direct** string for the same branch. The build uses it for `migrate`. If it is empty, the build falls back to `DATABASE_URL`, which is the wrong host once pooling is on. Set both.
   - `ALLOWED_HOSTS` — the hostname Render assigns, usually `accounts-concern.onrender.com`, with no scheme, no port, no trailing slash and no spaces. Boot fails on a malformed entry, because Django would otherwise answer every request with HTTP 400 while the deploy looks healthy. Add a custom API hostname only if you create one.
   - `TURNSTILE_SECRET_KEY` — the real secret from the Turnstile step below.
   - `BFF_SHARED_SECRET` — the same value as on Vercel. At least 32 characters; production refuses shorter values.
   - `CSRF_TRUSTED_ORIGINS` — exact public site origin(s), comma-separated, for example `https://www.practice.invalid`, plus the API origin if admin forms post directly. Required: the portal BFF forwards the browser `Origin` and Django rejects unsafe methods whose origin is not listed.
   - `DEFAULT_FROM_EMAIL` — a sender address on the domain verified in Resend. `website@localhost` aborts boot.
   - `RESEND_API_KEY` — the API key from the Resend dashboard. The API refuses to boot without it. Never put it in git.
6. Build command, already in the blueprint: `pip install -r requirements.txt && python manage.py collectstatic --noinput && DATABASE_URL="${DIRECT_DATABASE_URL:-$DATABASE_URL}" python manage.py migrate`. The build runs `migrate` against `DIRECT_DATABASE_URL` when it is set, because Neon's pooler cannot serve the migration advisory lock. Start command: `gunicorn config.wsgi:application --bind 0.0.0.0:$PORT --workers ${WEB_CONCURRENCY:-2} --timeout 60 --access-logfile -`. Health check: `/health/`.
7. The first successful deploy applies `contact.0001_initial` (enquiry and rate-limit tables). The reserved apps have no migrations yet. Confirm in the shell with `python manage.py showmigrations`.
8. Open `https://<render-host>/health/`. Expect `{"status":"ok","database":"ok"}`. `/` returns the service name and the health path. There is no browser UI on this host.
9. Create the first admin user in the Render shell, not in a committed fixture: `python manage.py createsuperuser`. The password validators require at least 12 characters. Store the password in the password manager.
10. Put the Render origin in Vercel's `API_URL` with no trailing slash, then redeploy Vercel.

**Free development versus paid production.** Leave the committed blueprint on `plan: free` for a disposable dev service. For production, after the separate approval, use a Starter web service rather than editing the committed plan in place:

- Web: Starter instance, about $7 / month, always on, in the same region as Neon (Frankfurt when Neon is eu-central-1).
- Do not commit `plan: starter` until that change is approved, because the next Blueprint sync would apply it.
- Two gunicorn workers (`WEB_CONCURRENCY` `2`) can exhaust a 512 MB instance. If the service restarts or fails its health check under memory pressure, set `WEB_CONCURRENCY` to `1` and redeploy. Each worker holds its own connection to the Neon pooler.
- Neon free still scales to zero after 5 minutes with no queries, even when the Render service is awake. The first request after suspend is slower. Launch can disable scale to zero; that is part of the Launch approval, not a Render setting.

The API process reads `apps/web/config/firm.ts` from the git checkout (`services/api/config/firm.py`). Render's native Python runtime clones the whole repository and sets the working directory to `services/api`, so that path resolves. If a future image copies only `services/api`, set `FIRM_CONFIG_PATH` to the absolute path of `firm.ts`; the API fails closed with an error naming that variable when the file cannot be read. Check this with the contact smoke test after the first deploy.

### Other services

> **Needs Stephen's approval.** Buying the domain, and creating the Cloudflare account (DNS, proxy, WAF, and a Turnstile widget). Cloudflare's free plan and Turnstile have no monthly fee. The domain is about $10–15 / year for a typical `.com`. A Ghana ccTLD is priced by its registrar; check that price before approving it. Also needs approval: the email account at Resend, even on the free tier.

**Domain and Cloudflare DNS / WAF.**

The site is already live at the origin in `firm.url`. Use the steps below to repair DNS, not to register a second name. Registering any other domain still needs approval.

1. Register a domain only after approval. Start at the registrar's published price. Use the host in `firm.url`.
2. Create a free Cloudflare account and add the domain. Use the free plan. Do not buy Cloudflare Pro unless an attack shows the free WAF is not enough; that is a new approval.
3. Set the apex and `www` to the records Vercel displays. Proxied (orange-cloud) is appropriate. SSL/TLS mode: **Full (strict)**.
4. Leave the Render hostname off the marketing site. The API does not need a public vanity name for Phase 1. If you add one later, proxy it only after the origin certificate is valid, and add the name to `ALLOWED_HOSTS` and `CSRF_TRUSTED_ORIGINS`.
5. Before cutover, lower the record TTL to 300 seconds so a rollback is not stuck behind a long cache. Raise it again once the smoke test passes.

**Turnstile, real keys.** The values in `.env.example` are Cloudflare's published always-pass test keys. Production settings refuse the test secret, so the free Render blueprint will not boot with them. The web build will keep the test site key if you do not replace `NEXT_PUBLIC_TURNSTILE_SITE_KEY` at build time.

1. In the same Cloudflare account, Turnstile → add a widget. Widget mode: managed.
2. Hostnames: the production site, and `*.vercel.app` only if previews must pass the challenge. A production widget that lists only the real domain will fail closed on preview URLs, which is what you want.
3. Put the site key on Vercel and the secret key on Render. Redeploy **both**. Turning the keys in the dashboard is not enough for the site key, because Next.js inlines `NEXT_PUBLIC_*` during `npm run build`.
4. Submit the contact form once and confirm the challenge succeeds. Submit again with the test secret still on the server only if you are on a non-production settings module. The blueprint uses `config.settings.prod`, which will not start with the test secret.

**Email.** Django's production settings use the Resend HTTP backend (`config.email_backends.ResendEmailBackend`). They read `RESEND_API_KEY`, `RESEND_BASE_URL` (optional, defaults to `https://api.resend.com`), `RESEND_TIMEOUT` (defaults to 10 seconds), and `DEFAULT_FROM_EMAIL`. Production refuses to boot when the API key is missing, the base URL is not HTTPS, the timeout is outside 1–60 seconds, or the from-address is still `website@localhost`. That check is what stops an enquiry from being stored and then returned as 502 because no provider is configured. A 502 after a healthy boot means Resend rejected the send; the enquiry row is still kept. Do not announce the site until a smoke-test email arrives.

Resend is the provider:

| Provider | Free tier (estimate, Nov 2026) | When it starts costing |
|---|---|---|
| Resend | 3,000 emails / month, 100 / day | Pro from about $20 / month for 50,000 emails. Needs approval. |

1. Create the account after approval. Verify the sending domain. Copy the SPF and DKIM records Resend shows into Cloudflare. Do not invent the record values.
2. Add a DMARC TXT record at `_dmarc`. Start with `p=none` and a mailbox you read. Move to `p=quarantine` after legitimate mail is delivered for a couple of weeks.
3. Set `DEFAULT_FROM_EMAIL` to an address on that verified domain. The recipient is the email in `firm.ts`, which can be a different mailbox.
4. Create an API key in the Resend dashboard and set `RESEND_API_KEY` on Render. `RESEND_TIMEOUT` defaults to 10 seconds. No SMTP host, port, username or password is needed. The API sends through Resend's HTTP API, and the call sites use Django's normal `EmailMessage` interface.

**Sentry.** Not in this phase's code. The app never reads `SENTRY_DSN`. Creating a Sentry project now would be an empty account. Wait until the SDK is merged, then approve the free developer project. Confirm the current free quota on sentry.io before relying on it.

**R2, Intuit, Xero, Sage, and an AI provider** are not used in Phase 1. Do not create them yet.

### Environment variables

Use [the web template](../apps/web/.env.example) and [the API template](../services/api/.env.example) as operator checklists. "Read today" means the current process will use the value. Generate secrets with the command at the top of this guide.

**Vercel**

| Variable | Value | Read today |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | Optional override for canonical URLs, the sitemap, robots, JSON-LD and Open Graph. In production use the origin in `firm.url`, with no trailing slash. | Yes. Baked in at build. |
| `API_URL` | Render origin, no trailing slash. | Yes. Server only. |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Real Turnstile site key. | Yes. Baked in at build. The test site key is a public demo key. |
| `BFF_SHARED_SECRET` | Shared with Render. | Yes. Without it, Django does not trust the visitor IP forwarded by Next.js, and the rate limit buckets the Render-side address instead. |

**Render**

| Variable | Value | Read today |
|---|---|---|
| `DJANGO_SETTINGS_MODULE` | `config.settings.prod` (set by the blueprint) | Yes |
| `DJANGO_SECRET_KEY` | Generated by the blueprint. Keep it. Rotating it changes IP hashes and resets the rate-limit window. | Yes |
| `DATABASE_URL` | Neon pooled string for this environment's branch. Host contains `-pooler`. Includes `sslmode=require`. Keep `channel_binding=require` when Neon shows it. Not from the blueprint. | Yes |
| `DIRECT_DATABASE_URL` | Neon direct string for the same branch. No `-pooler` in the host. Used only by `migrate` in the build. | Yes, at build. Django does not read it at runtime. |
| `ALLOWED_HOSTS` | Render hostname, comma-separated if you add another. No scheme, port, path or spaces. | Yes. Empty or malformed aborts boot. |
| `TURNSTILE_SECRET_KEY` | Real secret | Yes. The test secret aborts boot. |
| `BFF_SHARED_SECRET` | Same value as Vercel | Yes |
| `DEFAULT_FROM_EMAIL` | Verified sender. `website@localhost` aborts boot. | Yes |
| `ADMIN_URL` | `manage-internal/` (blueprint). Never `admin` or `admin/`. | Yes. `admin` aborts boot. |
| `ADMIN_ALLOWED_IPS` | Optional comma-separated IPs that may open the admin | Yes. Empty means any host that can reach Render. |
| `CSRF_TRUSTED_ORIGINS` | `https://<render-host>` so the admin login form can post | Yes |
| `CORS_ALLOWED_ORIGINS` | Leave empty. The browser does not call Django. | Yes |
| `EMAIL_BACKEND` | Production always uses `config.email_backends.ResendEmailBackend`; this variable only overrides local development. | No |
| `RESEND_API_KEY` | Resend API key. Not in git. | Yes. Empty aborts boot. |
| `RESEND_BASE_URL` | Optional. Defaults to `https://api.resend.com`. Must be HTTPS. | No |
| `RESEND_TIMEOUT` | `10` (blueprint). HTTP timeout in seconds, from 1 to 60. | No |

Do not put `DJANGO_SECRET_KEY`, `DATABASE_URL`, or `TURNSTILE_SECRET_KEY` on Vercel.

### Tax rule verification

After migrations run, open **Tax → Tax rules** in Django admin. The four seed records are inactive.
Check VAT, NHIL, GETFund and the COVID-19 levy against current GRA guidance. Verify each rate, basis and effective dates before enabling a rule.
Enter rates as percentage points. For changes, add a dated row with the same code and close the previous date range.
The public calendar reads `/api/tax-rules/`, which returns the latest active, currently effective rule per supported code. The Next.js server calls that endpoint with `X-BFF-Secret` (from `BFF_SHARED_SECRET`) because production requires the BFF header on `/api/` paths; keep `BFF_SHARED_SECRET` set on both Vercel and Render, or the calendar silently renders empty.

### Security checks before go-live

Run these against the **https** production host, not against `next dev`.

- **TLS.** The site and the Render URL both serve HTTPS. Cloudflare SSL is Full (strict). The certificate matches the hostname. Django sees `X-Forwarded-Proto: https` (`SECURE_PROXY_SSL_HEADER` is set) and redirects HTTP (`SECURE_SSL_REDIRECT`).
- **Headers and CSP.** A document response includes:
  - `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: DENY`
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `Permissions-Policy` with camera, microphone, geolocation, payment, and usb disabled
  - `Cross-Origin-Opener-Policy: same-origin`
  - `Content-Security-Policy` with a `nonce-`, `strict-dynamic`, `frame-ancestors 'none'`, and **no** `unsafe-inline` in `script-src`. `upgrade-insecure-requests` is present on the public HTTPS host.
  - No `X-Powered-By`.

  Check with [securityheaders.com](https://securityheaders.com) and expect an A. Submitting the domain to the HSTS preload list is a separate, hard-to-undo commitment.

  > **Needs Stephen's approval.** Submitting the domain to the HSTS preload list. Do it only when every subdomain that must keep working is already on HTTPS. The header can be strict before the domain is on the list.

- **Secrets.** `DJANGO_SECRET_KEY` is the generated value, not `dev-insecure-key`. `BFF_SHARED_SECRET` matches on both hosts and is not in git. Gitleaks on `main` is green. `.env` is not in the tree. Production is `DEBUG` false (the prod module forces this).
- **Turnstile.** The test secret is not set. A missing or failed token returns 400 and does not send mail. The honeypot field `companyWebsite`, if filled, returns 200 and does not send mail.
- **Admin.** The admin path is `manage-internal/`, not `/admin/`. Set `ADMIN_ALLOWED_IPS` if the office has stable addresses. The admin user has a password of at least 12 characters. Argon2id is the first password hasher. MFA does not exist yet: do not create client logins, and do not treat the admin as the portal.
- **Rate limit.** A sixth contact or booking post from the same IP inside an hour returns 429 with `Retry-After: 3600`. Contact and booking are counted separately. Direct posts to Render are limited too, but the visitor IP is trusted only when `X-BFF-Secret` matches.
- **Data protection.** The privacy page is a draft notice for website enquiries under the Data Protection Act, 2012 (Act 843). Registration with the Data Protection Commission is the firm's action, not a setting in this repo. Enquiry rows keep name, email, phone, and message. Do not ask visitors for a TIN or Ghana Card on these forms.
- **Backups.** The Neon restore drill above has been done once, and a scheduled `pg_dump` exists, before this environment is called production. The free history window is 6 hours. Do not treat that window as the only copy.
- **Access control of what exists.** Contact, booking, and health are public on purpose. Every other DRF permission defaults to authenticated, and there is no other data route yet.

### Smoke test

Automated coverage for these pages is the Playwright run in CI (`npm run test:e2e` after `npm run build`). Repeat the following by hand on the deployed URL. Phone width 360 and a desktop width both matter for the pages.

Production will not boot until `RESEND_API_KEY` and `DEFAULT_FROM_EMAIL` are set. A contact or booking submission that is stored and then returns 502 means Resend rejected or timed out the send. That is a fail, not the expected result.

- [ ] `/` returns 200 and shows the name from `firm.ts`, not a second hard-coded name.
- [ ] `/about`, `/services`, `/industries`, `/insights`, `/tax-calendar`, `/contact`, `/book`, `/privacy`, `/terms`, `/cookies`, and `/login` return 200.
- [ ] One insights article and one service page return 200.
- [ ] `/sitemap.xml` and `/robots.txt` use `NEXT_PUBLIC_SITE_URL`.
- [ ] `/login` has no password field and does not post credentials.
- [ ] Response headers match the security checklist, including a nonce CSP.
- [ ] Use the smoke test below to submit a contact enquiry and consultation request. Check both messages arrive at the `firm.ts` mailbox. The from-address is `DEFAULT_FROM_EMAIL`. Reply-To is the visitor.
- [ ] A consultation request arrives the same way.
- [ ] A submission with the honeypot filled does not arrive.
- [ ] A submission with a bad Turnstile token does not arrive and shows the security-check error.
- [ ] The sixth submission in an hour is rejected.
- [ ] `GET https://<render-host>/health/` reports `"database":"ok"`.
- [ ] The Django admin loads at `/manage-internal/` over HTTPS, and `/admin/` does not.
- [ ] CI on the deployed commit is green, including the firm-literal scan.

### Post-deployment smoke test

From the repository root, run `npm ci` and `npx playwright install chromium` once. Use the deployed site and Django API origins, and an email address you control.

```bash
SMOKE_EMAIL='your-inbox@checks.invalid' node scripts/smoke-phase1.mjs 'https://<site-host>' 'https://<api-host>'
```

You can also set `SMOKE_SITE_URL` and `SMOKE_API_URL` in place of the arguments. The script fills each form in a browser. Complete Turnstile and click Submit when prompted for each form. The run creates two test enquiries and sends two notifications. It checks that both submissions return HTTP 201 and that the API reports `"database":"ok"`. Each check prints PASS or FAIL. Any failure produces a non-zero exit status. Confirm both messages arrived in the practice inbox.

### Rollback

1. **Vercel.** Deployments → the previous healthy production deployment → Promote. This restores the previous public env values as well, because they were baked into that build. Promoting does not change the Neon branch.
2. **Bad public env var.** Fix the variable, redeploy, and do not promote a build that inlined the test Turnstile key or the wrong origin.
3. **Render.** Roll back to the previous deploy from the dashboard. Phase 1's migration only adds tables, so the previous release still runs against the new schema.
4. **DNS.** If the new domain is the problem, detach it in Vercel. With a 300-second TTL this falls back within a few minutes. Do not delete the Render service or the Neon project as a way to undo a bad release.
5. **Email storm or spam.** Rotate `TURNSTILE_SECRET_KEY` (redeploy Render) and, if needed, pause the web service. Stored enquiries remain.

### Estimated monthly cost

**Estimate, before tax.**

| Item | Preview | Commercial launch |
|---|---|---|
| Vercel | Hobby $0 (non-commercial only) | Pro **$20** |
| Render web | Free $0, sleeps after about 15 minutes of no traffic | Starter **$7** |
| Neon Postgres | Free **$0**. 100 CU-hours and 1 GB storage per project. History window 6 hours. Does not expire after 30 days. | Free **$0**. **Launch** only if a limit is hit: no monthly minimum, about **$0.106 / CU-hour** and **$0.35 / GB-month**. |
| Domain | $0 until you buy one | about **$1** (from $10–15 / year) |
| Cloudflare DNS, WAF, Turnstile | $0 | $0 |
| Email | $0 inside the free tier | $0 until the free cap |
| **Total** | **$0–2** | **about $28** |

---

## Phase 2 — Secure client portal

Do this only after the Phase 2 pull requests are merged and the Phase 1 production checks still pass. The portal code is in this tree. It is not deployed. `/login` explains the portal and links to `/portal/login`.

### What gets deployed

After those changes exist:

- **2a.** Invite-only accounts. Roles: Partner, Manager, Staff, Client. Email verification, password reset, Argon2id, TOTP and recovery codes, passkeys, lockout, throttling, server-side sessions. Implemented in `accounts/`.
- **2b.** Client, company, and membership records. Querysets scoped by membership. Postgres row-level security on the sensitive tables. Implemented in `clients/`.
- **2c.** Documents in Cloudflare R2, SSE plus application-level AES-GCM envelope encryption, signed download URLs, folders, versions, type and size checks, a malware-scan hook. Implemented in `documents/`.
- **2d.** Message threads. Notification email with no document contents and no financial figures. Implemented in `messaging/`.
- **2e.** Staff tasks and appointment requests in `Africa/Accra`, with `.ics` invites. Implemented in `tasks/`.
- **2f.** Append-only audit log, a Partner-only audit export, and the staff dashboard. Tax rule editing is audited in the Django admin. Implemented in `audit/` and `tax/admin.py`.
- The client dashboard, including an empty "Connect your accounting software" state that stays inert until Phase 3.

The same Vercel project and the same Render service are updated. Do not create a second production project.

### Prerequisites

- Phase 1 production API is on Render Starter, the database is the Neon production branch, and one successful restore drill has been recorded.
- The Phase 2 acceptance tests are in the code: cross-tenant 404s, staff MFA, Argon2id, lockout, 30-minute idle timeout, CSRF, encrypted private objects, append-only audit, and an 80% backend coverage floor. Run `pytest` in `services/api` against PostgreSQL; the coverage gate fails below 80%.
- A decision on who may invite clients (staff only; no public self-signup).
- Office IP addresses, if `ADMIN_ALLOWED_IPS` will be enforced.

### Vercel

> **Needs Stephen's approval.** Any new Vercel spend: an extra deploying seat, or usage past the Pro credit. Re-deploying the existing project does not need a new project. If Phase 1 never left Hobby, the move to Pro is still unpaid and still needs approval before any client is invited.

1. Confirm Root Directory is still `apps/web` and **Include source files outside of the Root Directory** is still on.
2. Add the Phase 2 variables the merged code actually reads. The names below are the intended set; skip any name the merged settings do not load, and add any name that code introduces. Do not invent a parallel `NEXT_PUBLIC_` copy of a secret.
3. Redeploy production from `main`.
4. Confirm previews still point at the **staging Neon branch**, not the production branch.
5. Session cookies are `HttpOnly`, `Secure`, `SameSite=Lax` in production settings. `SESSION_COOKIE_AGE` is 1800 seconds and `SESSION_SAVE_EVERY_REQUEST` is on, so an idle session ends after 30 minutes. `SESSION_COOKIE_NAME` and `CSRF_COOKIE_NAME` are `portal_*`.

The content-security policy must stay nonce-based. If the merged portal loads a new host (for example a Sentry ingest host or an R2 upload host in the browser), add that host in `apps/web/lib/security.ts` in the same pull request. Do not add `unsafe-inline` to `script-src`.

### Render

> **Needs Stephen's approval.** A larger Render web instance if Starter cannot run the portal, Neon Launch if a free compute or storage limit is hit, and a Render Cron service if reminders are not yet run any other way. Creating those is a new charge. Staying on the Phase 1 Render Starter size, with Neon still on the free tier, is not a new charge.

1. Deploy the same service from `main`. `migrate` in the build applies the new migrations, using `DIRECT_DATABASE_URL`. Read them first. Take a `pg_dump` (or a Neon branch from the current timestamp) immediately before the first portal migration.
2. Confirm row-level security policies migrated with the tables (`clients/migrations/0002_row_level_security.py`). The migration enables RLS on every client-owned table. To prove the policy, connect as a restricted role with `NOBYPASSRLS` that does not own the tables, set `app.client_ids`, and confirm it cannot read another client's rows. Application-level filters are not a substitute for this control.
3. Keep `DJANGO_SETTINGS_MODULE=config.settings.prod` and `DEBUG` off.
4. Run `python manage.py showmigrations` and the portal test suite against a restored branch, not against production, if you need to rehearse.
5. Staging stays on its own Neon branch and holds no client data. Do not copy the production branch into it. Neon free does not expire after 30 days. That is not a reason to put client data there.

**Backups.** Keep Neon point-in-time restore, and keep the scheduled `pg_dump` from Phase 1. On the free tier the history window is still 6 hours, so the dump remains the copy that outlives that window. Once R2 exists, add the upload:

1. `pg_dump` the production database with the **direct** connection string.
2. Encrypt the dump with a passphrase that lives in the password manager (`gpg --symmetric --cipher-algo AES256` is enough).
3. Upload the ciphertext to a private R2 bucket, under a prefix separate from client documents.
4. Put the passphrase nowhere in Render's env if the same env is widely visible; a second secret with limited access is better.

Restore drill each quarter: a new Neon branch, or a dump loaded into a new branch, then delete that branch. Do not rewind production. Record the date.

### Other services

> **Needs Stephen's approval.** Creating the Cloudflare R2 bucket and the Sentry project. Both have a free tier. Approval is for opening the account and storing client files, not only for a monthly bill. Also needs approval before any paid R2 overage or a paid Sentry plan.

**Cloudflare R2.** Free tier (November 2026): 10 GB-month, 1 million Class A operations, 10 million Class B operations, and no egress fee. Standard storage only. Past that, storage is about $0.015 / GB-month. That is enough for an early portal; watch the dashboard.

1. Create the bucket in the Cloudflare account you already use for DNS. Do not turn on public access.
2. Create an API token that can read and write only that bucket.
3. Turn on server-side encryption. The plan also requires application-level envelope encryption. Do not upload client files until the merged code encrypts the object and stores the data key, and until download URLs expire in five minutes or less.
4. If the browser will upload directly, set bucket CORS to the site origin only, for the methods the code uses. Do not use `*`.
5. Uploads over 25 MB (`DOCUMENT_MAX_BYTES`) and unexpected types are refused. `DATA_UPLOAD_MAX_MEMORY_SIZE` is now 30 MB for documents, with the public enquiry cap unchanged in practice. The stored object is encrypted twice: R2 SSE, and AES-GCM envelope encryption with a per-file data key wrapped by `FIELD_ENCRYPTION_KEY`.

**Email.** Keep the Phase 1 provider. Portal mail (invites, resets, document-request notices) must not include file contents, TINs, or figures. Check a sample of each template before go-live. Volume should stay inside the free tier until the client count says otherwise.

**Sentry.** After the SDK is merged:

1. Create a free developer project. Confirm the current quota (the developer plan has commonly included about 5,000 errors a month; the pricing page wins if that has changed).
2. Set the DSN on Render and, only if the browser SDK is used, the public DSN on Vercel.
3. Send a test exception from a staging deploy. Confirm the event arrived with the email, name, and document name scrubbed.
4. Add the ingest host to `connect-src` in the same change that adds the browser SDK.

**Turnstile** stays on the public forms. Login throttling and lockout are implemented in the portal itself (`accounts.services`: 5 failures, then a 15-minute lock with backoff, plus DRF throttle rates for login, password reset, and MFA). `django-axes` is not installed. Do not remove those controls; verify them with the security checks below.

**DNS.** No new domain is required. The portal is paths on the same site.

### Environment variables

Add these only when the merged code reads them. They are commented in `.env.example` under Phase 2. Keep every Phase 1 variable.

| Variable | Where | Intended value | Read today |
|---|---|---|---|
| `FIELD_ENCRYPTION_KEY` | Render | URL-safe base64 of 32 random bytes. Fernet / MultiFernet key for TOTP secrets, ID numbers and document data keys. Comma-separate to rotate as `NEW,OLD`. Production rejects the published development fallback key and the all-zero test key. | Yes |
| `SENTRY_DSN` | Render | Server project DSN | No |
| `SENTRY_ENVIRONMENT` | Render | `production` or `preview` | No |
| `NEXT_PUBLIC_SENTRY_DSN` | Vercel | Browser DSN, only if a browser SDK is merged. It is public. | No |
| `R2_ACCOUNT_ID` | Render | Cloudflare account id (used to build `R2_ENDPOINT_URL`) | No |
| `R2_ACCESS_KEY_ID` | Render | Bucket token id | Yes |
| `R2_SECRET_ACCESS_KEY` | Render | Bucket token secret | Yes |
| `R2_BUCKET` | Render | Private bucket name | Yes |
| `R2_ENDPOINT_URL` | Render | `https://<account-id>.r2.cloudflarestorage.com` | Yes |
| `BACKUP_R2_BUCKET` | Render | Bucket or prefix for encrypted dumps. May be a second bucket. | No |
| `PORTAL_BASE_URL` | Render | Public site origin used in portal email links | Yes |
| `BFF_SHARED_SECRET` | Render | Already a Phase 1 variable; now also required to reach `/api/` (the Next.js server sends `X-BFF-Secret`). At least 32 characters. | Yes |
| `CSRF_TRUSTED_ORIGINS` | Render | Include the exact public site origin (for example the origin in `firm.url`) as well as the API origin. The BFF forwards the browser `Origin`; without this, sign-out and other unsafe portal calls fail the CSRF origin check. | Yes |
| `WEBAUTHN_RP_ID` | Render | Registrable domain, no scheme (for example the domain in `firm.url`) | Yes |
| `WEBAUTHN_RP_NAME` | Render | Display name passed to the browser. Defaults to the name in `firm.ts` | No |
| `WEBAUTHN_ORIGINS` | Render | Exact HTTPS origin of the site, comma-separated for previews | Yes |

Generate the encryption key with:

```bash
python3 -c "import base64, os; print(base64.urlsafe_b64encode(os.urandom(32)).decode())"
```

Losing `FIELD_ENCRYPTION_KEY` makes stored tokens and ID numbers unreadable. Keep a copy in the password manager. Rotation is a planned MultiFernet exercise, not a matter of replacing the variable and redeploying.

### Security checks before go-live

Phase 1 checks still apply. Add:

- **TLS.** Unchanged. Cookies are `Secure`.
- **Headers and CSP.** Unchanged strictness. New third-party hosts are listed explicitly.
- **Secrets.** The encryption key, R2 secret, and Sentry DSN are only on Render (and the public Sentry DSN only if the browser SDK needs it). A dump of the environment in a build log is a failed check.
- **MFA.** A staff user without TOTP or a passkey cannot use the portal. Clients are offered MFA; enforce it if the firm decides to. Recovery codes work and are shown once. Passkey register, sign-in, and remove work in Chrome, Safari, and Edge. Changing MFA factors requires a step-up password confirmation.
- **Passwords and lockout.** New passwords are Argon2id, at least 12 characters. Five failed logins lock the account for 15 minutes. The lock and the unlock are in the audit log.
- **Sessions.** Idle for 30 minutes ends the session. Logout deletes the server-side session. Login rotates it. CSRF is required on every unsafe method.
- **Tenancy.** For each role, a scripted request for another client's id returns 404. RLS is on. A raw SQL check with a non-owner role cannot read another client's row.
- **Documents.** The bucket is not public. A download URL stops working within five minutes. The object is encrypted at rest. A view and a download each write an audit row. A 26 MB file and a disallowed type are rejected.
- **Audit.** An `UPDATE` or `DELETE` on the audit table fails at the database.
- **Rate limits.** Login, reset, and MFA endpoints are throttled, in addition to the Phase 1 form limit of five posts an hour per IP.
- **Email.** An invite and a document notification contain no file body and no figures.
- **Backups.** The quarterly restore test has been repeated after the portal migrations.
- **Scanning.** OWASP ZAP baseline against staging reports no High findings. `pip-audit` and `npm audit` report no High or Critical issues. CI is already wired for both audits.
- **Admin.** Still on `manage-internal/`, still allow-listed if you have stable IPs.

### Smoke test

- [ ] Staff invite a client. The client sets a password from the mail link. There is no public sign-up page.
- [ ] Staff cannot reach the portal with a password alone.
- [ ] A client sees only their companies' documents, messages, tasks, and appointments.
- [ ] A second client, and a staff user who is not assigned, receive 404 for those URLs.
- [ ] Upload a small PDF, download it, and confirm the link fails after five minutes.
- [ ] Send a message with an attachment. The notification email has no attachment body.
- [ ] Create a task the client can see, and book an appointment. The `.ics` times are in Africa/Accra.
- [ ] A Partner exports the audit log. A Manager cannot.
- [ ] Edit a tax rule in the admin. The change is audited. No code deploy was required.
- [ ] Idle for 30 minutes and confirm the next click asks for sign-in.
- [ ] Phase 1 contact form still delivers mail.
- [ ] `/health/` is ok after the new migrations.

### Rollback

1. Promote the previous Vercel deployment if the UI is the problem.
2. If a migration has not run, roll the Render deploy back.
3. If a migration has run, restore the pre-deploy dump (or a history point) to a **new** Neon branch. Point `DATABASE_URL` and `DIRECT_DATABASE_URL` at that branch only after you have confirmed the old code matches that schema, and then roll the deploy back. Do this in a maintenance window. Do not rewind the production branch in place unless you have already accepted losing every write since that timestamp.
4. Documents already written to R2 are not deleted by a code rollback. Leave them. A later forward-fix can read them if the storage key format did not change.
5. To stop access immediately without a restore, unset the session signing key only as a last resort: rotating `DJANGO_SECRET_KEY` logs everyone out, and it also breaks decryption if that key was reused as the field key. Do not use one key for both jobs.

### Estimated monthly cost

**Estimate, before tax.** Same production floor as late Phase 1, about **$28–30 / month**: Vercel Pro $20, Render Starter $7, Neon $0 on the free tier, domain about $1, R2 $0 inside 10 GB, Sentry $0, email $0 inside the free tier. The extra over Phase 1 is a small amount of R2. Neon Launch is not part of this floor. Approve it only if a free compute or storage limit is hit.

---

## Phase 3 — Accounting connectors

QuickBooks Online first. Xero next. Sage after that. CSV and Excel trial-balance import is the fallback and does not use OAuth. The connector classes and the provider host allow-list exist. Every method raises `NotImplementedError`, and there is no `integrations/sage` package yet.

### What gets deployed

After the phase is merged:

- Connect, callback, refresh, disconnect, and revoke for QuickBooks Online. Realm id and tokens stored encrypted on `IntegrationConnection`.
- Normalised, cached reports: profit and loss, balance sheet, trial balance, general ledger, cash flow, aged receivables and payables, and ratios.
- The same flow for Xero, then Sage.
- A CSV/Excel trial-balance import that does not call a provider.
- Signed Intuit webhooks, and the equivalent Xero webhook check.
- A scheduled token refresh. Nothing in `requirements.txt` runs jobs today (`django-q2` is not installed). Add the scheduler in the same phase as the connector.

### Prerequisites

- Phase 2 encryption is live. Tokens must not land in a plaintext column.
- The firm has a QuickBooks Online developer account and a sandbox company that is **not** a client's live books.
- Redirect and webhook URLs are known from the merged routes. Do not register a guessed path.
- Stephen has agreed the Intuit production security questionnaire can be submitted. That review is Intuit's gate for live company data. Sandbox work can proceed before it.

### Vercel

No new Vercel project.

1. Redeploy from the merge commit so the portal shows Connect only for providers whose env vars are set.
2. The browser should start the OAuth flow on the site and land back on the site. The secret exchange happens on Render. Do not put the client secret in a `NEXT_PUBLIC_` variable.
3. If the connect button is a form post to Next.js, keep `form-action 'self'` in the content-security policy. Do not add the provider's host to `form-action` unless the merged UI actually navigates there, and then add only that host.

### Render

> **Needs Stephen's approval.** A Render Cron (or other worker) for token refresh and for the Phase 4 reminders. Short jobs are about $0–1 / month; confirm the cron price in the dashboard before creating it. A larger web instance, if the sync workload needs it, is a separate approval.

1. Deploy from `main` so `migrate` creates the connection and report tables.
2. Set the QuickBooks variables. Leave Xero and Sage unset until those implementations are the ones being launched.
3. Confirm outbound calls from the connector go through `assert_allowed_host`. The allow-list today is:
   - QuickBooks: `oauth.platform.intuit.com`, `quickbooks.api.intuit.com`, `sandbox-quickbooks.api.intuit.com`
   - Xero: `login.xero.com`, `api.xero.com`, `identity.xero.com`
   - Sage: `id.sage.com`, `api.accounting.sage.com`
4. Add a cron only after a management command exists. Schedule refresh more often than the access-token lifetime (QuickBooks access tokens are short; refresh tokens rotate — persist the new refresh token every time).
5. Back up before the first migration of this phase, then repeat the restore test on a copy.

### Other services

> **Needs Stephen's approval.** Creating the Intuit, Xero, and Sage developer apps, and submitting Intuit's production security questionnaire. Sandbox apps have no monthly fee. Do not file the production questionnaire, and do not switch `QBO_ENVIRONMENT` to production, until he approves that step. A client's own QuickBooks, Xero, or Sage subscription is their bill, not this project's.

**Intuit (first).**

1. Create an app at the Intuit developer portal. Start in **sandbox**.
2. Scopes: only the accounting read scopes the portal needs. Do not request payroll or payments scopes unless a later, approved story needs them.
3. Redirect URI: the HTTPS callback the merged code serves, on the Render host (or on the site, if the merged code terminates OAuth there). Register that exact string.
4. Webhook verifier token: set `QBO_WEBHOOK_VERIFIER_TOKEN` and reject unsigned bodies.
5. Run the smoke test against a sandbox company.
6. After approval, complete Intuit's production questionnaire and only then add the production keys and set `QBO_ENVIRONMENT=production`. Production keys and sandbox keys are different. Do not reuse them across environments.

**Xero (after QuickBooks works in production).**

1. Create a Xero app. Use the demo company before any client connection.
2. Register the merged redirect URI and the webhook key.
3. Store the connection's tenant id the way the merged model expects. Do not log tokens.

**Sage (after Xero).**

1. There is no Sage package in the tree yet. Wait until `integrations/sage` exists and is on the allow-list (the hosts above already are).
2. Create the Sage developer app only then. Same rules: least privilege, encrypted tokens, sandbox first.

**CSV / Excel.** No vendor account. The import is a file upload through the document controls (type, size, private bucket). A bad file fails the import and does not create a half-written report.

**Email and Turnstile.** Unchanged. Connection emails, if any, must not include tokens or report rows.

### Environment variables

Commented in `.env.example` under Phase 3. Not read today. Set on Render only.

| Variable | Purpose |
|---|---|
| `QBO_CLIENT_ID` | Intuit app client id |
| `QBO_CLIENT_SECRET` | Intuit app secret |
| `QBO_REDIRECT_URI` | Exact registered callback |
| `QBO_ENVIRONMENT` | `sandbox` or `production` |
| `QBO_WEBHOOK_VERIFIER_TOKEN` | Intuit webhook verifier |
| `XERO_CLIENT_ID` | Xero app client id |
| `XERO_CLIENT_SECRET` | Xero app secret |
| `XERO_REDIRECT_URI` | Exact registered callback |
| `XERO_WEBHOOK_KEY` | Xero webhook signing key |
| `SAGE_CLIENT_ID` | Sage app client id |
| `SAGE_CLIENT_SECRET` | Sage app secret |
| `SAGE_REDIRECT_URI` | Exact registered callback |

`FIELD_ENCRYPTION_KEY` from Phase 2 is required before any of these are set in production.

### Security checks before go-live

- **TLS.** Callbacks and webhooks are HTTPS only.
- **Secrets.** Client secrets and verifier tokens are on Render only. They do not appear in the audit metadata or in Sentry.
- **OAuth.** The state parameter is stored server-side and checked once. A mismatched state, or a token response from a host outside the allow-list, is rejected. Refresh persists the rotated refresh token. Disconnect revokes the provider token and deletes the local ciphertext.
- **Webhooks.** A missing or bad Intuit signature returns 401 and does not write a report.
- **Tenancy.** A connection belongs to one company. Fetching a report with another company's connection id returns 404. Cached `FinancialReport` rows are scoped the same way.
- **Least privilege.** The consented scopes match what the UI told the client.
- **CSV.** The file is size-capped and not executed. Parsed figures land in the same report tables, marked with source `csv`.
- **MFA and sessions.** Unchanged from Phase 2. Connecting a ledger is a staff-or-client action that requires a current session.
- **Backups.** Taken before the migration. A restore of a database that contains tokens still requires `FIELD_ENCRYPTION_KEY`. Store that key outside the database backup.

### Smoke test

- [ ] Connect a QuickBooks **sandbox** company. The UI shows the realm id and a connected status. The database column for the tokens is ciphertext.
- [ ] Open profit and loss, balance sheet, and trial balance for a known sandbox period. Figures match the sandbox.
- [ ] Wait until a refresh runs. The connection still works, including after the provider rotates the refresh token.
- [ ] Send a signed webhook fixture and an unsigned one. Only the signed one is accepted.
- [ ] Disconnect. A further fetch fails. The provider shows the app as disconnected.
- [ ] Repeat connect and one report for a Xero demo company, when that provider is the one being launched.
- [ ] Import a small trial-balance CSV. A second client's session cannot read it.
- [ ] A unit test still shows an off-allow-list host is rejected (`assert_allowed_host`).
- [ ] Phase 1 forms and Phase 2 sign-in still work.

### Rollback

1. Set `QBO_ENVIRONMENT` back to `sandbox`, or unset `QBO_CLIENT_ID`, and redeploy. Existing ciphertext stays but the UI must treat the provider as unavailable.
2. Roll back the Render release if the migration has not applied. If it has, follow the Phase 2 restore rule.
3. Disconnect live companies before a rollback that changes the token format, or the next release will be unable to refresh them.
4. Promote the previous Vercel deployment if the connect button is the only fault.

### Estimated monthly cost

**Estimate, before tax.** Still **about $28–31 / month**. Intuit, Xero, and Sage developer apps add $0 of routine platform fee. The cron adds about $0–1. Neon stays on the free tier unless a limit is hit. Client subscriptions to those products are not part of this bill. Intuit's production review is a time cost, not a line item confirmed as a fee; confirm that on their developer site before approving the questionnaire, in case a programme fee has been added.

---

## Phase 4 — Year-end tools

### What gets deployed

After the phase is merged:

- Trial-balance import and account mapping (this reuses the Phase 3 CSV path).
- Year-end journals and working papers.
- Final accounts PDF. The plan names WeasyPrint. There is no Dockerfile and no WeasyPrint dependency today. Render's native Python image will not have Cairo and Pango until a build installs them. Prove that on the **dev** service before production.
- Computations for CIT, VAT, NHIL, GETFund, PAYE, SSNIT, and WHT from `TaxRule` rows. Rates are admin-edited and effective-dated. Verify rates, bands and effective dates with the relevant authorities before configuring calculations.
- Management accounts and KPIs from the cached reports.
- Engagement letters with a signature step. No vendor is chosen. An in-app signature is $0. A DocuSign-style vendor is a new approval and is not assumed here.
- Deadline reminders by email, with no figures in the mail, via the scheduler introduced in Phase 3.

### Prerequisites

- Phases 1–3 production checks are green.
- A named person at the firm has signed off the current GRA rates in the admin, including the COVID-19 levy status.
- A sample set of working papers the firm is allowed to use as a fixture (not a live client's file) for the smoke test.
- A decision that PDFs are generated on Render, and a successful dev-service build that includes WeasyPrint's system libraries.

### Vercel

Redeploy so the new portal screens ship. PDF download goes through the Next.js server or a five-minute signed URL, never a public bucket. If a preview frame is added for PDFs, keep `frame-ancestors 'none'` on the site and serve the file as a download. Do not embed the Render origin in the browser.

### Render

> **Needs Stephen's approval.** A custom Docker runtime, if the native image cannot build WeasyPrint, and any larger instance the PDF job needs. Try the dev service first and bring the measured size back for approval before changing production.

1. Back up, deploy, and migrate.
2. Confirm the PDF library imports in the Render shell.
3. Confirm reminder jobs are on the cron from Phase 3 and that a dry run sends mail to a staff mailbox, not to clients, until the template is approved.
4. Repeat the restore test after the tax and workpaper migrations.

### Other services

No new service is required if signatures stay in-app and email stays on the Phase 1 provider.

> **Needs Stephen's approval.** Any e-sign vendor, any paid email upgrade if reminders blow the free daily cap, and any extra R2 storage past 10 GB.

Reminders can exhaust Resend's 100 / day before the monthly total. Count the expected reminder volume before go-live and approve a paid email plan if the cap is close.

### Environment variables

No new names are required for an in-app signature and for PDFs generated locally on the API. If a later change adds a vendor, add the names to `.env.example` in that same change. Do not put GRA rates in the environment. They belong in `TaxRule`.

Keep `FIELD_ENCRYPTION_KEY`, the R2 variables, and the provider variables from earlier phases.

### Security checks before go-live

- **Tax content.** A second person at the firm has checked the effective-dated rates against current GRA guidance. The smoke-test computation matches a fixture they prepared by hand.
- **PDFs.** Download URLs expire within five minutes. Each download is audited. The file is not cached on a public CDN path.
- **Tenancy.** A journal, workpaper, and tax return for company A are 404 for company B.
- **Mail.** A reminder contains a date and a task name, not a profit figure and not an attachment of the accounts.
- **Signatures.** A signed letter stores who signed, when, and the document hash. It does not store a card number or a Ghana Card image unless the firm has a written reason and a retention rule.
- **Headers, MFA, lockout, backups.** Unchanged from Phase 2, and the restore test includes a tax-return row.
- **Dependencies.** WeasyPrint and its libraries are pinned. `pip-audit` is clean of High and Critical issues.

### Smoke test

- [ ] Import a trial balance and map two accounts.
- [ ] Post a year-end journal. The audit log records it. Undo is a reversing journal, not a silent edit, unless the merged product says otherwise.
- [ ] Generate a final-accounts PDF. Open it. The firm name comes from `firm.ts`.
- [ ] Run CIT and VAT for the fixture period. The numbers match the hand calculation. Changing a rule's effective date changes only periods inside that date.
- [ ] A client session can see the approved outputs for their company and cannot see draft workpapers if the visibility flag says staff-only.
- [ ] A reminder email arrives for a deadline and contains no figures.
- [ ] Sign an engagement letter in the test company. The stored hash matches the PDF.
- [ ] Contact form, sign-in, and a QuickBooks sandbox refresh still work.

### Rollback

1. Stop the reminder cron before rolling back, so old and new code do not both send.
2. Restore the database if a migration ran. PDFs already in R2 can stay.
3. If the Docker or native-library change is the fault, roll back to the previous Render runtime and leave year-end routes dark until the build is fixed on dev.
4. Promote the previous Vercel deployment for a UI-only fault.

### Estimated monthly cost

**Estimate, before tax. About $28–40 / month.** The $28–31 Phase 3 floor still holds if PDFs run on the Starter instance and Neon stays inside the free limits. Budget up to about $40 if you approve a slightly larger Render web instance for PDF rendering. Neon Launch usage is extra, and only if a free compute or storage limit is hit. There is no fixed database size to buy. Email and R2 stay at $0 until a cap is crossed. An e-sign vendor is not included.

---

## Phase 5 — AI features

### What gets deployed

After the phase is merged, and only for clients who have opted in:

- Suggested categories for transactions.
- Anomaly flags.
- Suggested adjusting journals. Suggestions are not posted. A person posts them.
- Plain-language explanations of that client's reports.
- A chatbot that can see only the requesting client's data.
- Short performance summaries.

The provider must contractually not train on this content. A consumer chat plan (the free ChatGPT or Claude websites, and similar) is the wrong tool: the terms and the retention are not the same as an API account with training turned off.

### Prerequisites

- Phases 1–4 controls are in place. AI is not a way around tenancy.
- Written opt-in text the firm is willing to show a client.
- A provider chosen by Stephen, with a monthly spend cap set in that provider's dashboard before the first production key is saved.
- A staff review step in the merged UI. If the code can post a journal without a click, do not deploy it.

### Vercel

Redeploy the portal. The browser talks to Next.js. Next.js talks to Django. Django calls the model provider. Do not call the provider from the browser, and do not put `AI_API_KEY` in a `NEXT_PUBLIC_` variable.

If the UI streams tokens, the content-security policy `connect-src` stays `'self'` plus the hosts you already listed. Streaming from the provider directly in the browser would add a host and expose a key. Do not do that.

### Render

1. Set `AI_ENABLED` empty or `false` on the first deploy of the code. Confirm the routes return a clear "not enabled" response.
2. Back up the database. The phase should not need client data to leave Postgres except through the provider call.
3. In a staging environment, set `AI_ENABLED=true` with a key that has a low cap. Run the smoke test.
4. Enable production only after that staging test and after Stephen approves the provider spend.

> **Needs Stephen's approval.** Creating the provider account, adding a payment method, and setting `AI_ENABLED=true` in production. Agree a monthly cap (the estimate below uses $40 as a review point, not a recommendation to spend that much).

No new Neon plan is required for the feature itself. Stay on the free tier unless a limit is hit. Raise the Render web service only if the extra request time causes health-check failures, and approve that separately.

### Other services

**Provider options.** Pick one API. Confirm the current "no training on API data" clause in their terms on the day you enable it. Terms change.

| Option | How to keep client data out of training | Cost shape |
|---|---|---|
| OpenAI API | Use the API, not ChatGPT consumer plans. Confirm the current API data policy and opt out of any training toggle. | Per token. Set a monthly budget cap. |
| Anthropic API | Same: API product, confirm the current data policy. | Per token. Set a monthly budget cap. |

A model you host yourself on Render is a much larger instance and is not the default. It would be its own approval and would not fit the about $28 base.

**Sentry and logs.** Scrub prompts and completions. A ledger dumped into a log line is a failed check. Store the staff member's accept/reject decision in the audit log. Do not store the full prompt there if it contains transaction rows; store the model name, the client id, and the decision.

**Email.** Summaries that are emailed must go only to users who already can see that client, and only if the template was approved. Prefer showing the summary inside the portal.

### Environment variables

Commented in `.env.example` under Phase 5. Not read today. Set on Render.

| Variable | Intended value |
|---|---|
| `AI_ENABLED` | `false` until the smoke test passes, then `true` only in the environment you mean |
| `AI_PROVIDER` | `openai` or `anthropic`, matching the merged client |
| `AI_API_KEY` | That provider's secret key |
| `AI_MODEL` | The specific model id the firm accepted |
| `AI_BASE_URL` | Leave empty unless the merged client supports a proxy |

### Security checks before go-live

- **Default off.** A client who has not opted in cannot reach a suggestion, a summary, or the chatbot. The flag is per client, not only a global env var. The env var is an extra kill switch.
- **Tenancy.** The prompt for client A contains no row from client B. Test this with two fixture companies. The chatbot refuses "show me another client".
- **Human review.** Accept, edit, and reject are the only ways a suggestion becomes a journal. Reject writes an audit row and does not call the provider again with a hidden retry that posts.
- **Provider terms.** The no-training setting is on, and a screenshot or a note of the policy version is stored with the firm's records.
- **Spend cap.** The provider dashboard cap is on. A runaway loop should stop at the cap, and the app should show a clear error.
- **Secrets, MFA, CSP, backups.** Unchanged. The API key is on Render only.
- **Data protection.** The privacy notice is updated, in `firm.ts`'s site content, to say that opted-in data is sent to the named provider to produce the assistance the client asked for, and is not used by the firm to train a model. That notice update is a content change the firm signs off.

### Smoke test

- [ ] With `AI_ENABLED` unset, the AI screens explain that the feature is off and do not call the provider (check the provider usage dashboard).
- [ ] Opt in a fixture client. A categorisation suggestion appears. Nothing is posted until a staff user accepts it.
- [ ] An anomaly fixture flags the row you planted and no other.
- [ ] The plain-language explanation mentions only that company's figures.
- [ ] The chatbot answers a question about the fixture company and refuses a question about the second fixture company.
- [ ] Turn `AI_ENABLED` off and redeploy. The same screens go dark within one release.
- [ ] Sentry (or the application log) for that test contains no transaction description and no TIN.
- [ ] Sign-in, document download, a QuickBooks sandbox fetch, and a tax computation still work.

### Rollback

1. Set `AI_ENABLED=false` and redeploy Render. This is the rollback. Do it before debating prompts.
2. Revoke the provider key if the key might have leaked. Update `AI_API_KEY` after issuing a new one.
3. Promote the previous Vercel deployment if the UI is calling a route the API no longer has.
4. Suggestions already accepted are ordinary journals. They stay. Roll them back with a reversing journal if the firm rejects the entry, which is an accounting action, not a deploy button.

### Estimated monthly cost

**Estimate, before tax. About $40–80 / month** at low volume.

| Piece | Estimate |
|---|---|
| Phases 1–4 production floor | about $28–40, with Neon still free unless a limit is hit |
| Model API, light internal use | about $10–40 |
| A busy month or a long chatbot | uncapped unless you set a cap |

The $10–40 band is the uncertain line. Treat $40 in a month as a reason to look at usage, not as permission to spend it. The provider's own cap is the control.

---

## After go-live, all phases

- Re-run the restore test every quarter and write down the date.
- Re-read the Intuit, Xero, email, and AI terms when a vendor emails a policy change.
- Keep CI's dependency and secret scans green. Dependabot is already configured.
- Rotate `BFF_SHARED_SECRET` and the provider secrets if someone who had dashboard access leaves. Rotating `DJANGO_SECRET_KEY` or `FIELD_ENCRYPTION_KEY` has the side effects described above; plan those, do not do them as a casual edit.
- New vendors, new projects, and new paid tiers still start with Stephen's approval.
