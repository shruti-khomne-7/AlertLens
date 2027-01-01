# AlertLens architecture

## System boundaries

AlertLens is a modular monolith: the browser client and server are separately
packaged, while the API's routes, middleware, controllers, services, validators,
and Mongoose models run in one Node.js process. `server/src/app.js` constructs
the Express application without listening; `server/src/server.js` validates
configuration, connects MongoDB, optionally bootstraps the initial admin, and
starts the listener. If `client/dist` exists, Express also serves that static
build. Vite proxies `/api` during local client development.

```mermaid
flowchart TB
  subgraph Client["client/ — React and Vite"]
    Views["Login, overview, alerts, incidents, admin team"]
    Api["Fetch API wrapper<br/>session cookie included"]
    Views --> Api
  end

  subgraph Server["server/ — Node.js and Express modular monolith"]
    App["app.js<br/>JSON limit, static client, routes, errors"]
    Routes["Routes"]
    Middleware["Validation, session auth, ingestion key, role guards"]
    Controllers["Controllers"]
    Services["Auth, ingestion, correlation, deployment,<br/>query, incident workflow, dashboard"]
    Models["Mongoose models"]
    App --> Routes --> Middleware --> Controllers --> Services --> Models
  end

  Browser["Browser"] --> Views
  Api -->|/api| App
  Sources["Alert and deployment producers"] -->|x-alertlens-key| App
  Monitor["Local HTTP demo"] -->|measured observations| App
  Models --> Mongo[("MongoDB Atlas or compatible replica set")]
  App -->|serves client/dist if present| Browser
```

## Alert ingestion and correlation

Alert persistence and incident correlation are separate steps. The ingestion
service normalizes identity and performs an upsert using the unique
`(source, idempotencyKey)` index. A repeated delivery increments occurrence
metadata. For a firing alert, the controller then invokes correlation; a
MongoDB transaction creates or selects the active incident, links the alert,
updates aggregate incident fields, records the event, and adds eligible
deployment evidence.

```mermaid
sequenceDiagram
  autonumber
  actor Producer
  participant API as Express alert route
  participant Validate as Zod and ingestion-key middleware
  participant Ingest as Alert ingestion service
  participant DB as MongoDB
  participant Correlate as Correlation service
  participant Deploy as Deployment association

  Producer->>API: POST /api/alerts + x-alertlens-key
  API->>Validate: Authenticate and validate JSON
  Validate-->>API: Normalized request contract
  API->>Ingest: ingestAlert(payload, Idempotency-Key)
  Ingest->>DB: Upsert by source + idempotency key
  alt Unique-key race
    DB-->>Ingest: Duplicate-key response
    Ingest->>DB: Update existing occurrence metadata
  else New or repeated delivery
    DB-->>Ingest: Upsert result
  end
  Ingest->>DB: Read alert summary
  DB-->>Ingest: Alert
  Ingest-->>API: Alert and inserted flag
  opt Alert status is firing
    API->>Correlate: correlateAlert(alertId)
    Correlate->>DB: Start transaction; read alert and active incident
    alt No active incident
      Correlate->>DB: Create incident under unique active-group index
    else Matching active incident
      Correlate->>DB: Select active incident
    end
    Correlate->>DB: Link alert, update counts/severity/timestamps, append event
    Correlate->>Deploy: Associate matching recent deployment context
    Deploy->>DB: Read deployments and append idempotent evidence events
    Correlate->>DB: Commit transaction
  end
  API-->>Producer: 201 new or 200 duplicate, with incident ID when grouped
```

The duplicate-key path exists because independent deliveries can race on a
unique index. Correlation retries a duplicate-key conflict once and checks
whether another transaction already linked the alert. The unique partial
incident index prevents two active incidents for the same normalized
service/environment/correlation key. Transaction support requires a replica
set; MongoDB Atlas supports this configuration.

## Data relationships

References are represented by ObjectId fields and Mongoose `ref` definitions;
the diagram shows stored associations rather than implying relational
foreign-key enforcement.

```mermaid
erDiagram
  USER ||--o{ SESSION : owns
  USER o|--o{ INCIDENT : assigned_to
  USER o|--o{ INCIDENT_EVENT : performed
  INCIDENT o|--o{ ALERT : groups
  INCIDENT ||--o{ INCIDENT_EVENT : records
  ALERT o|--o{ INCIDENT_EVENT : referenced_by
  DEPLOYMENT o|--o{ INCIDENT_EVENT : contextualizes

  USER {
    ObjectId _id
    string email
    string displayName
    string role
    Date disabledAt
  }
  SESSION {
    ObjectId _id
    ObjectId userId
    string tokenHash
    Date expiresAt
  }
  ALERT {
    ObjectId _id
    string source
    string idempotencyKey
    string service
    string environment
    string correlationKey
    string status
    ObjectId incidentId
    number occurrenceCount
  }
  INCIDENT {
    ObjectId _id
    string service
    string environment
    string correlationKey
    string status
    ObjectId assigneeId
    number version
  }
  INCIDENT_EVENT {
    ObjectId _id
    ObjectId incidentId
    ObjectId actorId
    ObjectId alertId
    ObjectId deploymentId
    string type
  }
  DEPLOYMENT {
    ObjectId _id
    string source
    string externalId
    string service
    string environment
    Date deployedAt
  }
```

Alerts are unique on `(source, idempotencyKey)`. Deployments are unique on
`(source, externalId)`. Active incidents are unique on
`(service, environment, correlationKey)` for open, acknowledged, and
investigating statuses. Sessions use a TTL index on `expiresAt`; user passwords
and session tokens are not stored in plaintext.

## Authentication and authorization

The initial administrator is operator-bootstrapped if both bootstrap variables
are set and no admin exists. Login verifies a scrypt password hash, creates a
random opaque session token, stores only its SHA-256 hash, and returns it in an
HttpOnly, SameSite=Strict cookie (Secure in production). The browser sends the
cookie with same-origin API requests.

```mermaid
sequenceDiagram
  autonumber
  actor User
  participant UI as React client
  participant Auth as Express auth route
  participant Service as Auth service
  participant DB as MongoDB

  User->>UI: Submit email and password
  UI->>Auth: POST /api/auth/login
  Auth->>Service: authenticate(email, password)
  Service->>DB: Find user and selected password hash
  DB-->>Service: User record
  Service->>Service: scrypt verify; generate opaque token
  Service->>DB: Store SHA-256 token hash and expiry
  Service-->>Auth: Public user and raw token
  Auth-->>UI: Set HttpOnly session cookie; return public user
  UI->>Auth: Later request with cookie
  Auth->>Service: Find active session and enabled user
  Service->>DB: Match token hash and expiry
  DB-->>Service: Session and user
  Service-->>Auth: Public identity and role
  Auth-->>UI: Continue if route role permits
```

| Role | Read console | Incident response mutations | Create users |
|---|---:|---:|---:|
| Viewer | Yes | No | No |
| Responder | Yes | Yes | No |
| Admin | Yes | Yes | Yes |

Alert and deployment ingestion use a separate shared `x-alertlens-key`; they do
not use browser sessions. Public self-registration is intentionally absent:
administrator provisioning prevents anonymous account creation and
self-selection of operational roles. This is a single-tenant assessment app,
not a multi-tenant identity system.

## Incident lifecycle

Firing alerts group by normalized service, environment, and correlation key.
The key is supplied explicitly when available, otherwise derived from a
`correlation_key` label or normalized title. Resolved alerts are stored but
not correlated. An active incident's status transitions are:

```mermaid
stateDiagram-v2
  [*] --> Open: first firing alert
  Open --> Acknowledged
  Open --> Investigating
  Open --> Resolved
  Acknowledged --> Open
  Acknowledged --> Investigating
  Acknowledged --> Resolved
  Investigating --> Open
  Investigating --> Acknowledged
  Investigating --> Resolved
  Resolved --> [*]
```

Every status, assignment, and note mutation uses the caller's `expectedVersion`
and writes the matching timeline event in the same transaction. A stale
version returns 409. Resolved incidents cannot be reopened by a transition;
a later firing event can create a new incident under the active-only unique
index.

## Deployment context and trade-offs

A deployment is eligible when service and environment match and `deployedAt`
falls within the configured lookback immediately before the incident's first
alert. The default window is 60 minutes (configurable from 1 to 1440 minutes).
The association is an `IncidentEvent` with `possibleContributor: true` and
evidence text; it is contextual timing, not a causal conclusion.

When a deployment arrives after a matching incident already exists,
`ingestDeployment` finds eligible incidents and records associations
immediately. When an incident is first correlated, the same service checks
recently stored deployments within the correlation transaction. A unique
incident/deployment/type index prevents duplicate association events. The
standalone deployment ingestion plus association is not a multi-document
transaction; retrying the idempotent deployment request can safely discover
and complete missing context.

The design favors explainable rules and database-enforced uniqueness over
probabilistic grouping. It uses a provider-neutral event contract and a
single-process login rate limiter; provider-specific signatures and
distributed rate-limit storage are not implemented. Alert and incident detail
queries impose result limits; deployments and event history are not a full
observability pipeline. Local tests use an isolated in-memory replica set;
live Atlas, container runtime, and production deployment must be verified
separately.
