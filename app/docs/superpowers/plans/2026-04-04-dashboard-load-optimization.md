# Dashboard Load Optimization Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stop the dashboard from preloading full business tables and render it from a dedicated summary API payload.

**Architecture:** Extract dashboard aggregation into a pure backend helper that converts minimal query results into a compact summary payload. Update the frontend dashboard to fetch and render from that payload instead of `store.*` full datasets.

**Tech Stack:** NestJS, Prisma, TypeScript, Vite, Node test runner

---

### Task 1: Add failing backend summary tests and pure aggregation helper

**Files:**
- Create: `backend/src/services/dashboard-summary.test.ts`
- Create: `backend/src/services/dashboard-summary.ts`

- [ ] Step 1: Write a failing test for dashboard summary aggregation
- [ ] Step 2: Run `node --test --require ts-node/register/transpile-only backend/src/services/dashboard-summary.test.ts` and confirm failure
- [ ] Step 3: Implement the minimal aggregation helper to satisfy the test
- [ ] Step 4: Re-run the same command and confirm pass

### Task 2: Wire the backend dashboard endpoint to the new summary helper

**Files:**
- Modify: `backend/src/services/dashboard.service.ts`
- Modify: `backend/src/controllers/dashboard.controller.ts`
- Modify: `backend/src/services/dashboard-summary.test.ts`

- [ ] Step 1: Extend tests for empty-state and ordering behavior
- [ ] Step 2: Run `node --test --require ts-node/register/transpile-only backend/src/services/dashboard-summary.test.ts` and confirm failure if coverage was added first
- [ ] Step 3: Update `DashboardService.summary()` to query minimal fields and return the new payload
- [ ] Step 4: Run `npm run build` in `backend/` and re-run backend tests

### Task 3: Add failing frontend dashboard summary tests and switch dashboard rendering

**Files:**
- Create: `frontend/src/dashboard-summary.js`
- Create: `frontend/src/dashboard-summary.test.js`
- Modify: `frontend/src/module-resources.js`
- Modify: `frontend/src/legacy-app.js`

- [ ] Step 1: Write a failing test for frontend dashboard KPI/summary mapping
- [ ] Step 2: Run `node --test frontend/src/dashboard-summary.test.js` and confirm failure
- [ ] Step 3: Implement dashboard summary helpers and update dashboard rendering/loading to use summary API
- [ ] Step 4: Run `node --test frontend/src/dashboard-summary.test.js frontend/src/customer-list.test.js frontend/src/supplier-list.test.js frontend/src/product-list.test.js frontend/src/module-resources.test.js`

### Task 4: Verify end-to-end build state

**Files:**
- Modify: `docs/superpowers/specs/2026-04-04-dashboard-load-optimization-design.md`
- Modify: `docs/superpowers/plans/2026-04-04-dashboard-load-optimization.md`

- [ ] Step 1: Run `cd backend && npm run build`
- [ ] Step 2: Run `cd frontend && npm run build`
- [ ] Step 3: Check that dashboard module no longer preloads business resources by reviewing `frontend/src/module-resources.js` and `frontend/src/legacy-app.js`
