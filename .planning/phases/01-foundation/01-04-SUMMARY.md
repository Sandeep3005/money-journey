---
phase: 01-foundation
plan: 04
subsystem: frontend
tags: [react, tailwind, shadcn, auth-context, react-router, vite, typescript]

# Dependency graph
requires:
  - 01-01 (monorepo scaffold — client/package.json, vite.config.ts, tsconfig.json)
provides:
  - Tailwind v4 Calm & Trustworthy palette in client/src/index.css (@theme inline block)
  - Shadcn/UI initialized (components.json) with 8 UI components in client/src/components/ui/
  - AuthContext (in-memory session, login/logout syncs to authStore + apiFetch)
  - authStore module-level singleton (accessible by React Router loaders outside React tree)
  - apiFetch wrapper (injects x-session-user-id header on every request)
  - React Router v7 createBrowserRouter with 3 redirect gates (/setup, /login, /dashboard)
  - Page placeholder components: ContributorSetup, PinLogin, JourneySetup, Dashboard
  - App.tsx wired: QueryClientProvider > AuthProvider > RouterProvider
  - npm run build passes with zero TypeScript errors
affects: [05-setup-wizard, 06-dashboard]

# Tech tracking
tech-stack:
  added:
    - shadcn@4.6.0 (UI component CLI — copies component source to client/src/components/ui/)
    - tw-animate-css@1.4.0 (shadcn animation utilities)
    - "@fontsource-variable/geist@5.2.8" (Geist variable font for typography)
    - "@base-ui/react@1.4.1" (shadcn internal Radix-compatible primitives)
  patterns:
    - Tailwind v4 CSS-first config — @theme inline block in index.css, no tailwind.config.js (P-02)
    - Module-level authStore for React Router loader access (P-09 — loaders outside React tree)
    - Three-way login sync: React state + authStore + setApiUserId (in-memory session, D-18)
    - apiFetch wrapper with x-session-user-id header injection (D-18, AUTH-04)
    - React Router v7 loader-based redirect gates (not component-level guards)
    - @/* path alias in tsconfig.json + vite.config.ts (required by Shadcn)

key-files:
  created:
    - client/src/index.css (Tailwind v4 import + Calm & Trustworthy @theme inline + Shadcn :root overrides)
    - client/src/lib/utils.ts (cn() helper — clsx + twMerge, created by shadcn init)
    - client/src/lib/api.ts (apiFetch wrapper with x-session-user-id header injection)
    - client/src/store/authStore.ts (module-level auth singleton for loaders)
    - client/src/contexts/AuthContext.tsx (AuthProvider + useAuth + AuthUser type)
    - client/src/routes/router.tsx (createBrowserRouter with 3 redirect gates)
    - client/src/pages/NotFound.tsx (404 page)
    - client/src/pages/ContributorSetup.tsx (placeholder — implemented in Plan 05)
    - client/src/pages/PinLogin.tsx (placeholder — implemented in Plan 05)
    - client/src/pages/JourneySetup.tsx (placeholder — implemented in Plan 05)
    - client/src/pages/Dashboard.tsx (placeholder — implemented in Plan 06)
    - client/components.json (Shadcn configuration file)
    - client/src/components/ui/button.tsx (Shadcn button)
    - client/src/components/ui/input.tsx (Shadcn input)
    - client/src/components/ui/card.tsx (Shadcn card)
    - client/src/components/ui/select.tsx (Shadcn select)
    - client/src/components/ui/switch.tsx (Shadcn switch)
    - client/src/components/ui/dialog.tsx (Shadcn dialog)
    - client/src/components/ui/badge.tsx (Shadcn badge)
    - client/src/components/ui/label.tsx (Shadcn label)
    - client/src/vite-env.d.ts (vite/client reference for CSS import TypeScript support)
  modified:
    - client/src/App.tsx (replaced placeholder with QueryClientProvider+AuthProvider+RouterProvider)
    - client/src/main.tsx (added ./index.css import before App)
    - client/tsconfig.json (added @/* paths alias, ignoreDeprecations:6.0 for TS6 baseUrl compat)
    - client/vite.config.ts (added resolve.alias @/* → src/* for Shadcn component imports)
    - client/package.json (updated with shadcn, tw-animate-css, @fontsource-variable/geist)
    - client/package-lock.json (updated lock for new deps)

key-decisions:
  - "Shadcn init required @/* path alias in tsconfig.json + vite.config.ts before it could detect Tailwind v4"
  - "Added ignoreDeprecations:6.0 to tsconfig.json — TypeScript 6 marks baseUrl as deprecated but it is still needed for @/* path alias"
  - "Added vite-env.d.ts with vite/client reference — required to suppress TS2882 error on CSS side-effect imports"
  - "Shadcn init (--defaults flag) selected Nova preset with Geist font; CSS overrides in :root apply Calm & Trustworthy navy palette on top"
  - "Kept shadcn @layer base intact and added brand-* custom color tokens in @theme inline block alongside Shadcn tokens"
  - "Page placeholders intentional — ContributorSetup/PinLogin/JourneySetup are Plan 05; Dashboard is Plan 06"

# Metrics
duration: 6min
completed: 2026-05-02
---

# Phase 1 Plan 04: React SPA Shell Summary

**Tailwind v4 Calm & Trustworthy navy theme, Shadcn/UI (8 components), in-memory AuthContext synced to module-level authStore and apiFetch, and React Router v7 with three loader-based redirect gates wired into App.tsx**

## Performance

- **Duration:** 6 min
- **Started:** 2026-05-02T06:39:34Z
- **Completed:** 2026-05-02T06:45:00Z
- **Tasks:** 2
- **Files modified:** 25

## Accomplishments

- Tailwind v4 CSS-first theme: `@import "tailwindcss"` + `@theme inline` block with full Calm & Trustworthy palette (navy `#1a4189`, page bg `#f7f9fc`, text `#1a2a47`, border `#dde3ed`) in `client/src/index.css`
- Shadcn/UI initialized with 8 components copied to `client/src/components/ui/`: button, input, card, select, switch, dialog, badge, label
- `authStore` module-level singleton allows React Router loaders to check auth without React Context (RESEARCH.md P-09)
- `AuthContext` with three-way sync on login: React state + `authStore.setUser()` + `setApiUserId()` — keeps all parts of the app synchronized
- `apiFetch` wrapper injects `x-session-user-id` header on every request when logged in (D-18, AUTH-04)
- React Router v7 `createBrowserRouter` with 3 loader-based redirect gates (D-20, D-21, WIZ-01)
- `App.tsx` provider hierarchy: `QueryClientProvider` > `AuthProvider` > `RouterProvider`
- `npm run build` passes with zero TypeScript errors: 311 kB JS bundle, 40 kB CSS

## Task Commits

Each task was committed atomically:

1. **Task 1: Initialize Tailwind v4 theme, Shadcn/UI, utility functions, API wrapper, and AuthContext** — `ad9d246` (feat)
2. **Task 2: Configure React Router v7 with three redirect gates and wire App.tsx / main.tsx** — `80cbc33` (feat)

## Files Created/Modified

- `client/src/index.css` — Tailwind v4 import + Calm & Trustworthy @theme + Shadcn :root overrides
- `client/src/lib/api.ts` — apiFetch wrapper with x-session-user-id injection
- `client/src/store/authStore.ts` — module-level auth singleton for loaders
- `client/src/contexts/AuthContext.tsx` — in-memory session context
- `client/src/routes/router.tsx` — createBrowserRouter with 3 redirect gates
- `client/src/App.tsx` — replaced placeholder with provider hierarchy
- `client/src/main.tsx` — added CSS import
- `client/src/components/ui/` — 8 Shadcn components
- `client/components.json` — Shadcn config

## Decisions Made

- Added `@/*` path alias (tsconfig + vite.config) — required by Shadcn to resolve component imports
- Added `ignoreDeprecations: "6.0"` to tsconfig — TypeScript 6 deprecates `baseUrl` but `paths` still needs it
- Added `vite-env.d.ts` — suppresses TS2882 on CSS side-effect imports (standard Vite setup)
- Shadcn Nova preset used (Geist font, grey-scale base); Calm & Trustworthy navy overrides applied in `:root` and `@theme inline`

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Added @/* path alias before shadcn init**
- **Found during:** Task 1 (shadcn init)
- **Issue:** `npx shadcn@latest init` failed with "No import alias found in your tsconfig.json file" — the Shadcn CLI requires `@/*` → `src/*` alias before it can initialize
- **Fix:** Added `baseUrl`, `paths` (@/*), and `ignoreDeprecations: "6.0"` to tsconfig.json; added `resolve.alias` (@/* → src/) to vite.config.ts
- **Files modified:** client/tsconfig.json, client/vite.config.ts
- **Committed in:** ad9d246

**2. [Rule 1 - Bug] Added vite-env.d.ts for CSS import TypeScript support**
- **Found during:** Task 2 verification (npm run build)
- **Issue:** `tsc` emitted TS2882 "Cannot find module or type declarations for side-effect import of './index.css'" — standard issue when vite/client types are not referenced
- **Fix:** Created `client/src/vite-env.d.ts` with `/// <reference types="vite/client" />`
- **Files modified:** client/src/vite-env.d.ts
- **Committed in:** 80cbc33

## Known Stubs

The following page placeholders are intentional — they will be implemented in Plans 05 and 06:

| File | Plan | Purpose |
|------|------|---------|
| client/src/pages/ContributorSetup.tsx | Plan 05 | Screen 1: first-run contributor + PIN setup |
| client/src/pages/PinLogin.tsx | Plan 05 | Screen 2: PIN login every session |
| client/src/pages/JourneySetup.tsx | Plan 05 | Screen 3: journey + component data entry |
| client/src/pages/Dashboard.tsx | Plan 06 | Screen 4: journey summary + nominee flags |

These stubs render visible placeholder text and do not block the routing infrastructure (router correctly redirects based on server state).

## Threat Flags

No new security-relevant surfaces introduced beyond what the plan's threat model covers. Client-side only — no new network endpoints, auth paths, or schema changes.

## User Setup Required

None — `npm install` already runs as part of shadcn init. The client build works without Docker.

## Next Phase Readiness

- Client SPA shell complete — Plans 05 and 06 can build pages on top of this router + auth infrastructure
- `npm run build` passes in client/ — Docker multi-stage build will work
- Three redirect gates tested via TypeScript compilation; full flow requires running server (Plans 01-03)
- AuthContext ready: Plans 05 calls `login()` after PIN verification; router gates automatically enforce session state

## Self-Check: PASSED
