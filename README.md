# Practice website and API

Monorepo for the public firm website and the Phase 2 secure client portal. Product requirements, phases, and current status are in [docs/PRD.md](docs/PRD.md). The public name, tagline, and contact details live only in [`apps/web/config/firm.ts`](apps/web/config/firm.ts). A CI check fails if those literals appear anywhere else.

Nothing in this repository provisions a host or a database. The public site runs on Vercel. The API runs on Render. Postgres is Neon (free tier to start), not a Render-managed database. Creating or upgrading any of those still needs approval.

## Layout

| Path | What it is |
|---|---|
| `apps/web` | Next.js 15, TypeScript, Tailwind, public site |
| `services/api` | Django 5 and Django REST framework |
| `packages/brand` | Burgundy identity, shared colour and type tokens, SVG marks, licensed fonts |
| `infra` | Local Postgres for development. Render blueprint for the API (no database resource). Vercel blueprint |
| `.github/workflows` | Lint, typecheck, tests, dependency and secret scans |
| `docs` | [Product requirements](docs/PRD.md), architecture note, threat model, local runbook, [deployment guide](docs/DEPLOYMENT.md) |

## Prerequisites

- Node.js 22
- Python 3.12

## Setup

```bash
cp .env.example .env
npm ci
python3 -m venv services/api/.venv
services/api/.venv/bin/pip install -r services/api/requirements-dev.txt
services/api/.venv/bin/python services/api/manage.py migrate
```

The site reads the root `.env`. Firm contact details are not environment variables. Change them in `apps/web/config/firm.ts`. The API reads that same file when it addresses the notification email.

PostgreSQL is required in every environment; there is no SQLite fallback. Start the local Compose service and migrate:

```bash
docker compose -f infra/docker-compose.dev.yml up -d
services/api/.venv/bin/python services/api/manage.py migrate
```

Set `DATABASE_URL` if the database is not the Compose default described in `.env.example`. The database password in that compose file is a local default, not a production secret. Production and staging use Neon. Do not point this compose file at a Neon branch.

## Run

```bash
npm run dev
```

In another shell, from the repository root:

```bash
services/api/.venv/bin/python services/api/manage.py runserver
```

- Site: http://127.0.0.1:3000
- API health: http://127.0.0.1:8000/health/
- Contact: `POST /api/contact/`
- Consultation request: `POST /api/bookings/`

In development the notification emails are printed in the API process. Contact enquiries go to the email in `firm.ts`; consultation requests go to the consultations inbox and the visitor also receives a short acknowledgement. The contact and booking forms include a honeypot and Cloudflare Turnstile. The values in `.env.example` are Cloudflare's published test keys, which always pass. Replace them before a real deployment. Production API settings refuse the test secret.

Submissions are limited to five an hour for each form, per client IP. Outside local development, set `BFF_SHARED_SECRET` on both processes so Django trusts the IP forwarded by the Next.js server.

## Checks

```bash
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e
cd services/api && .venv/bin/ruff check . && .venv/bin/pytest
```

The API test suite runs against PostgreSQL and enforces 80% backend coverage. The RLS tests also take a restricted, NOBYPASSRLS role via `RLS_DATABASE_URL`; see the [local runbook](docs/runbooks/local-development.md#tests).

`npm test` includes the firm-literal scan. Playwright smoke tests need a production build first (`npm run build`) and Chromium (`npx playwright install chromium`).

## Tax rules

Run Django migrations, then open **Tax → Tax rules** in the Django admin. Seeded VAT and levy records are inactive. Verify the rate, basis and effective dates with the Ghana Revenue Authority before activating a rule.
The public tax calendar reads active, currently effective rules from the API.

## Deployment

The public site uses the canonical origin in `apps/web/config/firm.ts`. If Vercel sets `NEXT_PUBLIC_SITE_URL`, use the same origin with no trailing slash.

The phase-by-phase procedure is [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md): firm website, client portal, accounting connectors, year-end tools, and AI features. It includes the Vercel, Render, and Neon steps, the other services each phase needs, environment variables, go-live checks, smoke tests, rollback, and a cost table. Do not create a host or buy a plan until Stephen approves it. The guide does not provision anything.

- **Portal:** `/portal/login` is the sign-in. Accounts are invite-only, staff need a second factor, and documents stay in private encrypted storage. The browser talks only to the Next.js BFF at `/api/portal/*`. Changing a second factor requires a step-up password confirmation.
- **Web:** Vercel project root `apps/web`, with "include source files outside of the root directory" enabled so `packages/brand` resolves. Hobby is non-commercial; plan on Pro before a commercial launch. The strict content security policy is set per request in `apps/web/middleware.ts` (nonce, no `unsafe-inline` scripts, `frame-ancestors 'none'`). Other security headers are also declared in `next.config.ts` and `infra/vercel.json`.
- **API:** `infra/render.yaml` is the Render web service only, on the free plan until a paid change is approved. It does not create a database. Set `CSRF_TRUSTED_ORIGINS` to the exact public site origin(s) as well as the API origin; `BFF_SHARED_SECRET` must be at least 32 characters and match on both hosts, and `FIELD_ENCRYPTION_KEY` must be a real random key (production rejects the dev fallback and all-zero test key). `apps/web/config/firm.ts` is resolved from the checkout path; set `FIRM_CONFIG_PATH` if the API image does not include the rest of the monorepo.
- **Postgres:** Neon. `DATABASE_URL` on Render is the pooled connection string (`sslmode=require`), set by hand. Migrations on deploy use the direct string. See the deployment guide.

Production settings are listed in [the web template](apps/web/.env.example) and [the API template](services/api/.env.example). The root `.env.example` is for local development and lists future settings in comments. Run the [Phase 1 smoke test](docs/DEPLOYMENT.md#post-deployment-smoke-test) after deploying.

## Property listings

Add approved listings to `apps/web/config/properties.ts` and place their photos in `apps/web/public/properties/`. Use one unique slug and reference code per listing. The image alt text should describe the view shown. Each listing gets a page at `/properties/[slug]` with a photo slideshow, property facts and an enquiry link that fills in the contact form. The listing page and `/properties` both show a related-properties slideshow. An empty list displays a general enquiry form.

Listings with more than one photo add a `gallery` array; the cover image is used automatically when `gallery` is omitted. Keep prices in US dollars in `priceUsd` and let `formatUsd` render them.

```ts
{
  slug: "replace-with-unique-slug",
  code: "FIRM-REFERENCE",
  title: "Published property title",
  category: "Residential",
  location: "Neighbourhood, city",
  priceUsd: 250_000,
  bedrooms: 4,
  description: "Public summary of the property.",
  features: ["Large compound"],
  image: {
    src: "/properties/replace-with-photo.jpg",
    alt: "Describe the property and the view shown in the photo.",
  },
  gallery: [
    {
      src: "/properties/replace-with-photo-2.jpg",
      alt: "Describe the second view.",
      caption: "Living room",
    },
  ],
}
```

## Brand

Burgundy `#6A021D`, sampled from the supplied logo, with deep burgundy `#450D1D`, ivory `#F8F5F0`, parchment `#EEE8DF` and brass `#B99355`. Type is locally hosted Plus Jakarta Sans and Source Serif 4. The faithful AC mark is `packages/brand/assets/mark.svg`; transparent white and burgundy variants are included. Firm identity and contacts stay in `firm.ts`.

The complete usage guide is [docs/BRAND.md](docs/BRAND.md). Run `npm run brand:export` for a standalone brand presentation, wordmarks, business cards, letterhead, email signatures and a social template in `dist/brand`. After a build, with the site running, `PLAYWRIGHT_CHANNEL=chrome npm run brand:capture` generates PDFs and screenshots using an installed Google Chrome. The browser channel variable is optional if Playwright Chromium is installed.
