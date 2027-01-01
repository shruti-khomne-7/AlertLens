import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import envSchema from '../validators/env.validator.js';

dotenv.config({ path: fileURLToPath(new URL('../../../.env', import.meta.url)) });

const result = envSchema.safeParse(process.env);

if (!result.success) {
  throw new Error(`Invalid environment configuration: ${result.error.message}`);
}

const {
  MONGODB_URI,
  PORT,
  NODE_ENV,
  BOOTSTRAP_ADMIN_EMAIL,
  BOOTSTRAP_ADMIN_PASSWORD,
  INGESTION_API_KEY,
  DEPLOYMENT_LOOKBACK_MINUTES,
  ASSESSMENT_DEMO,
} = result.data;

export default {
  MONGODB_URI,
  PORT,
  NODE_ENV,
  BOOTSTRAP_ADMIN_EMAIL,
  BOOTSTRAP_ADMIN_PASSWORD,
  INGESTION_API_KEY,
  DEPLOYMENT_LOOKBACK_MINUTES,
  ASSESSMENT_DEMO,
};
