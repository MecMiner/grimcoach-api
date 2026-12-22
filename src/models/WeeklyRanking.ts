import mongoose, { Schema, type Document } from 'mongoose';

export interface IWeeklyRanking extends Document {
  weekKey: string;
  profileId: string;
  accessCode?: string;
  name: string;
  avatarIcon: string;
  weeklyPoints: number;
  totalScore: number;
  playerLevel: number;
  updatedAt: Date;
}

const weeklyRankingSchema = new Schema<IWeeklyRanking>(
  {
    weekKey: { type: String, required: true },
    profileId: { type: String, required: true },
    accessCode: { type: String, uppercase: true, trim: true, default: '' },
    name: { type: String, required: true, trim: true },
    avatarIcon: { type: String, default: '🦁' },
    weeklyPoints: { type: Number, required: true, min: 0, default: 0 },
    totalScore: { type: Number, min: 0, default: 0 },
    playerLevel: { type: Number, min: 1, max: 10, default: 1 },
  },
  {
    collection: 'weekly_rankings',
    timestamps: { createdAt: false, updatedAt: true },
    versionKey: false,
  }
);

weeklyRankingSchema.index({ weekKey: 1, profileId: 1 }, { unique: true });
weeklyRankingSchema.index({ weekKey: 1, weeklyPoints: -1, playerLevel: -1, updatedAt: 1 });

export const WeeklyRankingModel =
  (mongoose.models.WeeklyRanking as mongoose.Model<IWeeklyRanking> | undefined) ??
  mongoose.model<IWeeklyRanking>('WeeklyRanking', weeklyRankingSchema);
