import { z } from 'zod';

export const PREDICTION_BUCKETS = ['0-5', '6-10', '11+'] as const;

export const predictionBucketSchema = z.enum(PREDICTION_BUCKETS);

export const createPredictionSchema = z.object({
  innings: z.coerce.number().int().min(1).max(2),
  over: z.coerce.number().int().min(1).max(50),
  bucket: predictionBucketSchema,
});

export type PredictionBucketLabel = z.infer<typeof predictionBucketSchema>;
export type CreatePredictionInput = z.infer<typeof createPredictionSchema>;
