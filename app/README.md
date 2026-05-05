# CRM System

## Project Status
This repository contains a working CRM frontend and backend with a documented Docker deployment path.
- Frontend runs in `frontend/` with React 18 + Vite.
- Backend runs in `backend/` with NestJS + Prisma + PostgreSQL and exposes `/api/v1`.
- Local development still uses direct commands for fast iteration.
- Production deployment now uses `docker-compose.prod.yml` to run frontend, backend, MinIO, and either an external PostgreSQL instance or an optional bundled PostgreSQL profile, with a custom shared-login page on the public entrypoint.

## Chosen Tech Stack
- Frontend: React 18 + Vite + CSS
- Backend: NestJS + TypeScript + Prisma
- Database: PostgreSQL
- Object storage: MinIO
- Production web serving: lightweight Node static/proxy server from `frontend/share-server.mjs`
- Container runtime: scratch-based app images plus Docker Compose orchestration
- Data assets: `data/` for imported files, extracted images, and uploaded product images

## Technical Architecture
- Frontend shell: Sidebar navigation + top action bar + list/detail workspace + modal editor
- Frontend runtime: local development talks to `http://localhost:7241`; production serves on `http://localhost:8808`, shows a custom mobile-friendly login page, and proxies `/api/v1` and `/static` to the backend after successful login
- Backend layer: NestJS controllers + Prisma service + resource CRUD endpoints + dashboard summary endpoint
- Database layer: normalized customer/product/order/shipment/finance schema with detail tables and soft deletes
- Static files: backend serves `data/` as `/static`
- Deployment mode: frontend and backend containers use host networking so the backend can reach a host PostgreSQL service on `127.0.0.1:5432` by default; backend and MinIO bind to localhost only, while the public entrypoint stays on `8808`

## Main Directories
- `frontend/`: Vite app and UI logic
- `backend/`: NestJS app, Prisma schema, import scripts
- `docker/runtime-rootfs/`: copied host runtime files used to build no-pull scratch-based app images
- `data/`: uploaded files, extracted catalogue images, rendered row images
- `memory/crm-system.md`: persistent project memory and implementation rules
- `docker-compose.yml`: development infrastructure for PostgreSQL and MinIO
- `docker-compose.prod.yml`: production stack for frontend, backend, MinIO, and optional PostgreSQL

## Local Development

### 1. Start infrastructure
```bash
cd app
docker compose up -d postgres minio
```

### 2. Start the backend
```bash
cd app/backend
npm install
cp .env.example .env
npx prisma migrate dev --name init
npx prisma db seed
npm run dev
```
Backend API base: `http://127.0.0.1:7241/api/v1`

### 3. Start the frontend
```bash
cd app/frontend
npm install
npm run dev
```
Open `http://127.0.0.1:6137` or `http://localhost:6137`

## Production Docker Deployment

### 1. Prepare environment values
```bash
cd app
cp .env.production.example .env.production
```
Adjust credentials and ports in `.env.production` before startup.

### 2. Choose database mode
Default mode uses an existing PostgreSQL service reachable at `127.0.0.1:5432` from the host.

If you want Docker Compose to run PostgreSQL too, use the optional profile and point `DATABASE_URL` at `127.0.0.1:${POSTGRES_PORT:-5432}` with the bundled credentials:
```bash
cd app
docker compose --env-file .env.production --profile with-postgres -f docker-compose.prod.yml up --build -d
```

If you are using an existing host PostgreSQL instance:
```bash
cd app
docker compose --env-file .env.production -f docker-compose.prod.yml up --build -d
```

Frontend default URL: `http://localhost:8808`
Backend health URL: `http://127.0.0.1:7241/api/v1/health`
Public access requires the shared login credentials from `.env.production`

### 3. Run database migrations
After the containers are up, apply Prisma migrations explicitly:
```bash
cd app
docker compose --env-file .env.production -f docker-compose.prod.yml exec backend npx prisma migrate deploy
```
If seed data is required:
```bash
cd app
docker compose --env-file .env.production -f docker-compose.prod.yml exec backend npm run db:seed
```

### 4. Check service health
```bash
cd app
curl http://127.0.0.1:7241/api/v1/health
curl http://127.0.0.1:8808/login
curl -c /tmp/crm.cookies -X POST http://127.0.0.1:8808/login \
  -H 'Content-Type: application/x-www-form-urlencoded' \
  --data "username=$BASIC_AUTH_USER&password=$BASIC_AUTH_PASSWORD"
curl -b /tmp/crm.cookies http://127.0.0.1:8808/api/v1/health
docker compose --env-file .env.production -f docker-compose.prod.yml ps
```

### 5. Stop the stack
```bash
cd app
docker compose --env-file .env.production -f docker-compose.prod.yml down
```
Add `-v` only if you intentionally want to remove MinIO and bundled PostgreSQL volumes.

## Build Commands
```bash
cd app/frontend
npm run build

cd ../backend
npm run build
npx prisma generate
```

## Notes
- The frontend now expects same-origin `/api` and `/static` paths in non-localhost deployments.
- The public entrypoint is protected by a shared login page backed by signed cookies; set `BASIC_AUTH_USER` and a strong `BASIC_AUTH_PASSWORD` in `.env.production`.
- Backend `7241` and MinIO `9000/9001` are bound to `127.0.0.1` only and should not be opened in the cloud firewall.
- Uploaded product images are stored under `data/uploads/products/`; keep `data/` mounted in production.
- `docker-compose.yml` is for development infrastructure, not the full production app stack.
- The production app images are built from local runtime files under `docker/runtime-rootfs/`, which avoids external base-image pulls in constrained environments. This directory is local-only and is not committed to Git because it contains large binary runtime files.
