# Insurance Management System API

NestJS-based API for managing customers and insurance policies, secured with JWT authentication and documented via Swagger.

## Setup

### Prerequisites
- Node.js 20+
- npm 10+
- Docker Desktop (for SQL Server)

### 1) Start database
```bash
docker compose up -d
```

This starts SQL Server on `localhost:11433`.

### 2) Configure environment
Use `.env` (already present in this project) or copy from `.env.example` and adjust values as needed.

Key variables:
- `PORT` (API port, currently `3025` in `.env`)
- `DB_HOST`, `DB_PORT`, `DB_USERNAME`, `DB_PASSWORD`, `DB_NAME`
- `JWT_SECRET`, `JWT_EXPIRES_IN`
- `AUTH_ADMIN_EMAIL`, `AUTH_ADMIN_PASSWORD` (legacy fallback login)

### 3) Install dependencies
```bash
npm install
```

### 4) Run the API
```bash
npm run start:dev
```

### 5) Access API docs
- Swagger UI: `http://localhost:3025/api/docs`

### 6) Login
Use `POST /auth/login` with either:
- Legacy env admin fallback (`AUTH_ADMIN_EMAIL` / `AUTH_ADMIN_PASSWORD`)
- A user previously created via `/auth/signup`

Example:
```bash
curl -X POST http://localhost:3025/auth/login \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"admin@example.com\",\"password\":\"ChangeMe123!\"}"
```

### 7) Create users (signup, requires JWT)
Use `POST /auth/signup` to create persistent auth users.
This endpoint is protected and requires a bearer token from `/auth/login`.

```bash
curl -X POST http://localhost:3025/auth/signup \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -d "{\"email\":\"agent@example.com\",\"password\":\"StrongPass123!\"}"
```

### 8) Run tests
```bash
npm run test
npm run test:e2e
npm run test:cov
```

---

## Architecture

### High-level design
The system is organized by NestJS modules:
- `AuthModule`: JWT login and token validation (`passport-jwt`)
- `CustomersModule`: customer CRUD/business logic
- `PoliciesModule`: policy CRUD/filter/cancel logic
- `DatabaseModule`: TypeORM + SQL Server integration

`AppModule` registers a global `JwtAuthGuard`, so endpoints are protected by default unless explicitly marked public.

### Data modeling
Primary entities:

1. **Customer** (`customers` table)
   - `id` (UUID PK)
   - `firstName`, `lastName`
   - `email` (**unique**)
   - `nationalId` (**unique**)
   - optional profile fields (`phone`, `address`)
   - `status` enum (`ACTIVE`, `INACTIVE`)
   - timestamps (`createdAt`, `updatedAt`)

2. **Policy** (`policies` table)
   - `id` (UUID PK)
   - `policyNumber` (**unique**)
   - `type` enum (`CAR`, `HEALTH`, `LIFE`, `HOME`, `TRAVEL`)
   - `status` enum (`ACTIVE`, `CANCELLED`, `EXPIRED`)
   - `startDate`, `endDate`
   - financial fields (`premiumAmount`, `coverageAmount`)
   - `customerId` FK to `Customer`
   - cancellation fields (`cancelledAt`, `cancellationReason`)
   - timestamps (`createdAt`, `updatedAt`)

Relationship:
- One `Customer` → many `Policy` records (`OneToMany` / `ManyToOne`).

---

## Assumptions

- Authentication is admin-based for this stage (single configured admin user in env vars).
- All protected operations require a valid JWT bearer token.
- `policyNumber`, `email`, and `nationalId` must remain unique.
- Policy cancellation is tracked as status transition plus metadata, not hard deletion.
- Dates are stored as date/datetime values and treated as server-side authoritative values.
- `.env` values shown are for local development only and must be replaced in non-local environments.

---

## Future Proofing (Scaling to 1M+ policies)

- **Database indexing and query tuning**
  - Add/verify indexes on `policyNumber`, `customerId`, `status`, `type`, `startDate`, `endDate`.
  - Add composite indexes based on real filter/sort patterns.

- **Data partitioning**
  - Partition policy data by time window (for example by policy year) or status to reduce scan cost.
  - Archive historical policies into colder storage/tables while preserving retrieval paths.

- **Read/write scaling**
  - Introduce read replicas for heavy reporting/read traffic.
  - Keep writes on primary with transaction boundaries for consistency.

- **Caching**
  - Use Redis for hot reads (customer summary, policy lookup by number, auth/session metadata as needed).
  - Apply short TTL cache for high-frequency list endpoints.

- **Async processing**
  - Move non-blocking workloads (notifications, audits, integrations, analytics) to queues/workers.

- **API and service scalability**
  - Run stateless API instances behind a load balancer.
  - Add rate limiting and backpressure controls.

- **Observability and operations**
  - Centralized structured logs, metrics, and tracing.
  - SLO-driven alerts on latency/error rate/database saturation.
  - Capacity and load testing in CI/CD before major releases.

- **Data lifecycle and governance**
  - Define retention and archival policies.
  - Add migration/versioning strategy for schema evolution at scale.