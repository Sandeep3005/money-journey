# Money Journey

## What This Is

A personal finance goal-tracking web app where every financial target is treated as a **journey** — with a destination (target amount), an origin (starting point), and a current position (progress). Users define journeys like Retirement or Foreign Trip, track progress through investment components (Stocks, MF, FD, Post Office schemes) contributed by one or more people, and keep all financial data completely private on their own machine.

## Core Value

One place to see all your financial journeys, who's contributing what, and whether your nominee paperwork is in order — with no data ever leaving your device.

## Requirements

### Validated

(None yet — ship to validate)

### Active

**Journeys & Components**
- [ ] User can create a journey with a name, type (long/short), and target amount
- [ ] Journey types: Long (Retirement, Education, Foreign Trip) and Short (Buy PC, Buy Mobile, custom)
- [ ] Each journey can have multiple components (investment instruments: Stocks, MF, FD, Post Office scheme, etc.)
- [ ] Each component tracks: current amount, start date, maturity date, instrument ID, nominee status
- [ ] Nominee field is optional per component type (e.g., MF may not require one)
- [ ] Missing nominee on a component that expects one shows a red flag warning
- [ ] Nominee details are captured when nominee is marked as done
- [ ] Each component is tied to exactly one contributor

**Contributors & Access**
- [ ] Setup flow captures all contributor names (minimum 1)
- [ ] One contributor must be designated as Admin
- [ ] Admin can access and edit all journeys and components
- [ ] Non-admin contributors can view the main dashboard
- [ ] Non-admin contributors can access data entry pages only for journeys they're part of
- [ ] Non-admin contributors can edit only the components they own

**Data Gathering Wizard**
- [ ] Multi-stage setup flow must be completed before dashboard unlocks
- [ ] Step 1: Capture how many contributors and their names/roles
- [ ] Step 2: Capture how many journeys the user wants to track
- [ ] Each journey gets its own dynamically-generated page in the wizard
- [ ] User can assign components and link them to contributors within each journey page

**Dashboard**
- [ ] Shows a summary card for every journey with progress (current total vs target)
- [ ] Visual progress indicator per journey
- [ ] Surfaces nominee red flags that need attention across all journeys
- [ ] Accessible to all roles (admin and contributors)

**Planning (Premium)**
- [ ] User can input a monthly investment amount for a journey
- [ ] App calculates projected completion date based on current amount + monthly input
- [ ] Foundation for Phase 2 on-track/behind tracking

### Out of Scope

- On-track vs behind indicators — deferred to Phase 2 (requires planning data first)
- Cloud sync or external database — privacy constraint, local only forever
- Shopping history / gift generation — unrelated, excluded

## Context

- Target user: Indian households managing long-term savings across multiple instruments and family members
- Nominee tracking is a first-class feature — it's legally important and often neglected
- The app is privacy-first by design; no account creation, no server, no telemetry
- Phase 3 (succession planning) is conceptually important: if a contributor or admin dies, the app should show all their investments and how a successor can claim them, plus a workflow to transfer admin rights

## Constraints

- **Tech**: Web app with embedded local DB (SQLite or IndexedDB) — no external server, no cloud
- **Privacy**: 100% local; data never leaves the device
- **UI**: No existing design — a UI design phase (using `/gsd-sketch` or `/gsd-ui-phase`) is required before executing any frontend phase
- **Auth**: Role-based but local — no OAuth, no email verification; login identifies which contributor is at the keyboard

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Local-only embedded DB | Privacy-first — user explicitly does not want data leaving the machine | — Pending |
| Journeys as core unit (not accounts or people) | Mental model matches how users think about financial goals | — Pending |
| Admin role is mandatory | Someone must always have full access to avoid lockout | — Pending |
| Nominee tracking as a first-class feature | Foundation for Phase 3 succession planning; legally critical | — Pending |
| Planning section scoped to Phase 2 | On-track/behind requires projection data that doesn't exist in v1 | — Pending |

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition** (via `/gsd-transition`):
1. Requirements invalidated? → Move to Out of Scope with reason
2. Requirements validated? → Move to Validated with phase reference
3. New requirements emerged? → Add to Active
4. Decisions to log? → Add to Key Decisions
5. "What This Is" still accurate? → Update if drifted

**After each milestone** (via `/gsd-complete-milestone`):
1. Full review of all sections
2. Core Value check — still the right priority?
3. Audit Out of Scope — reasons still valid?
4. Update Context with current state

---
*Last updated: 2026-05-01 after initialization*
