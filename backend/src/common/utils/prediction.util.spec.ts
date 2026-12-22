import { PredictionBucket } from '../../generated/prisma/client.js';
import {
  fromPrismaBucket,
  getBucketForRuns,
  scorePrediction,
  toPrismaBucket,
} from './prediction.util.js';

describe('prediction.util', () => {
  it('maps runs into the right buckets', () => {
    expect(getBucketForRuns(0)).toBe('0-5');
    expect(getBucketForRuns(5)).toBe('0-5');
    expect(getBucketForRuns(6)).toBe('6-10');
    expect(getBucketForRuns(10)).toBe('6-10');
    expect(getBucketForRuns(11)).toBe('11+');
    expect(getBucketForRuns(24)).toBe('11+');
  });

  it('scores 10 for exact, 3 for adjacent, and 0 for opposite buckets', () => {
    expect(scorePrediction('0-5', 4)).toBe(10);
    expect(scorePrediction('0-5', 8)).toBe(3);
    expect(scorePrediction('0-5', 14)).toBe(0);

    expect(scorePrediction('6-10', 3)).toBe(3);
    expect(scorePrediction('6-10', 7)).toBe(10);
    expect(scorePrediction('6-10', 12)).toBe(3);

    expect(scorePrediction('11+', 2)).toBe(0);
    expect(scorePrediction('11+', 9)).toBe(3);
    expect(scorePrediction('11+', 15)).toBe(10);
  });

  it('converts cleanly between API bucket labels and Prisma enum values', () => {
    expect(toPrismaBucket('0-5')).toBe(PredictionBucket.LOW);
    expect(toPrismaBucket('6-10')).toBe(PredictionBucket.MID);
    expect(toPrismaBucket('11+')).toBe(PredictionBucket.HIGH);

    expect(fromPrismaBucket(PredictionBucket.LOW)).toBe('0-5');
    expect(fromPrismaBucket(PredictionBucket.MID)).toBe('6-10');
    expect(fromPrismaBucket(PredictionBucket.HIGH)).toBe('11+');
  });
});
