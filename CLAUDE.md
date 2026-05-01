# Money Journey — Project Guide

## What This Is

A personal finance goal-tracking web app. Every financial goal is a **journey** with a target, components (investment instruments), and contributors (people). All data is stored locally — nothing leaves the device.

## GSD Workflow

This project uses the [GSD (Get Shit Done)](https://github.com/get-shit-done) workflow.

**Current phase:** Phase 1 — Foundation
**Planning docs:** `.planning/`

### Key files

| File | Purpose |
|------|---------|
| `.planning/PROJECT.md` | Project context, requirements, decisions |
| `.planning/REQUIREMENTS.md` | Full v1 requirements with REQ-IDs |
| `.planning/ROADMAP.md` | 4-phase roadmap |
| `.planning/STATE.md` | Current project state and next step |

### Next step

```
/gsd-discuss-phase 1
```

## Critical Constraints

- **Local-only DB** — no external server, no cloud, no telemetry. Ever.
- **UI design before execution** — every phase has a UI component. Run `/gsd-ui-phase` or `/gsd-sketch` before planning any phase.
- **Role enforcement** — Admin vs contributor access must be enforced throughout, not bolted on at the end.

## Architecture Notes

- Web app with embedded local database (SQLite or IndexedDB — decided in Phase 1 planning)
- No backend server — everything runs client-side or as a local-only Node/Electron process
- Local multi-user: contributor names + system-generated 6-letter PINs, no OAuth

## Domain Language

| Term | Meaning |
|------|---------|
| Journey | A financial goal (e.g., Retirement, Buy PC) |
| Component | An investment instrument contributing to a journey (FD, MF, Stocks) |
| Contributor | A person who owns one or more components |
| Admin | The contributor with full access to all journeys |
| Nominee | Legal beneficiary for a component — red flagged if missing where expected |
| Succession packet | Exportable document with all investment details for family emergency use |
