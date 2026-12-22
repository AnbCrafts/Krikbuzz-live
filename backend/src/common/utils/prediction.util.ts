import { PredictionBucket } from '../../generated/prisma/client.js';
import type { PredictionBucketLabel } from '../../modules/predictions/validations/predictions.validation.js';

const BUCKET_ORDER: readonly PredictionBucketLabel[] = ['0-5', '6-10', '11+'];

const LABEL_TO_ENUM: Record<PredictionBucketLabel, PredictionBucket> = {
  '0-5': PredictionBucket.LOW,
  '6-10': PredictionBucket.MID,
  '11+': PredictionBucket.HIGH,
};

const ENUM_TO_LABEL: Record<PredictionBucket, PredictionBucketLabel> = {
  [PredictionBucket.LOW]: '0-5',
  [PredictionBucket.MID]: '6-10',
  [PredictionBucket.HIGH]: '11+',
};

export function toPrismaBucket(label: PredictionBucketLabel): PredictionBucket {
  return LABEL_TO_ENUM[label];
}

export function fromPrismaBucket(
  bucket: PredictionBucket,
): PredictionBucketLabel {
  return ENUM_TO_LABEL[bucket];
}

export function getBucketForRuns(runs: number): PredictionBucketLabel {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

export function scorePrediction(
  predicted: PredictionBucketLabel,
  actualRuns: number,
): number {
  const actualBucket = getBucketForRuns(actualRuns);
  const distance = Math.abs(
    BUCKET_ORDER.indexOf(predicted) - BUCKET_ORDER.indexOf(actualBucket),
  );

  if (distance === 0) return 10;
  if (distance === 1) return 3;
  return 0;
}
