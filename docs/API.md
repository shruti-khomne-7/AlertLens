# AlertLens API

All routes are same-origin under `/api`. JSON request bodies are limited to
256 KiB. Invalid request bodies and query parameters return HTTP 400; oversized
JSON bodies return HTTP 413; unexpected server errors return a generic HTTP 500
message. Ingestion endpoints require `x-alertlens-key`, configured with
`INGESTION_API_KEY`. Console endpoints require the `alertlens_session` cookie
issued by login.

## Health

### `GET /api/health`

Public readiness check. Returns `200` and `{"status":"ok","database":{"connected":true,"state":"connected"}}`
when MongoDB is connected; otherwise returns `503` and reports the current
Mongoose state (`disconnected`, `connecting`, `disconnecting`, or `unknown`).

## Authentication and users

There is deliberately no public signup endpoint. For an internal incident
management system, administrator-controlled registration prevents anonymous
account creation and self-assignment of responder/admin roles. The first
administrator is operator-bootstrapped through environment configuration; only
an authenticated administrator may provision subsequent users.

### `POST /api/auth/login`

Body: `{"email":"operator@example.test","password":"..."}`. On success returns
`200 {"user":{...}}` and sets the HttpOnly session cookie. Invalid credentials
return 401. Login attempts are rate limited in process.

### `POST /api/auth/logout`

Requires a session. Revokes the current session and clears the cookie; returns
204.

### `GET /api/auth/me`

Requires a session; returns the current public user.

### `GET /api/auth/users`

Requires admin or responder role; returns enabled public user records.

### `POST /api/auth/users`

Requires admin. Body:
`{"email":"...","displayName":"...","password":"at least 12 characters","role":"admin|responder|viewer"}`.
Returns 201 with the public user.

## Alerts

### `POST /api/alerts`

Requires ingestion key. Required fields: `source`, `title`, `service`,
`environment`, and `severity` (`critical`, `high`, `medium`, `low`, or `info`).
Optional fields include `externalId`, `idempotencyKey`, `fingerprint`,
`correlationKey`, `description`, `status` (`firing` or `resolved`), `labels`,
and `occurredAt`.

The request may send an `Idempotency-Key` header. The effective identity key
uses header first, then `idempotencyKey`, `externalId`, `fingerprint`, or a
stable normalized identity hash. Identity is unique per source. A new delivery
returns 201; a repeated key returns 200 with `deduplicated: true`. Response
contains the alert summary and incident ID when grouped.

The controlled HTTP monitor demo demonstrates this same API using a local
Node.js HTTP service. Its `measured_http_observation` labels distinguish actual
per-run status/latency measurements against that controlled service from the
separate deterministic synthetic seed fixtures; neither should be mistaken for
production monitoring data.

Run the demo directly from the repository root with
`node server/scripts/http-monitor-demo.js` after starting the API and
configuring `INGESTION_API_KEY`. Run the seed preview with
`node server/scripts/seed-demo.js --dry-run`; apply synthetic records to a
non-production database only with `node server/scripts/seed-demo.js --apply-demo-data`.

Example:

```json
{
  "source": "prometheus",
  "externalId": "evt-123",
  "title": "Checkout latency elevated",
  "description": "p95 exceeded 700ms",
  "service": "checkout",
  "environment": "production",
  "severity": "high",
  "status": "firing",
  "correlationKey": "checkout-latency",
  "labels": {"team": "payments"},
  "occurredAt": "2026-01-15T10:12:00.000Z"
}
```

### `GET /api/alerts`

Requires a session. Optional query parameters: `status`, `severity`, `service`,
`environment`, `search`, `limit` (1-100, default 25), and `cursor`. Returns
`items` and `nextCursor` for keyset pagination.

### `GET /api/alerts/:id`

Requires a session. Returns alert detail or 404.

## Deployments

### `POST /api/deployments`

Requires ingestion key. Required fields: `source`, `externalId`, `service`,
`environment`, `version`, and ISO-compatible `deployedAt`. Optional fields:
`actor`, URL, and metadata. Identity is unique per source and external ID.
Returns 201 for a new deployment or 200 for a duplicate. Eligible deployments
are associated to matching incidents as possible contributors according to the
lookback window.

## Incidents

### `GET /api/incidents`

Requires a session. Optional filters: `status`, `severity`, `service`,
`environment`, `search`, `limit` (1-100, default 25), and `cursor`. Returns
`items` and `nextCursor`.

### `GET /api/incidents/:id`

Requires a session. Returns incident details, up to 100 related alerts, and
timeline events, or 404.

### `PATCH /api/incidents/:id/status`

Requires admin or responder. Body:
`{"status":"open|acknowledged|investigating|resolved","expectedVersion":0}`.
Returns the changed incident. A stale version returns 409.

### `PATCH /api/incidents/:id/assignee`

Requires admin or responder. Body: `{"userId":"24-character-id or null","expectedVersion":0}`.
Returns the changed incident; stale version returns 409.

### `POST /api/incidents/:id/notes`

Requires admin or responder. Body:
`{"note":"Investigation update","expectedVersion":0}`. Returns 201 with the
incident; stale version returns 409.

## Dashboard

### `GET /api/dashboard/summary`

Requires a session. Returns live summary counts and recent open incident
information from MongoDB.

## Error shape

Errors use `{"error":{"message":"..."}}`; request validation errors may include
`details` with field paths. Internal error messages are not returned for HTTP
500 responses.
