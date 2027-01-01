import { MongoMemoryReplSet } from '../../server/node_modules/mongodb-memory-server/index.js';
import { createServer } from 'node:http';

const replicaSet = await MongoMemoryReplSet.create({
  binary: { version: '7.0.14' },
  replSet: { count: 1 },
});

Object.assign(process.env, {
  MONGODB_URI: replicaSet.getUri('alertlens_assessment'),
  PORT: process.env.E2E_SERVER_PORT ?? '5001',
  NODE_ENV: 'test',
  BOOTSTRAP_ADMIN_EMAIL: 'admin@example.test',
  BOOTSTRAP_ADMIN_PASSWORD: 'playwright-test-password-is-long-enough',
  INGESTION_API_KEY: 'playwright-ingestion-key-with-more-than-thirty-two-characters',
  DEPLOYMENT_LOOKBACK_MINUTES: '60',
  ASSESSMENT_DEMO: 'true',
});

const [{ default: app }, { default: env }, { default: connectToDatabase }, { bootstrapAdmin, bootstrapDemoViewer }] =
  await Promise.all([
    import('../../server/src/app.js'),
    import('../../server/src/config/env.js'),
    import('../../server/src/services/database.service.js'),
    import('../../server/src/services/auth.service.js'),
  ]);

await connectToDatabase(env.MONGODB_URI);
await bootstrapAdmin(env.BOOTSTRAP_ADMIN_EMAIL, env.BOOTSTRAP_ADMIN_PASSWORD);
await bootstrapDemoViewer();

const server = createServer(app);
await new Promise((resolve, reject) => {
  server.once('error', reject);
  server.listen(Number(env.PORT), '127.0.0.1', resolve);
});

console.info(`E2E server listening on port ${env.PORT}`);

let stopping = false;
async function stop() {
  if (stopping) return;
  stopping = true;
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
  const mongoose = await import('mongoose');
  await mongoose.default.disconnect();
  await replicaSet.stop();
}

process.once('SIGINT', () => stop().then(() => process.exit(0), (error) => {
  console.error('E2E server shutdown failed:', error);
  process.exit(1);
}));
process.once('SIGTERM', () => stop().then(() => process.exit(0), (error) => {
  console.error('E2E server shutdown failed:', error);
  process.exit(1);
}));
