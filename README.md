# MeterGate Rate Limiter

Spring Boot microservices-based API metering, token-bucket rate limiting, and usage-based billing platform with a React + Vite + TypeScript admin dashboard.

## Project Structure

```text
MeterGate-RateLimiter/
├── backend/                     # Spring Boot 3.3.4 / Spring Cloud 2023.0.3 (Java 21)
│   ├── pom.xml                  # Maven parent aggregator
│   ├── Dockerfile               # Shared multi-stage image builder (ARG SERVICE_NAME)
│   ├── docker/init-db.sql       # Creates metergate_customer & metergate_limiter schemas
│   ├── .env.example
│   ├── discovery-service/       # Eureka registry (:8761)
│   ├── api-gateway/             # Reactive Gateway + X-API-KEY filter (:8080)
│   ├── customer-plan-service/   # Tenants, plans, SHA-256 API keys (:8081)
│   ├── rate-limiter-service/    # Bucket4j + PostgreSQL usage counters + Micrometer (:8082)
│   ├── billing-service/         # OpenFeign invoice generator & overage billing (:8083)
│   └── mock-target-service/     # Protected sample API (/api/v1/weather) (:8084)
├── frontend/                    # React + Vite + TS + Tailwind + shadcn/ui + Recharts
│   ├── Dockerfile               # Multi-stage Vite build → Nginx Alpine
│   ├── nginx.conf               # Reverse proxy + SPA fallback
│   ├── .env.example
│   └── src/
├── docker-compose.yml           # Full-stack deployment (PostgreSQL + 6 services + frontend)
├── .env.example
└── README.md
```

## Features

- **Overview Dashboard**: Live request counters, allowed vs 429/403 rejections, quota consumption, revenue trend, plan distribution, recent invoices.
- **Tenants**: Full CRUD, search, plan filtering, automatic token-bucket eviction on plan change.
- **API Keys**: Generate `sk_live_` keys (raw key shown once), masked prefix list (never exposes `keyHash`), copy prefix, revoke, manual bucket reset.
- **Plans & Rate Limits**: Configure `rateLimitPerMinute`, `monthlyQuota`, `HARD_CAP` vs `SOFT_CAP`, base and overage pricing.
- **Usage Analytics**: Billing-period filtering, included vs overage chart, live Micrometer enforcement decisions, quota table.
- **Billing & Invoices**: Idempotent invoice generation, itemized line items (base fee + overage), mark `GENERATED` ↔ `PAID`, revenue KPIs.
- **Service Health**: Live Actuator probes across all 6 services, latency, Eureka instances, Gateway routes.
- **API Playground**: Send single or burst requests through `api-gateway` (`GET /api/v1/weather?city=...`) to trigger real HTTP 429 responses and inspect `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `Retry-After`, and latency.

## Local Development

### 1. Database
Ensure PostgreSQL 16 is running with databases `metergate_customer` and `metergate_limiter` accessible to `metergate_user` / `metergate123` (or override via `backend/.env.example` variables).

### 2. Backend (Java 21 + Maven)
```bash
cd backend
mvn clean package -DskipTests
```
Start in order:
1. `discovery-service` (`:8761`)
2. `customer-plan-service` (`:8081`), `rate-limiter-service` (`:8082`), `mock-target-service` (`:8084`)
3. `billing-service` (`:8083`)
4. `api-gateway` (`:8080`)

Example:
```bash
java -jar backend/discovery-service/target/discovery-service-1.0.0-SNAPSHOT.jar
```

### 3. Frontend (Node 22+)
```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```
Open `http://localhost:5173`. Vite proxies all API and Actuator calls to the local microservices automatically.

## Docker Compose Deployment

```bash
cp .env.example .env
docker compose up --build -d
```
- Frontend Dashboard (Nginx): `http://localhost:3000`
- API Gateway: `http://localhost:8080`
- Eureka Dashboard: `http://localhost:8761`

PostgreSQL initializes both databases on the first startup and stores data in the `postgres_data` volume. The initialization script only runs when that volume is empty. Existing MySQL data is not migrated automatically; back it up and migrate it separately before switching if you need to preserve it.

## Independent Deployment

- **Frontend** (e.g., Vercel / Netlify / static CDN): Deploy `frontend/` (`npm run build`, output `dist/`). Set `VITE_GATEWAY_URL`, `VITE_CUSTOMER_SERVICE_URL`, `VITE_LIMITER_SERVICE_URL`, `VITE_BILLING_SERVICE_URL`, `VITE_DISCOVERY_SERVICE_URL`, `VITE_MOCK_SERVICE_URL`, and `VITE_HEALTH_*_URL` to your deployed backend URLs.
- **Backend**: Build any service using `backend/Dockerfile` with `--build-arg SERVICE_NAME=<module>`. Configure `DB_URL` with a PostgreSQL JDBC URL, plus `DB_USERNAME`, `DB_PASSWORD`, `EUREKA_URI`, and `CORS_ALLOWED_ORIGINS`.

## Known Backend Gaps (Not Faked in UI)

- **Admin authentication & RBAC**: No JWT / Spring Security login exists in the backend yet; only `X-API-KEY` enforcement on `api-gateway` is active.
- **Time-series traffic history**: Rate-limiter Micrometer counters are in-memory and reset on restart; historical per-minute/per-day request logs are not persisted in DB.
- **Unit/integration tests**: No test sources currently exist in any backend module.
