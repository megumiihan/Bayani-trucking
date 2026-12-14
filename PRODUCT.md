# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Admin** (owner / manager): approves shipments, sets rates, manages employees, logins,
  bookkeeping, clients, trucks, and sees company totals. Works at a laptop in the office.
- **Secretary** (office staff): logs and edits shipments and payouts, pre-approves shipments,
  views employees and trucks. Cannot see totals, bookkeeping, rates, clients or leads. Works at
  a desk.
- **Employee** (drivers and helpers): logs new shipments, checks their own trips, earnings and
  payments; drivers view truck documents. Mostly on phones, often outdoors or in a truck cab.

## Product Purpose

Internal operations app for Bayani Trucking Services, a trucking company in Northern Luzon
(Region II) that hauls for a small set of contract clients (Pepsi, Big Mak, Roadwise, Bounty,
Charoen, Mobers and others). It replaces spreadsheets: each trip is logged once, crew payouts
are computed automatically per client rules and snapshotted, and the same records feed payroll,
bookkeeping ledgers (BIR-style), fleet compliance and maintenance, and light sales follow-up.
Success: no payout disputes, nobody misses a renewal date, crew can see what they're owed.

## Positioning

Built around this company's actual per-client payout rules (route, distance band, cargo weight,
livestock head count, percentage of trip rate). It isn't a generic fleet tool.

## Operating Context

Office staff work on laptops under ordinary office light; crew log trips on phones in daylight.
Logins are issued by the admin; there is no self sign-up. Ledgers export to Excel for the
accountant. Currency is Philippine peso.

## Capabilities and Constraints

- Next.js 15 App Router, Tailwind v4, Prisma on a single live Supabase database (see CLAUDE.md).
- Roles: admin, secretary, employee. Admin-only pages are role-gated.
- Non-goals: customer portal, online payments, GPS tracking, full accounting, multi-tenant.
- Full requirements live in `PRD.md`.

## Brand Commitments

- Name: **Bayani Trucking Services** (short form "Bayani Trucking").
- Logo (supplied 2026-12-14): red oval disc in a deep-teal ring holding a kraft-cream "B" with
  red dashed road lines inside; "BAYANI" in heavy italic teal letters with white and red
  outlines; "TRUCKING SERVICES" in dark maroon caps. Source: `public/brand/`.
- Brand colors sampled from the logo: deep teal, signal red, kraft cream, dark maroon.
- Confirmed: teal leads interactive UI (primary actions, active navigation, links). Red stays
  with the mark and brand accents so it isn't mistaken for error and danger states.

## Evidence on Hand

- Logo artwork: `public/brand/bayani-logo.png` (full lockup), `public/brand/bayani-mark.png`
  (oval B mark).
- Real operational data lives in the production database. Never invent figures for UI copy.

## Product Principles

1. Log once, trust the number. Payout figures must be legible, exact and consistent everywhere.
2. Office speed first, phone-friendly always: dense on desktop, thumb-sized on mobile.
3. Surface what is overdue or awaiting approval before anything else.
4. Each role sees only what it needs.

## Accessibility & Inclusion

WCAG AA contrast for text and controls; readable in daylight on phones.
