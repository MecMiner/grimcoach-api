import mongoose, { Schema, type Document } from 'mongoose';
import { DEFAULT_MASCOT_CONFIG, DEFAULT_UNLOCKED_ITEMS } from '../config/constants.js';

export interface MascotConfig {
  bodyKey: string;
  eyeKey: string;
  mouthKey: string;
  armKey: string;
  legKey: string;
  detailKey: string;
}

export interface SessionSummaryRecord {
  id: string;
  phaseId: number;
  phaseKey: string;
  level: string;
  pointsEarned: number;
  starsEarned: number;
  starsRating: 1 | 2 | 3;
  accuracyPercentage: number;
  totalTimeSeconds: number;
  finishedAt: string;
}

export interface Phase10Config {
  unlockMinPoints: number;
  unlockMinDaysSincePreTest: number;
  unlockedByServer: boolean;
}

export interface IChildProfile extends Document {
  schemaVersion: number;
  id: string;
  guardianId: string;
  linkedGuardianIds: string[];
  name: string;
  nickname: string;
  birthDate?: string;
  accessCode: string;
  avatarIcon: string;
  stars: number;
  score: number;
  weeklyScore: number;
  weekKey: string;
  playerLevel: number;
  unlockedItemIds: string[];
  currentConfig: MascotConfig;
  totalSessionsPlayed: number;
  playedPhaseIds: number[];
  phaseStars: Record<string, number>;
  claimedMissionIds: string[];
  hasCustomizedMascot: boolean;
  phase10Config: Phase10Config;
  preTestResult: Record<string, unknown> | null;
  postTestResult: Record<string, unknown> | null;
  sessionHistory: SessionSummaryRecord[];
  lastSyncedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const childProfileSchema = new Schema<IChildProfile>(
  {
    schemaVersion: { type: Number, default: 1 },
    id: { type: String, required: true, unique: true, index: true },
    guardianId: { type: String, required: true, index: true },
    linkedGuardianIds: { type: [String], default: [], index: true },
    name: { type: String, required: true, trim: true },
    nickname: { type: String, trim: true, default: '' },
    birthDate: { type: String, trim: true, default: '' },
    accessCode: { type: String, required: true, unique: true, uppercase: true, trim: true, index: true },
    avatarIcon: { type: String, default: '🦁' },

    stars: { type: Number, default: 0, min: 0 },
    score: { type: Number, default: 0, min: 0 },
    weeklyScore: { type: Number, default: 0, min: 0 },
    weekKey: { type: String, default: '' },
    playerLevel: { type: Number, default: 1, min: 1, max: 10 },

    unlockedItemIds: {
      type: [String],
      default: () => [...DEFAULT_UNLOCKED_ITEMS],
    },
    currentConfig: {
      bodyKey: { type: String, default: DEFAULT_MASCOT_CONFIG.bodyKey },
      eyeKey: { type: String, default: DEFAULT_MASCOT_CONFIG.eyeKey },
      mouthKey: { type: String, default: DEFAULT_MASCOT_CONFIG.mouthKey },
      armKey: { type: String, default: DEFAULT_MASCOT_CONFIG.armKey },
      legKey: { type: String, default: DEFAULT_MASCOT_CONFIG.legKey },
      detailKey: { type: String, default: DEFAULT_MASCOT_CONFIG.detailKey },
    },

    totalSessionsPlayed: { type: Number, default: 0, min: 0 },
    playedPhaseIds: { type: [Number], default: [] },
    phaseStars: { type: Schema.Types.Mixed, default: () => ({}) },
    claimedMissionIds: { type: [String], default: [] },
    hasCustomizedMascot: { type: Boolean, default: false },

    phase10Config: {
      unlockMinPoints: { type: Number, default: 500 },
      unlockMinDaysSincePreTest: { type: Number, default: 14 },
      unlockedByServer: { type: Boolean, default: false },
    },

    preTestResult: { type: Schema.Types.Mixed, default: null },
    postTestResult: { type: Schema.Types.Mixed, default: null },
    sessionHistory: { type: [Object], default: [] },
    lastSyncedAt: { type: Date, default: null },
  },
  {
    collection: 'child_profiles',
    timestamps: true,
    versionKey: false,
  }
);

export const ChildProfileModel =
  (mongoose.models.ChildProfile as mongoose.Model<IChildProfile> | undefined) ??
  mongoose.model<IChildProfile>('ChildProfile', childProfileSchema);
