# Phase 2: Dashboard - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-05-02
**Phase:** 2-dashboard
**Areas discussed:** Nominee flags layout

---

## Nominee Flags Layout (DASH-03)

### Where do flags appear?

| Option | Description | Selected |
|--------|-------------|----------|
| Dedicated panel + card badge | Alert section at top lists every flagged component; cards also show badge | |
| Card badge only | Red count badge on each journey card; no separate panel | ✓ |
| Dedicated panel only | Top panel only; cards have no badge | |

**User's choice:** Card badge only
**Notes:** User confirmed they like nominee info surfaced per component (count = number of flagged components, not a binary flag per journey).

---

### Click action on flag badge

| Option | Description | Selected |
|--------|-------------|----------|
| Nothing — badge is informational | Badge is visual only; dashboard stays read-only | ✓ |
| Navigate to Journey Setup | Click takes user to edit page for that journey | |
| You decide | Leave to Claude | |

**User's choice:** Nothing — badge is informational
**Notes:** Dashboard is explicitly read-only. To fix a nominee, user navigates to JourneySetup through normal flow.

---

### Zero-flags empty state

| Option | Description | Selected |
|--------|-------------|----------|
| Silent — no badge at all | No badge = no problem; clean default | ✓ |
| Green ✓ all clear badge | Subtle green badge confirming nominee paperwork complete | |
| You decide | Leave styling to Claude | |

**User's choice:** Silent — no badge at all
**Notes:** Badge only appears when action is needed. Clean cards are the norm.

---

## Claude's Discretion

- **Journey card content:** name, journey_type badge, progress bar (current_total vs target_amount), nominee flag badge if applicable, target_date if set
- **Dashboard API shape:** New `GET /api/journeys/dashboard` endpoint with pre-aggregated `current_total` and `flag_count` (avoids N+1)
- **Phase 1 gap cleanup:** Add `start_date`, `maturity_date`, `instrument_id`, `nominee_relationship` to ComponentForm UI as Plan 06 before main dashboard plan

## Deferred Ideas

- Alert panel at top listing all flagged components across all journeys — user preferred card badge only; could revisit in a future UX improvement
- Click-through from flag badge to flagged component — kept dashboard read-only; navigation from badge deferred
