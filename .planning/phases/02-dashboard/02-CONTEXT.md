# Phase 2: Dashboard - Context

**Gathered:** 2026-05-02
**Status:** Ready for planning

<domain>
## Phase Boundary

Build Screen 4 of the 4-screen flow: the dashboard that gives every contributor a clear picture of where each journey stands and what nominee paperwork needs attention.

Requirements in scope: JRNY-03, DASH-01, DASH-02, DASH-03, DASH-04

Out of scope: editing journeys or components from the dashboard (read-only view), planning projections, on-track/behind indicators (v2), succession view.

</domain>

<decisions>
## Implementation Decisions

### Nominee Flags (DASH-03)
- **D-01:** Flags surface as a red count badge **on each journey card** — no separate alert panel at the top of the dashboard
- **D-02:** A component is flagged when `nominee_applicable = true AND nominee_status = 'not_done'` (same rule as COMP-04)
- **D-03:** The flag badge is **informational only** — tapping/clicking it does nothing. Dashboard is read-only; to fix a nominee the user navigates to JourneySetup as normal
- **D-04:** When a journey has zero flags (all nominees done or not applicable), the card shows **no badge at all** — silent clean state is the default; badge only appears when action is needed

### Dashboard Read-Only
- **D-05:** Dashboard is a read-only view for all roles. No inline edit controls on cards. Admin and non-admin both see cards the same way (role difference is which journeys appear, already handled by the API).

### Claude's Discretion
- **Journey card content:** Show journey name, journey_type badge (Long / Short), current total vs target amount, percentage progress bar, nominee flag badge (if applicable), target_date if set. No quick-edit or action buttons.
- **Dashboard API shape:** Add a new backend endpoint `GET /api/journeys/dashboard` (or augment `GET /api/journeys`) that returns each journey enriched with: `current_total` (SUM of `components.current_amount`), `flag_count` (count of components where `nominee_applicable = true AND nominee_status = 'not_done'`). Single SQL query with LEFT JOIN + GROUP BY — avoids N+1 round trips. Respects existing role-based filtering (admin sees all, contributor sees theirs).
- **Phase 1 gap cleanup:** Add `start_date`, `maturity_date`, `instrument_id`, and `nominee_relationship` to ComponentForm UI before or alongside the main dashboard work. These fields already exist in the DB schema and API — only the form UI is missing them. `nominee_relationship` in particular is needed for complete nominee tracking (COMP-05). Implement as a lightweight cleanup plan (Plan 06) before the main dashboard (Plan 07), or fold into the same plan if scope allows.
- **Progress bar:** Use Shadcn/UI `Progress` component. Clamp percentage at 100% if current_total exceeds target_amount (journey may be overfunded).

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Project Requirements
- `.planning/REQUIREMENTS.md` — JRNY-03, DASH-01–04 are Phase 2 scope; COMP-01–07 for gap cleanup context
- `.planning/PROJECT.md` — project context, constraints, domain language

### UI Design
- `.planning/sketches/MANIFEST.md` — design direction summary (Calm & Trustworthy locked)
- `.planning/sketches/001-vibe-direction/index.html` — dashboard card style reference (winning vibe)
- `.planning/sketches/003-revised-flow/index.html` — Screen 4 (dashboard) layout reference — the prototype to match

### Roadmap & Prior Context
- `.planning/ROADMAP.md` — Phase 2 goal, requirements, success criteria
- `.planning/phases/01-foundation/01-CONTEXT.md` — Phase 1 locked decisions: D-12 (React Query), D-13 (Shadcn/UI), D-14 (Tailwind), D-15 (Calm & Trustworthy design language), D-20/D-21 (4-screen flow, dashboard locked until journey exists)

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `client/src/pages/Dashboard.tsx` — stub to build out; Plan 06 placeholder comment already in place
- Phase 1 D-13: Shadcn/UI `Card`, `Progress`, `Badge` components are available — use for journey cards and progress bars
- Phase 1 D-12: React Query `useQuery` pattern established throughout — use for dashboard data fetch

### Established Patterns
- Role-based journey filtering already enforced in `server/src/routes/journeys.ts` — admin sees all (`SELECT * FROM journeys`), non-admin joins through `journey_contributors`. New dashboard endpoint must replicate this fork.
- `requireAuth` middleware on all journey/component routes — dashboard endpoint follows same pattern.
- Nominee flag logic: `nominee_applicable` (boolean stored as 0/1 in SQLite) + `nominee_status` ('done'/'not_done'/'not_applicable') — both fields in `components` table.

### Integration Points
- `server/src/routes/journeys.ts` — extend or add route here for the dashboard aggregation endpoint
- `client/src/pages/JourneySetup.tsx` — ComponentForm needs `start_date`, `maturity_date`, `instrument_id`, `nominee_relationship` fields added (Phase 1 gaps, address in Plan 06)
- `server/src/types/db.ts` — `DbComponent` type already has all fields; `DbJourney` will need a dashboard-specific response type with `current_total` and `flag_count`

</code_context>

<specifics>
## Specific Ideas

- User confirmed they like nominee info surfaced **per component** — the badge count represents components with missing nominees, not just a binary flag per journey
- Dashboard is the app's home — it should feel institutional and calm (bank portal aesthetic), not gamified or colorful beyond the flag badge red

</specifics>

<deferred>
## Deferred Ideas

- **Alert panel at top of dashboard listing all flagged components** — considered, user preferred card badge only; could be revisited in a future UX improvement
- **Click-through from flag badge to flagged component** — kept dashboard read-only; navigation from badge is deferred

</deferred>

---

*Phase: 2-Dashboard*
*Context gathered: 2026-05-02*
