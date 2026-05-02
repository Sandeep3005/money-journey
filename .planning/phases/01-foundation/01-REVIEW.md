---
phase: "01"
phase_name: "foundation"
reviewed_at: "2026-05-02"
depth: "standard"
status: "findings"
files_reviewed: 44
findings:
  critical: 5
  warning: 10
  info: 6
  total: 21
---

# Phase 01: Code Review Report

**Reviewed:** 2026-05-02
**Depth:** standard
**Files Reviewed:** 44
**Status:** issues_found

## Summary

This review covers the full Phase 1 foundation: Express/SQLite backend (auth, CRUD routes, middleware), React 19/Vite frontend (routing, auth context, API wrapper, UI shell), and Docker infrastructure.

The most serious findings are a **complete authentication bypass on the contributors endpoint** (any caller can list all usernames without credentials), a **missing CSRF protection design gap** (the x-session-user-id header is trivially forgeable from any same-machine browser context), a **setup endpoint that is idempotent only by convention** (a race window allows double-setup), a **PIN-format validation gap** (the regex in `validatePinFormat` accepts characters excluded from the generation charset), and an **unhandled server crash path** (migration errors propagate synchronously with no recovery, killing the process silently in some environments).

Several warnings relate to missing authorization on the contributors route, unchecked integer overflow on `lastInsertRowid`, dangerous non-atomic COALESCE patterns, and missing Content-Security-Policy in production.

---

## Critical Issues

### CR-001: Authentication bypass — GET /api/contributors returns all contributor names without auth

**File:** `server/src/routes/contributors.ts:9`
**Issue:** The `/api/contributors` route applies no authentication middleware. Any unauthenticated HTTP client can `GET /api/contributors` and receive the `id`, `name`, and `role` of every registered user in the database. The route is described as supporting the login dropdown (AUTH-03), but the login page itself calls this endpoint, which means it intentionally runs without auth — however, there is no rate-limit and no guard preventing an external script from enumerating all user accounts. Combined with the 10-attempt-per-IP rate limit on `/api/auth/login`, this gives an attacker a free, unlimited user enumeration vector before they even start brute-forcing PINs.

While this is a "local-only" app, the CORS policy (`http://localhost:3000` and `http://localhost:5173`) only blocks cross-origin browser requests; it does not block direct HTTP requests from scripts running on the same host, or from an attacker who has local network access (e.g., LAN, VPN, shared hosting).

**Fix:** Add a rate-limiter to `GET /api/contributors` matching the login rate limit, or serve the contributor list only from the setup/login flow under a stricter bound. At minimum, document that this endpoint is intentionally public and add the same `loginRateLimit` middleware:
```typescript
import rateLimit from 'express-rate-limit';
const listRateLimit = rateLimit({ windowMs: 15 * 60 * 1000, max: 20 });
router.get('/', listRateLimit, (_req, res) => { ... });
```

---

### CR-002: Authentication bypass — GET /api/contributors/:id/journeys has no auth check

**File:** `server/src/routes/contributors.ts:18-27`
**Issue:** The `GET /api/contributors/:id/journeys` endpoint returns all journeys for any contributor by ID with no authentication. Any unauthenticated caller who knows (or guesses) a contributor ID can list that contributor's journeys and their names. There is no `requireAuth` middleware on this router.

This is a data-exposure bug that violates AUTH-07 ("contributor sees only their journeys") — an unauthenticated third party can see the journeys of any contributor.

**Fix:** Apply `requireAuth` and enforce that the requesting user is either the admin or the contributor whose journeys are being fetched:
```typescript
import { requireAuth } from '../middleware/requireAuth.js';
router.use(requireAuth);

router.get('/:id/journeys', (req, res) => {
  const requestedId = Number(req.params.id);
  const isAdmin = req.sessionUser!.role === 'admin';
  const isSelf = req.sessionUser!.id === requestedId;
  if (!isAdmin && !isSelf) {
    res.status(403).json({ error: 'Access denied' });
    return;
  }
  // ... existing query
});
```

---

### CR-003: Setup endpoint is not race-safe — double-setup window exists

**File:** `server/src/routes/setup.ts:58-83`
**Issue:** The check for `setup_complete` and the subsequent insert of contributors happen in two separate operations. The guard check (line 58-60) reads `app_settings`, and only later (line 78-83) does the transaction run. If two concurrent requests both pass the check simultaneously before either transaction commits, both will insert contributors and one of them will fail to set `setup_complete = 'true'` (or both will run the INSERT and create duplicate admin accounts).

More concretely: the `UPDATE app_settings SET value = 'true'` on line 82 will silently succeed updating 0 rows if `setup_complete` was never seeded — but the schema seeds it in the migration, so this is latent. The real risk is that `setup_complete` is checked outside the transaction and the flag update is inside a different transaction than the guard read.

**Fix:** Move the guard check inside the transaction using a SQLite lock, or use `INSERT OR IGNORE` + `SELECT` within a single transaction with `BEGIN EXCLUSIVE`:
```typescript
db.transaction(() => {
  const existing = db.prepare(
    "SELECT value FROM app_settings WHERE key = 'setup_complete'"
  ).get() as { value: string } | undefined;
  if (existing?.value === 'true') {
    throw Object.assign(new Error('Setup already complete'), { statusCode: 409 });
  }
  for (const c of hashed) {
    insertContributor.run(c.name, c.role, c.pin_hash);
  }
  db.prepare("UPDATE app_settings SET value = 'true' WHERE key = 'setup_complete'").run();
})();
```
Then catch the thrown error outside the transaction and return the 409 response.

---

### CR-004: PIN format validation accepts characters not in the generation charset

**File:** `server/src/lib/pinUtils.ts:23-25`
**Issue:** `validatePinFormat` uses the regex `/^[A-Z0-9]{6}$/` after uppercasing — this accepts characters like `0`, `1`, `O`, and `I`. The `suggestPin` generation charset (`PIN_CHARSET`) intentionally excludes `0`, `O`, `1`, and `I` to avoid visual confusion. However `validatePinFormat` allows all 36 alphanumeric characters (26 letters + 10 digits), including the excluded ones.

This inconsistency means a user could set or be assigned a PIN containing `0`/`O`/`1`/`I` manually (e.g., via a crafted POST to `/api/setup/contributors`) and then be unable to log in reliably if the UI enforces the restricted charset. More critically, if `validatePinFormat` is used as the authoritative validator in the `LoginSchema` (via Zod regex on line 21 in `auth.ts`), a PIN that was set with a forbidden character would pass validation but never match what the user typed (thinking `0` and `O` are equivalent).

**Fix:** Either align the validation regex with the generation charset, or document that the generation charset is for UX suggestions only and manual PINs may use full alphanumeric. If the intent is to enforce the safe charset everywhere:
```typescript
export function validatePinFormat(pin: string): boolean {
  // Must match generation charset: no 0, O, 1, I
  return /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/.test(pin.toUpperCase());
}
```
Also update the Zod regexes in `auth.ts` and `setup.ts` to match.

---

### CR-005: x-session-user-id header is trivially forgeable — no session binding

**File:** `server/src/middleware/requireAuth.ts:6-13`, `client/src/lib/api.ts:44-45`
**Issue:** The authentication scheme sends the contributor's numeric database ID as a plain header (`x-session-user-id: 3`). The server only checks that a contributor with that ID exists in the database. There is no secret, no token, no nonce, and no session binding.

Any code running on `localhost` (another tab, a browser extension, a local script) can forge a request with `x-session-user-id: 1` to impersonate the admin. The CORS policy only blocks cross-origin *browser* requests; it does not apply to fetch calls from the same origin, to `curl`, to Node scripts, or to browser extensions. Since this is a local app, an attacker with local access has complete control.

This is a fundamental design constraint documented in the architecture (D-18: in-memory session), but the current implementation does not add even a basic nonce or random session token to distinguish "user explicitly logged in via PIN" from "someone who guessed the ID". A logged-out user who knows another user's numeric ID (trivially obtained from CR-001) can send requests as that user.

**Fix (minimum viable):** On successful PIN verification, generate a random session token (e.g., `crypto.randomBytes(32).toString('hex')`), store it in a server-side in-memory Map keyed by contributor ID, return it to the client alongside the user object, and validate the token on every authenticated request alongside the user ID. Token is discarded when the client calls `/api/auth/logout` or when the server restarts. This is consistent with "in-memory only" (D-18) while providing actual authentication integrity.

---

## Warnings

### WR-001: `runMigrations()` called without await and errors are not caught at startup

**File:** `server/src/index.ts:28`
**Issue:** `runMigrations()` is synchronous (`better-sqlite3` is sync), so there is no missing `await`. However, if a migration throws (e.g., SQL syntax error, disk full, corrupt DB file), the exception propagates out of `runMigrations()` as an uncaught synchronous throw. Express middleware registration continues on the next lines (28-64) and `app.listen()` is called. The server starts and begins accepting requests against an incompletely migrated database. There is no `try/catch` and no `process.exit(1)`.

**Fix:**
```typescript
try {
  runMigrations();
} catch (err) {
  console.error('[startup] Migration failed — cannot start server:', err);
  process.exit(1);
}
```

---

### WR-002: COALESCE update pattern silently clears fields when null is passed explicitly

**File:** `server/src/routes/journeys.ts:106-115`, `server/src/routes/components.ts:94-114`
**Issue:** The PATCH handlers use `COALESCE(?, column)` to implement partial updates — only update a field if the client sends a non-null value. However, `COALESCE` in SQLite returns the first non-null value. If a client intentionally sends `{ "journey_subtype": null }` to clear an optional field, the COALESCE will fall back to the existing value and the field will not be cleared. This means optional fields can never be set back to NULL via PATCH, which is a correctness bug for nullable columns (`journey_subtype`, `instrument_id`, `start_date`, `maturity_date`, `nominee_name`, `nominee_relationship`).

**Fix:** Use an explicit sentinel pattern or build the SET clause dynamically based on which keys are present in the parsed body (using `Object.keys(data)` to detect explicitly-supplied fields vs absent fields).

---

### WR-003: `lastInsertRowid` cast to `number` can lose precision for large row counts

**File:** `server/src/routes/journeys.ts:76`, `server/src/routes/components.ts:69`
**Issue:** `better-sqlite3` returns `lastInsertRowid` as `number | bigint`. The code casts it directly to `number` (`as number`). For SQLite tables with more than 2^53 rows this would silently produce incorrect IDs. While this is unlikely in practice for a personal finance app, the TypeScript type is `bigint | number` and the cast suppresses the type-checker warning that should prompt a safe conversion.

**Fix:**
```typescript
const journeyId = Number(journeyResult.lastInsertRowid);
```
This is safe for any realistic row count and is explicit rather than a type assertion.

---

### WR-004: Content-Security-Policy disabled globally — including production

**File:** `server/src/index.ts:32`
**Issue:** `helmet({ contentSecurityPolicy: false })` disables CSP entirely. The comment says "re-enable in production" but the Dockerfile and docker-compose set `NODE_ENV=production` and use the same server code with no conditional CSP. There is no production CSP configured anywhere in the codebase.

**Fix:** Define a CSP appropriate for the SPA and enable it when `NODE_ENV === 'production'`:
```typescript
app.use(
  helmet({
    contentSecurityPolicy:
      process.env.NODE_ENV === 'production'
        ? {
            directives: {
              defaultSrc: ["'self'"],
              scriptSrc: ["'self'"],
              styleSrc: ["'self'", "'unsafe-inline'"],
              imgSrc: ["'self'", 'data:'],
              connectSrc: ["'self'"],
            },
          }
        : false,
  })
);
```

---

### WR-005: Docker runtime stage reinstalls all dependencies without lockfile verification

**File:** `docker/Dockerfile:34`
**Issue:** The runtime stage runs `npm ci --omit=dev` against `server/package*.json` copied into the image root (`./`). The build is run in Stage 2 (`server-builder`) using `cd server && npm ci`, but the runtime stage copies only `server/package*.json` (without the `package-lock.json` from the builder), so the lockfile integrity check is effectively run twice against potentially different resolved trees. More importantly, the native binding for `better-sqlite3` is compiled in Stage 2 but then discarded — the runtime stage does a fresh `npm ci` to recompile it. If the npm registry serves a different patch version between the two `npm ci` runs (e.g., in a time-separated build), the runtime binary could differ from the tested binary.

**Fix:** Copy the `node_modules` with the already-compiled bindings from `server-builder` rather than reinstalling. Or pin all dependencies to exact versions (no `^` ranges) in `server/package.json`.

---

### WR-006: Router has two routes at path `/` — the second silently shadows the first in some scenarios

**File:** `client/src/routes/router.tsx:51-63`, `client/src/routes/router.tsx:95-130`
**Issue:** There are two route objects with `path: '/'`. React Router v7 (Data Router) will match routes in definition order; the second `path: '/'` with children will only be reached as a parent for nested routes. However, the first route at `path: '/'` renders `<AppLayout />` (an `<Outlet />`) as its element and also has a loader that redirects. If React Router ever matches the second `path: '/'` for a direct `/` navigation (which should not happen given the first loader always redirects), the behavior is undefined. The intent is clear but the structure is fragile and could mislead future maintainers into thinking `/` can render two different things.

**Fix:** Use an index route or a named layout segment for the protected routes to avoid the duplicated root path:
```typescript
{ path: '/', loader: rootLoader, element: <AppLayout /> },       // redirect-only root
{ path: '/', element: <AppLayout />, children: [...] },           // protected layout
// Better: rename second to a dedicated layout path or use index:true
```

---

### WR-007: `getSetupStatus` in router loaders makes an uncredentialed fetch — can mask server errors

**File:** `client/src/routes/router.tsx:40-44`
**Issue:** `getSetupStatus()` calls `fetch('/api/setup/status')` with no error boundary. If the server is down, the promise rejects with a network error. React Router v7 will catch this and display its built-in error UI, but the user will see a generic "Unexpected Application Error" rather than a meaningful "Server unavailable" message. More importantly, if the server returns a 5xx (e.g., migration failure), the `if (!res.ok) throw new Error('Failed to fetch setup status')` path throws a bare Error, which React Router will surface as an unhandled error with no recovery path.

**Fix:** Add an `errorElement` to the root route and the protected layout route, and/or wrap `getSetupStatus` in a try/catch that redirects to a dedicated error/offline page.

---

### WR-008: `suggestPin` uses `Math.random()` — not cryptographically secure

**File:** `server/src/lib/pinUtils.ts:8-11`
**Issue:** `Math.random()` is explicitly documented as not cryptographically secure. PINs are used as authentication credentials. While the hashing layer (bcrypt) makes offline cracking hard, a PIN generated with `Math.random()` is predictable if the PRNG state can be inferred or if the same seed is reused (e.g., after a crash and restart with identical timing).

**Fix:** Use `crypto.randomInt` (Node.js built-in, no import needed in Node 22):
```typescript
import { randomInt } from 'crypto';

export function suggestPin(): string {
  return Array.from({ length: 6 }, () =>
    PIN_CHARSET[randomInt(PIN_CHARSET.length)]
  ).join('');
}
```

---

### WR-009: `requireAuth` middleware type-assertion on query result is unsafe

**File:** `server/src/middleware/requireAuth.ts:12-14`
**Issue:** The middleware queries `SELECT id, name, role FROM contributors WHERE id = ?` and casts the result as `SessionUser | undefined`. The `userId` extracted from the header is a `string` (line 6). SQLite's `better-sqlite3` will coerce the string parameter to the column's type for comparison, but this relies on SQLite's implicit type affinity rules. If `userId` is a non-numeric string like `"1 OR 1=1"` (SQL injection is not possible with prepared statements, but as a general point), the behavior depends on SQLite's affinity coercion. More practically: the check `typeof userId !== 'string'` on line 7 passes for all string headers including an empty string `""`, which will then be sent to the prepared statement and return `undefined` — handled correctly — but the check should also reject empty strings explicitly.

**Fix:**
```typescript
if (!userId || typeof userId !== 'string' || !/^\d+$/.test(userId)) {
  res.status(401).json({ error: 'Not authenticated' });
  return;
}
```

---

### WR-010: No `X-Content-Type-Options` or `X-Frame-Options` response for the SPA catch-all

**File:** `server/src/index.ts:62-64`
**Issue:** The catch-all `app.get('{*path}', ...)` serves `index.html` from the filesystem. Helmet sets `X-Content-Type-Options: nosniff` and `X-Frame-Options: SAMEORIGIN` globally, but since CSP is disabled (WR-004) and the app serves financial data, these headers deserve explicit confirmation they are active. Verified: Helmet's defaults do apply these. However, the `express.static` middleware that serves built assets has no explicit `Cache-Control` header config — static JS/CSS bundles will be served with default caching, while `index.html` (served by the catch-all) gets no cache headers. In production, `index.html` should be served with `Cache-Control: no-cache` to prevent stale SPA shells.

**Fix:**
```typescript
app.use(express.static(PUBLIC_DIR, {
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('index.html')) {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    }
  },
}));
```

---

## Info

### IR-001: `"use client"` directive in non-Next.js components

**File:** `client/src/components/ui/dialog.tsx:1`, `client/src/components/ui/switch.tsx:1`
**Issue:** These files have `"use client"` at the top, which is a Next.js App Router directive. This project uses Vite + React Router, not Next.js. The directive is a no-op string literal in this context and will not cause a runtime error, but it is misleading dead code that indicates these were copied from a Next.js-targeted Shadcn registry without cleanup.

**Fix:** Remove the `"use client"` line from both files.

---

### IR-002: `main.tsx` uses non-null assertion on `document.getElementById('root')`

**File:** `client/src/main.tsx:6`
**Issue:** `document.getElementById('root')!` will throw a runtime TypeError if `index.html` ever changes and the `id="root"` div is removed or renamed. The `!` suppresses the TypeScript null check.

**Fix:**
```typescript
const rootEl = document.getElementById('root');
if (!rootEl) throw new Error('Root element #root not found in index.html');
createRoot(rootEl).render(<StrictMode><App /></StrictMode>);
```

---

### IR-003: `authStore` module-level state is not reset between React hot-reloads in development

**File:** `client/src/store/authStore.ts:13`
**Issue:** The module-level `let _user` variable persists across Vite HMR reloads in development. After a hot reload, the React state in `AuthProvider` resets to `null` (new component instance), but `_user` in the module retains its previous value. This means `authStore.isLoggedIn()` returns `true` in loaders while `useAuth()` returns `null` in components — causing loaders to think the user is authenticated but components to show the logged-out state.

This is a development-only issue that can cause confusing redirect behavior during development.

**Fix:** Add a Vite HMR callback to clear the store, or document this known dev-mode quirk prominently in the store file. Alternatively, accept module-level reload as always clearing state by using `sessionStorage` as a bridge (which also persists across HMR since the tab stays open).

---

### IR-004: Server `tsconfig.json` uses `moduleResolution: "Bundler"` for a Node.js runtime

**File:** `server/tsconfig.json:7`
**Issue:** `"moduleResolution": "Bundler"` is intended for bundled outputs (webpack, esbuild, Vite). The server is compiled with `tsc` and run directly by Node.js (not bundled). The correct resolution mode for a Node.js ESM project compiled by tsc is `"NodeNext"` or `"Node16"`. Using `"Bundler"` will not cause failures with the current code (because `tsx` and `tsc` both resolve the `.js` extension imports correctly), but it could allow imports that would fail at runtime in edge cases where bundler resolution differs from Node.js resolution.

**Fix:** Change `"moduleResolution": "Bundler"` to `"moduleResolution": "NodeNext"` and correspondingly set `"module": "NodeNext"` in `server/tsconfig.json`.

---

### IR-005: `migrationDir` not validated for existence before `readdirSync`

**File:** `server/src/db/migrate.ts:43-45`
**Issue:** If `server/src/db/migrations/` directory is missing (e.g., during a broken build or misconfigured Docker COPY), `fs.readdirSync(migrationsDir)` throws `ENOENT` with no meaningful error message in the migration context. The error would propagate out of `runMigrations()` and (per WR-001) be unhandled at startup.

**Fix:** Add a guard:
```typescript
if (!fs.existsSync(migrationsDir)) {
  throw new Error(`Migrations directory not found: ${migrationsDir}`);
}
```

---

### IR-006: `docker-compose.yml` binds the database volume to the host `./data` directory without explicit permissions

**File:** `docker-compose.yml:11`
**Issue:** The volume mount `./data:/app/data` creates `./data` on the host with root ownership when Docker first creates it (on Linux). This means the database file will be owned by root on the host and inaccessible to the host user without `sudo`. The Dockerfile does not add a non-root user; the container runs as root.

**Fix:** Add a non-root user in the Dockerfile and set ownership of `/app/data`:
```dockerfile
RUN addgroup -S appgroup && adduser -S appuser -G appgroup
RUN chown appuser:appgroup /app/data
USER appuser
```
And in `docker-compose.yml`, set the volume permissions explicitly or document the root-ownership side effect.

---

_Reviewed: 2026-05-02_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
