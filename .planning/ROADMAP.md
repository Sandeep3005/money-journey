# Roadmap: Money Journey

**4 phases** | **27 v1 requirements mapped** | All v1 requirements covered ✓

| # | Phase | Goal | Requirements | Success Criteria |
|---|-------|------|--------------|-----------------|
| 1 | Foundation | App is usable: contributors can log in and enter all journey data | AUTH-01–08, WIZ-01–08, JRNY-01–02, COMP-01–07 | 4 |
| 2 | Dashboard | All journeys visible with progress and nominee health | JRNY-03, DASH-01–04 | 3 |
| 3 | Planning | User can project journey completion dates | PLAN-01–03 | 2 |
| 4 | Succession | Family can find and access all investments if a contributor dies | SUCC-01–07 | 3 |

---

## Phase 1: Foundation

**Status:** COMPLETE — All 4 plans complete

**Plan progress:**
| Plan | Name | Status | Summary |
|------|------|--------|---------|
| 01 | Monorepo Scaffold + Docker | Complete | `01-01-SUMMARY.md` |
| 02 | Database Schema + Migration Runner | Complete | `01-02-SUMMARY.md` |
| 03 | Express REST API (Auth + CRUD) | Complete | `01-03-SUMMARY.md` |
| 04 | React SPA Shell + Router | Complete | `01-04-SUMMARY.md` |

**Goal:** The app is installable and usable. Contributors can be set up, log in, and enter all journey and component data through the wizard and forms.

**Requirements:** AUTH-01, AUTH-02, AUTH-03, AUTH-04, AUTH-05, AUTH-06, AUTH-07, AUTH-08, WIZ-01, WIZ-02, WIZ-03, WIZ-04, WIZ-05, WIZ-06, WIZ-07, WIZ-08, JRNY-01, JRNY-02, COMP-01, COMP-02, COMP-03, COMP-04, COMP-05, COMP-06, COMP-07

**UI hint**: yes — wizard and forms are the entire phase; UI design required before execution

**Success criteria:**
1. Admin can complete the first-run wizard (contributors + PINs + journeys + components) from scratch and reach the dashboard
2. A non-admin contributor can log in and see only their journey data entry pages and the dashboard
3. Red flag appears on any component where nominee status is "not done" and nominee is expected
4. Admin can return to any journey and edit component data; non-admin can only edit their own components

---

## Phase 2: Dashboard

**Goal:** The dashboard gives every contributor a clear picture of where each journey stands and what nominee paperwork still needs attention.

**Requirements:** JRNY-03, DASH-01, DASH-02, DASH-03, DASH-04

**UI hint**: yes — data visualisation and card layout need UI design

**Success criteria:**
1. Each journey card shows a visual progress bar with current total (sum of all components) vs target amount
2. All nominee red flags across all journeys are surfaced on the dashboard in one place
3. Non-admin contributor can view the full dashboard but sees no edit controls for journeys they don't own

---

## Phase 3: Planning

**Goal:** Any contributor can run a "what if I invest X per month" projection and see when they'll complete a journey.

**Requirements:** PLAN-01, PLAN-02, PLAN-03

**UI hint**: yes — projection UI needs design

**Success criteria:**
1. User can enter a monthly investment amount for any journey and see a projected completion date
2. Projection recalculates correctly when the monthly input amount is changed

---

## Phase 4: Succession

**Goal:** If a contributor or admin dies, the family can find every investment they owned, see how to access it, and transfer admin rights without getting locked out of the app.

**Requirements:** SUCC-01, SUCC-02, SUCC-03, SUCC-04, SUCC-05, SUCC-06, SUCC-07

**UI hint**: yes — succession view and packet export need design

**Success criteria:**
1. Marking a contributor as deceased shows all their components across all journeys with nominee details in a single view
2. Admin can designate a successor and transfer admin rights through the app
3. A printable/exportable succession packet is generated with all journeys, components, nominee details, and access instructions — usable by someone who has never opened the app

---

## v2 Backlog (post-v1)

- **TRACK-01–03**: On-track / behind schedule tracking (requires Phase 3 planning data)
- **SUCC-05–07**: Already included in Phase 4 above

---
*Roadmap created: 2026-05-01*
*Last updated: 2026-05-02 after Phase 1 Plan 04 complete (React SPA shell: Tailwind v4, Shadcn/UI, AuthContext, React Router v7 with 3 redirect gates)*
