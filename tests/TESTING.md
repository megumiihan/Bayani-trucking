# Unit tests: summary

Bayani Trucking's business rules live in plain TypeScript under `lib/`, so most of
the important behaviour can be tested without a browser or a database. This
suite covers those rules: **16 test files, 247 tests**, all passing, running in
about 3 seconds.

```bash
npm test             # run everything once
npm run test:watch   # re-run on save while you work
npx vitest run tests/unit/payouts   # just one area
```

## Safe by design: no test touches the database

Every copy of the app shares the one live Supabase database (see `CLAUDE.md`).
`tests/setup.ts` replaces the Prisma client in **every** test with a stub that
throws if anything tries to use it. A test that needs database calls (the auth
and payout-action tests) provides its own fake `prisma` with `vi.mock`, so the
tests check what *would* be sent to the database, and nothing is ever written.
Supabase and Next.js (`redirect`, `revalidatePath`) are faked in the same way.

## Core functions of the website, and where they're tested

| # | Core function | What it does for the business | Source | Tests |
|---|---|---|---|---|
| 1 | **Payout calculation** | Works out what the driver, helper and extra helper earn per trip, by client type: Destination (Pepsi, Big Mak, Roadwise), Weight (Bounty, with experienced/new crew and same-driver rules), Livestock (Charoen, per head) and Platform (Mobers, % share) | `lib/calculations.ts` | `unit/payouts/calculations.test.ts` |
| 2 | **Rate lookup** | Matches a shipment's route + distance band to the rate table, with fallbacks to the shortest band and old short route names | `lib/rates.ts` | `unit/payouts/rates.test.ts` |
| 3 | **Rate inputs** | Validates head counts, platform percents, weights and Bounty experience tags | `lib/livestock.ts`, `lib/platform.ts`, `lib/weight.ts` | `unit/payouts/rate-inputs.test.ts` |
| 4 | **Employee earnings & payout ledger** | Each employee's trips, monthly totals and running balance (earned − paid), where unapproved trips don't count yet | `lib/payout.ts` | `unit/payouts/employee-payouts.test.ts` |
| 5 | **Recording salary payouts** | Server actions that save or correct a payout: validation, permission checks, decimals | `lib/actions/payment.ts` | `unit/actions/salary-payments.test.ts` |
| 6 | **Shipment dashboard filters** | Date ranges (today / week / month / custom), status (pending, pre-approved, approved, flagged), search, and keeping filters in the URL | `lib/shipmentFilters.ts` | `unit/shipments/shipment-filters.test.ts` |
| 7 | **Bookkeeping taxes** | 12% VAT and 2% withholding on sales invoices, VAT on expenses, rounding to centavos | `lib/bookkeeping.ts`, `lib/expenses.ts` | `unit/bookkeeping/tax-and-vat.test.ts` |
| 8 | **Client collections** | What each client was billed, has paid and still owes; which invoices are unpaid | `lib/clientCollections.ts`, `lib/billableFilters.ts` | `unit/bookkeeping/client-collections.test.ts` |
| 9 | **Ledger filters** | Filtering billables, receipts and expenses by client, category, date and text | `lib/billableFilters.ts`, `lib/expenseFilters.ts` | `unit/bookkeeping/ledger-filters.test.ts` |
| 10 | **Truck maintenance** | Service due dates, document renewals, and the alerts on the truck board (overdue, due soon, monthly check, condition issues) | `lib/truckMaintenance.ts`, `lib/trucks.ts` | `unit/trucks/maintenance.test.ts` |
| 11 | **Access control** | Admin / secretary / employee permissions, disabled logins for inactive staff, page redirects, who may log truck records | `lib/auth.ts` | `unit/auth/access-rules.test.ts` |
| 12 | **Employee logins** | Generated emails and passwords, and the encryption that lets admins look up a forgotten password | `lib/employeeAccounts.ts`, `lib/credentialCrypto.ts` | `unit/employees/login-credentials.test.ts` |
| 13 | **Government IDs** | PhilHealth and SSS number formatting and validation | `lib/governmentIds.ts` | `unit/employees/government-ids.test.ts` |
| 14 | **Clients & suppliers** | Client calculation types, TIN formatting, supplier sorting and labels | `lib/clients.ts`, `lib/clientDirectory.ts`, `lib/suppliers.ts` | `unit/directory/clients-and-suppliers.test.ts` |
| 15 | **Sales leads** | Email templates, follow-up reminders, email address checks | `lib/leads.ts` | `unit/leads/leads.test.ts` |
| 16 | **Database → screen mapping** | Turning database rows into what the UI shows (dates, names, legacy remarks) | `lib/mappers/*` | `unit/mappers/record-mappers.test.ts` |

## How the tests are laid out

```
vitest.config.ts            test runner settings (path alias @/, time zone)
tests/
  TESTING.md                this file
  setup.ts                  blocks the real database in every test
  helpers/
    factories.ts            makeShipment(), makeBillable(), makeExpense() …
  unit/
    payouts/                1–4: pay rules, rates, employee ledger
    actions/                5: server actions (database faked)
    shipments/              6
    bookkeeping/            7–9
    trucks/                 10
    auth/                   11
    employees/              12–13
    directory/              14
    leads/                  15
    mappers/                16
```

Conventions, so new tests fit in:

- **One folder per business area**, one file per topic. Each file starts with a
  short comment naming what it covers and which `lib/` file it tests.
- **`describe` = the function, `it` = the rule in plain words**, e.g.
  `it("pays only the driver when driver and helper are the same person")`.
  A failing test name should tell you which business rule broke.
- **Build test data with `tests/helpers/factories.ts`** and override only the
  fields the test is about, so each test shows what matters.
- **Pass "today" in explicitly** (most date functions take a `today` /
  `referenceDate` argument) or use `vi.setSystemTime`, so tests don't change
  result depending on the day they run. The time zone is pinned to
  `Asia/Manila` in `vitest.config.ts`.

## Findings worth a look

1. **Expense "input tax" looks wrong.** `computeExpenseVat` in `lib/expenses.ts`
   sets input tax to `VAT purchase × 1.12`, which gives back the full amount
   (₱1,120 in → ₱1,120 input tax). Input VAT is normally `VAT purchase × 0.12`
   (₱120). The test `tax-and-vat.test.ts` pins the *current* behaviour and says
   so; if this is a bug, fix the code and change the expected value to 120.
   Existing expense rows already store the current figure, so a fix would also
   need a decision about old data.
2. **Two sources of rates.** As `HANDOFF.md` notes, payout math reads the static
   tables in `lib/rates.ts`, while `/admin/routes` edits database rates. The rate
   tests check the static tables, which is what payouts actually use today.

## Not covered (and why)

- **React components and pages** (`components/`, `app/`): these need a browser
  test setup (e.g. Testing Library or Playwright). The logic they display is
  covered through `lib/`.
- **Most server actions** (`lib/actions/*`): only the salary payout actions are
  tested. The same mocking pattern (`tests/unit/actions/salary-payments.test.ts`)
  can be copied for shipments, expenses, trucks and so on.
- **Database queries** (`lib/queries/*`) and **Excel exports** (`lib/export*.ts`):
  these are thin wrappers around Prisma and the `xlsx` library; testing them
  usefully needs a separate test database, which this project doesn't have.
