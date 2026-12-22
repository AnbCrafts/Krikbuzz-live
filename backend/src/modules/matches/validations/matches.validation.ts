import { z } from 'zod';

export const matchIdParamSchema = z
  .string()
  .trim()
  .min(1, 'Match ID is required')
  .max(64)
  .regex(/^[a-zA-Z0-9_-]+$/, 'Invalid match ID format');

export const ballsQuerySchema = z.object({
  since: z.coerce.number().int().min(0).default(0),
});

export type BallsQueryInput = z.infer<typeof ballsQuerySchema>;
