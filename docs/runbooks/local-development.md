# Local development

## First run

From the repository root:

```bash
cp .env.example .env
docker compose -f infra/docker-compose.dev.yml up -d
npm ci
python3 -m venv services/api/.venv
services/api/.venv/bin/pip install -r services/api/requirements-dev.txt
services/api/.venv/bin/python services/api/manage.py migrate
```

PostgreSQL is required. There is no SQLite fallback. The Compose service is the local default (`postgresql://accounts:localdev@127.0.0.1:5432/accounts`); set `DATABASE_URL` if it is elsewhere. The portal reads `FIELD_ENCRYPTION_KEY`; the development settings supply a fixed, non-secret value when it is unset, so no key is needed to run locally.

## Processes

Terminal A:

```bash
npm run dev
```

Terminal B:

```bash
services/api/.venv/bin/python services/api/manage.py runserver
```

Open http://127.0.0.1:3000. Submit the contact form. The API terminal prints the email, addressed to the mailbox in `apps/web/config/firm.ts`. Booking a consultation prints two: the request to the consultations inbox, and a short acknowledgement to the visitor's address.

Turnstile uses Cloudflare's always-pass test widget unless `NEXT_PUBLIC_TURNSTILE_SITE_KEY` is changed. That variable is read when the Next.js server starts. Restart `npm run dev` after editing it. Because it is a `NEXT_PUBLIC_` value, a production build bakes in whatever was set at build time.

## Postgres

Local development uses PostgreSQL from Docker, like CI and production. Production Postgres is Neon. This runbook does not create a Neon project, and it does not use Render Postgres.

```bash
docker compose -f infra/docker-compose.dev.yml up -d
```

Set `DATABASE_URL` from the commented local example in `.env.example`, then run `manage.py migrate`. If `DATABASE_URL` is empty, the settings still connect to the local Compose service; they never fall back to SQLite. Do not paste a Neon URL into the local `.env` unless you are deliberately using a personal Neon branch that holds no real enquiries. The local compose password is not a production secret.

## Tests

`pytest` runs against PostgreSQL and enforces 80% coverage. It creates and drops a `test_<name>` database. To exercise row-level security as a non-owner role, create a restricted role once and point the RLS tests at it:

```bash
psql -h 127.0.0.1 -U accounts -d postgres -c \
  "CREATE ROLE portal_restricted LOGIN PASSWORD 'localdev' NOBYPASSRLS;"
(cd services/api && TEST_DATABASE_URL=postgresql://accounts:localdev@127.0.0.1:5432/accounts \
  RLS_DATABASE_URL=postgresql://portal_restricted:localdev@127.0.0.1:5432/test_accounts \
  .venv/bin/pytest)
```

The RLS tests skip when `RLS_DATABASE_URL` is unset, so a plain `pytest` still passes locally without the role. Use Python 3.12 for `.venv`: Render (`PYTHON_VERSION` `3.12.3`) and CI (`setup-python` 3.12) run 3.12, and a `.venv` created with a newer interpreter such as 3.14 can drift from the pinned wheels. Recreate it with `python3.12 -m venv services/api/.venv` if `python --version` inside the venv is not 3.12.

## Portal

Sign in at `/portal/login`. Accounts are invite-only. In development, create a staff user and invite clients from the Django shell or the admin at `manage-internal/`. Staff must enrol a TOTP device or passkey before the portal opens for them. A client user needs an email-verified account.

### Demo accounts

To get a working set of accounts and sample data without inviting anyone by hand:

```bash
services/api/.venv/bin/python services/api/manage.py seed_demo_portal
```

It refuses to run unless `DEBUG` is on and the database host is local (`localhost`, `127.0.0.1`, `::1`, `db`, a Unix socket, or `*.local`), because every account shares one known password. An explicit `SEED_ALLOW_NONLOCAL=1` override exists only for a throwaway remote dev database. Re-running it resets the passwords and keeps the data, so run it again after a test wipes the database. All of these sign in at http://127.0.0.1:3000/portal/login with the password `portal-demo-2026`:

| Account | Role | What it demonstrates |
|---|---|---|
| `partner@example.com` | Partner | Every client, audit log, Django admin at `manage-internal/` |
| `manager@example.com` | Manager | Assigned clients, team management, no audit log |
| `staff@example.com` | Staff | One client only, cannot assign other staff |
| `client@example.com` | Client | One client, no second factor |
| `client2@example.com` | Client | Two clients, so the client switcher appears |

The three staff accounts share the TOTP secret `JBSWY3DPEHPK3PXP`. Add it to an authenticator app once and the same six-digit code works for all of them. The TOTP verifier rejects a code whose 30-second step was already used, so if a code is refused, wait for the next one.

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
- QuickBooks, Xero, and CSV connectors raise `NotImplementedError`. They are Phase 3.
- No R2 bucket, Neon project, or Render service is created by this repository.
- AI features are off.

Hosting steps, when a deployment is approved, are in [docs/DEPLOYMENT.md](../DEPLOYMENT.md). This runbook does not start those hosts.
