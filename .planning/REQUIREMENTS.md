# Requirements: Money Journey

**Defined:** 2026-05-01
**Core Value:** One place to see all your financial journeys, who's contributing what, and whether your nominee paperwork is in order — with no data ever leaving your device.

## v1 Requirements

### Authentication

- [ ] **AUTH-01**: On first run, app prompts to enter all contributor names and designates one as Admin
- [ ] **AUTH-02**: System generates a unique 6-letter PIN for each contributor during first-run setup
- [ ] **AUTH-03**: On every subsequent run, user selects their name from a dropdown and enters their PIN
- [ ] **AUTH-04**: App identifies the logged-in contributor and enforces their access role throughout the session
- [ ] **AUTH-05**: Admin can view and edit all journeys and all components
- [ ] **AUTH-06**: Non-admin contributor can view the dashboard
- [ ] **AUTH-07**: Non-admin contributor can access data entry pages only for journeys they are part of
- [ ] **AUTH-08**: Non-admin contributor can edit only the components they own

### Data Gathering Wizard

- [ ] **WIZ-01**: First-run wizard must be fully completed before the dashboard is accessible
- [ ] **WIZ-02**: Wizard Step 1 captures contributor names, roles, and generates PINs
- [ ] **WIZ-03**: Wizard Step 2 asks how many journeys the user wants to set up
- [ ] **WIZ-04**: Each journey gets its own dynamically generated wizard page
- [ ] **WIZ-05**: Each journey page captures: name, type (long/short), and target amount
- [ ] **WIZ-06**: Each journey page allows adding components with their details
- [ ] **WIZ-07**: Each component is linked to exactly one contributor during wizard setup
- [ ] **WIZ-08**: User can go back and edit wizard data after initial setup (admin only)

### Journeys

- [ ] **JRNY-01**: Journey types are Long (Retirement, Education, Foreign Trip, etc.) and Short (Buy PC, Buy Mobile, custom)
- [ ] **JRNY-02**: User can create, edit, and delete journeys (admin only)
- [ ] **JRNY-03**: Each journey displays total current amount (sum of all components) vs target amount

### Components

- [ ] **COMP-01**: Each component captures: instrument name/type, current amount, start date, maturity date
- [ ] **COMP-02**: Each component captures an instrument ID (e.g., FD account number, folio number)
- [ ] **COMP-03**: Each component has a nominee status field (done / not done / not applicable)
- [ ] **COMP-04**: If nominee status is "not done" on a component where it is expected, a red flag warning is shown
- [ ] **COMP-05**: If nominee is done, nominee details (name, relationship) are captured
- [ ] **COMP-06**: Nominee field is optional per component type (e.g., MF may not require one)
- [ ] **COMP-07**: A contributor can edit only the components they own

### Dashboard

- [ ] **DASH-01**: Dashboard shows a summary card for every journey
- [ ] **DASH-02**: Each journey card shows a visual progress indicator (current total vs target)
- [ ] **DASH-03**: Dashboard surfaces all nominee red flags across all journeys that need attention
- [ ] **DASH-04**: Dashboard is accessible to all contributors (admin and non-admin)

### Planning

- [ ] **PLAN-01**: User can input a hypothetical monthly investment amount for any journey
- [ ] **PLAN-02**: App calculates and displays a projected completion date based on current amount + monthly input
- [ ] **PLAN-03**: Planning section is marked as premium (foundation for Phase 2 on-track tracking)

## v2 Requirements

### Tracking

- **TRACK-01**: Journey shows whether it is on-track or behind schedule based on planning projections
- **TRACK-02**: Dashboard highlights journeys that are behind their projected completion date
- **TRACK-03**: User can see what monthly contribution is needed to get back on track

### Succession Planning (Phase 3)

- **SUCC-01**: Admin can designate a backup admin (successor) for each contributor
- **SUCC-02**: If a contributor is marked as deceased, app shows all components they own across all journeys
- **SUCC-03**: Each component in the succession view shows nominee details and guidance on how to claim the investment
- **SUCC-04**: Workflow to transfer admin rights to another contributor
- **SUCC-05**: Each component can store access instructions — which app/platform is used, which device it lives on, and how to reach the investment (no credentials stored)
- **SUCC-06**: App generates a printable/exportable succession info packet: all journeys, components, nominee details, and access instructions for each investment
- **SUCC-07**: Succession packet can be shared with a designated third party (parents, children) in advance so they can act if both primary contributors are gone

## Out of Scope

| Feature | Reason |
|---------|--------|
| Cloud sync / external database | Privacy constraint — data never leaves the device |
| OAuth / email-based login | Local PIN system is sufficient for local multi-user identification |
| On-track / behind indicators in v1 | Requires planning projection data that doesn't exist until planning section ships (v2) |
| Shopping history / gift generation | Unrelated feature, excluded |
| Mobile app | Web-first; mobile is a future consideration |

## Traceability

| Requirement | Phase | Status |
|-------------|-------|--------|
| AUTH-01 | Phase 1 | Pending |
| AUTH-02 | Phase 1 | Pending |
| AUTH-03 | Phase 1 | Pending |
| AUTH-04 | Phase 1 | Pending |
| AUTH-05 | Phase 1 | Pending |
| AUTH-06 | Phase 1 | Pending |
| AUTH-07 | Phase 1 | Pending |
| AUTH-08 | Phase 1 | Pending |
| WIZ-01 | Phase 1 | Pending |
| WIZ-02 | Phase 1 | Pending |
| WIZ-03 | Phase 1 | Pending |
| WIZ-04 | Phase 1 | Pending |
| WIZ-05 | Phase 1 | Pending |
| WIZ-06 | Phase 1 | Pending |
| WIZ-07 | Phase 1 | Pending |
| WIZ-08 | Phase 1 | Pending |
| JRNY-01 | Phase 1 | Pending |
| JRNY-02 | Phase 1 | Pending |
| JRNY-03 | Phase 2 | Pending |
| COMP-01 | Phase 1 | Pending |
| COMP-02 | Phase 1 | Pending |
| COMP-03 | Phase 1 | Pending |
| COMP-04 | Phase 1 | Pending |
| COMP-05 | Phase 1 | Pending |
| COMP-06 | Phase 1 | Pending |
| COMP-07 | Phase 1 | Pending |
| DASH-01 | Phase 2 | Pending |
| DASH-02 | Phase 2 | Pending |
| DASH-03 | Phase 2 | Pending |
| DASH-04 | Phase 2 | Pending |
| PLAN-01 | Phase 3 | Pending |
| PLAN-02 | Phase 3 | Pending |
| PLAN-03 | Phase 3 | Pending |

**Coverage:**
- v1 requirements: 27 total
- Mapped to phases: 27
- Unmapped: 0 ✓

---
*Requirements defined: 2026-05-01*
*Last updated: 2026-05-01 after initial definition*
