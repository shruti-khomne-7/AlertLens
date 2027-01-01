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

The frontend is built into the image and served by Express. Browser API requests use relative `/api` paths on the same origin. Render provides an HTTPS service URL.

For a new database, configure the bootstrap email and password to create the first administrator. An existing administrator is retained on subsequent starts. Store secrets in Render's environment settings and restrict Atlas network access to the service's outbound addresses.

## Authentication and proxy

Production cookies use `HttpOnly`, `Secure`, `SameSite=Strict` and `Path=/`. Render sets `RENDER=true`, which enables one trusted proxy hop in Express. The application uses the nearest forwarded address for login rate limiting. Verify the observed client address and HTTPS behavior after deployment, since the forwarding chain can vary. Rate limits are held in memory per instance.

## Demonstration

Use a dedicated demonstration database and follow the **Demo data** instructions in the README to prepare synthetic fixtures. Keep that database separate from production. Once you have manually deployed the service, open its HTTPS URL and sign in with an authorized demonstration account. Show the dashboard, alerts and incident views. Visit `/api/health` to check readiness.

Render references

- [Docker deployment](https://render.com/docs/docker)
- [Web services and port binding](https://render.com/docs/web-services)
- [Health checks](https://render.com/docs/health-checks)
