# Render deployment

Create one **Web Service** from the repository in Render. Select **Docker** as the runtime, leave the root directory blank, and use `./Dockerfile` as the Dockerfile path. Leave the Docker command blank to use the image's default command. Disable automatic deploys if you want to initiate each deployment manually.

Set the health check path to `/api/health`. The endpoint returns HTTP 200 when MongoDB is connected and 503 when it is disconnected. The server connects to MongoDB and initializes indexes before it begins listening.

The Docker health check uses `PORT` and defaults to 5000 when it is unset, matching the server's local default.

## Environment

Set these variables in the Render service's Environment settings.

| Variable | Value |
| --- | --- |
| `NODE_ENV` | `production` |
| `MONGODB_URI` | Your MongoDB Atlas connection URI, required |
| `PORT` | Render supplies this. The application defaults to 5000 locally. |
| `BOOTSTRAP_ADMIN_EMAIL` | Optional valid email, set together with the password |
| `BOOTSTRAP_ADMIN_PASSWORD` | Optional, at least 12 characters, set together with the email |
| `INGESTION_API_KEY` | Optional, at least 32 characters. Required to use authenticated ingestion. |
| `DEPLOYMENT_LOOKBACK_MINUTES` | Optional integer from 1 to 1440, defaults to 60 |
| `ASSESSMENT_DEMO` | Set to `true` on the assessment service. Defaults to `false`. |

The frontend is built into the image and served by Express. Browser API requests use relative `/api` paths on the same origin. Render provides an HTTPS service URL.

For a new database, configure the bootstrap email and password to create the first administrator. An existing administrator is retained on subsequent starts. Store secrets in Render's environment settings and restrict Atlas network access to the service's outbound addresses.

## Authentication and proxy

Production cookies use `HttpOnly`, `Secure`, `SameSite=Strict` and `Path=/`. Render sets `RENDER=true`, which enables one trusted proxy hop in Express. The application uses the nearest forwarded address for login rate limiting. Verify the observed client address and HTTPS behavior after deployment, since the forwarding chain can vary. Rate limits are held in memory per instance.

## Demonstration

Provision a fresh Atlas database named `alertlens_assessment` and a database user scoped to it. On the assessment service, set `MONGODB_URI` to that database explicitly in the URI path, then set `ASSESSMENT_DEMO=true`. The app refuses to start in assessment mode against a differently named database. Keep real operational data out of this database and service. Leave `INGESTION_API_KEY` unset unless you need external ingestion for a separate exercise.

When the assessment service starts against the dedicated database, it provisions a dedicated public viewer account. The sign-in page displays that account's credentials only while assessment mode is enabled and the isolated database is connected; the README intentionally does not publish credentials. The viewer can read the synthetic workspace and run one fixed scenario through the dashboard. Subsequent clicks reopen the persisted incident. The browser never receives the ingestion API key, and ordinary viewers and administrators cannot call the assessment generation endpoint. Bootstrap administrator credentials are optional and must use a separate identity.

After deploying, check `/api/health`, open the HTTPS home page, sign in with the displayed demo credentials, and generate the incident. Confirm two distinct alerts, one repeated delivery, a deployment marked as a possible contributor, and incident timeline entries. Sign out when finished.

Render references

- [Docker deployment](https://render.com/docs/docker)
- [Web services and port binding](https://render.com/docs/web-services)
- [Health checks](https://render.com/docs/health-checks)
