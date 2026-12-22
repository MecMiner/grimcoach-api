import mongoose, { Schema, type Document } from 'mongoose';
import { DEVICE_PLATFORMS, type DevicePlatform } from '../config/constants.js';

export interface IRefreshToken extends Document {
  tokenHash: string;
  familyId: string;
  guardianId: string;
  deviceInfo: {
    platform: DevicePlatform;
    appVersion?: string;
    deviceId?: string;
  };
  expiresAt: Date;
  revokedAt?: Date | null;
  replacedByTokenHash?: string | null;
  createdAt: Date;
}

const refreshTokenSchema = new Schema<IRefreshToken>(
  {
    tokenHash: { type: String, required: true, unique: true, index: true },
    familyId: { type: String, required: true, index: true },
    guardianId: { type: String, required: true, index: true },
    deviceInfo: {
      platform: { type: String, enum: DEVICE_PLATFORMS, default: 'web' },
      appVersion: { type: String, default: '1.0.0' },
      deviceId: { type: String, default: '' },
    },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null },
    replacedByTokenHash: { type: String, default: null },
  },
  {
    collection: 'refresh_tokens',
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false,
  }
);

refreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const RefreshTokenModel =
  (mongoose.models.RefreshToken as mongoose.Model<IRefreshToken> | undefined) ??
  mongoose.model<IRefreshToken>('RefreshToken', refreshTokenSchema);
