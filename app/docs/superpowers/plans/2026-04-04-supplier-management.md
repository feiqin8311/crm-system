# Supplier Management Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a supplier management module with database storage, CRUD API, Excel import, and a frontend page placed above customer management.

**Architecture:** Extend the existing generic resource pattern by adding a new `suppliers` resource through Prisma, Nest resource config, and frontend module wiring. Reuse the customer-management page structure for the supplier UI, and add a dedicated Excel import script that upserts by supplier number.

**Tech Stack:** Prisma, NestJS, PostgreSQL, Vite frontend, openpyxl/Python import script

---

### Task 1: Supplier resource model and API
- Add `Supplier` to `backend/prisma/schema.prisma`
- Add migration SQL under `backend/prisma/migrations/...`
- Extend `backend/src/services/resources.service.ts`
- Verify backend build

### Task 2: Supplier Excel import
- Create `backend/scripts/import_suppliers.py`
- Import `data/供应商管理-表格全文.xlsx`
- Verify supplier row count in database

### Task 3: Supplier frontend module
- Add `suppliers` module and menu ordering in `frontend/src/legacy-app.js`
- Reuse customer-table style in `frontend/src/styles.css`
- Verify frontend build

### Task 4: End-to-end verification
- Rebuild frontend/backend
- Verify `/api/v1/suppliers`
- Verify imported supplier data visible through UI/share link
