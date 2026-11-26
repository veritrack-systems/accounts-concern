# Local development

## First run

From the repository root:

```bash
cp .env.example .env
npm ci
python3 -m venv services/api/.venv
services/api/.venv/bin/pip install -r services/api/requirements-dev.txt
services/api/.venv/bin/python services/api/manage.py migrate
```

## Processes

Terminal A:

```bash
npm run dev
```

Terminal B:

```bash
services/api/.venv/bin/python services/api/manage.py runserver
```

Open http://127.0.0.1:3000. Submit the contact form. The API terminal prints the email, addressed to the mailbox in `apps/web/config/firm.ts`.

Turnstile uses Cloudflare's always-pass test widget unless `NEXT_PUBLIC_TURNSTILE_SITE_KEY` is changed. That variable is read when the Next.js server starts. Restart `npm run dev` after editing it. Because it is a `NEXT_PUBLIC_` value, a production build bakes in whatever was set at build time.

## Postgres

Local development uses sqlite, or Postgres from Docker. Production Postgres is Neon. This runbook does not create a Neon project, and it does not use Render Postgres.

```bash
docker compose -f infra/docker-compose.dev.yml up -d
```

Set `DATABASE_URL` from the commented local example in `.env.example`, then run `manage.py migrate` again. sqlite remains the default when `DATABASE_URL` is empty. Do not paste a Neon URL into the local `.env` unless you are deliberately using a personal Neon branch that holds no real enquiries. The local compose password is not a production secret.

## Useful commands

```bash
npm run lint
npm run typecheck
npm test
npm run build && npm run test:e2e
(cd services/api && .venv/bin/ruff check . && .venv/bin/pytest)
```

Development writes its generated files to `apps/web/.next-dev`; production builds use `apps/web/.next`. You can keep the development server running while building. Playwright starts its own production server on 127.0.0.1:3100 and does not reuse the development server.

After changing `next.config.ts`, restart the development server. If an older server reports missing JavaScript chunks or manifests, stop it and run `npm run dev` again so it loads the separate development output directory.

## Changing the firm name

Edit `apps/web/config/firm.ts` only. Do not paste the name, email, phone, street, or postal code into a component, article, or test. The scan compares the whole repository, ignoring dependencies and build output.

## What is intentionally absent

- No Vercel project and no Render service were created.
- No client login. `/login` explains that the portal is later.
- QuickBooks, Xero, and CSV connectors raise `NotImplementedError`.
- Staff MFA, row-level tenancy, document storage, and the tax-rule editor are not in this phase.

Hosting steps, when a deployment is approved, are in [docs/DEPLOYMENT.md](../DEPLOYMENT.md). This runbook does not start those hosts.
