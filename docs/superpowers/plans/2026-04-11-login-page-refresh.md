# Login Page Refresh Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Refresh the shared CRM login page into a white minimal interface without changing authentication behavior.

**Architecture:** Keep all auth and cookie logic in `app/frontend/share-auth.mjs` untouched except for the `renderLoginPage()` HTML/CSS output. Update the existing `share-auth.test.mjs` assertions first so the new visual structure is protected by a small regression test.

**Tech Stack:** Node ESM, inline HTML/CSS template rendering, Node test runner.

---

### Task 1: Add a failing regression test for the new minimal login shell

**Files:**
- Modify: `app/frontend/share-auth.test.mjs`
- Test: `app/frontend/share-auth.test.mjs`

- [ ] **Step 1: Write the failing test**
- [ ] **Step 2: Run `node --test app/frontend/share-auth.test.mjs` and confirm the new assertions fail**
- [ ] **Step 3: Update `renderLoginPage()` in `app/frontend/share-auth.mjs` with the minimal white layout**
- [ ] **Step 4: Run `node --test app/frontend/share-auth.test.mjs` and confirm it passes**
- [ ] **Step 5: Run `cd app/frontend && node node_modules/vite/bin/vite.js build` to ensure frontend assets still build**
