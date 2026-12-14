# STRIDE threat model: Bayani Trucking

_Written 2026-12-14 from the code on branch `fix-payout-decimal-step`. Findings come from
reading the source. Supabase dashboard settings, Vercel project settings and Google
account settings were not inspected; anything that depends on them says so._

## 1. System overview

| Component | What it is | Notes |
|---|---|---|
| Browser | Next.js 15 App Router UI | Receives server-rendered pages and RSC payloads (`initial*` props) |
| Vercel (`sin1`) | Hosts pages, server actions, `/auth/signout` route, middleware | `main` auto-deploys to production |
| Supabase Auth | Email + password logins | Driver emails are not real inboxes, so admins are the password-recovery path |
| Supabase Postgres | **Single live database** shared by production and every local dev copy | Prisma connects as table owner (bypasses RLS) |
| Supabase Storage | `employee-photos` (public), `employee-documents` (private), `truck-documents` (private) | Writes only via service-role key in server actions |
| Gmail (SMTP, app password) | Sends lead pitch emails | Optional, off when `GMAIL_*` is blank |
| Developer machines + `scripts/` | Provisioning, RLS, storage setup, password import | Run with `.env` that points at production |

### Roles

- **admin**: everything, including logins, decrypted passwords, government ID cards, bookkeeping, rates.
- **secretary** (`requireStaff`): shipments, payouts, employee list, truck pages.
- **employee**: log shipments (`saveShipment`), view own profile/payouts; drivers also log truck fuel/repairs/checks and view truck documents.

### Trust boundaries

```mermaid
flowchart LR
  subgraph Internet
    B[Browser: admin / secretary / employee]
    A[Anonymous attacker]
  end
  subgraph Vercel
    MW[middleware.ts<br/>getUser]
    P[Server pages<br/>requirePageRole]
    SA[Server actions<br/>requireAdmin / requireStaff / requireUser]
  end
  subgraph Supabase
    AUTH[Auth]
    DB[(Postgres<br/>RLS on, no policies)]
    REST[PostgREST + anon key]
    ST[(Storage buckets)]
  end
  DEV[Dev laptop + scripts/<br/>.env with service-role key]
  G[Gmail SMTP]

  B -->|TB1 HTTPS + session cookie| MW --> P & SA
  A -->|TB1| MW
  A -->|TB2 anon key is public| REST --> DB
  A -->|TB2 public bucket URLs| ST
  P & SA -->|TB3 Prisma as owner| DB
  SA -->|TB3 service role| ST
  SA -->|TB3| AUTH
  SA -->|TB4 app password| G
  DEV -->|TB5 direct prod access| DB & AUTH & ST
```

### Assets, most sensitive first

1. Employee login passwords (AES-256-GCM in `Profile.encryptedPassword`, decryptable by admins).
2. Government ID numbers and card photos (PhilHealth, SSS etc.).
3. Secrets: `SUPABASE_SERVICE_ROLE_KEY`, `CREDENTIALS_ENCRYPTION_KEY`, `DATABASE_URL`/`DIRECT_URL`, `GMAIL_APP_PASSWORD`.
4. Payroll data: per-shipment driver/helper payouts, salary payments.
5. Financial ledgers: billables, disbursements, collection receipts, expenses.
6. Client and supplier contacts, rates, leads.
7. Truck documents (OR/CR certificates).

## 2. Existing controls (verified in code)

- `middleware.ts` calls `supabase.auth.getUser()` (server-revalidated) and redirects every non-public path to `/login`.
- `lib/auth.ts` resolves the role from the `Profile` table, never from the client. `getClaims()` verifies the JWT signature.
- Every exported server action in `lib/actions/*` starts with `requireAdmin` / `requireStaff` / `requireTruckLogger` / `requireUser` (all checked; `saveCollectionReceipt`/`updateCollectionReceipt` delegate to `writeCollectionReceipt`, which calls `requireAdmin`).
- Inactive employees: login refused in `signIn`, and an existing session is killed on its next request (`isLoginDisabled` + root layout redirect).
- RLS enabled with no policies on Prisma tables (`prisma/rls.sql`), closing the public PostgREST API.
- Private buckets for government IDs and truck documents, served only through short-lived signed URLs from guarded actions.
- Uploads check MIME type and size and use server-generated paths (`${id}/${Date.now()}.ext`), so no path traversal from filenames.
- Passwords encrypted with AES-256-GCM, random 12-byte IV, auth tag.
- Viewing all credentials and government ID cards writes a `console.info` line naming the admin.
- Rate changes recorded in `DestinationRateHistory` / `ClientRateHistory` with `changedById`; shipments, leads and activities carry `createdById`.
- Lead email honours `DO_NOT_CONTACT` and sends plain text with an opt-out footer; imports are capped at 1,000 rows.
- No `dangerouslySetInnerHTML`, `$queryRawUnsafe` or `$executeRawUnsafe` anywhere in `app/`, `components/`, `lib/`.
- Secrets gitignored (`.env*`, `*.local.json`); `scripts/credentials.local.json` exists locally but has never been committed.

## 3. STRIDE analysis

Risk = likelihood × impact for this business (small team, a few dozen logins, one live DB).

### S: Spoofing

| # | Threat | Current state | Risk | Recommendation |
|---|---|---|---|---|
| S1 | Password guessing / credential stuffing on `/login` | Supabase Auth's built-in rate limits only (not verified in dashboard). No MFA. Generated driver passwords' strength depends on `provision` code. | Medium | Confirm Supabase auth rate limits; enable TOTP MFA for **admin** accounts at least. |
| S2 | Stolen admin session (shared office PC, phone left signed in) | Session cookies managed by `@supabase/ssr`; no idle timeout found. | Medium | Set a shorter JWT expiry / inactivity timeout in Supabase; sign-out reminder on shared devices. |
| S3 | Someone with a dev `.env` acts as any user | Service-role key lets scripts create/reset any login. Every dev copy points at production. | High | Limit who holds the service-role key; give collaborators a key-less `.env` unless they provision users; rotate when someone leaves. |
| S4 | Phishing an admin for credentials | Admin can decrypt every employee password, so one phished admin compromises all logins. | Medium | MFA on admins (S1); see I1. |

### T: Tampering

| # | Threat | Current state | Risk | Recommendation |
|---|---|---|---|---|
| T1 | Employee logs a shipment naming another driver/helper or inflating payout inputs (weight, pighead count, extra helper) | `saveShipment` only needs `requireUser`; payout is computed server-side from rates, but the crew and quantities are user input. Admin/secretary approval exists. | Medium | Ensure unapproved shipments never count toward payouts; consider restricting employees to shipments where they are the driver or helper. |
| T2 | Direct writes to tables via the public anon key | RLS on, no policies. **`DestinationRateHistory` and `ClientRateHistory` are missing from `prisma/rls.sql`**, so they may be readable/writable through PostgREST with the public anon key. | **High** | Add both tables to `rls.sql` and run `npm run db:rls`. Then verify in the Supabase dashboard that every table shows RLS enabled. |
| T3 | RLS silently dropped after a `db:push` recreates a table | Documented gotcha in `HANDOFF.md`; relies on people remembering. | Medium | Add a read-only check script (query `pg_tables.rowsecurity`) and run it after each schema change. |
| T4 | Destructive command against the only database (`db:seed`, `migrate reset`, `--accept-data-loss`) | Forbidden in `CLAUDE.md`, but nothing technical prevents it. | High | Remove or guard `db:seed` in `package.json` (e.g. refuse unless `ALLOW_SEED=1` and the URL is not production); create a separate dev/staging Supabase project; confirm Supabase PITR/backups are on. |
| T5 | Unreviewed code reaching production | `main` auto-deploys; rule says PRs only. | Medium | Turn on GitHub branch protection for `main` (require PR + review). |
| T6 | Upload content spoofing (file claims `image/jpeg` but is something else) | MIME type comes from the browser; bucket `allowedMimeTypes` also enforces declared type only. Private buckets are served via signed URL with stored content type. | Low | Optionally sniff magic bytes server-side; keep `employee-photos` limited to JPEG/WebP. |
| T7 | CSRF on server actions | Next.js server actions are POST-only with Origin checks built in. | Low | None needed; avoid adding GET route handlers that change state (`/auth/signout` is GET but only logs out). |

### R: Repudiation

| # | Threat | Current state | Risk | Recommendation |
|---|---|---|---|---|
| R1 | Admin edits or deletes a shipment, payout, expense or billable and nobody can tell who/what changed | `createdById` on creation, history tables for rates only. Updates and deletes of shipments, payouts, expenses, billables, disbursements, receipts are not audited; deletes are hard deletes. | Medium | Add an `AuditLog` table (actor, action, entity, before/after JSON) written by the update/delete actions, at least for money tables. |
| R2 | Sensitive reads (all passwords, gov ID cards) only logged to `console.info` | Vercel log retention is short and logs are not tamper-evident. | Medium | Write these to the audit table too. |
| R3 | Secretary approval vs admin approval not distinguishable later | Approval flags exist; check whether approver id is stored. | Low | Store `approvedById` / `approvedAt`. |

### I: Information disclosure

| # | Threat | Current state | Risk | Recommendation |
|---|---|---|---|---|
| I1 | **Employees receive every shipment's payouts** | `app/page.tsx` has no `requirePageRole`; it server-fetches all shipments (with `driverPayout`, `helperPayout`, `extraHelperPayout`), employees, trucks, clients and routes, then `HomePageClient` redirects employees **client-side**. The data is already in the RSC payload. | **High** | Add `requirePageRole(["admin","secretary"])` at the top of `app/page.tsx` so employees are redirected before any query runs. |
| I2 | **Employees receive everyone's salary payments** | `app/employee/profile/page.tsx` calls `getShipments()`, `getEmployees()` and `getSalaryPayments()` (all employees) with no role or scope check; filtering happens in the client component. | **High** | Use `getSessionUser()` and fetch only the signed-in employee's records (`getSalaryPaymentsForEmployee` already exists); add an equivalent scoped shipment query. |
| I3 | `/employee/shipments/new` sends full employee, truck, client and route lists to every employee | Needed for dropdowns, but includes whatever `mapEmployeeToUi` exposes (remarks, bounty, photo URL). | Low–Medium | Pass a slim `{id, name}` list for the form. |
| I4 | Reversible password storage | Admins can view every password; one key (`CREDENTIALS_ENCRYPTION_KEY`) decrypts all. A DB leak + key leak exposes all logins, and reused passwords elsewhere. | Medium | Accepted trade-off for drivers without email. Reduce blast radius: show password only once after create/reset, and drop "View all logins". |
| I5 | Public `employee-photos` bucket | Anyone with the path can view; paths include employee id + timestamp (hard to guess but not secret). | Low | Acceptable for profile photos; keep sensitive images out of this bucket. |
| I6 | Error messages leak internals | Many actions return `error.message` to the browser (e.g. upload errors, `signIn` returns names of missing env vars and DB error text with URLs stripped). | Low | Return generic messages; log detail server-side. |
| I7 | Secrets on developer machines | `scripts/credentials.local.json` holds plaintext credentials locally; every collaborator's `.env` reaches production. | Medium | Delete local credential sheets after use; keep the service-role key and encryption key to the owner. |
| I8 | Missing security headers | No CSP, `X-Frame-Options`/`frame-ancestors`, `Referrer-Policy` in `next.config.ts` or middleware. | Low | Add `headers()` in `next.config.ts` with at least `frame-ancestors 'none'`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Content-Type-Options: nosniff`. |
| I9 | Open redirect via `?next=` | Middleware sets `next=pathname` (always a relative path); check the login screen only ever redirects to relative paths. | Low | Validate `next` starts with `/` and not `//`. |

### D: Denial of service

| # | Threat | Current state | Risk | Recommendation |
|---|---|---|---|---|
| D1 | Unbounded list queries | `getShipments()` etc. load every row with no pagination, on every page view. Will slow down and raise costs as data grows. | Medium (grows over time) | Paginate or date-limit the main lists. |
| D2 | Large uploads / imports | 4 MB body limit; per-file limits; lead import capped at 1,000 rows. | Low | Fine as is. |
| D3 | Connection pool exhaustion | Transaction pooler with `connection_limit` per `.env.example`. | Low | Keep. |
| D4 | Accidental data wipe (see T4) | Single database. | High | Backups/PITR + separate dev database. |
| D5 | Gmail account suspension from bulk sending | Admin-only, one lead at a time. | Low | Keep per-send; don't add bulk send without throttling. |

### E: Elevation of privilege

| # | Threat | Current state | Risk | Recommendation |
|---|---|---|---|---|
| E1 | Calling a server action directly with a lower role | All exported actions guarded (verified). | Low | Keep the rule; consider a lint check that every `export async function` in `lib/actions` calls a `require*` guard. |
| E2 | Page renders privileged data before a client-side role check | Happens on `/` and `/employee/profile` (I1, I2). `/admin/shipments` is a client-only redirect to `/`. | **High** | Guard on the server in every page under `app/` (not only `/admin/*`). |
| E3 | Secretary changes an employee's role | `updateEmployeeRole` uses `requireStaff`, but a secretary can't change their own role or grant/remove Secretary, and admin profiles are never touched. Only Driver/Helper swaps are possible, which can toggle `isDriver` (truck access). | Low | None beyond keeping these checks. |
| E4 | Driver flag misuse | `isDriver` derives from the server-side employee record and requires `isActive`. | Low | None. |
| E5 | PostgREST access to the two tables without RLS (T2) | Anon key is public. | **High** | Fix with T2. |

## 4. Priority fix list

1. **I1 / E2**: add a server-side role guard to `app/page.tsx`.
2. **I2**: scope `/employee/profile` queries to the signed-in employee.
3. **T2 / E5**: add `DestinationRateHistory` and `ClientRateHistory` to `prisma/rls.sql`, run `npm run db:rls`, then confirm in Supabase that every table has RLS on.
4. **T4 / D4**: confirm backups/PITR; guard `db:seed`; plan a separate dev database.
5. **T5**: branch protection on `main`.
6. **S1 / S4**: MFA for admin logins; confirm auth rate limits.
7. **R1 / R2**: audit log for updates/deletes on money tables and for sensitive reads.
8. **I4 / I7**: reduce password visibility; keep high-value secrets to the owner.
9. **I6 / I8 / I9 / D1**: generic errors, security headers, `next` validation, pagination.

## 5. Not covered / to verify outside the code

- Supabase dashboard: auth rate limits, JWT expiry, MFA availability, backup/PITR status, actual RLS state of every table, Storage bucket policies.
- Vercel: who has project access, environment variable scoping (Preview vs Production), log retention.
- GitHub: collaborator list, branch protection, secret scanning.
- Google account behind `GMAIL_USER`: 2FA, who can see the app password.
- Dependency vulnerabilities (`npm audit`) were not run.
