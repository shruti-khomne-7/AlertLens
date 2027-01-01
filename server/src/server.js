import mongoose from 'mongoose';
import app from './app.js';
import env from './config/env.js';
import connectToDatabase from './services/database.service.js';
import { bootstrapAdmin, bootstrapDemoViewer } from './services/auth.service.js';
import { demoCredentials, demoDatabase } from './config/assessment-demo.js';

try {
  const demoEnabled = env.ASSESSMENT_DEMO === 'true';
  if (demoEnabled && env.BOOTSTRAP_ADMIN_EMAIL?.toLowerCase() === demoCredentials.email) {
    throw new Error('The assessment judge email is reserved for the demo viewer.');
  }
  await connectToDatabase(env.MONGODB_URI, { requiredDatabase: demoEnabled ? demoDatabase : undefined });
  if (demoEnabled) await bootstrapDemoViewer();
  if (env.BOOTSTRAP_ADMIN_EMAIL && env.BOOTSTRAP_ADMIN_PASSWORD) {
    await bootstrapAdmin(env.BOOTSTRAP_ADMIN_EMAIL, env.BOOTSTRAP_ADMIN_PASSWORD);
  }
  app.listen(env.PORT, '0.0.0.0', () => {
    console.info(`AlertLens server listening on port ${env.PORT}`);
  });
} catch (error) {
  console.error('Server startup failed:', error);
  process.exitCode = 1;
  await mongoose.disconnect();
}
