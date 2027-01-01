import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().email().max(254).transform((email) => email.toLowerCase()),
  password: z.string().min(1).max(200),
}).strict();

export const createUserSchema = z.object({
  email: z.string().email().max(254).transform((email) => email.toLowerCase()),
  displayName: z.string().trim().min(1).max(120),
  password: z.string().min(12).max(200),
  role: z.enum(['admin', 'responder', 'viewer']),
}).strict();
