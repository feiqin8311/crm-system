# Order Pagination Optimization Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move sales orders, purchase orders, and shipments from full-dataset loading to backend pagination while preserving current CRUD/detail interactions.

**Architecture:** Add lightweight order-list query helpers plus per-module paginated list state on the frontend. Keep the backend generic resource API unchanged and fetch single-record details on demand when the current page does not already hold the needed row.

**Tech Stack:** Vite frontend, vanilla JS module helpers, NestJS generic resource API, Node test runner

---

### Task 1: Add failing tests for order list params and module loading rules

**Files:**
- Create: `frontend/src/order-list.js`
- Create: `frontend/src/order-list.test.js`
- Modify: `frontend/src/module-resources.test.js`

- [ ] Step 1: Write failing tests for sales/purchase/shipment query params and resource-plan changes
- [ ] Step 2: Run `cd frontend && node --test src/order-list.test.js src/module-resources.test.js` and confirm failure
- [ ] Step 3: Implement minimal helper code / resource plan changes
- [ ] Step 4: Re-run the same command and confirm pass

### Task 2: Switch sales and purchase pages to paginated loading

**Files:**
- Modify: `frontend/src/legacy-app.js`
- Test: `frontend/src/order-list.test.js`

- [ ] Step 1: Add sales/purchase list state, page loaders, and refresh handlers
- [ ] Step 2: Replace front-end array filtering with page-row rendering + pagination footers
- [ ] Step 3: Keep edit/detail working via current rows or on-demand single fetch
- [ ] Step 4: Run targeted frontend tests

### Task 3: Switch shipment page to paginated loading and linked detail fetch

**Files:**
- Modify: `frontend/src/legacy-app.js`
- Test: `frontend/src/order-list.test.js`

- [ ] Step 1: Add shipment list state and paged loader
- [ ] Step 2: Update shipment linked order detail opening to fetch single records when needed
- [ ] Step 3: Re-run frontend tests and validate no full shipment preload remains

### Task 4: Final verification

**Files:**
- Modify: `frontend/src/legacy-app.js`
- Modify: `frontend/src/module-resources.js`

- [ ] Step 1: Run `cd frontend && node --test src/order-list.test.js src/dashboard-summary.test.js src/customer-list.test.js src/supplier-list.test.js src/product-list.test.js src/module-resources.test.js`
- [ ] Step 2: Run `cd frontend && npm run build`
- [ ] Step 3: Run `cd backend && npm run build`
