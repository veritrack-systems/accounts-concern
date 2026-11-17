# Practice website and API

Phase 1 monorepo for the public firm website and a small API skeleton. The public name, tagline, and contact details live only in [`apps/web/config/firm.ts`](apps/web/config/firm.ts). A CI check fails if those literals appear anywhere else.

Nothing in this repository provisions a paid service. Vercel and Render configs are blueprints for later, after they are approved.

## Layout

| Path | What it is |
|---|---|
| `apps/web` | Next.js 15, TypeScript, Tailwind, public site |
| `services/api` | Django 5 and Django REST framework |
| `packages/brand` | Kente Modern colour and type tokens |
| `infra` | Local Postgres, plus Render and Vercel blueprints |
| `.github/workflows` | Lint, typecheck, tests, dependency and secret scans |
| `docs` | Architecture note, threat model, local runbook, [deployment guide](docs/DEPLOYMENT.md) |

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

Postgres is optional in development. Without `DATABASE_URL`, Django uses a local sqlite file. To use Postgres:

```bash
docker compose -f infra/docker-compose.dev.yml up -d
```

Then set `DATABASE_URL` as described in `.env.example`. The database password in that compose file is a local default, not a production secret.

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

In development the notification email is printed in the API process, addressed to the email in `firm.ts`. The contact and booking forms include a honeypot and Cloudflare Turnstile. The values in `.env.example` are Cloudflare's published test keys, which always pass. Replace them before a real deployment. Production API settings refuse the test secret.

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

`npm test` includes the firm-literal scan. Playwright smoke tests need a production build first (`npm run build`) and Chromium (`npx playwright install chromium`).

## Deployment (not done here)

The phase-by-phase procedure is [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md): firm website, client portal, accounting connectors, year-end tools, and AI features. It includes the Vercel and Render steps, the other services each phase needs, environment variables, go-live checks, smoke tests, rollback, and a cost table. Do not create a host or buy a plan until Stephen approves it. The guide does not provision anything.

- **Web:** Vercel project root `apps/web`, with "include source files outside of the root directory" enabled so `packages/brand` resolves. Do not create the project until it is approved. Hobby is non-commercial; plan on Pro before a commercial launch. The strict content security policy is set per request in `apps/web/middleware.ts` (nonce, no `unsafe-inline` scripts, `frame-ancestors 'none'`). Other security headers are also declared in `next.config.ts` and `infra/vercel.json`.
- **API:** `infra/render.yaml` targets the free web and database plans, which are for development only. Production needs the paid starter tiers described in the deployment guide, after approval.

Required variables are listed in `.env.example`. Names for later phases are commented there and are not read by the application yet. Do not commit `.env`.

## Brand

Kente Modern: midnight `#14213D`, kente gold `#E0A526`, terracotta `#C4532D`, kente green `#2E7D4F`, sand `#FAF6EE`. Type is Plus Jakarta Sans and Source Serif 4. Gold is used for fills and for type on midnight. Body text on sand uses midnight, clay, or forest so contrast stays at WCAG AA. The mark is `packages/brand/assets/mark.svg`. The wordmark is rendered from `firm.ts`, not drawn into the SVG.
