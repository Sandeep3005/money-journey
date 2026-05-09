# Investment Tab Redesign

> Design decisions captured from grill session — 2026-05-09

---

## Context

The current Investments page is a single long-scroll page with 4 anchored sections (Emergency Fund singleton, Life Insurance multi-policy, Health Insurance singleton, Investment Journeys) and stepper pills at the top for navigation.

**Problems being solved:**
- Emergency Fund is modelled as a singleton but real households split it across multiple accounts and FDs owned by different family members
- Health Insurance is a singleton but each contributor may have their own policy
- Investment Journeys require navigating away to `/journeys` to manage — no inline component editing
- Stepper pills and section anchors are redundant once tabs are introduced

---

## Page Structure

Single page, 4 tabs. No scrolling between sections.

| Tab | Label | Health Icon Logic |
|-----|-------|-------------------|
| 1 | Emergency Fund | Amber if current < target or any FD expiring within 90 days |
| 2 | Life Insurance | Amber if no policies exist |
| 3 | Health Insurance | Amber if no policies or any renewal within 30 days |
| 4 | Investments | Amber if no journeys or any journey has zero components |

- Stepper pills **removed** — replaced by the tab bar with inline green check / amber warning icon on each tab label
- **Default landing tab:** Emergency Fund

---

## Tab 1 — Emergency Fund

### Household Target (top of tab)
- Progress bar: `sum of all EF component amounts` vs `target amount`
- Target formula: `target_months × monthly_expenses`
- **"Configure Target"** button (settings icon) → small popup to edit:
  - Target Months (number)
  - Monthly Expenses (₹)
  - Computed target shown read-only

### Component List
- Each component is a card showing: instrument type, current amount, owner, nominee status, maturity date (if FD)
- **Red flag** on card if: nominee opted-in but blank, OR instrument is FD and maturity within 90 days
- **"+ Add Component"** button → opens popup

### Add/Edit Component Popup (EF-specific form)
| Field | Type | Notes |
|-------|------|-------|
| Instrument Type | Select | Savings A/C, FD, Liquid MF, Other |
| Current Amount | Number (₹) | Required |
| Owner | Select (contributor) | Admin sees all; contributor defaults to self |
| Maturity Date | Date | Shown only when type = FD |
| Nominee Applicable | Checkbox | Opt-in; if checked and nominee blank → red flag |
| Nominee Name | Text | Shown only when nominee applicable = checked |
| Nominee Relationship | Text | Shown only when nominee applicable = checked |

> **Note:** EF components do NOT have instrument_id or start_date — those are investment-specific fields.

---

## Tab 2 — Life Insurance

No changes to current design.

- Multi-policy, one or more per contributor
- Grouped by contributor (admin sees all; contributor sees own)
- "+ Add Policy" button → existing Life Insurance modal
- Edit / Delete per policy card

---

## Tab 3 — Health Insurance

**Changed from singleton to multi-policy** — same pattern as Life Insurance.

- Each contributor can have their own health policy
- Grouped by contributor
- "+ Add Policy" button → popup (same fields as current health insurance form)
- Edit / Delete per policy card
- Red flag / amber tab indicator if any policy renewal date is within 30 days

### Add/Edit Policy Popup (Health Insurance)
| Field | Type |
|-------|------|
| Policy Name | Text |
| Insurer / Provider | Text |
| Sum Insured (₹) | Number |
| Annual Premium (₹) | Number |
| Renewal Date | Date |
| Members Covered | Text (comma-separated) |
| Owner (Contributor) | Select — admin only, on create |

---

## Tab 4 — Investments

### Journey List (Accordion)
- One accordion item per journey
- **Collapsed header shows:** journey name, type badge (Long / Short), current total, target, progress bar, component count
- **Clicking header expands** the accordion — slides down to reveal components

### Expanded Journey View
- Components grouped by owner (contributor)
- Each contributor section shows their components as cards
- Component card shows: instrument name, instrument type, current amount, nominee status, maturity date
- **Red flag** on component card if: nominee opted-in but blank

### "+ Add Component" Button
- Appears inside the expanded accordion, at the bottom of the component list
- Opens a popup (Investment-specific form — see below)
- The journey is implicit (you're inside an expanded journey)

### Add/Edit Component Popup (Investment-specific form)
| Field | Type | Notes |
|-------|------|-------|
| Instrument Name | Text | Required (e.g. "HDFC Nifty 50 Fund") |
| Instrument Type | Select | FD, Mutual Fund, Stocks, PF, NPS, PPF, Bonds, Other |
| Instrument ID | Text | Optional (folio no., account no., etc.) |
| Current Amount (₹) | Number | Required |
| Start Date | Date | Optional |
| Maturity Date | Date | Optional |
| Owner (Contributor) | Select | Admin sees all; contributor defaults to self |
| Nominee Applicable | Checkbox | Opt-in |
| Nominee Name | Text | Shown when opted-in |
| Nominee Relationship | Text | Shown when opted-in |

### "+ Add Journey" Button
- On the Investments tab header (top right)
- Opens a small popup:
  - Journey Name (text, required)
  - Target Amount (₹, required)
  - Type: Long-term / Short-term (select)
- On save → new accordion item appears

### Removed
- `/journeys` route and page **removed entirely**
- "Add Journey" no longer navigates away

---

## Nominee Flagging Rules (both tabs)

| Condition | Flag |
|-----------|------|
| `nominee_applicable = true` AND nominee name is blank | Red flag on component card |
| EF component: type = FD AND maturity date within 90 days | Amber flag on component card |
| Health Insurance: renewal date within 30 days | Amber indicator on tab + policy card |

---

## DB Schema Changes Required

| Change | Detail |
|--------|--------|
| `emergency_fund` table | Replace singleton with: (1) EF target config row, (2) new `ef_components` multi-row table |
| `health_insurance` table | Remove singleton constraint (`CHECK(id = 1)`), add `contributor_id` FK, allow multiple rows |
| New `ef_components` table | id, contributor_id, instrument_type, current_amount, maturity_date, nominee_applicable, nominee_name, nominee_relationship, created_at, updated_at |

---

## What Does NOT Change

- Life Insurance — no schema or UI changes
- Investment Journey components (`components` table) — schema unchanged, UI moves inline
- Loan / Liabilities page — untouched
- Income page — untouched
- Dashboard — totals may need to pull from `ef_components` instead of `emergency_fund`
