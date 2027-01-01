import { z } from 'zod';

const labelsSchema = z.record(z.string().max(120), z.string().max(500)).default({});

export const alertIngestionSchema = z.object({
  source: z.string().trim().min(1).max(120),
  externalId: z.string().trim().min(1).max(240).optional(),
  idempotencyKey: z.string().trim().min(1).max(300).optional(),
  fingerprint: z.string().trim().min(1).max(300).optional(),
  correlationKey: z.string().trim().min(1).max(300).optional(),
  title: z.string().trim().min(1).max(500),
  description: z.string().max(10000).default(''),
  service: z.string().trim().min(1).max(160),
  environment: z.string().trim().min(1).max(100),
  severity: z.enum(['critical', 'high', 'medium', 'low', 'info']),
  status: z.enum(['firing', 'resolved']).default('firing'),
  labels: labelsSchema,
  occurredAt: z.coerce.date().optional(),
}).strict();
