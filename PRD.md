# Bayani Trucking Operations App: Product Requirements Document

| | |
|---|---|
| Status | Living document. Describes the product as built, plus open requirements |
| Last updated | 2026-12-14 |
| Owner | Repo owner (see `CLAUDE.md`) |
| Related | `CLAUDE.md` (setup and rules), `HANDOFF.md` (technical background, partly dated), `DATA_FLOW.md` |

---

## 1. Summary

Bayani Trucking is a trucking company based in Northern Luzon (Region II) that hauls for a small
set of contract clients (Pepsi, Big Mak, Roadwise, Bounty, Charoen, Mobers and others). Crews are
a driver plus one or two helpers, and they are paid **per trip**. Each client prices its trips
differently, which makes payroll error-prone when done by hand.

This app replaces the spreadsheets. The office logs every trip once, the app computes what each
crew member earns, and the same records feed payroll, bookkeeping (BIR-style ledgers), fleet
maintenance and sales follow-up.

## 2. Problem

- **Payout math is complex and per-client.** Rates depend on the client, the route, distance
  band, cargo weight, head count of livestock, or a percentage of the trip rate. Manual
  computation causes over/under-payment and disputes.
- **Records are scattered.** Shipments, salary cash-outs, expenses, invoices and truck papers
  lived in separate sheets with no single source of truth.
- **Compliance deadlines get missed.** Truck registration, LTFRB franchise, insurance and NMIS
  accreditation have renewal dates nobody was tracking centrally.
- **Crew have no visibility** into what they've earned and what they've been paid.

## 3. Goals and non-goals

### Goals
1. Every trip is logged once, and its payouts are computed automatically and snapshotted.
2. Admin can approve shipments before they count toward pay, and see what each person is owed
   (earned from approved trips minus cash paid).
3. Employees can see their own trips, earnings and payments.
4. Bookkeeping ledgers (billables / sales invoices, collection receipts, disbursements, expenses)
   live in the same system and export to Excel.
5. Fleet compliance and maintenance are visible at a glance, with overdue items surfaced.
6. A lightweight sales pipeline for prospective clients.

### Non-goals (for now)
- Customer-facing portal, online payments, or GPS / live tracking.
- Full accounting (general ledger, tax filing). The app produces ledgers for the accountant.
- Self-service sign-up. All logins are issued by the admin.
- Multi-company / multi-tenant support.

## 4. Users and roles

| Role | Who | Can do |
|---|---|---|
| **Admin** | Owner / manager | Everything: approve shipments, set rates, manage employees and logins, bookkeeping, clients, leads, trucks, see totals |
| **Secretary** | Office staff | Log and edit shipments and payouts, pre-approve shipments, view employees and trucks. **Cannot** see company totals, bookkeeping, rates, clients or leads |
| **Employee** | Drivers and helpers | Log a new shipment, view own profile and earnings, view truck documents (drivers) |

Rules:
- There is no sign-up. The admin creates an employee and (by default) their login in
  **Admin → Employees**; the generated password is shown once and stored encrypted so the
  admin can look it up or reset it. Driver emails use a non-deliverable domain, so the admin
  is the password-recovery path.
- An employee marked **inactive** loses app access immediately (admins excepted).
- Admin can "view as employee" to preview the crew experience.

## 5. Functional requirements

Status key: ✅ built · 🟡 partial · ⬜ not built

### 5.1 Shipments (trip log): `/`, `/employee/shipments/new`

| # | Requirement | Status |
|---|---|---|
| S1 | Log a shipment: date, truck (plate), client, shipment no., waybill no., driver, helper, optional extra helper (with note), remarks | ✅ |
| S2 | Inputs adapt to the client's calculation type (route + distance, weight, pig head count, platform rate) | ✅ |
| S3 | Payouts (driver / helper / extra helper) computed on save and **stored as a snapshot** so later rate changes don't alter history | ✅ |
| S4 | "No helper" option; a driver acting as helper is paid the driver rate (except weight-based clients) | ✅ |
| S5 | Master dashboard: filter, search, flag rows for review, edit any field, delete | ✅ |
| S6 | Two-step approval: secretary pre-approves (display only), admin approves; only admin-approved shipments count toward pay. Bulk approve | ✅ |
| S7 | Export shipments to Excel | ✅ |
| S8 | Payout preview hidden from employees while logging | ✅ |
| S9 | Payout status per shipment (paid / pending) | ⬜ Currently hardcoded "Pending"; decide to add a column or remove from UI/export |

### 5.2 Payout calculation rules

Each client has one calculation type. All rates are editable by the admin on **Routes & Rates**,
and every change is written to a rate-history audit log (who, when, before/after).

| Type | Example clients | Rule |
|---|---|---|
| **Destination** | Pepsi, Big Mak, Roadwise | Rate looked up by client + farthest route (+ distance band). Separate driver, helper and extra-helper rates per route |
| **Weight** | Bounty | Rate by route + weight tier (kg); different rates for experienced vs. new crew (`bountyExp` tag on the employee) and same-driver cases |
| **Livestock (head count)** | Charoen | Role base pay + (pig heads × that role's per-head rate). Extra helper uses helper rates |
| **Platform** | Mobers | Trip platform rate × company share, then split by configured driver / helper rates |

Requirements:
- R1 ✅ Admin can add clients of each type, add routes / weight tiers, and edit rates with history.
- R2 🟡 **Single source of truth for rates.** Saving a destination shipment reads the database
  first but still falls back to the static sheet (`lib/rates.ts`) for legacy route names, and
  several UI previews read the static sheet. All payout reads must come from the database.
- R3 ⬜ Automated tests for `lib/calculations.ts` (pure functions) before changing rate logic.
  Nothing currently checks the money except manual review.

### 5.3 Employees and payroll: `/admin/employees`, `/admin/employees/[id]`, `/employee/profile`

| # | Requirement | Status |
|---|---|---|
| E1 | Roster with role (driver / helper / both / secretary), active flag, regular flag, photo, remarks | ✅ |
| E2 | Employee detail: trips, earnings by role, shipment approval from this page | ✅ |
| E3 | Salary payment ledger: record and edit cash paid; balance = approved earnings − payments | ✅ |
| E4 | Government IDs (PhilHealth, SSS numbers and card scans) for regular employees, admin-only, files in a private bucket | ✅ |
| E5 | Login management: create, view, reset password, view all logins | ✅ |
| E6 | Employee self-view: own trips, earnings and payments | ✅ |
| E7 | Extended profile fields (employee no., address, emergency contact, tenure) | ⬜ No columns yet; UI shows blanks, tenure derived only from `isActive` |

### 5.4 Trucks and maintenance: `/admin/trucks`, `/admin/trucks/[id]`

| # | Requirement | Status |
|---|---|---|
| T1 | Fleet list with registration details (MV file, plate, engine, chassis, make, model year, wheels, type), purchase/sale info, certificate upload | ✅ |
| T2 | Compliance documents per truck (title, LTFRB, NMIS, insurance…) with renewal dates and files | ✅ |
| T3 | Maintenance board: overdue / due-soon items, scheduled types with intervals, "required" vs "check", reefer-only types | ✅ |
| T4 | Repairs log; repair cost auto-creates a Maintenance & Repairs expense | ✅ |
| T5 | Fuel log per truck | ✅ |
| T6 | Monthly condition checklist with configurable items | ✅ |
| T7 | Secretaries and drivers can view truck documents; editing is admin-only | ✅ |
| T8 | Renewal reminders pushed to the admin (email/notification) | ⬜ |

### 5.5 Bookkeeping: `/admin/bookkeeping` (admin only)

| # | Requirement | Status |
|---|---|---|
| B1 | Billables (sales invoices): invoice no., buyer, taxable amount, output VAT, withholding tax, toggles for VAT / WHT deduction | ✅ |
| B2 | Collection receipts (OR): link one or more invoices; an invoice can be collected only once; amount due snapshotted | ✅ |
| B3 | Disbursements | ✅ |
| B4 | Expenses by category (salary, gov't fees, insurance, maintenance, accidents, loan interest, fuel, others) with VAT purchase / input tax, flag, reimbursed, credit, linked truck / employee | ✅ |
| B5 | Filters and Excel export for each ledger | ✅ |
| B6 | Clients & suppliers directory (legal name, address, TIN); one-off "Others" clients kept out of rates and shipment form | ✅ |
| B7 | Per-client receivables summary (billed vs. collected) | ✅ |

### 5.6 Clients and leads: `/admin/clients`, `/admin/leads` (admin only)

| # | Requirement | Status |
|---|---|---|
| C1 | Client list and detail (legal name, address, TIN, calc type, billing summary) | ✅ |
| L1 | Lead pipeline: status (new → contacted → interested → quoted → won/lost, do-not-contact), type, source, province, industry, next follow-up | ✅ |
| L2 | Activity log (call, email, FB message, meeting, note) | ✅ |
| L3 | Send pitch emails from templates with placeholders via Gmail SMTP (off unless configured) | ✅ |
| L4 | Bulk import leads; convert a won lead into a client | ✅ |
| L5 | Leads link in main navigation | 🟡 Page exists, link hidden in the top navbar |

## 6. Non-functional requirements

| Area | Requirement |
|---|---|
| **Security: authorization** | Every server action checks the session and role (`requireAdmin` / `requireUser` / office-only). Admin-only pages use `requirePageRole`. |
| **Security: data exposure** | 🟡 **Open issue.** `/` and `/employee/profile` load *all* shipments, employees and salary payments on the server and filter by role in the browser. That data reaches every logged-in employee's browser. Requirement: queries must scope to the signed-in employee for the employee role. |
| **Security: database** | Row-level security is on for every table with no policies, so the public anon key can read nothing; all access goes through the app. New tables must be added to `prisma/rls.sql`. |
| **Security: secrets** | Passwords stored AES-256-GCM encrypted; government ID and truck files in private buckets served by signed URLs; `.env` never committed. |
| **Data integrity** | Payouts and names are snapshotted on each shipment. There is one shared live database: no seeding, no destructive migrations (see `CLAUDE.md`). |
| **Performance** | Users are in Manila. Vercel functions pinned to Singapore (`sin1`) next to the Supabase Singapore project. Target: page server time well under 200 ms. Data volume is small (tens of employees and routes), so round-trips, not rows, are the cost. |
| **Usability** | Mobile-friendly for crew logging trips from a phone; Escape closes modals; collapsible admin sidebar. |
| **Auditability** | Rate changes logged with before/after values and the user who changed them; shipments, payments, expenses and ledgers record who created them. |

## 7. Technical overview

- Next.js 15 (App Router) + TypeScript + Tailwind v4, deployed on Vercel from `main`.
- Prisma on Supabase Postgres; Supabase Auth with a `Profile` row per user carrying the role;
  Supabase Storage for photos and documents.
- Pattern: server pages fetch via `lib/queries/*` → client views in `components/views/*` →
  writes via server actions in `lib/actions/*` → mappers in `lib/mappers/*`.
- Excel export via `xlsx`; email via Nodemailer + Gmail app password.

## 8. Success metrics

- 100% of trips logged in the app (no parallel spreadsheet) for a full pay period.
- Zero payout disputes caused by calculation errors per month.
- Payroll prep time per period reduced (baseline to be measured by the owner).
- No truck document past its renewal date without being flagged on the board.
- Ledgers export cleanly for the accountant each month without manual rework.

## 9. Known risks

1. **Rate drift.** Static sheet fallback (`lib/rates.ts`) can disagree with database rates
   without any error. Fixed by R2.
2. **No automated tests** on money logic (R3).
3. **Shared live database.** Any local mistake hits production data.
4. **Employee data exposure** in the browser (see section 6).
5. **Lost encryption key** makes stored passwords unreadable (logins still work; admin resets).
6. **RLS can be lost** if a `prisma db push` recreates a table; rerun `npm run db:rls`.

## 10. Roadmap (proposed priority)

1. Scope employee-role queries to the signed-in employee (security).
2. Add tests for `lib/calculations.ts`.
3. Move all rate reads to the database; retire `lib/rates.ts` and the generated sheet (R2).
4. Decide on payout status per shipment (S9), or mark payouts as paid per pay period.
5. Extended employee profile fields (E7). Needs an additive schema change, agreed first.
6. Renewal and maintenance reminders (T8).
7. Show Leads in the navigation (L5) once the pipeline is in regular use.
8. Refresh `HANDOFF.md` and `DATA_FLOW.md`, which predate trucks, bookkeeping and leads.

## 11. Open questions

- Is a pay-period concept (weekly / semi-monthly) needed, with a payslip per employee?
- Should secretaries ever see payout totals, or only per-shipment amounts?
- Should crew be able to edit or only view a shipment after logging it?
- Do clients need a statement of account generated from billables and receipts?
