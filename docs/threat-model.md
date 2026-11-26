# Phase 1 threat model

Scope: the public website and the enquiry API. The client portal, document store, and accounting connectors are not built yet. This note is the starting point for that later work, not a full assessment of it.

## Assets

- Enquiry contents (name, email, phone, message, requested meeting)
- The practice inbox that receives them
- Availability of the site and the API
- The firm identity in `firm.ts`, which must not be copied elsewhere in the codebase

Out of scope for now: client ledgers, OAuth tokens, uploaded files, staff passwords in production use.

## Actors

- A visitor sending a real enquiry
- A bot flooding the form or stuffing the honeypot
- Someone trying to inject markup into a stored message or the page
- A developer committing a secret or a second copy of the firm contact details

## Controls in this phase

| Risk | Control |
|---|---|
| Spam and form flooding | Honeypot dropped without email, Cloudflare Turnstile, five posts an hour per IP per form |
| Spoofed client IP | Django trusts `X-Forwarded-For` only when `BFF_SHARED_SECRET` matches. Local debug trusts it so the BFF can be exercised |
| Stored XSS | Messages are passed through `strip_tags` before they are saved. React escapes rendered pages |
| Clickjacking and XSS via injected script | `frame-ancestors 'none'`, `X-Frame-Options: DENY`, nonce CSP, no `unsafe-inline` scripts in production |
| Sniffing and downgrade | `X-Content-Type-Options: nosniff`, HSTS with includeSubDomains and preload, TLS at the host |
| Broken access on future routes | DRF default permission is authenticated. Contact, booking, and health opt in to public access |
| Default admin URL | Admin is mounted at `ADMIN_URL` (default `manage-internal/`). An optional IP allow list can be set |
| Weak staff passwords later | Argon2id is the first hasher. Minimum length is 12. MFA and lockout are Phase 2 |
| Secrets in git | `.env` is ignored. `.env.example` has empty secrets and published Turnstile test keys. Gitleaks, npm audit, and pip-audit run in CI |
| Firm identity copied into a template | `scripts/check-firm-literals.mjs` fails CI |
| Sensitive data in the browser | The public form does not ask for TIN, Ghana Card, or a password. The login page does not post credentials |
| Email failure | Production refuses to boot without a real SMTP host, credentials, TLS or SSL, a timeout, and a verified from-address, so an unwired server cannot accept the form and then fail. If sending still throws, the enquiry row is kept and the API returns 502. Development prints the message to the console |

## Residual risk

- The free Render web service sleeps after idle time. Do not treat a sleeping preview as production. Postgres is Neon, not Render Postgres. The free tier's point-in-time history is 6 hours, so that window is not a backup. Production needs the scheduled dump in the deployment guide. Do not put client ledgers on the free Neon project, and do not point a preview at the production branch.
- Turnstile test keys pass every challenge. Production settings refuse the test secret; the web build must still be given a real site key or it will keep the public test key.
- Rate limiting counts rows in Postgres. Two workers can admit one extra request at the boundary. That is acceptable for this limit.
- IP addresses are stored only as a hash with the Django secret. Rotating the secret changes the hash and resets the limit.
- A public securityheaders.com score cannot be recorded until a host is approved.

## Data protection

The privacy page is a draft notice for website enquiries under the Data Protection Act, 2012 (Act 843). It names the controller from `firm.ts`, states the purpose, the 24-month enquiry retention, and how to make a request. Registration with the Data Protection Commission is an action for the firm, not something this repository performs.

Go-live checks for this phase, and the intended controls for the portal and later phases, are in [docs/DEPLOYMENT.md](DEPLOYMENT.md). Those later controls are not implemented in this tree.
