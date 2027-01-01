import { z } from 'zod';

export const deploymentIngestionSchema = z.object({
  source: z.string().trim().min(1).max(120),
  externalId: z.string().trim().min(1).max(240),
  service: z.string().trim().min(1).max(160),
  environment: z.string().trim().min(1).max(100),
  version: z.string().trim().min(1).max(240),
  deployedAt: z.coerce.date(),
  actor: z.string().max(240).default(''),
  url: z.string().url().max(2000).optional().default(''),
  metadata: z.record(z.string().max(120), z.unknown()).default({}),
}).strict();
