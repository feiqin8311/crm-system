# Docker Deployment Design

## Goal

Add a production-ready Docker deployment for the CRM system while preserving the current local command-based development workflow.

## Scope

- Keep the current local development flow for `frontend` and `backend`
- Add container images for the frontend and backend
- Add a production compose file that runs frontend, backend, PostgreSQL, and MinIO together
- Ensure uploaded files and imported assets remain persistent through mounted volumes
- Document the production environment variables and startup commands
- Update project memory so future work knows Docker deployment is now a supported path

## Chosen Approach

Use a split-mode setup:

1. Development remains command-first for fast iteration
2. Production deployment uses Docker Compose for repeatable environment setup

This avoids slowing day-to-day feature work while still making the system deployable in a single standard way.

## Architecture

- `frontend` uses a multi-stage Docker build
  - Stage 1: build the Vite app with Node
  - Stage 2: serve the built assets with Nginx
  - Nginx proxies `/api/` and `/static/` to the backend container so the browser uses a single origin
- `backend` uses a multi-stage Docker build
  - Stage 1: install dependencies, generate Prisma client, and compile NestJS
  - Stage 2: run the compiled server with production dependencies
- `postgres` and `minio` continue to run as separate services in Compose
- `data` is mounted into the backend container so uploads and extracted assets survive container recreation

## Runtime Decisions

- Production frontend requests use same-origin `/api/v1` and `/static`
- Backend listens on container port `7241`
- PostgreSQL and MinIO use named volumes
- Prisma migrations are documented as an explicit operator command instead of running automatically on every container boot
- The existing `app/docker-compose.yml` remains the lightweight development infra file
- A new `app/docker-compose.prod.yml` becomes the deployment entry point

## Files To Add Or Update

- Add `app/frontend/Dockerfile`
- Add `app/frontend/nginx.conf`
- Add `app/backend/Dockerfile`
- Add `app/docker-compose.prod.yml`
- Add `app/.env.production.example`
- Update `app/frontend/src/legacy-app.js` to support same-origin production API routing cleanly
- Update `app/README.md` with development vs production instructions
- Update `app/memory/crm-system.md` with the new deployment baseline

## Verification Plan

- Build frontend image
- Build backend image
- Run `docker compose -f app/docker-compose.prod.yml config`
- Run `docker compose -f app/docker-compose.prod.yml up --build -d`
- Check frontend container status
- Check backend health endpoint through Docker networking and published HTTP port
- Confirm the compose stack can be stopped cleanly

## Risks And Mitigations

- The frontend currently contains environment detection logic tied to localhost
  - Mitigation: switch production behavior to same-origin paths while preserving local development behavior
- Backend file paths can break inside containers
  - Mitigation: mount `app/data` into a stable path and keep backend static serving relative to the project layout used in the image
- Prisma client/runtime mismatch can break the backend image
  - Mitigation: generate Prisma client during image build in the backend builder stage
