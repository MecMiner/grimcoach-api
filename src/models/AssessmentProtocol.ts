import mongoose, { Schema, type Document } from 'mongoose';

export interface IAssessmentProtocol extends Document {
  protocolVersion: number;
  name: string;
  active: boolean;
  phase10UnlockRules: {
    minPoints: number;
    minDaysAfterPreTest: number;
    minSessionsPlayed: number;
  };
  steps: Record<string, unknown>[];
  updatedAt: Date;
}

const assessmentProtocolSchema = new Schema<IAssessmentProtocol>(
  {
    protocolVersion: { type: Number, required: true, unique: true, index: true },
    name: { type: String, required: true },
    active: { type: Boolean, default: true, index: true },
    phase10UnlockRules: {
      minPoints: { type: Number, default: 500 },
      minDaysAfterPreTest: { type: Number, default: 14 },
      minSessionsPlayed: { type: Number, default: 10 },
    },
    steps: { type: [Object], default: [] },
  },
  {
    collection: 'assessment_protocols',
    timestamps: { createdAt: false, updatedAt: true },
    versionKey: false,
  }
);

export const AssessmentProtocolModel =
  (mongoose.models.AssessmentProtocol as mongoose.Model<IAssessmentProtocol> | undefined) ??
  mongoose.model<IAssessmentProtocol>('AssessmentProtocol', assessmentProtocolSchema);
