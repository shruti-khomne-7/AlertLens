import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';

export function createControlledHttpService() {
  return createServer((request, response) => {
    if (request.url === '/ok') {
      setTimeout(() => {
        response.writeHead(200, { 'content-type': 'application/json' });
        response.end(JSON.stringify({ result: 'ok' }));
      }, 35);
      return;
    }
    if (request.url === '/failure') {
      response.writeHead(503, { 'content-type': 'application/json' });
      response.end(JSON.stringify({ error: 'controlled demo failure' }));
      return;
    }
    response.writeHead(404);
    response.end();
  });
}

export async function measureHttpEndpoint(targetUrl, probeName, fetchImpl = fetch) {
  const startedAt = performance.now();
  let response;
  let requestError;
  try {
    response = await fetchImpl(targetUrl);
  } catch (error) {
    requestError = error;
  }
  const latencyMs = Number((performance.now() - startedAt).toFixed(2));
  const measuredStatus = response?.status ?? 0;
  const failed = !response?.ok;
  const runId = randomUUID();
  const alert = {
    source: 'alertlens-controlled-http-demo',
    externalId: `${runId}-${probeName}`,
    title: failed
      ? `HTTP ${measuredStatus || 'request failure'} from controlled demo service`
      : `HTTP ${measuredStatus} observed from controlled demo service`,
    description: [
      'Measured observation from an intentionally controlled local HTTP demo service.',
      `probe=${probeName}`,
      `status=${measuredStatus}`,
      `latency_ms=${latencyMs}`,
      requestError ? `request_error=${requestError.message}` : '',
    ].filter(Boolean).join('; '),
    service: 'controlled-http-demo',
    environment: 'local-demo',
    severity: failed ? 'high' : 'info',
    status: failed ? 'firing' : 'resolved',
    correlationKey: failed ? 'controlled-http-demo-failure' : 'controlled-http-demo-success',
    labels: {
      observation_kind: 'measured_http_observation',
      demo_service: 'controlled_local_http',
      probe: probeName,
      http_status: String(measuredStatus),
      measured_latency_ms: String(latencyMs),
    },
    occurredAt: new Date().toISOString(),
  };
  return { alert, measuredStatus, latencyMs, runId };
}

export async function sendAlertObservation(
  observation,
  apiBase,
  ingestionKey,
  fetchImpl = fetch,
) {
  const ingestUrl = new URL('/api/alerts', apiBase);
  const response = await fetchImpl(ingestUrl, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-alertlens-key': ingestionKey,
      'idempotency-key': `${observation.runId}-${observation.alert.labels.probe}`,
    },
    body: JSON.stringify(observation.alert),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(`Alert ingestion failed with HTTP ${response.status}: ${payload?.error?.message ?? 'unknown error'}`);
  }
  return payload;
}
