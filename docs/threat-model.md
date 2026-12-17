# Threat model

Scope: the Phase 1 public website and enquiry API, and the Phase 2 secure client portal. Accounting connectors (Phase 3) and later features are out of scope.

## Assets

- Enquiry contents (name, email, phone, message, requested meeting)
- The practice inbox that receives them
- Availability of the site and the API
- The firm identity in `firm.ts`, which must not be copied elsewhere in the codebase

Out of scope: client ledgers, OAuth tokens (Phase 3), and accounting connectors.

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
| Email failure | Production refuses to boot without a Resend API key and a verified from-address, so an unwired server cannot accept the form and then fail. If the firm notification still throws, the enquiry row is kept, the visitor is not acknowledged, and the form still reports success so a retry cannot create a duplicate. Consultation acknowledgements repeat only the submitted date, mode and topic, with replies routed to the consultations inbox. Development prints both messages to the console |

## Residual risk

- The free Render web service sleeps after idle time. Do not treat a sleeping preview as production. Postgres is Neon, not Render Postgres. The free tier's point-in-time history is 6 hours, so that window is not a backup. Production needs the scheduled dump in the deployment guide. Do not put client ledgers on the free Neon project, and do not point a preview at the production branch.
- Turnstile test keys pass every challenge. Production settings refuse the test secret; the web build must still be given a real site key or it will keep the public test key.
- Rate limiting counts rows in Postgres. Two workers can admit one extra request at the boundary. That is acceptable for this limit.
- IP addresses are stored only as a hash with the Django secret. Rotating the secret changes the hash and resets the limit.
- A public securityheaders.com score cannot be recorded until a host is approved.

## Data protection

The privacy page is a draft notice for website enquiries under the Data Protection Act, 2012 (Act 843). It names the controller from `firm.ts`, states the purpose, the 24-month enquiry retention, and how to make a request. Registration with the Data Protection Commission is an action for the firm, not something this repository performs.

Go-live checks for both phases are in [docs/DEPLOYMENT.md](DEPLOYMENT.md).

## Phase 2 — portal controls

| Risk | Control |
|---|---|
| Stolen password | Argon2id, a 12-character minimum, and mandatory MFA for staff. TOTP secrets are Fernet-encrypted; recovery codes are 80-bit random values stored only as SHA-256 digests. |
| Password guessing | Five failures lock the account for 15 minutes. The lock and the unlock are audited, and the lock is enforced for password, recovery-code and passkey login alike. Login, reset and MFA endpoints are throttled. |
| Stolen session changing factors | Removing a passkey, regenerating recovery codes or disabling MFA requires the current password in the request body (step-up re-authentication). Staff accounts cannot drop their last second factor. Passkeys require user verification (PIN or biometric) at registration and authentication. |
| Session fixation or theft | Server-side sessions, `cycle_key` on login, HttpOnly/Secure/SameSite=Lax cookies, CSRF on unsafe methods, and a 30-minute idle expiry. Logout flushes the session. |
| Cross-tenant access | Every queryset is scoped to the caller's clients. Cross-tenant requests return 404. Staff may only manage client accounts that share at least one client with them. PostgreSQL row-level security on the client-owned tables backs this up; a restricted, NOBYPASSRLS role proves the policy. |
| Broken BFF boundary | `/api/` requires `X-BFF-Secret` when configured. Production refuses to boot without it (minimum 32 characters), and direct browser POSTs without the header are rejected before any auth view runs. The browser never sees the Django origin or the secret. |
| Public or leaked documents | Private bucket, SSE plus per-file AES-GCM envelope encryption with an environment key. Type and size checks (25 MB), a magic-number check, a malware-scan hook, and download tokens that expire within five minutes. Every view and download is audited. |
| Sensitive email | Portal notifications carry a subject and a link only: no document contents, TINs, financial figures, or message bodies. |
| Audit tampering | A PostgreSQL trigger rejects UPDATE and DELETE on the audit table. The actor is snapshotted so history survives a user deletion. |
| Unverified tax rates | Tax-rule edits are audited in the admin. Nothing hard-codes or activates a rate; only firm-verified, effective-dated rules act. |
