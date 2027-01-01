import app from './app.js';
import env from './config/env.js';
import connectToDatabase from './services/database.service.js';
import { bootstrapAdmin } from './services/auth.service.js';

try {
  await connectToDatabase(env.MONGODB_URI);
  if (env.BOOTSTRAP_ADMIN_EMAIL && env.BOOTSTRAP_ADMIN_PASSWORD) {
    await bootstrapAdmin(env.BOOTSTRAP_ADMIN_EMAIL, env.BOOTSTRAP_ADMIN_PASSWORD);
  }
  app.listen(env.PORT, '0.0.0.0', () => {
    console.info(`AlertLens server listening on port ${env.PORT}`);
  });
} catch (error) {
  console.error('Server startup failed:', error);
  process.exitCode = 1;
}
