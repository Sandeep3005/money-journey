# Phase 2: Dashboard - Pattern Map

**Mapped:** 2026-05-03
**Files analyzed:** 5 new/modified files
**Analogs found:** 5 / 5

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|---|---|---|---|---|
| `server/src/routes/journeys.ts` | route | request-response | `server/src/routes/journeys.ts` (existing) | exact — extend in-place |
| `server/src/types/db.ts` | type | — | `server/src/types/db.ts` (existing) | exact — extend in-place |
| `client/src/pages/Dashboard.tsx` | component/page | request-response | `client/src/pages/JourneySetup.tsx` | role-match (page + React Query + Card) |
| `client/src/pages/JourneySetup.tsx` | component/page | CRUD | `client/src/pages/JourneySetup.tsx` (existing) | exact — modify in-place |
| `client/src/components/ui/progress.tsx` | component | — | `client/src/components/ui/badge.tsx` | partial-match (same Shadcn/Base-UI pattern) |

---

## Pattern Assignments

### `server/src/routes/journeys.ts` — add `GET /api/journeys/dashboard`

**Analog:** `server/src/routes/journeys.ts` (existing file, lines 23–36 and 40–61)

**Route placement:** Insert the new route BEFORE `router.get('/:id', ...)` so the literal path `/dashboard` is not captured by the `/:id` param handler.

**Imports pattern** (lines 1–6 — already present, no changes needed):
```typescript
import { Router } from 'express';
import { z } from 'zod';
import db from '../db/index.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { requireAdmin } from '../middleware/requireAdmin.js';
import type { DbJourney } from '../types/db.js';
```
Add the new response type import alongside `DbJourney`:
```typescript
import type { DbJourney, DashboardJourney } from '../types/db.js';
```

**Role-based fork pattern** (copy from lines 25–34, adapt for aggregation SQL):
```typescript
// Existing pattern to replicate — admin vs contributor fork:
if (req.sessionUser!.role === 'admin') {
  journeys = db.prepare('SELECT * FROM journeys ORDER BY name ASC').all() as DbJourney[];
} else {
  journeys = db.prepare(`
    SELECT j.* FROM journeys j
    INNER JOIN journey_contributors jc ON jc.journey_id = j.id
    WHERE jc.contributor_id = ?
    ORDER BY j.name ASC
  `).all(req.sessionUser!.id) as DbJourney[];
}
```
For the dashboard endpoint, replace the bare SELECT with an aggregating SELECT:
```typescript
// Dashboard aggregation query — admin fork
const SQL_ADMIN = `
  SELECT
    j.*,
    COALESCE(SUM(c.current_amount), 0)                          AS current_total,
    COUNT(CASE WHEN c.nominee_applicable = 1
               AND c.nominee_status = 'not_done' THEN 1 END)    AS flag_count
  FROM journeys j
  LEFT JOIN components c ON c.journey_id = j.id
  GROUP BY j.id
  ORDER BY j.name ASC
`;

// Dashboard aggregation query — contributor fork (add WHERE clause before GROUP BY)
const SQL_CONTRIBUTOR = `
  SELECT
    j.*,
    COALESCE(SUM(c.current_amount), 0)                          AS current_total,
    COUNT(CASE WHEN c.nominee_applicable = 1
               AND c.nominee_status = 'not_done' THEN 1 END)    AS flag_count
  FROM journeys j
  INNER JOIN journey_contributors jc ON jc.journey_id = j.id
  LEFT JOIN components c ON c.journey_id = j.id
  WHERE jc.contributor_id = ?
  GROUP BY j.id
  ORDER BY j.name ASC
`;
```

**Full new route skeleton** (insert at line ~37, before `router.get('/:id', ...)`):
```typescript
// GET /api/journeys/dashboard — DASH-01: returns journeys enriched with current_total and flag_count
router.get('/dashboard', (req, res) => {
  let journeys: DashboardJourney[];
  if (req.sessionUser!.role === 'admin') {
    journeys = db.prepare(SQL_ADMIN).all() as DashboardJourney[];
  } else {
    journeys = db.prepare(SQL_CONTRIBUTOR).all(req.sessionUser!.id) as DashboardJourney[];
  }
  res.json(journeys);
});
```

**Error handling:** No try/catch needed — better-sqlite3 is synchronous; unhandled errors propagate to Express's default error handler (consistent with all existing routes in this file — no route uses try/catch).

---

### `server/src/types/db.ts` — add `DashboardJourney` type

**Analog:** `server/src/types/db.ts` (existing file, lines 29–38 `DbJourney`)

**Existing type to extend from** (lines 29–38):
```typescript
export interface DbJourney {
  id: number;
  name: string;
  journey_type: 'long' | 'short';
  journey_subtype: string | null;
  target_amount: number;
  target_date: string | null;
  created_at: string;
  updated_at: string;
}
```

**New type to add** (place immediately after `DbJourney`, before `DbJourneyContributor`):
```typescript
// ── Dashboard Journey (API response) ─────────────────────────────────────────
// Extends DbJourney with aggregated fields computed by the dashboard SQL query.
// current_total: SUM(components.current_amount) — 0 when journey has no components.
// flag_count:    count of components where nominee_applicable = 1 AND nominee_status = 'not_done'.
// Both fields are NUMBER (SQLite aggregates return INTEGER/REAL → number in better-sqlite3).
export interface DashboardJourney extends DbJourney {
  current_total: number;
  flag_count: number;
}
```

**Naming convention:** Follow the existing `Db` prefix for DB-layer types. The `DashboardJourney` name deliberately omits the `Db` prefix to signal it is an API response shape, not a raw table mirror — consistent with how `SessionUser` (lines 84–88) is named without the prefix.

---

### `client/src/pages/Dashboard.tsx` — build full dashboard view

**Analog:** `client/src/pages/JourneySetup.tsx` (entire file — same page role, same React Query + Shadcn Card pattern)

**Imports pattern** (copy structure from `JourneySetup.tsx` lines 1–11, reduce to what Dashboard needs):
```typescript
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Badge } from '../components/ui/badge';
import { Progress } from '../components/ui/progress';   // must be added first — see below
import { apiFetch } from '../lib/api';
```

**Client-side interface for API response** (follow `JourneySetup.tsx` lines 13–19 pattern — local interface per page):
```typescript
interface DashboardJourney {
  id: number;
  name: string;
  journey_type: 'long' | 'short';
  journey_subtype: string | null;
  target_amount: number;
  target_date: string | null;
  current_total: number;
  flag_count: number;
}
```

**React Query fetch pattern** (copy from `JourneySetup.tsx` lines 69–72):
```typescript
const { data: journeys = [], isLoading } = useQuery<DashboardJourney[]>({
  queryKey: ['dashboard'],
  queryFn: async () => apiFetch<DashboardJourney[]>('/journeys/dashboard'),
});
```

**Progress bar pattern** (copy from `JourneySetup.tsx` lines 360–388 — the inline IIFE progress calculation; replace the raw `<div>` bar with Shadcn `<Progress>`):
```typescript
// Clamp at 100% — journey may be overfunded (D-Discretion)
const pct = journey.target_amount > 0
  ? Math.min(100, (journey.current_total / journey.target_amount) * 100)
  : 0;

// Render with Shadcn Progress (value prop accepts 0-100)
<Progress value={pct} className="h-2" />
```

**Nominee flag badge pattern** (copy render condition from `JourneySetup.tsx` `ComponentCard` lines 613–617, elevate to journey level per D-01):
```typescript
// Badge only shown when flag_count > 0 (D-04: silent clean state)
{journey.flag_count > 0 && (
  <Badge variant="destructive">
    {journey.flag_count} nominee{journey.flag_count > 1 ? 's' : ''} missing
  </Badge>
)}
```

**Loading / empty state pattern** (copy from `JourneySetup.tsx` lines 268–277):
```typescript
{isLoading ? (
  <div className="text-sm text-muted-foreground">Loading...</div>
) : journeys.length === 0 ? (
  <div className="text-center text-muted-foreground">No journeys yet.</div>
) : (
  // render journey cards
)}
```

**Navigation pattern** — `useNavigate` from `react-router-dom`, consistent with `JourneySetup.tsx` line 10 and line 241.

**Currency formatting pattern** (copy from `JourneySetup.tsx` line 339):
```typescript
₹{value.toLocaleString('en-IN')}
```

**Design language:** Bank portal aesthetic — `bg-muted/20` page background, `Card` with `ring-1 ring-foreground/10`, `text-muted-foreground` for secondary labels, no action buttons on cards (D-05 read-only).

---

### `client/src/pages/JourneySetup.tsx` — add missing ComponentForm fields

**Analog:** `client/src/pages/JourneySetup.tsx` (existing file — modify in-place)

**Fields to add** (all exist in `DbComponent` server type at `server/src/types/db.ts` lines 54–70, and in the `ComponentSchema` zod schema at `server/src/routes/components.ts` lines 11–24):

| Field | DB column | Zod type in ComponentSchema |
|---|---|---|
| `instrument_id` | `instrument_id TEXT` | `z.string().max(200).optional()` |
| `start_date` | `start_date TEXT` | `z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional()` |
| `maturity_date` | `maturity_date TEXT` | `z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional()` |
| `nominee_relationship` | `nominee_relationship TEXT` | `z.string().max(100).optional()` |

**State variable pattern** (copy from existing dialog state block, lines 59–66):
```typescript
// Add alongside existing dialog state variables
const [dInstrumentId, setDInstrumentId] = useState('');
const [dStartDate, setDStartDate] = useState('');
const [dMaturityDate, setDMaturityDate] = useState('');
const [dNomineeRelationship, setDNomineeRelationship] = useState('');
```

**Reset in `openAddComp`** (copy reset pattern from lines 192–203):
```typescript
setDInstrumentId('');
setDStartDate('');
setDMaturityDate('');
setDNomineeRelationship('');
```

**Populate in `openEditComp`** (copy populate pattern from lines 205–216):
```typescript
setDInstrumentId(comp.instrument_id || '');
setDStartDate(comp.start_date || '');
setDMaturityDate(comp.maturity_date || '');
setDNomineeRelationship(comp.nominee_relationship || '');
```

**Payload in `saveCompMutation`** (extend the payload object at lines 155–165):
```typescript
...(dInstrumentId.trim() && { instrument_id: dInstrumentId.trim() }),
...(dStartDate && { start_date: dStartDate }),
...(dMaturityDate && { maturity_date: dMaturityDate }),
...(dNomineeRelationship.trim() && { nominee_relationship: dNomineeRelationship.trim() }),
```

**Form field pattern** — copy `<Input type="date">` from journey form lines 424–426; copy text `<Input>` from `dNomineeName` field lines 554–556. Place new fields inside the existing Dialog form, grouping dates together:

```tsx
{/* Inside Dialog form, after dName field */}
<div className="space-y-2">
  <Label htmlFor="dInstrumentId">Account / Policy ID <span className="text-muted-foreground text-xs">(optional)</span></Label>
  <Input id="dInstrumentId" placeholder="e.g. SBI FD #1234, HDFC-12345" value={dInstrumentId} onChange={e => setDInstrumentId(e.target.value)} />
</div>

<div className="grid grid-cols-2 gap-3">
  <div className="space-y-2">
    <Label htmlFor="dStartDate">Start date</Label>
    <Input id="dStartDate" type="date" value={dStartDate} onChange={e => setDStartDate(e.target.value)} />
  </div>
  <div className="space-y-2">
    <Label htmlFor="dMaturityDate">Maturity date</Label>
    <Input id="dMaturityDate" type="date" value={dMaturityDate} onChange={e => setDMaturityDate(e.target.value)} />
  </div>
</div>

{/* Inside nominee section, after dNomineeName — only shown when dNomineeApplicable */}
{dNomineeApplicable && (
  <div className="space-y-2">
    <Label htmlFor="dNomineeRelationship">Nominee relationship</Label>
    <Input id="dNomineeRelationship" placeholder="e.g. Spouse, Child, Parent" value={dNomineeRelationship} onChange={e => setDNomineeRelationship(e.target.value)} />
  </div>
)}
```

**Update `Component` interface** (lines 21–31 in JourneySetup.tsx) — add missing fields to match DB:
```typescript
interface Component {
  // ... existing fields ...
  instrument_id?: string | null;
  start_date?: string | null;
  maturity_date?: string | null;
  nominee_relationship?: string | null;
}
```

---

### `client/src/components/ui/progress.tsx` — new Shadcn Progress component

**Analog:** `client/src/components/ui/badge.tsx` (lines 1–52 — same Base-UI + CVA + cn pattern)

**No analog in codebase yet** — `progress.tsx` is absent from `client/src/components/ui/`. Install via Shadcn CLI or create manually following the badge pattern.

**Base-UI / CVA import pattern** (copy from `badge.tsx` lines 1–4):
```typescript
import * as React from "react"
import { cn } from "@/lib/utils"
```

**Minimal implementation** (Shadcn Progress uses a native `<div>` with an inner fill bar — no Base-UI dependency needed for this primitive):
```typescript
import * as React from "react"
import { cn } from "@/lib/utils"

function Progress({
  className,
  value = 0,
  ...props
}: React.ComponentProps<"div"> & { value?: number }) {
  return (
    <div
      data-slot="progress"
      className={cn("bg-muted relative h-2 w-full overflow-hidden rounded-full", className)}
      {...props}
    >
      <div
        className="bg-primary h-full w-full flex-1 rounded-full transition-all duration-500"
        style={{ transform: `translateX(-${100 - Math.min(100, Math.max(0, value))}%)` }}
      />
    </div>
  )
}

export { Progress }
```

---

## Shared Patterns

### Authentication header injection
**Source:** `client/src/lib/api.ts` lines 34–58
**Apply to:** `Dashboard.tsx` (all `apiFetch` calls inherit this automatically)
```typescript
// apiFetch automatically injects x-session-user-id from module-level _userId.
// No additional auth setup needed in page components — just call apiFetch().
const data = await apiFetch<T>('/journeys/dashboard');
```

### `requireAuth` middleware
**Source:** `server/src/middleware/requireAuth.ts` lines 1–23
**Apply to:** `GET /api/journeys/dashboard` — already covered by `router.use(requireAuth)` at line 11 of `journeys.ts`. No per-route change needed.

### Role-based query fork
**Source:** `server/src/routes/journeys.ts` lines 25–34
**Apply to:** `GET /api/journeys/dashboard`
```typescript
// Admin: query all journeys. Non-admin: filter through journey_contributors.
if (req.sessionUser!.role === 'admin') {
  // ... admin SQL ...
} else {
  // ... contributor SQL with WHERE jc.contributor_id = ? ...
}
```

### SQLite boolean coercion
**Source:** `server/src/routes/components.ts` line 74
**Apply to:** Dashboard SQL query — the `nominee_applicable` column is stored as `0 | 1`, not a JS boolean. The CASE expression in the aggregation SQL must compare against integer `1`, not `true`:
```sql
COUNT(CASE WHEN c.nominee_applicable = 1 AND c.nominee_status = 'not_done' THEN 1 END)
```

### Zod validation / error response pattern
**Source:** `server/src/routes/journeys.ts` lines 65–68 and `server/src/routes/components.ts` lines 59–63
**Apply to:** New dashboard endpoint does NOT need Zod (GET with no body). Pattern shown for reference only.
```typescript
const parseResult = Schema.safeParse(req.body);
if (!parseResult.success) {
  res.status(400).json({ error: 'Invalid input', details: parseResult.error.issues });
  return;
}
```

### React Query invalidation
**Source:** `client/src/pages/JourneySetup.tsx` lines 136–137
**Apply to:** After any mutation that changes journey or component amounts, also invalidate `['dashboard']` query key:
```typescript
queryClient.invalidateQueries({ queryKey: ['dashboard'] });
```

### Currency display
**Source:** `client/src/pages/JourneySetup.tsx` line 339
**Apply to:** `Dashboard.tsx` — all monetary values use Indian locale formatting:
```typescript
₹{value.toLocaleString('en-IN')}
```

---

## No Analog Found

| File | Role | Data Flow | Reason |
|---|---|---|---|
| `client/src/components/ui/progress.tsx` | component | — | No Progress component exists yet; must be created. `badge.tsx` provides the structural pattern for Shadcn UI primitives in this project. |

---

## Metadata

**Analog search scope:** `server/src/routes/`, `server/src/types/`, `server/src/middleware/`, `client/src/pages/`, `client/src/components/ui/`, `client/src/lib/`
**Files scanned:** 9
**Pattern extraction date:** 2026-05-03
