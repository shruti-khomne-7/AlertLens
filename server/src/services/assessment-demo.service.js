import mongoose from 'mongoose';
import Alert from '../models/alert.model.js';
import { alertIngestionSchema } from '../validators/alert.validator.js';
import { deploymentIngestionSchema } from '../validators/deployment.validator.js';
import { ingestAlert } from './alert-ingestion.service.js';
import { ingestDeployment } from './deployment.service.js';
import { correlateAlert } from './incident-correlation.service.js';

const source = 'assessment-synthetic';
const primaryAlert = 'checkout-pool-timeouts-v1';

// One shared scenario per assessment database. Its deployment is the transaction's
// unique record, so simultaneous clicks and retries cannot grow the dataset.
export async function generateDemoIncident() {
  const startedAt = Date.now();
  const context = { source, service: 'synthetic-checkout-api', environment: 'assessment-demo' };
  const deployment = deploymentIngestionSchema.parse({
    ...context,
    externalId: 'checkout-release-v1',
    version: 'v2.18.4-demo',
    deployedAt: new Date(startedAt - 100_000),
    actor: 'Synthetic release pipeline',
    metadata: { synthetic: true },
  });
  const common = {
    ...context,
    correlationKey: 'checkout-database-pool-saturation-v1',
    labels: { synthetic: 'true', team: 'checkout' },
  };
  const poolTimeouts = {
    ...common,
    externalId: primaryAlert,
    title: '[Synthetic] Checkout database connection timeouts',
    description: 'Checkout requests are waiting for database connections after a change to the connection pool.',
    severity: 'high',
    occurredAt: new Date(startedAt - 55_000),
  };
  const signals = [
    poolTimeouts,
    { ...poolTimeouts, occurredAt: new Date(startedAt - 40_000) },
    {
      ...common,
      externalId: 'checkout-gateway-errors-v1',
      title: '[Synthetic] Checkout gateway errors exceed 12%',
      description: 'HTTP 503 responses rose as requests timed out waiting for database connections.',
      severity: 'critical',
      occurredAt: new Date(startedAt - 25_000),
    },
  ];

  async function findResult(session) {
    const alert = await Alert.findOne({ source, idempotencyKey: primaryAlert })
      .session(session ?? null).select('incidentId');
    return alert?.incidentId?.toString();
  }

  try {
    return await mongoose.connection.transaction(async (session) => {
      const existingId = await findResult(session);
      if (existingId) return { incidentId: existingId, generated: false };
      await ingestDeployment(deployment, session);
      for (const signal of signals) {
        const { alert } = await ingestAlert(alertIngestionSchema.parse(signal), undefined, session);
        await correlateAlert(alert._id, session);
      }
      const incidentId = await findResult(session);
      if (!incidentId) throw new Error('Synthetic alerts did not produce an incident.');
      return { incidentId, generated: true };
    });
  } catch (error) {
    if (error.code !== 11000) throw error;
    const incidentId = await findResult();
    if (!incidentId) throw error;
    return { incidentId, generated: false };
  }
}
