import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createControlledHttpService,
  measureHttpEndpoint,
  sendAlertObservation,
} from '../src/services/http-monitor-demo.service.js';

let server;

afterEach(async () => {
  if (server?.listening) {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
  server = null;
});

describe('controlled HTTP monitor demo', () => {
  it('measures real success and failure status and latency from its local service', async () => {
    server = createControlledHttpService();
    const address = await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', () => resolve(server.address()));
    });

    const success = await measureHttpEndpoint(`http://127.0.0.1:${address.port}/ok`, 'success');
    const failure = await measureHttpEndpoint(`http://127.0.0.1:${address.port}/failure`, 'http-failure');

    expect(success.measuredStatus).toBe(200);
    expect(success.latencyMs).toBeGreaterThan(0);
    expect(success.alert.status).toBe('resolved');
    expect(success.alert.labels.observation_kind).toBe('measured_http_observation');
    expect(failure.measuredStatus).toBe(503);
    expect(failure.latencyMs).toBeGreaterThan(0);
    expect(failure.alert.status).toBe('firing');
    expect(failure.alert.labels.http_status).toBe('503');
  });

  it('sends the measured observation through the existing authenticated alert API contract', async () => {
    const observation = {
      runId: 'run-id',
      alert: {
        source: 'alertlens-controlled-http-demo',
        labels: { probe: 'http-failure', measured_latency_ms: '42.5' },
      },
    };
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ deduplicated: false }),
    });

    await expect(sendAlertObservation(
      observation,
      'http://127.0.0.1:5000',
      'test-only-ingestion-key',
      fetchImpl,
    )).resolves.toEqual({ deduplicated: false });

    expect(fetchImpl).toHaveBeenCalledWith(
      new URL('http://127.0.0.1:5000/api/alerts'),
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          'x-alertlens-key': 'test-only-ingestion-key',
          'idempotency-key': 'run-id-http-failure',
        }),
      }),
    );
    expect(JSON.parse(fetchImpl.mock.calls[0][1].body).labels.measured_latency_ms).toBe('42.5');
  });
});
