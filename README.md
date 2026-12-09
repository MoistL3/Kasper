<div align="center">

# Kasper

**A full-stack academic workspace for university students: secure JWT/RBAC authentication, S3-backed file management, planning tools, and an AI math tutor.**

[![License: MIT](https://img.shields.io/badge/License-MIT-7c3aed?style=for-the-badge)](./LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-Express_5-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://expressjs.com/)
[![React](https://img.shields.io/badge/React-19_+_Vite-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![MongoDB](https://img.shields.io/badge/MongoDB-7-47A248?style=for-the-badge&logo=mongodb&logoColor=white)](https://www.mongodb.com/)
[![AWS](https://img.shields.io/badge/AWS-EC2_%26_S3-FF9900?style=for-the-badge&logo=amazonaws&logoColor=white)](https://aws.amazon.com/)
[![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?style=for-the-badge&logo=docker&logoColor=white)](https://docs.docker.com/compose/)
[![CI/CD](https://img.shields.io/badge/CI%2FCD-GitHub_Actions-2088FF?style=for-the-badge&logo=githubactions&logoColor=white)](./.github/workflows/ci-cd.yml)

</div>

---

## Table of Contents

- [Overview & Key Features](#overview--key-features)
- [System Architecture](#system-architecture)
- [Cloud Infrastructure & Deployment](#cloud-infrastructure--deployment)
- [CI/CD Pipeline](#cicd-pipeline)
- [Prerequisites](#prerequisites)
- [Environment Variables](#environment-variables)
- [Getting Started (Local Development)](#getting-started-local-development)
- [Testing & API Collection](#testing--api-collection)
- [Project Structure](#project-structure)
- [License](#license)

---

## Overview & Key Features

**Kasper** is a single workspace where a student keeps course material, tasks, a class schedule, GPA calculations, and an AI math assistant. It is a React single-page application backed by a layered Express 5 REST API (routes → controllers → services → Mongoose models), deployed as two Docker containers on AWS.

### Accounts & Security
- **Email-verified registration:** a 6-digit code is emailed on sign-up. Only an HMAC of `email:code` is stored; codes expire after 10 minutes, allow 5 attempts, and resends have a 60 s cooldown.
- **JWT sessions** with bcrypt (12 rounds) password hashing, plus change-password (with notification email) and password-confirmed account deletion that also removes the user's data and S3 objects.
- **Role-based access control:** `student`, `lead`, and `admin` roles through reusable `protect` / `restrictTo` / `require_admin` middleware. Admin access requires a verified email that is on the `ADMIN_EMAILS` allow-list, so registration can never self-assign a role.
- **Hardening:** `helmet` (CSP and security headers), exact-match CORS allow-list, per-IP/email and per-user in-memory rate limiting, NoSQL-injection type checks on all auth inputs, magic-byte validation for uploaded images, structured JSON request logs with `X-Request-ID`, graceful shutdown, and fail-fast production environment validation.

### Study Workspace
- **Folders & files:** Drive-style UI (context menu, "New" menu, search) for organising course material. Supports PDF, Word, PowerPoint, Excel, images, and text/Markdown files, up to 100 MB per file, with a per-user storage quota (100 MB by default), 50 folders per user, and 100 files per folder.
- **Direct-to-S3 uploads:** the browser uploads straight to S3 with a short-lived presigned `PUT`. The API never buffers study files, then confirms the object with `HeadObject` (size check) before recording it and charging quota. Unconfirmed uploads expire through a TTL-indexed `PendingFolderFile` collection.
- **Tasks:** deadlines, priorities, completion tracking, overdue highlighting.
- **Schedule:** upload a timetable image (JPEG/PNG/WebP, 5 MB) and keep free-form notes.
- **GPA calculator:** 4.0 and 5.0 grading systems, semester and cumulative GPA, configurable grade bands in `config/gpa-scales.js`.
- **Math AI assistant:** persistent conversations (English and Arabic), step-by-step solutions rendered with KaTeX, optional photo input (up to 3 images stored in S3), LaTeX document preview, and print/save-as-PDF. Works with any OpenAI-compatible provider with primary, fallback, and vision providers, and per-user minute/day limits.
- **Profile:** bio, avatar (S3), and an academic GPA summary.
- **Recently opened:** the home page lists the last 6 pages, folders, and files the user visited.
- **Review & Feedback:** star rating, category (general / bug / suggestion), and optional page reference.

### Admin Dashboard
- Platform statistics (users, verified users, 7-day activity, folders, files, tasks, reviews, stored bytes).
- Searchable, paginated user list with read-only inspection of a user's folders, files, tasks, schedule, and reviews.
- Enable or disable accounts (a disabled user is rejected on their next request).
- Audit log recording every admin read or action: who, what, and whose data.

---

## System Architecture

<div align="center">
  <img src="./architecture.png" alt="Kasper System Architecture" width="100%" />
</div>

---

## Cloud Infrastructure & Deployment

Production runs on a single **AWS EC2 (Ubuntu)** instance orchestrated by **Docker Compose** (`docker-compose.yml`):

| Service | Image | Role |
| :--- | :--- | :--- |
| `backend` | `node:22-alpine` (non-root user) | Express API on internal port `3000`, not published to the host. Docker `HEALTHCHECK` calls `/api/health`, which pings MongoDB. |
| `frontend` | multi-stage: Node build → `nginx:alpine` | Serves the Vite build with SPA fallback, proxies `/api/*` to `backend`, caches hashed assets, and publishes port `80`. It starts only after the backend reports healthy. |

Other managed pieces:

- **Database:** MongoDB 7 (MongoDB Atlas in production).
- **Configuration:** a single `.env` next to `docker-compose.yml` on the server (`env_file`), never committed or baked into images. `NODE_ENV=production` triggers startup validation and refuses placeholder secrets, a short `JWT_SECRET`, a localhost `MONGO_URI`, a custom S3 endpoint, or an empty CORS allow-list.
- **Proxy awareness:** `TRUST_PROXY_HOPS` must match the number of reverse proxies in front of the API so rate limiting sees real client IPs. The backend port must be reachable only from the proxy.
- **TLS:** not bundled in `docker-compose.yml`; terminate HTTPS in front of the stack and update `CORS_ORIGIN`, `FRONTEND_URL`, and `TRUST_PROXY_HOPS` accordingly.
- **Dynamic DNS:** the app is addressed through **DuckDNS** (`kasper-app.duckdns.org`). An `@reboot` cron job on the instance calls the DuckDNS update API so the record follows the instance's public IP, for example:
  ```cron
  @reboot curl -fsS "https://www.duckdns.org/update?domains=kasper-app&token=<DUCKDNS_TOKEN>&ip=" >/dev/null
  ```

### AWS S3 Storage Model

- The bucket is **private** (Block All Public Access). Objects are never exposed by URL.
- **Opaque keys:** study files are stored as `files/<uuid><ext>`. The key contains no user ID, folder ID, or original file name. Ownership, folder, display name, size, and content type live in MongoDB (`FolderFile`), and every query is scoped to the authenticated user.
- **Presigned URLs:** uploads use a 5-minute presigned `PUT` bound to the declared content type and length. Downloads use presigned `GET` URLs valid for up to 7 days (SigV4 maximum), generated at read time with `ResponseContentDisposition: inline; filename*=UTF-8''…` so files open in the browser or save with their real (including Arabic) names.
- **Avatars, schedule images, and math images** use typed prefixes (`avatars/`, `schedules/`, `math/`) and the same private/presigned model.
- **Credentials:** on EC2 the SDK uses the instance's **IAM role** (no access keys in `.env`). The role needs only `s3:PutObject`, `s3:GetObject`, and `s3:DeleteObject` on `arn:aws:s3:::<bucket>/*` (plus `s3:ListBucket` if you want 404 instead of 403 for missing keys). If the instance enforces IMDSv2, set the metadata hop limit to 2 so containers can reach it.
- **CORS:** because the browser uploads directly, the bucket must allow the frontend origin. Presigned URLs authorise the upload; CORS only lets the browser send it:
  ```json
  [
    {
      "AllowedOrigins": ["https://your-frontend-origin"],
      "AllowedMethods": ["PUT", "GET", "HEAD"],
      "AllowedHeaders": ["Content-Type"],
      "ExposeHeaders": ["ETag"],
      "MaxAgeSeconds": 3000
    }
  ]
  ```
- **Cleanup:** deleting a file, folder, or account removes the corresponding objects (best effort; the database is the source of truth), and failed confirmations roll back the quota and delete the orphaned object.

---

## CI/CD Pipeline

Defined in [`.github/workflows/ci-cd.yml`](./.github/workflows/ci-cd.yml) with GitHub Actions:

| Stage | Trigger | What it does |
| :--- | :--- | :--- |
| **Backend** | pull requests and pushes to `main` | Node 22, `npm ci`, Jest + Supertest suite against an in-memory MongoDB (`npm run test:ci`). |
| **Frontend** | pull requests and pushes to `main` | Node 22, `npm ci`, ESLint, and a production Vite build. |
| **Deploy** | push to `main`, only after both jobs pass | Opens an SSH session to the EC2 instance, syncs the checkout to `origin/main`, rebuilds and restarts the containers (`docker compose up -d --build`), and prunes dangling images. Runs in the `production` environment with a concurrency lock so deploys never overlap. |
| **Smoke test** | after deploy | Polls `/api/health` with retries; the run fails if the API or its database connection is not healthy. |

SSH credentials are stored as GitHub Actions repository secrets. Server-side `.env` files are never touched by the pipeline.

---

## Prerequisites

| Tool | Version | Notes |
| :--- | :--- | :--- |
| Node.js | 22 LTS (≥ 20.19 works) | Matches the Docker images and CI. Required by Vite 8 and Express 5. |
| npm | bundled with Node | Lockfiles are committed; use `npm ci` in CI/Docker. |
| Docker + Docker Compose v2 | recent | Production-style run and local infrastructure. |
| MongoDB | 7 | Atlas, or a local container. |
| S3 bucket | n/a | A real AWS bucket for production-style runs, or **LocalStack** for local development. |
| SMTP server | n/a | Required for the verification email. **Mailpit** works locally. |
| LLM API key | optional | Only needed for the Math AI assistant. |

---

## Environment Variables

### Backend (`kasper-backend/.env`)

Templates: `.env.example` (development) and `.env.production.example` (production). In Docker Compose the same variables go in a root-level `.env`.

| Variable | Example | Description |
| :--- | :--- | :--- |
| `NODE_ENV` | `production` | `production` enables strict startup validation. |
| `PORT` | `3000` | API port. |
| `MONGO_URI` | `mongodb+srv://<user>:<pass>@<cluster>/kasper` | MongoDB connection string. URL-encode special characters in the password. Must not be localhost in production. |
| `JWT_SECRET` | `<output of openssl rand -hex 48>` | JWT signing and verification-code HMAC key. Min. 32 characters in production. |
| `JWT_EXPIRES_IN` | `1d` | Token lifetime. |
| `ADMIN_EMAILS` | `you@example.com` | Comma-separated allow-list of admin emails (must also be verified). |
| `CORS_ORIGIN` / `FRONTEND_URL` | `https://app.example.com` | Allowed browser origin(s), comma-separated, with no trailing slash. At least one is required in production. |
| `TRUST_PROXY_HOPS` | `1` | Number of reverse proxies in front of the API. |
| `SHUTDOWN_TIMEOUT_MS` | `8000` | Graceful shutdown limit (1000–60000), kept below the container stop grace period. |
| `MONGOOSE_DEBUG` | `false` | Logs every query. Keep `false` in production. |
| `AWS_REGION` | `us-east-1` | S3 region. |
| `AWS_S3_BUCKET` | `my-kasper-bucket` | Bucket name. |
| `AWS_S3_ENDPOINT` | `http://localhost:4567` | **Development only** (LocalStack). Must be unset in production. |
| `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` | `test` / `test` | LocalStack values for development. In production use an IAM role and leave both unset. |
| `SMTP_HOST` / `SMTP_PORT` | `smtp.gmail.com` / `587` | SMTP server. Mailpit locally: `127.0.0.1` / `1025`. |
| `SMTP_SECURE` | `false` | `true` only for port 465. STARTTLS is enforced when credentials are set. |
| `SMTP_USER` / `SMTP_PASS` | `<user>` / `<app password>` | SMTP credentials (empty for Mailpit). |
| `MAIL_FROM` | `"Kasper <no-reply@example.com>"` | Sender. Quote the value because it contains spaces and `<>`. |
| `LLM_BASE_URL` / `LLM_API_KEY` / `LLM_MODEL` | `https://api.groq.com/openai/v1` / `<key>` / `openai/gpt-oss-120b` | Primary OpenAI-compatible provider for the Math AI. |
| `LLM_REASONING_EFFORT`, `LLM_MAX_TOKENS` | `medium`, `3000` | Optional tuning for the primary provider. |
| `LLM_FALLBACK_*` | n/a | Optional fallback provider (`BASE_URL`, `API_KEY`, `MODEL`, `MAX_TOKENS`) tried when the primary fails or is rate-limited. |
| `LLM_VISION_*` | n/a | Vision-capable provider (`BASE_URL`, `API_KEY`, `MODEL`, `MAX_TOKENS`) used only when a question includes images. Without it, image questions return `503`. |
| `MATH_RATE_LIMIT_PER_MIN`, `MATH_DAILY_LIMIT` | `8`, `60` | Per-user Math AI limits. |
| `AUTH_REGISTER_LIMIT`, `AUTH_LOGIN_LIMIT`, `AUTH_VERIFY_LIMIT`, `AUTH_RESEND_LIMIT`, `AUTH_ME_LIMIT`, `AUTH_PASSWORD_LIMIT`, `AUTH_DELETE_LIMIT` | `5`, `10`, `20`, `3`, `60`, `5`, `3` | Auth rate-limit budgets (per IP + email, or per signed-in user). |

### Frontend (`kasper-frontend/.env`)

| Variable | Example | Description |
| :--- | :--- | :--- |
| `VITE_API_URL` | `http://localhost:3000/api` | API base URL, **inlined at build time**. In Docker it is passed as a build arg and set to `/api` so nginx proxies to the backend. Changing it requires a rebuild. |

> Never commit `.env` files. Only the `*.example` templates belong in the repository.

---

## Getting Started (Local Development)

```bash
git clone https://github.com/MoistL3/Kasper.git
cd Kasper
```

### Option A: Docker Compose (production-like)

The root `docker-compose.yml` runs the backend and the nginx-served frontend. It expects an external MongoDB and a real S3 bucket.

```bash
cp kasper-backend/.env.production.example .env
# Edit .env: JWT_SECRET, MONGO_URI, AWS_S3_BUCKET, SMTP_*, ...
# For a local run also set CORS_ORIGIN=http://localhost, FRONTEND_URL=http://localhost,
# and provide AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY (an IAM role only exists on EC2).

docker compose up -d --build
docker compose logs -f backend
```

The app is served at `http://localhost`; check `http://localhost/api/health`.

### Option B: Manual setup (hot reload)

**1. Start local infrastructure** (MongoDB, LocalStack S3 with the bucket auto-created by `localstack/init/1-create-bucket.sh`, and Mailpit for emails):

```bash
docker run -d --name kasper-mongo -p 27018:27017 \
  -e MONGO_INITDB_ROOT_USERNAME=admin -e MONGO_INITDB_ROOT_PASSWORD=kasper_dev_password mongo:7

docker run -d --name kasper-localstack -p 4567:4566 -e SERVICES=s3 \
  -v "$PWD/localstack/init:/etc/localstack/init/ready.d" localstack/localstack:4.14

docker run -d --name kasper-mailpit -p 1025:1025 -p 8025:8025 axllent/mailpit
```

Verification emails appear at `http://localhost:8025`.

**2. Backend** (`http://localhost:3000`):

```bash
cd kasper-backend
npm install
cp .env.example .env     # defaults already match the containers above
npm run dev
```

**3. Frontend** (`http://localhost:5173`), in a second terminal:

```bash
cd kasper-frontend
npm install
cp .env.example .env     # set VITE_API_URL=http://localhost:3000/api if not already set
npm run dev
```

To try the admin dashboard, put your email in `ADMIN_EMAILS`, register it through the **Admin** toggle on the sign-up page, verify the emailed code, and restart the backend.

---

## Testing & API Collection

```bash
# Backend: Jest + Supertest + mongodb-memory-server (no external services needed)
cd kasper-backend && npm test

# Frontend: lint and production build
cd kasper-frontend && npm run lint && npm run build
```

The backend suite covers authentication and email verification, RBAC and the admin API, folders and presigned uploads, tasks, schedule, profile, reviews, the math assistant (including provider fallback and idempotent retries), rate limiting, CORS/trust-proxy behaviour, Helmet headers, request logging, and production environment validation.

A **[Bruno](https://www.usebruno.com/)** collection lives in `kasper-api-collection/`. Open it, select the `local` environment (`baseUrl: http://localhost:3000`), and run the folders in order. The verify-email request needs the 6-digit code from Mailpit.

---

## Project Structure

```text
Kasper/
├── .github/
│   └── workflows/
│       └── ci-cd.yml            # Test, build, deploy, smoke test
├── docker-compose.yml           # backend + frontend (nginx)
├── localstack/
│   └── init/
│       └── 1-create-bucket.sh   # Creates the S3 bucket in LocalStack
├── kasper-backend/              # Express 5 REST API
│   ├── Dockerfile
│   ├── .env.example
│   ├── .env.production.example
│   ├── src/
│   │   ├── app.js               # Middleware stack, routes, health check
│   │   ├── server.js            # Bootstrap, graceful shutdown
│   │   ├── config/              # env validation, db, s3, mail, llm, admin allow-list
│   │   ├── routes/              # Route definitions and rate limits
│   │   ├── controllers/         # HTTP handlers
│   │   ├── services/            # Business logic (auth, folders, storage, math, admin, ...)
│   │   ├── models/              # Mongoose schemas
│   │   ├── middlewares/         # auth/RBAC, rate limit, logger, errors, audit, uploads
│   │   └── utils/               # Errors, file-type and image magic-byte detection
│   └── tests/                   # Jest + Supertest suites
├── kasper-frontend/             # React 19 + Vite + Tailwind v4 SPA
│   ├── Dockerfile               # Build stage → nginx
│   ├── nginx.conf               # SPA fallback + /api proxy
│   └── src/
│       ├── api/                 # Axios client and API modules
│       ├── components/          # Layout, route guards, math/LaTeX rendering, UI primitives
│       ├── context/             # Auth and profile state
│       ├── pages/               # Home, Folders, Tasks, Schedule, GPA, Math AI, Profile, Review, Admin, auth pages
│       ├── config/              # GPA grade scales
│       └── utils/               # GPA, search, image, LaTeX helpers
└── kasper-api-collection/       # Bruno API collection and local environment
```

---

## License

Released under the **MIT License**. See [LICENSE](./LICENSE).
