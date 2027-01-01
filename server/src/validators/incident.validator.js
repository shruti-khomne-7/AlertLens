import { z } from 'zod';

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'must be a valid id');

export const incidentListSchema = z.object({
  status: z.enum(['open', 'acknowledged', 'investigating', 'resolved']).optional(),
  severity: z.enum(['critical', 'high', 'medium', 'low', 'info']).optional(),
  service: z.string().trim().max(160).optional(),
  environment: z.string().trim().max(100).optional(),
  search: z.string().trim().max(160).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().max(500).optional(),
}).strict();

export const alertListSchema = z.object({
  status: z.enum(['firing', 'resolved']).optional(),
  severity: z.enum(['critical', 'high', 'medium', 'low', 'info']).optional(),
  service: z.string().trim().max(160).optional(),
  environment: z.string().trim().max(100).optional(),
  search: z.string().trim().max(160).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().max(500).optional(),
}).strict();

export const incidentIdSchema = z.object({ id: objectId }).strict();
export const statusChangeSchema = z.object({
  status: z.enum(['open', 'acknowledged', 'investigating', 'resolved']),
  expectedVersion: z.number().int().nonnegative(),
}).strict();
export const assignmentSchema = z.object({
  userId: objectId.nullable(),
  expectedVersion: z.number().int().nonnegative(),
}).strict();
export const noteSchema = z.object({
  note: z.string().trim().min(1).max(4000),
  expectedVersion: z.number().int().nonnegative(),
}).strict();
