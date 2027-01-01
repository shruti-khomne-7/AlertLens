import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import { createControlledHttpService, measureHttpEndpoint, sendAlertObservation } from '../src/services/http-monitor-demo.service.js';

dotenv.config({ path: fileURLToPath(new URL('../../.env', import.meta.url)) });

const apiBase = new URL(process.env.ALERTLENS_API_URL ?? 'http://127.0.0.1:5000');
const loopbackHosts = new Set(['127.0.0.1', 'localhost', '[::1]']);
const ingestionKey = process.env.INGESTION_API_KEY;

if (!loopbackHosts.has(apiBase.hostname)) {
  throw new Error('The HTTP monitor demo only sends observations to a local AlertLens API.');
}
if (!ingestionKey) {
  throw new Error('Set INGESTION_API_KEY in the root .env before running the HTTP monitor demo.');
}

function listen(server) {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve(server.address()));
  });
}

function close(server) {
  return new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
}

const service = createControlledHttpService();
const address = await listen(service);
try {
  for (const [path, probe] of [['/ok', 'success'], ['/failure', 'http-failure']]) {
    const observation = await measureHttpEndpoint(`http://127.0.0.1:${address.port}${path}`, probe);
    const payload = await sendAlertObservation(observation, apiBase, ingestionKey);
    console.info(JSON.stringify({
      observation: 'measured_http',
      probe,
      measuredStatus: observation.measuredStatus,
      measuredLatencyMs: observation.latencyMs,
      alertDeduplicated: payload?.deduplicated ?? false,
      incidentId: payload?.alert?.incidentId ?? null,
    }));
  }
} finally {
  await close(service);
}
