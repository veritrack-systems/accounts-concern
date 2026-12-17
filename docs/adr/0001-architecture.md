# ADR 0001 — Phase 1 architecture

## Status

Accepted for the Phase 1 skeleton. Phase 2 (the secure client portal) is now implemented in the tree: identity with logins, MFA (TOTP and passkeys), recovery codes, lockout and server-side sessions in `accounts/`; tenant-scoped clients with PostgreSQL row-level security in `clients/`; encrypted R2 documents in `documents/`; messaging, tasks and an append-only audit log. Accounting connectors remain interfaces that raise `NotImplementedError`, and there is still no Sentry SDK, job runner, or AI client. Deployment guidance in `docs/DEPLOYMENT.md` reflects the current state.

## Context

The practice needs a public website first, and a client portal later. The portal will talk to client accounting systems through official OAuth APIs. The firm name and contact details live only in `apps/web/config/firm.ts`. The public site defaults to the canonical origin in `firm.url`. Keep any production `NEXT_PUBLIC_SITE_URL` override aligned with it.

## Decision

- The browser talks only to a Next.js 15 app. That app renders the public site and proxies form posts to Django.
- Django 5 and Django REST framework own the contact and booking endpoints, the future identity model, and Postgres.
- Brand colours and font names live in `packages/brand` and are imported by Tailwind.
- The public name, tagline, email, phone, street address, postal code, and canonical URL are literals only in `apps/web/config/firm.ts`. CI scans the rest of the tree.
- Sessions, Argon2id, and a non-default admin path are configured now. Login, MFA, tenancy, documents, and accounting connectors are interfaces or empty apps until a later phase.
- Content-Security-Policy is nonce based and forbids `unsafe-inline` scripts. Next.js applies the nonce while it renders, which means HTML is rendered per request rather than fully static. That is a deliberate trade for the header requirement. `upgrade-insecure-requests` is added only when the request is already on HTTPS and not on localhost, so local production builds still load.
- No paid host, database, email provider, or error tracker is created by this change. The site is on Vercel and the API is on Render. Postgres is Neon, on the free tier to start, not a Render-managed database. `infra/render.yaml` blueprints the API service only. `DATABASE_URL` is set from the Neon pooled connection string.
- Notification email uses Django's console backend in development and is addressed to the email parsed from `firm.ts`.

## Consequences

- Lighthouse and a public securityheaders.com grade need an HTTPS deployment. The header set is what that grade expects: HSTS with preload, nosniff, frame denial, referrer policy, permissions policy, and a strict CSP.
- The API must not be exposed as the browser's origin. The Next.js server is the BFF. Set `BFF_SHARED_SECRET` before trusting `X-Forwarded-For`.
- Clearing or changing the tagline is a one-line edit. Remove it if the firm is not ICAG-registered.

Deployment steps for this phase and the later ones are in [docs/DEPLOYMENT.md](../DEPLOYMENT.md).
