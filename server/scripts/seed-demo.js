import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { fileURLToPath } from 'node:url';

dotenv.config({ path: fileURLToPath(new URL('../../.env', import.meta.url)) });

const fixtures = {
  deployment: {
    source: 'alertlens-demo',
    externalId: 'checkout-release-demo-1',
    service: 'checkout',
    environment: 'production',
    version: 'v2.8.0',
    deployedAt: new Date('2026-01-15T10:00:00.000Z'),
    actor: 'release-bot',
    url: '',
    metadata: { demo: true },
  },
  incident: {
    title: 'checkout: Elevated request latency',
    service: 'checkout',
    environment: 'production',
    correlationKey: 'checkout-latency-demo',
    status: 'open',
    severity: 'high',
    firstAlertAt: new Date('2026-01-15T10:12:00.000Z'),
    lastAlertAt: new Date('2026-01-15T10:14:00.000Z'),
    alertCount: 2,
    version: 1,
  },
  alerts: [
    {
      source: 'alertlens-demo',
      idempotencyKey: 'checkout-latency-demo-1',
      externalId: 'checkout-latency-demo-1',
      title: 'Elevated request latency',
      description: 'p95 response time exceeded 700ms.',
      service: 'checkout',
      environment: 'production',
      severity: 'high',
      status: 'firing',
      fingerprint: 'checkout-latency-demo',
      correlationKey: 'checkout-latency-demo',
      labels: { team: 'payments', demo: 'true' },
      firstSeenAt: new Date('2026-01-15T10:12:00.000Z'),
      lastSeenAt: new Date('2026-01-15T10:12:00.000Z'),
      occurrenceCount: 1,
    },
    {
      source: 'alertlens-demo',
      idempotencyKey: 'checkout-latency-demo-2',
      externalId: 'checkout-latency-demo-2',
      title: 'Checkout latency remains elevated',
      description: 'p95 response time remains above the 700ms threshold.',
      service: 'checkout',
      environment: 'production',
      severity: 'medium',
      status: 'firing',
      fingerprint: 'checkout-latency-demo',
      correlationKey: 'checkout-latency-demo',
      labels: { team: 'payments', demo: 'true' },
      firstSeenAt: new Date('2026-01-15T10:14:00.000Z'),
      lastSeenAt: new Date('2026-01-15T10:14:00.000Z'),
      occurrenceCount: 1,
    },
  ],
};

function printUsage() {
  console.info('Usage: npm run seed:demo -- --dry-run');
  console.info('       npm run seed:demo -- --apply-demo-data (non-production only)');
}

if (process.argv.includes('--dry-run') || process.env.npm_config_dry_run === 'true') {
  console.info(`Demo seed dry run: ${fixtures.alerts.length} alerts, 1 incident, 1 deployment; no database changes made.`);
  process.exit(0);
}

if (!process.argv.includes('--apply-demo-data')) {
  printUsage();
  process.exitCode = 2;
} else if (process.env.NODE_ENV === 'production') {
  console.error('Refusing to apply demo data when NODE_ENV=production.');
  process.exitCode = 1;
} else if (!process.env.MONGODB_URI) {
  console.error('MONGODB_URI is required to apply demo data.');
  process.exitCode = 1;
} else {
  const [{ default: Alert }, { default: Deployment }, { default: Incident }, { default: IncidentEvent }] =
    await Promise.all([
      import('../src/models/alert.model.js'),
      import('../src/models/deployment.model.js'),
      import('../src/models/incident.model.js'),
      import('../src/models/incident-event.model.js'),
    ]);

  try {
    await mongoose.connect(process.env.MONGODB_URI);
    await Promise.all([Alert.createIndexes(), Deployment.createIndexes(), Incident.createIndexes(), IncidentEvent.createIndexes()]);

    const deployment = await Deployment.findOneAndUpdate(
      { source: fixtures.deployment.source, externalId: fixtures.deployment.externalId },
      { $setOnInsert: fixtures.deployment },
      { upsert: true, new: true },
    );
    const incident = await Incident.findOneAndUpdate(
      {
        service: fixtures.incident.service,
        environment: fixtures.incident.environment,
        correlationKey: fixtures.incident.correlationKey,
        status: { $in: ['open', 'acknowledged', 'investigating'] },
      },
      { $setOnInsert: fixtures.incident },
      { upsert: true, new: true },
    );
    const alerts = [];
    for (const fixture of fixtures.alerts) {
      const alert = await Alert.findOneAndUpdate(
        { source: fixture.source, idempotencyKey: fixture.idempotencyKey },
        { $setOnInsert: { ...fixture, rawPayload: { ...fixture, demo: true }, incidentId: incident._id } },
        { upsert: true, new: true },
      );
      alerts.push(alert);
    }

    await IncidentEvent.findOneAndUpdate(
      { incidentId: incident._id, type: 'created' },
      {
        $setOnInsert: {
          incidentId: incident._id,
          type: 'created',
          occurredAt: incident.firstAlertAt,
          details: { alertTitle: fixtures.alerts[0].title, demo: true },
        },
      },
      { upsert: true },
    );
    for (const alert of alerts) {
      await IncidentEvent.findOneAndUpdate(
        { alertId: alert._id, type: 'alert_linked' },
        {
          $setOnInsert: {
            incidentId: incident._id,
            type: 'alert_linked',
            alertId: alert._id,
            occurredAt: alert.firstSeenAt,
            details: { alertTitle: alert.title, severity: alert.severity, demo: true },
          },
        },
        { upsert: true },
      );
    }
    await IncidentEvent.findOneAndUpdate(
      { incidentId: incident._id, deploymentId: deployment._id, type: 'deployment_associated' },
      {
        $setOnInsert: {
          incidentId: incident._id,
          deploymentId: deployment._id,
          type: 'deployment_associated',
          occurredAt: deployment.deployedAt,
          details: { possibleContributor: true, version: deployment.version, demo: true },
        },
      },
      { upsert: true },
    );
    console.info('Demo data applied idempotently: 2 alerts, 1 incident, 1 deployment.');
  } catch (error) {
    console.error('Demo seed failed:', error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}
