import { z } from 'zod';

const envSchema = z.object({
  MONGODB_URI: z.string().regex(/^mongodb(\+srv)?:\/\//, 'must be a MongoDB connection URI'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  BOOTSTRAP_ADMIN_EMAIL: z.string().email().optional(),
  BOOTSTRAP_ADMIN_PASSWORD: z.string().min(12).optional(),
  INGESTION_API_KEY: z.string().min(32).optional(),
  DEPLOYMENT_LOOKBACK_MINUTES: z.coerce.number().int().min(1).max(1440).default(60),
  ASSESSMENT_DEMO: z.enum(['true', 'false']).default('false'),
}).superRefine((env, context) => {
  if (Boolean(env.BOOTSTRAP_ADMIN_EMAIL) !== Boolean(env.BOOTSTRAP_ADMIN_PASSWORD)) {
    context.addIssue({
      code: 'custom',
      message: 'BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD must be set together',
      path: ['BOOTSTRAP_ADMIN_EMAIL'],
    });
  }
});

export default envSchema;
