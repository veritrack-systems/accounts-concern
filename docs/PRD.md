# Product requirements

Version 5 December 2026. First drafted 17 October 2026. Owner: Stephen, who merges pull requests and approves every host and every charge before it is created. Repository: `veritrack-systems/accounts-concern`.

The public name, tagline, email, phones, street address, postal address, and partner contacts are literals only in [`apps/web/config/firm.ts`](../apps/web/config/firm.ts). The domain is `acconcern.com`. The live site is the canonical `www` origin stored in `firm.url`. This document does not repeat those literals. `npm run check:firm` fails if they appear anywhere else.

## Status

Phase 1 (website) code is live. The public site is the origin in `firm.url`. Backend deployment is in progress. Render hosts only the Django API, on the free plan in [`infra/render.yaml`](../infra/render.yaml). Postgres is Neon, on the free tier. This repository does not provision either host.

Phase 2 (the secure client portal) is implemented in this tree: invite-only identity (2a), tenancy with row-level security (2b), private encrypted documents (2c), messaging (2d), tasks and appointments (2e), and the audit viewer plus dashboard (2f). The portal UI covers the client and staff dashboard, documents, messages, tasks, appointments, requests, team/user management, and the partner-only audit viewer. It has not been deployed: the deployment guide's Render Starter and Neon checks, and the R2 bucket, still need approval before real client use. Phases 3 through 5 (connectors, year-end tools, AI) remain future work and their extension points are inert.

The accepted Phase 1 architecture decision is [ADR 0001](adr/0001-architecture.md). Hosts, variables, smoke tests, and cost estimates are in [docs/DEPLOYMENT.md](DEPLOYMENT.md). Brand usage is in [docs/BRAND.md](BRAND.md). The threat model is in [docs/threat-model.md](threat-model.md).

## 1. Goals

- A public firm website.
- A secure, multi-client portal, similar in scope to TaxCalc, IRIS, or CCH. Clients log in, upload and download documents, message the firm, and view financials pulled live from their own accounting software.
- The portal connects to each client's company through the official APIs with OAuth 2.0 and stores encrypted tokens per connection. There is no per-client QuickBooks install. The integration is pluggable: QuickBooks Online first, then Xero, Sage, and CSV or Excel trial-balance import.
- Automation (trial balance import, year-end journals, working papers, final accounts, tax computations, KPIs, engagement letters, reminders) and AI (categorisation, anomaly detection, suggested adjustments, plain-language explanations, chatbot, summaries) come in later phases.
- Ghana tax: GRA rules are admin-editable, effective-dated config. Nothing is hard-coded into a calculation.

## 2. Architecture

```text
Browser ── TLS ──> Vercel (Next.js 15.5, React 19, TypeScript, App Router)
                    │  public site and, later, the portal UI
                    │  BFF route handlers hold the session cookie and proxy /api/*
                    ▼
                  Render free web: Django 5.2 + DRF (gunicorn)
                    │  Postgres: Neon, free tier (pooled URL at runtime, direct URL for migrate)
                    │  Jobs, when a later phase adds them: django-q2 or a Render cron
                    │  Object storage, from Phase 2: Cloudflare R2 (S3 API, SSE + envelope encryption)
                    │  Email: Resend or Brevo, SPF + DKIM + DMARC on the firm domain
                    ▼
          Connector layer ── QuickBooks Online (OAuth 2.0) / Xero / Sage / CSV
```

Public HTML is rendered per request so the content security policy can carry a nonce. That is a deliberate trade against a fully static export, recorded in the ADR. `upgrade-insecure-requests` is added only when the request is already on HTTPS and not on localhost.

- **Auth model.** Django owns identity. Sessions are server-side, carried in an HttpOnly, Secure, SameSite=Lax cookie, with a CSRF token on top. Passwords are hashed with Argon2id (`argon2-cffi` 25.1.0, the first entry in `PASSWORD_HASHERS`). MFA will use TOTP (`django-otp`) plus recovery codes. Passkeys will use WebAuthn (`py_webauthn`). JWTs are not stored in localStorage. Argon2id, the cookie flags, CSRF, and a 12-character minimum are configured now. `django-otp`, `py_webauthn`, and `django-axes` are not in `requirements.txt` yet. Production sessions are Secure. The 30-minute idle timeout is still a Phase 2a requirement. Django's default session age applies until that lands.
- **Tenancy.** A single database with row-level scoping. Every client-owned row carries `client_id`. A DRF permission and queryset mixin enforces `request.user` membership, and a Postgres row-level security policy on the sensitive tables backs it up in Phase 2b. Those tables are not created yet.
- **Connectors.** Each connector is an `AccountingConnector` (`authorize_url`, `exchange_code`, `refresh`, `fetch_report(kind, period)`, `list_accounts`) with one implementation per provider. Reports are normalised into a common schema and cached in `FinancialReport`. `QuickBooksConnector`, `XeroConnector`, and `CsvConnector` exist and raise `NotImplementedError`. The host allow-list for QuickBooks, Xero, and Sage is in `services/api/integrations/base.py`. There is no Sage package yet.
- **Tax engine.** `TaxRule` rows are edited in the admin and versioned through the audit log once that log exists. The firm verifies each value before a rule is activated or a calculation goes live. The rules to hold are VAT 15%, NHIL 2.5%, GETFund 2.5%, the COVID-19 levy (verify the current status), PAYE bands, SSNIT 5.5% / 13%, withholding-tax rates by payment type, and corporate income tax at 25% standard plus sector rates. Phase 1 has seeded only the four calendar rules, and they are inactive. Rates stay in the database. They are not environment variables.

### Versions in this repository

Web versions are the declarations in [`apps/web/package.json`](../apps/web/package.json). API versions are the pins in [`services/api/requirements.txt`](../services/api/requirements.txt) and [`services/api/requirements-dev.txt`](../services/api/requirements-dev.txt).

| Piece | Version |
|---|---|
| Node.js | 22 in CI and on Vercel. `package.json` allows `>=20` |
| Next.js | 15.5.28 |
| React | 19.1.0 |
| TypeScript | 5 (`^5`). Next.js 15 stays on TypeScript 5 |
| Tailwind CSS | 4 |
| Zod | `^4.6.7` |
| ESLint | 9, with `eslint-config-next` 15.5.28 |
| Vitest | `^5.0.5` |
| Playwright | `^1.56.1` |
| Python | 3.12. Render blueprint pins `3.12.3` |
| Django | 5.2.20 |
| Django REST framework | 3.18.3 |
| django-cors-headers | 4.9.0 |
| drf-spectacular | 0.30.0 |
| argon2-cffi | 25.1.0 |
| psycopg | 3.3.6 |
| dj-database-url | 2.3.0 |
| gunicorn | 23.0.0 |
| whitenoise | 6.12.0 |
| python-dotenv | 1.2.4 |
| pytest / pytest-django | 8.4.2 / 4.14.0 |
| ruff | 0.17.1 |
| pip-audit | 2.10.1 |
| pyotp | 2.9.0 |
| py_webauthn | 2.8.0 |
| boto3 | 1.40.76 |
| cryptography | 50.0.2 |
| pytest-cov | 7.0.0 |

PostgreSQL is mandatory in every environment: local development, tests, CI, staging and production. There is no SQLite fallback in any settings module. Local Docker Postgres is `postgres:16-alpine` in `infra/docker-compose.dev.yml`; CI runs an isolated `postgres:16-alpine` service. Production Postgres is Neon.

MFA is implemented with `pyotp` (TOTP plus hashed one-time recovery codes) and passkeys with `py_webauthn`. Field encryption is `cryptography` (Fernet / MultiFernet), not `django-fernet-encrypted-fields`. These intended libraries are still not dependencies: `django-q2`, `django-axes` (lockout is implemented in `accounts.services`), `bleach`, WeasyPrint, and a Sentry SDK.

### Brand

The identity is the burgundy, ivory, and brass palette in [docs/BRAND.md](BRAND.md): burgundy `#6A021D`, deep burgundy `#450D1D`, ivory `#F8F5F0`, parchment `#EEE8DF`, and brass `#B99355`. Type is locally hosted Plus Jakarta Sans and Source Serif 4. Tokens, the AC mark, and the font files live in `packages/brand` and are imported by the site. Firm name and contacts stay in `firm.ts`.

## 3. Data model (core)

This is the target model for the portal and the later phases.

| Model | Key fields |
|---|---|
| **User** | id (UUID), email (unique), name, role ∈ {PARTNER, MANAGER, STAFF, CLIENT}, is_active, mfa_enabled, last_login, failed_attempts, locked_until |
| **Passkey / TOTPDevice** | user, credential_id, public_key, sign_count, label · user, secret (encrypted), confirmed |
| **Client** | id, display_name, type (individual/company), TIN, Ghana Card no. (encrypted), assigned_manager→User, status |
| **ClientMembership** | user→User(CLIENT), client→Client, can_upload, can_message (one user can belong to several clients) |
| **ClientCompany** | client→Client, legal_name, reg_no, TIN, VAT no., year_end, industry, currency (GHS) |
| **IntegrationConnection** | company→ClientCompany, provider ∈ {QBO, XERO, SAGE, CSV}, external_company_id (realmId), access_token_enc, refresh_token_enc, expires_at, scopes, status, connected_by |
| **FinancialReport** | company, kind ∈ {PL, BS, TB, GL, CASHFLOW, AR, AP, VAT, PAYROLL, RATIOS}, period_start/end, payload JSONB, source, fetched_at |
| **Document** | client, company?, folder/category, filename, storage_key, size, sha256, mime, uploaded_by, version, visibility, retention_until |
| **TaxReturn** | company, tax_type ∈ {CIT, VAT, PAYE, WHT, SSNIT, PERSONAL}, period, status (draft/review/filed), computed JSONB, rule_snapshot JSONB, due_date, filed_ref |
| **TaxRule** | code, jurisdiction=GH, params JSONB, effective_from/to, updated_by |
| **AuditLog** | ts, actor, actor_ip, user_agent, action, object_type, object_id, client?, metadata JSONB. Append-only (a database trigger blocks UPDATE and DELETE) |
| **Message / Thread** | thread(client, subject, participants), message(thread, sender, body, attachments→Document, read_by) |
| **Task** | client?, title, assignee, due, status, priority, type (missing-records, filing, review) |
| **Appointment** | client, staff, start/end (Africa/Accra), mode (in-person/video), status, notes |

Sensitive columns (tokens, TOTP secrets, ID numbers) are encrypted with Fernet or AES-GCM through `django-fernet-encrypted-fields`. The key comes from the environment or a KMS and is rotatable via MultiFernet. That package is not installed yet. No token or ID number is stored today.

Phase 1 tables that exist now:

- `Enquiry` and `RateHit` store contact and consultation requests and the hourly limit. Enquiry text is passed through Django's `strip_tags` before it is saved.
- `TaxRule` is narrower than the target row above: `name`, `code`, `rate` (percentage points, empty when no rate applies), `basis`, `effective_from`, `effective_to`, `active`, and `notes`. A rule cannot be active without a rate. The same code may have several dated rows. VAT 15%, NHIL 2.5%, and GETFund 2.5% are seeded inactive from 1 January 2026, each still marked for GRA verification. The COVID-19 levy row has no rate. The seed records that GRA announced abolition from 1 January 2026, and the firm verifies that status before any edit. PAYE bands, SSNIT, withholding tax, and corporate income tax are not seeded yet. They are added and verified before Phase 4 calculations.

`accounts`, `clients`, `documents`, `messaging`, `audit`, and `tasks` now hold the Phase 2 models described above.

## 4. Repository layout

```text
apps/web/            Next.js 15.5, React 19, TypeScript, Tailwind 4, shadcn/ui
  app/(site)/        public pages
  app/(portal)/      placeholder layout until Phase 2
  app/api/           BFF routes for contact and consultation requests
  lib/api.ts         handwritten typed client for those two forms
  config/firm.ts     the only public name, contacts, and canonical URL
  lib/services.ts    the six public service pages
packages/brand/      colour and type tokens, SVG marks, licensed fonts
services/api/        Django 5.2 project
  config/settings/   base, dev, prod, test
  contact/           enquiries, rate limit, mail
  tax/               TaxRule, admin, public calendar API
  accounts/ clients/ documents/ messaging/ audit/ tasks/
  integrations/      base.py, quickbooks/, xero/, csv/
infra/               render.yaml (API only, plan: free), vercel.json, docker-compose.dev.yml
.github/workflows/   ci.yml (lint, typecheck, vitest, pytest, Playwright)
                     security.yml (CodeQL, pip-audit, npm audit, gitleaks)
                     dependabot.yml
docs/                this document, ADR, threat model, deployment guide, brand, runbook
```

`lib/api.ts` is not generated. drf-spectacular exposes `/api/schema/` only when `DEBUG` is on. The OpenAPI title is "Practice API".

The public service pages are Accounting, Bookkeeping, Taxation, Internal audit outsourcing, External audit, and Business advisory. Taxation covers corporate and individual income tax, VAT, PAYE, and withholding tax. Payroll and SSNIT obligations are on the tax calendar. Final accounts and payroll computations are Phase 4 product work.

## 5. Security

Mapped to the OWASP Top 10 (2021, with the same themes carried into the 2025 list). The Phase 1 controls that already exist are described in the [threat model](threat-model.md). The list below is the bar for the portal as well.

- **A01 Broken access control.** Deny by default. Per-object permission classes. Client scoping tests on every endpoint. An IDOR suite. DRF's default permission is authenticated. Contact, booking, health, and the public tax-rule list opt in to public access.
- **A02 Crypto.** TLS 1.3 at the edge, HSTS preload, Argon2id, encrypted tokens and secrets, R2 SSE plus per-file data keys, signed short-lived download URLs (5 minutes or less).
- **A03 Injection.** Django ORM only (parameterised queries), DRF serializers to validate input, bleach or markdown sanitising on portal messages, React auto-escaping. Enquiry text uses `strip_tags` today.
- **A04 Insecure design.** Threat model in `docs/`. MFA is mandatory for staff roles and offered or encouraged for clients, with a setting to enforce it.
- **A05 Misconfiguration.** Strict CSP (nonce-based, `frame-ancestors 'none'`, no `unsafe-inline` scripts), `X-Content-Type-Options`, Referrer-Policy, Permissions-Policy, `DEBUG` off, admin on a non-default path (`manage-internal/` unless `ADMIN_URL` is set otherwise) with optional IP allow-listing.
- **A06 Components.** Dependabot, pip-audit, and npm audit in CI, with pinned lockfiles.
- **A07 Auth failures.** django-axes lockout (5 failures, then a 15-minute lock with backoff), DRF throttling, rate limiting on login, reset, and MFA, a 30-minute idle session timeout, session rotation on login, and a breached-password check (`zxcvbn` plus a minimum length of 12). The length check is already on. The lockout, the idle timeout, and `zxcvbn` are Phase 2a.
- **A08 Integrity.** Signed webhooks (Intuit verifier token). CI, a protected `main` branch, and required reviews. Stephen merges pull requests.
- **A09 Logging.** An `AuditLog` row on every login, MFA event, document view, download, or upload, permission change, connector connect or disconnect, and tax-rule edit. Sentry for errors, with PII scrubbed. The audit table and the Sentry SDK are not in the tree yet.
- **A10 SSRF.** Connectors call only allow-listed provider hosts. `assert_allowed_host` already enforces the QuickBooks, Xero, and Sage hosts.
- **Ops.** Neon point-in-time restore is the first copy. On the free tier the history window is 6 hours, so it is not the only backup. Take an encrypted `pg_dump` at least daily on the free tier, using the direct connection string, and store it outside Neon and outside git. Once R2 exists, put the ciphertext in a private backup bucket. Run a restore drill before production and again each quarter, into a new Neon branch, then delete that branch. Uploads get a malware-scan hook (ClamAV or a file-type check) and a size cap of 25 MB. Today's `DATA_UPLOAD_MAX_MEMORY_SIZE` is 1 MB and is a separate cap for the enquiry API.
- **Ghana Data Protection Act, 2012 (Act 843).** A privacy notice, consent, a data-subject request process, and a note that registration with the Data Protection Commission is the firm's action. The public forms do not ask for a TIN or a Ghana Card number.

## 6. Hosting and cost

Estimates below are the ones already recorded in [docs/DEPLOYMENT.md](DEPLOYMENT.md), checked in November 2026, in US dollars before tax. Confirm the current price on the vendor's site before approving a charge. Nothing is created or bought without Stephen's approval, including a free project.

| Item | Now | When it changes |
|---|---|---|
| Vercel | Hobby is $0 and is limited to non-commercial use | Pro at $20 / month before the site is used commercially |
| Render | One web service, `plan: free` in `infra/render.yaml`. The free service sleeps. The blueprint creates no database | Starter web at about $7 / month for an always-on API, as a separate approval. Leave `plan: free` in git until that change is approved |
| Neon Postgres | Free tier. It does not expire after 30 days. 100 CU-hours and 1 GB of storage per project, scale to zero after 5 minutes | Launch only if a free limit is hit, and only with approval. Launch has no monthly minimum |
| Cloudflare R2 | 10 GB free, no egress fee. Not created in Phase 1 | When the portal stores files |
| Email (Resend or Brevo) | Free tier (Resend about 3,000 / month, Brevo about 300 / day) | When volume exceeds the free cap |
| Domain and Cloudflare DNS / WAF | The site is already on the origin in `firm.url`. DNS and Turnstile are Cloudflare's free plan | A further domain, or Cloudflare Pro, needs its own approval |
| Sentry | Free developer tier, after the SDK is merged | A paid plan needs approval |
| Intuit developer | Free sandbox | Production app review in Phase 3, after approval |

Production for Phases 1–3 is about **$28 / month** when the site is on Vercel Pro, the API is on Render Starter, Neon stays on the free tier, and AI is off. Phase 4 stays in that range unless PDF rendering needs a larger Render instance, in which case the deployment guide budgets up to about $40. Phase 5 adds model usage and is about $40–80 at low volume, with a cap set in the provider dashboard. Do not add a Render workspace Pro plan or Cloudflare Pro to hit the $28 figure. Client ledgers do not go on the free Neon project, and a pull-request preview never receives the production database URL.

`DATABASE_URL` on Render is the Neon pooled string (`sslmode=require`). Migrations use `DIRECT_DATABASE_URL`, because Neon's pooler is PgBouncer in transaction mode and Django's migrate advisory lock needs a direct connection.

## 7. Phase 1: Firm website

**Scope.** `apps/web`, `packages/brand`, and the enquiry API. Pages: Home, About, Services (the six pages in `lib/services.ts`), Industries, Insights (MDX), Tax calendar, Property opportunities, Contact, Book a consultation, Privacy, Terms, Cookie notice, and Client login. The login page explains the future portal and posts no credentials. Brand tokens come from `packages/brand`. Identity comes from `config/firm.ts`.

The tax calendar keeps ordinary statutory deadlines in `apps/web/lib/tax-calendar.ts` and reads active, currently effective VAT, NHIL, GETFund, and COVID-19 levy rules from `GET /api/tax-rules/`. If the API is unavailable, the page still renders the dates and shows no rates. Seeded rules stay inactive until the firm verifies them.

Contact and consultation forms post to Next.js, which proxies to Django. Both use a honeypot and Cloudflare Turnstile. In development the notification is printed in the API process, addressed to the email in `firm.ts`.

**Acceptance criteria**

1. Every page renders on mobile (360 px) and desktop. Lighthouse scores are at least 90 for Performance, Accessibility, Best Practices, and SEO.
2. WCAG 2.1 AA: contrast, keyboard navigation, alt text, focus states.
3. No firm-name or contact literal appears outside `config/firm.ts`. CI runs `scripts/check-firm-literals.mjs`.
4. The contact form validates on both client and server, is rate limited (5 per hour per IP, counted separately from bookings), passes the honeypot and Turnstile checks, and delivers to the email in `firm.ts`.
5. Security headers score A on securityheaders.com. The CSP has no `unsafe-inline` scripts. HSTS is set. Submitting the domain to the HSTS preload list is a separate approval.
6. SEO: metadata, Open Graph, `sitemap.xml`, `robots.txt`, and LocalBusiness / AccountingService JSON-LD built from `firm.ts` and `NEXT_PUBLIC_SITE_URL` when that override is set to the same origin.
7. CI passes (lint, typecheck, unit tests, Playwright smoke). A Vercel preview deploys for each pull request on the project Stephen has approved. The live origin is `firm.url`.

A recorded Lighthouse score and a securityheaders.com grade still depend on a measurement against the HTTPS host. The header set those grades expect is already what the middleware and `next.config.ts` send.

## 8. Phase 2: Secure client portal

Delivered in sub-parts. 2a is the next change. Staging and production wait until Stephen approves any paid service the deployment guide names.

- **2a. Identity and RBAC.** Email and password (Argon2id), invite-only onboarding (staff invite clients, no self-signup), email verification, password reset, TOTP MFA plus recovery codes, passkeys, lockout and throttling, session timeout, roles Partner / Manager / Staff / Client, and a user-management UI.
- **2b. Clients and tenancy.** Client, ClientCompany, ClientMembership, staff assignment, scoping middleware, and row-level security.
- **2c. Documents.** Upload and download to R2 with signed URLs, folders by year and category, versioning, type and size validation, a malware-scan hook, and a requested-documents checklist.
- **2d. Messaging.** Threads per client, attachments linked to Documents, read receipts, and email notifications that contain no sensitive content.
- **2e. Tasks and appointments.** A staff task board, client-visible requests, appointment booking against staff availability (Africa/Accra), and `.ics` invites.
- **2f. Audit and admin.** An `AuditLog` row for every sensitive action, an audit viewer (Partner only) with filter and CSV export, and a staff dashboard. Tax-rule editing already exists in the Phase 1 admin. Calculating from those rules is Phase 4. Editing a rule must be audited once the audit log exists.

**Client dashboard.** Outstanding requests, recent documents, messages, upcoming deadlines and appointments, plus an empty-state card for connecting accounting software. That card is wired up in Phase 3.

**Acceptance criteria**

1. A client user can access only their own clients' data. An automated IDOR suite covers every endpoint for all four roles, and a cross-tenant request returns 404.
2. Staff roles cannot reach the portal without MFA (TOTP or passkey). Passkey register, login, and remove work in Chrome, Safari, and Edge.
3. Passwords are stored as Argon2id (verified in a test). Five failed logins lock the account for 15 minutes, and both the lock and the unlock are audited.
4. Sessions expire after 30 minutes idle. Logout invalidates the session server-side. CSRF is enforced on all unsafe methods.
5. Uploaded files are encrypted at rest and are never publicly readable. Download URLs expire in 5 minutes or less, and every view or download is audited.
6. Audit logs are append-only. An UPDATE or DELETE is rejected by the database.
7. Tax rules can be created, edited, and versioned in the admin with no code change, and every change is audited.
8. The test suite covers at least 80% of the backend. An OWASP ZAP baseline scan shows no High findings. pip-audit and npm audit show no High or Critical issues.
9. Staging uses its own Neon branch. A Vercel preview and the Render service are deployed only after Stephen approves any paid change. Client data does not sit on the free tiers.

## 9. Later phases

- **Phase 3, accounting connectors.** The QuickBooks Online OAuth 2.0 flow: connect, then realm id and encrypted tokens, automatic refresh, disconnect, and revoke. Live profit and loss, balance sheet, trial balance, general ledger, aged receivables and payables, cash flow, and ratios, normalised and cached. Xero comes next, then Sage, with CSV or Excel trial-balance import as the fallback that does not use OAuth. Intuit's production security questionnaire is required before live company data, and Stephen approves that submission. Signed Intuit webhooks, and the equivalent Xero check. A scheduled token refresh is added in this phase. `django-q2` is not installed today.
- **Phase 4, year-end tools.** Trial-balance import and mapping, year-end journals, working papers, final accounts PDF (WeasyPrint, proved on a dev service before production, because the native Render image does not ship Cairo and Pango), corporate income tax, VAT, NHIL, GETFund, PAYE, SSNIT, and withholding-tax computations from `TaxRule`, management accounts and KPIs, engagement letters with e-signature, and deadline reminders. No e-sign vendor is chosen. An in-app signature needs no new account. A vendor signature product is a new approval. GRA rates, bands, and effective dates are verified by the firm before a computation is relied on.
- **Phase 5, AI.** Transaction categorisation, anomaly detection, suggested adjusting journals, plain-language report explanations, a client chatbot grounded only in that client's data, and performance summaries. All of it is opt-in, with human review before a suggestion becomes a journal. Client content is not used to train a model. The provider is an API account with a monthly spend cap, chosen by Stephen. The feature ships off until `AI_ENABLED` is set for the environment he approves. The privacy notice is updated, in the site content, before any client is opted in.
