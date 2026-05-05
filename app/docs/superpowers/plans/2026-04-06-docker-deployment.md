# Docker Deployment Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a production-ready Docker deployment for the CRM system without breaking the current local command-based development workflow.

**Architecture:** Build the frontend into static assets served by Nginx, build the backend into a compiled NestJS runtime image, and orchestrate both with PostgreSQL and MinIO through a dedicated production Compose file. Keep local command-based development intact and make production requests use same-origin proxying through Nginx.

**Tech Stack:** React 18, Vite, Nginx, NestJS, Prisma, PostgreSQL, MinIO, Docker Compose

---

### Task 1: Define production container boundaries

**Files:**
- Create: `app/frontend/Dockerfile`
- Create: `app/frontend/nginx.conf`
- Create: `app/backend/Dockerfile`
- Create: `app/docker-compose.prod.yml`
- Create: `app/.env.production.example`

- [ ] Step 1: Add the frontend multi-stage image definition
- [ ] Step 2: Add the Nginx config with SPA fallback and `/api` + `/static` proxy rules
- [ ] Step 3: Add the backend multi-stage image definition with Prisma generate and Nest build
- [ ] Step 4: Add the production Compose file wiring frontend, backend, postgres, and minio together
- [ ] Step 5: Add a production environment template documenting required variables

### Task 2: Make the frontend production-safe behind reverse proxy

**Files:**
- Modify: `app/frontend/src/legacy-app.js`

- [ ] Step 1: Extract API/file origin logic so local development still uses `localhost:7241`
- [ ] Step 2: Make non-localhost environments default to same-origin `/api/v1` and `/static`
- [ ] Step 3: Verify the change does not alter local development behavior

### Task 3: Document and persist the deployment workflow

**Files:**
- Modify: `app/README.md`
- Modify: `app/memory/crm-system.md`

- [ ] Step 1: Document development vs production startup flows in `app/README.md`
- [ ] Step 2: Add production Docker deployment notes and migration commands
- [ ] Step 3: Update `app/memory/crm-system.md` so future changes preserve the Docker deployment baseline

### Task 4: Verify the stack end-to-end

**Files:**
- No source changes required

- [ ] Step 1: Build or validate the frontend bundle
- [ ] Step 2: Build or validate the backend bundle
- [ ] Step 3: Validate `docker compose -f app/docker-compose.prod.yml config`
- [ ] Step 4: Start the production stack and check container status
- [ ] Step 5: Check the backend health endpoint and confirm frontend container serves content
- [ ] Step 6: Stop the stack cleanly after verification
