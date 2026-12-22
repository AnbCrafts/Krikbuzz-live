import { z } from 'zod';

export const simulateBallSchema = z
  .object({
    count: z.coerce.number().int().min(1).max(12).optional().default(1),
    runsOffBat: z.coerce.number().int().min(0).max(6).optional(),
    extraType: z.enum(['wide', 'no_ball', 'bye', 'leg_bye']).optional(),
    extras: z.coerce.number().int().min(0).max(5).optional(),
    isWicket: z.boolean().optional(),
    wicketType: z
      .enum(['bowled', 'caught', 'lbw', 'run_out', 'stumped', 'hit_wicket'])
      .optional(),
  })
  .optional()
  .default({ count: 1 });

export type SimulateBallInput = z.infer<typeof simulateBallSchema>;
