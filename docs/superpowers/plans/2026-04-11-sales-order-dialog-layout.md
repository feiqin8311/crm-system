# Sales Order Dialog Layout Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the sales order create/edit dialog into a reference-inspired invoice-style layout without changing any sales-order fields or submission behavior.

**Architecture:** Keep the existing sales-order data flow and `bindForm('salesOrders', ...)` wiring intact, but replace the current generic sectioned form markup with a dedicated invoice-style layout in `app/frontend/src/legacy-app.js`. Add focused CSS in `app/frontend/src/styles.css` for the new block headers, table-like order item row, and responsive fallback.

**Tech Stack:** Vite frontend, plain JS, existing `legacy-app.js`, existing `styles.css`, Node test runner.

---

### Task 1: Add regression tests for the sales-order layout helpers

**Files:**
- Modify: `app/frontend/src/customer-list.test.js`
- Test: `app/frontend/src/customer-list.test.js`

- [ ] **Step 1: Write the failing test**

Add helper-focused expectations only if new helper extraction is needed for the layout grouping; otherwise skip new test code for layout-only strings.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test app/frontend/src/customer-list.test.js`
Expected: failing import or missing helper if helper extraction was added.

- [ ] **Step 3: Write minimal implementation**

Implement only the extracted helper(s) needed by the dialog layout.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test app/frontend/src/customer-list.test.js`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add app/frontend/src/customer-list.test.js app/frontend/src/customer-list.js
git commit -m "test: cover sales order dialog helpers"
```

### Task 2: Rebuild the sales order dialog markup

**Files:**
- Modify: `app/frontend/src/legacy-app.js`

- [ ] **Step 1: Write the failing test**

Because the sales-order dialog HTML is rendered inline in `legacy-app.js` with no current render test harness, use the existing approved visual spec as the failing reference instead of adding a brittle DOM snapshot test.

- [ ] **Step 2: Run test to verify current behavior is insufficient**

Run: inspect `renderSales()` in `app/frontend/src/legacy-app.js:3580` and confirm it still renders generic stacked sections rather than invoice-style grouped panels.
Expected: current markup does not match the approved design.

- [ ] **Step 3: Write minimal implementation**

Replace the existing sales-order modal form HTML with a dedicated structure:
- top grid: `SHIP TO` + `ISSUED BY`
- middle block: `ORDER ITEM`
- bottom grid: `BANK INFORMATION` + `OTHER TERMS`
- keep remarks and bottom action row
- preserve all existing `name` attributes and the `#module-form` container

- [ ] **Step 4: Run targeted verification**

Run: `rg -n "SHIP TO|ISSUED BY|ORDER ITEM|BANK INFORMATION|OTHER TERMS" app/frontend/src/legacy-app.js`
Expected: all five invoice section headers exist in the sales dialog markup.

- [ ] **Step 5: Commit**

```bash
git add app/frontend/src/legacy-app.js
git commit -m "feat: redesign sales order dialog layout"
```

### Task 3: Add invoice-style sales dialog styling

**Files:**
- Modify: `app/frontend/src/styles.css`

- [ ] **Step 1: Write the failing test**

Use build verification instead of CSS unit tests, because the codebase currently validates layout changes through build output and focused JS tests.

- [ ] **Step 2: Verify current styling gap**

Run: inspect `app/frontend/src/styles.css:1623` onward.
Expected: no dedicated invoice-style sales order modal classes exist.

- [ ] **Step 3: Write minimal implementation**

Add dedicated CSS for:
- wider sales-order modal card
- invoice panel blocks with dark header bars
- table-like order item row
- bottom action alignment
- responsive single-column fallback below tablet widths

- [ ] **Step 4: Run build verification**

Run: `cd app/frontend && node node_modules/vite/bin/vite.js build`
Expected: build succeeds.

- [ ] **Step 5: Commit**

```bash
git add app/frontend/src/styles.css
git commit -m "style: add invoice-style sales dialog"
```

### Task 4: Run final verification

**Files:**
- Modify: none

- [ ] **Step 1: Run targeted JS tests**

Run: `node --test app/frontend/src/customer-list.test.js app/frontend/src/module-resources.test.js`
Expected: PASS

- [ ] **Step 2: Run frontend build**

Run: `cd app/frontend && node node_modules/vite/bin/vite.js build`
Expected: PASS

- [ ] **Step 3: Manual verification**

Open the running app and confirm:
- sales dialog uses invoice-style English headers
- fields remain editable
- bottom save/cancel still visible
- narrow widths collapse gracefully

- [ ] **Step 4: Commit**

```bash
git add docs/superpowers/specs/2026-04-11-sales-order-dialog-design.md docs/superpowers/plans/2026-04-11-sales-order-dialog-layout.md
git commit -m "docs: add sales order dialog design and plan"
```
