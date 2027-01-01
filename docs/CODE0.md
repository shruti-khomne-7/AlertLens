# CodeZero-assisted development record

This record summarizes five substantial activities completed with CodeZero's
coding-agent workflow. Each section pairs design decisions with evidence from
source and independently run checks. “Independent” here means the implementation
was checked by tests or manual source review rather than accepted from a
generated description alone.

## 1. Testable server foundation

**Problem.** The project needed separate server/client packages, validated
configuration, MongoDB readiness, and an Express app that could be tested
without binding a port.

**CodeZero assistance and decisions.** CodeZero inspected the repository,
created the modular server layout, and separated Express app construction in
`server/src/app.js` from connection/bootstrap/listen behavior in
`server/src/server.js`. Configuration is parsed with Zod; the health endpoint
reports Mongoose connection state rather than a process-only “alive” result.

**Independent verification.** `server/test/health.test.js` exercises 200 when
connected and 503 when disconnected. The backend suite passed in later
regressions; latest recorded run: 16 tests passed.

**Outcome.** Integration tests can import the Express app directly, while the
runtime server owns external dependencies and listener lifecycle.

## 2. Sessions, roles, and intentional provisioning

**Problem.** The internal incident console needed authentication and role
controls without a public account-creation surface.

**CodeZero assistance and decisions.** CodeZero implemented bootstrapped
administrator creation, scrypt password hashing, opaque sessions whose hashes
are stored in MongoDB, HttpOnly/SameSite cookies, and role middleware. Review
confirmed the existing admin-only `POST /api/auth/users` contract; the final
readiness work added an admin-only Team view rather than a public signup flow.
Responders and viewers cannot create users.

**Independent verification.** Backend integration coverage verifies admin
provision success and 403 responses for responder/viewer attempts. Client
tests cover account creation, directory reload, and surfaced API failures.
Latest recorded suite results: backend 16/16, client 10/10. The owner also
reported manually verifying admin login; that is user-reported, not an
automated claim in this document.

**Outcome.** Account access is deliberate: operators bootstrap the first admin,
then admins grant least-privilege roles to team members.

## 3. Idempotent ingestion and deterministic correlation

**Problem.** Webhooks retry and race, so duplicate deliveries must not create
duplicate alerts or multiple active incidents.

**CodeZero assistance and decisions.** CodeZero added stable identity selection
and a unique `(source, idempotencyKey)` index. A firing alert groups on
normalized service, environment, and correlation key. Correlation uses a
MongoDB transaction to link the alert, update incident aggregates, append a
timeline event, and associate existing deployment context. The partial unique
index on active incidents is the final concurrency guard; duplicate-key
conflicts receive one bounded retry/read recovery.

**Independent verification.** `server/test/workflows.integration.test.js`
covers retries, concurrent duplicate deliveries, concurrent distinct alerts
with one correlation key, service separation, stale versions, and input
rejection. The latest backend run passed 16 tests.

**Outcome.** The result is explainable and repeatable for the same normalized
fields; it deliberately does not claim statistical similarity or causation.

## 4. Deployment evidence and incident response

**Problem.** Responders need deployment timing and an auditable incident
workflow, without presenting temporal proximity as proof of cause.

**CodeZero assistance and decisions.** Deployment ingestion is idempotent by
source/external ID. Matching service/environment deployments are associated
only when they precede the incident's first alert within the configured
lookback; the timeline labels them possible contributors. Status, assignment,
and note mutations require `expectedVersion` and write event history together
in a database transaction.

**Independent verification.** Backend tests exercise the lookback boundary,
timeline note, and stale-version conflict. Playwright covers deployment
evidence, notes, acknowledgement, investigation, and resolution. The latest
recorded Playwright run passed one workflow.

**Outcome.** Incident changes retain actor/time context and conflicts are
visible rather than silently overwriting another responder's update.

## 5. React console, measured demo, and submission verification

**Problem.** The application needed an operational console, an honest
end-to-end demonstration, and a submission record that separated automated
evidence from manual infrastructure checks.

**CodeZero assistance and decisions.** CodeZero built dashboard, alert,
incident, and admin Team views; improved mobile profile/sign-out access and
failed-detail states; and added a controlled local Node HTTP demo. That demo
measures actual per-run latency/status against its own local 200/503 endpoints
and labels observations as `measured_http_observation`; it is not production
monitoring. Synthetic seed records remain a separate fixture.

**Debugging challenges and resolutions.**

- Playwright's global setup could not pass its in-memory Mongo URI to the
  separately spawned server. The test-server process now creates the replica
  set before importing validated server configuration.
- Browser locators initially matched multiple “Open incidents”/“Incidents”
  elements. Exact accessible names removed ambiguity.
- Existing local processes occupied E2E ports. The preview was moved to 4174;
  later the isolated test API moved to 5001 and Vite preview proxy configuration
  was made explicit. The unrelated existing listeners were not stopped.
- Vitest initially discovered Playwright specs. Its include pattern now selects
  only client component tests.
- Admin-provisioning integration tests shared the in-memory login limiter with
  later fixtures and caused 429s. Test setup now clears that process-local
  limiter for each test.
- The new account form's helper text complicated accessible label lookup. The
  password input now has an explicit “Initial password” label and separate
  guidance.

**Independent verification.** Latest recorded automated results: backend
16/16, client 10/10, production client build passed, Playwright 1/1, four
dependency audits each found zero vulnerabilities, and seed dry-run passed.
The controlled HTTP test measured real local 200/503 responses and checked the
ingestion request contract. The owner separately reported manual verification
of live Atlas connectivity, administrator login, dashboard data retrieval, and
Docker image build. Those are explicitly user-verified facts, not agent-run
test results. The agent's Docker attempt could not connect to Docker Desktop's
Linux engine; container runtime and production deployment remain unverified.

**Outcome.** The handoff describes what was tested and what remains
environment-dependent without claiming a deployed production service.

## Verification provenance

Exact requirements and the latest verification snapshot are maintained in
[assessment-matrix.md](assessment-matrix.md). API contracts are in
[API.md](API.md); the implementation diagrams and trade-offs are in
[ARCHITECTURE.md](ARCHITECTURE.md). No credentials, real `.env` contents,
private logs, or deployment URLs are reproduced here.
