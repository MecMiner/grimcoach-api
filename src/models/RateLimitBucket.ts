import mongoose, { Schema, type Document } from 'mongoose';

export interface IRateLimitBucket extends Document {
  key: string;
  count: number;
  expiresAt: Date;
}

const rateLimitBucketSchema = new Schema<IRateLimitBucket>(
  {
    key: { type: String, required: true, unique: true, index: true },
    count: { type: Number, required: true, default: 1 },
    expiresAt: { type: Date, required: true },
  },
  {
    collection: 'rate_limit_buckets',
    versionKey: false,
  }
);

rateLimitBucketSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const RateLimitBucketModel =
  (mongoose.models.RateLimitBucket as mongoose.Model<IRateLimitBucket> | undefined) ??
  mongoose.model<IRateLimitBucket>('RateLimitBucket', rateLimitBucketSchema);
