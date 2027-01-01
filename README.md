# AlertLens

**From alert noise to an actionable incident.**

AlertLens is an internal incident-response console that ingests and deduplicates
alerts, deterministically groups related events, and adds recent deployment
context for responders. The React console supports incident review, assignment,
notes, and status changes.

> Assessment project for the Frigga Cloud Software Developer Intern role.

## Live demo

Open the [live AlertLens website](https://alertlens-yp14.onrender.com). When the dedicated assessment demo is enabled and its isolated database is connected, the sign-in page displays the public viewer credentials with copy buttons. If demo access is not configured, the page explains that provisioning is pending; no administrator credentials are published here.

Sign in, then choose **Generate demo incident** on the Overview. Inspect the related alerts, the repeated delivery count, and the recent deployment in the incident timeline. The scenario contains synthetic data and is shared across judge sessions. See the [Render guide](docs/RENDER.md) for setup.

## What it does

- Accepts validated provider-neutral alert and deployment events.
- Deduplicates alert deliveries and correlates firing alerts into incidents.
- Adds matching deployments as **possible contributors**, never proven causes.
- Supports searchable alert/incident views, timeline notes, assignment, and
  optimistic-concurrency status transitions.
- Provides session-based roles and an administrator-only team account screen.
- Includes synthetic demo fixtures and a controlled HTTP demo with genuinely
  measured local request latency and HTTP outcomes.

## Architecture

The application is a modular monolith with separate Vite client and Express
server packages. Express app construction is separate from the listener, so
the API can be integration-tested without opening a network port. MongoDB
transactions make incident correlation and incident timeline mutations
atomic; use a replica-set-enabled MongoDB deployment.

```mermaid
flowchart LR
  Browser["React console<br/>Vite client"] -->|same-origin /api; dev proxy| Express["Express app<br/>routes and middleware"]
  Monitor["Controlled HTTP demo"] -->|measured observations| Express
  Providers["Alert/deployment sources"] -->|authenticated ingestion| Express
  Express --> Controllers["Controllers"]
  Controllers --> Services["Application services"]
  Services --> Models["Mongoose models"]
  Models --> Mongo[("MongoDB")]
  Express -->|static client build when present| Browser
```

See [Architecture](docs/ARCHITECTURE.md) for request flows and data
relationships, [API reference](docs/API.md) for contracts, and the
[assessment matrix](docs/assessment-matrix.md) for requirement traceability.

## Stack

| Layer | Technologies |
|---|---|
| Client | React 18, Vite, JavaScript ES modules |
| API | Node.js 22, Express 5, Zod |
| Persistence | MongoDB, Mongoose |
| Verification | Vitest, Supertest, Playwright, mongodb-memory-server |
| Packaging | Separate npm packages (`server/`, `client/`), Dockerfile |

## Run locally

Requirements: Node.js 22.x and a replica-set-enabled MongoDB URI for a live
database run. Copy `.env.example` to `.env` in the repository root and fill in
local values. Keep `.env` private.

| Variable | Required | Default / constraint |
|---|---|---|
| `MONGODB_URI` | Yes | MongoDB connection URI |
| `BOOTSTRAP_ADMIN_EMAIL` | No | Set together with the password; only seeds the first admin |
| `BOOTSTRAP_ADMIN_PASSWORD` | No | At least 12 characters when set |
| `INGESTION_API_KEY` | For ingestion | At least 32 characters |
| `PORT` | No | `5000` |
| `NODE_ENV` | No | `development`; allowed values are development, test, production |
| `DEPLOYMENT_LOOKBACK_MINUTES` | No | `60`; valid range 1–1440 |

Set the bootstrap admin email and password together. The server validates
configuration with Zod at startup.

```sh
npm --prefix server install
npm --prefix client install
npm --prefix server run dev
npm --prefix client run dev
```

Open the Vite URL printed by the client. Its `/api` proxy targets the server on
port 5000. `GET /api/health` reports MongoDB connectivity; it is not a general
production monitoring service.

### Why no public registration?

AlertLens is an internal operations tool. Administrator-controlled onboarding
prevents anonymous account creation and self-assignment of responder or admin
privileges. The first admin is explicitly bootstrapped by the operator;
subsequent users are provisioned by an authenticated admin and receive one of
the defined roles. There is no public signup route.

## Demonstrations

Preview deterministic, synthetic seed data without connecting to a database:

```sh
node server/scripts/seed-demo.js --dry-run
```

To insert the fixture into an isolated, non-production database:

```sh
node server/scripts/seed-demo.js --apply-demo-data
```

The seed inserts two synthetic alerts, one incident, one deployment, and
timeline context. The script refuses to apply the seed when `NODE_ENV` is
`production`.

For a separate **measured local HTTP demonstration**, start AlertLens, configure
`INGESTION_API_KEY`, then run:

```sh
node server/scripts/http-monitor-demo.js
```

It starts a controlled loopback HTTP service, measures an intentionally delayed
200 response and a controlled 503 response, and submits each observation
through `/api/alerts`. Labels and descriptions mark these as measured
observations from a demo service—not production telemetry. The seed fixture
and measured HTTP demo are distinct.

## Verification

Latest recorded automated results in this checkout:

- Backend: **16 tests passed**.
- Client: **10 tests passed**.
- Vite production build: passed.
- Playwright incident workflow: **1 test passed**.
- Server and client full and production-only dependency audits: **0
  vulnerabilities**.
- Seed dry-run: passed without database writes.

These are local automated results. The owner separately reported manually
verifying live Atlas connectivity, admin login, dashboard retrieval, and the
Docker image build. A Docker build could not be reproduced in the agent
session because Docker Desktop's Linux engine was unavailable; container
runtime and production deployment are not claimed. Full provenance is in
[the verification matrix](docs/assessment-matrix.md).

## Five CodeZero-assisted engineering activities

1. Split server setup from startup and add validated configuration and a
   database-aware readiness endpoint.
2. Implement role-based sessions and administrator-controlled user management.
3. Implement alert idempotency and deterministic grouping with concurrent
   duplicate handling.
4. Associate deployment context and support incident status, assignment, and
   timeline actions.
5. Build and verify the React console, browser workflow, controlled HTTP demo,
   and submission documentation.

The [development record](docs/CODE0.md) covers decisions, independent checks,
and actual debugging outcomes for each activity.

## Limitations

- Provider-neutral ingestion only; no provider-specific webhook signature
  adapters.
- Correlation is deterministic key matching, not causal inference.
- Deployment timing is contextual evidence, not proof of cause.
- Single-tenant design; no external identity provider or tenant isolation.
- No production deployment or running-container result is asserted.

## Documentation

- [Architecture and data flows](docs/ARCHITECTURE.md)
- [API reference](docs/API.md)
- [CodeZero development record](docs/CODE0.md)
- [Assessment requirements and evidence](docs/assessment-matrix.md)
- [Render deployment guide](docs/RENDER.md) — deployment instructions only;
  following them does not imply a deployed service.
