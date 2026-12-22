import mongoose, { Schema, type Document } from 'mongoose';
import { DEVICE_PLATFORMS, DIFFICULTY_LEVELS, type DevicePlatform, type DifficultyLevel } from '../config/constants.js';

export interface IGameSession extends Document {
  clientEventId: string;
  profileId: string;
  phaseId: number;
  phaseKey: string;
  level: DifficultyLevel;
  devicePlatform: DevicePlatform;
  startedAt: Date;
  finishedAt: Date;
  totalTimeSeconds: number;
  totalHits: number;
  totalErrors: number;
  accuracyPercentage: number;
  averageReactionTimeSeconds: number;
  pointsEarned: number;
  starsEarned: number;
  starsRating: 1 | 2 | 3;
  rounds: Record<string, unknown>[];
  createdAt: Date;
}

const gameSessionSchema = new Schema<IGameSession>(
  {
    clientEventId: { type: String, required: true, unique: true, index: true },
    profileId: { type: String, required: true, index: true },
    phaseId: { type: Number, required: true, min: 1, max: 9 },
    phaseKey: { type: String, required: true },
    level: { type: String, enum: DIFFICULTY_LEVELS, required: true },
    devicePlatform: { type: String, enum: DEVICE_PLATFORMS, default: 'android' },
    startedAt: { type: Date, required: true },
    finishedAt: { type: Date, required: true },
    totalTimeSeconds: { type: Number, required: true, min: 0 },
    totalHits: { type: Number, required: true, min: 0 },
    totalErrors: { type: Number, required: true, min: 0 },
    accuracyPercentage: { type: Number, required: true, min: 0, max: 100 },
    averageReactionTimeSeconds: { type: Number, default: 0, min: 0 },
    pointsEarned: { type: Number, required: true, min: 0 },
    starsEarned: { type: Number, required: true, min: 0 },
    starsRating: { type: Number, enum: [1, 2, 3], required: true },
    rounds: { type: [Object], default: [] },
  },
  {
    collection: 'game_sessions',
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false,
  }
);

gameSessionSchema.index({ profileId: 1, phaseId: 1, finishedAt: -1 });
gameSessionSchema.index({ profileId: 1, finishedAt: -1 });

export const GameSessionModel =
  (mongoose.models.GameSession as mongoose.Model<IGameSession> | undefined) ??
  mongoose.model<IGameSession>('GameSession', gameSessionSchema);
