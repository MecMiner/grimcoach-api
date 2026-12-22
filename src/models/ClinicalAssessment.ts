import mongoose, { Schema, type Document } from 'mongoose';

export interface IClinicalAssessment extends Document {
  clientEventId: string;
  profileId: string;
  protocolVersion: number;
  mode: 'pre_test' | 'post_test';
  startedAt: Date;
  finishedAt: Date;
  totalDurationSeconds: number;
  recognitionHits: number;
  recognitionTotal: number;
  recognitionAccuracyPct: number;
  avgRecognitionTimeMs: number;
  productionHits: number;
  productionTotal: number;
  productionAccuracyPct: number;
  avgProductionTimeMs: number;
  overallAccuracyPct: number;
  recognitionTrials: Record<string, unknown>[];
  productionTrials: Record<string, unknown>[];
  createdAt: Date;
}

const clinicalAssessmentSchema = new Schema<IClinicalAssessment>(
  {
    clientEventId: { type: String, required: true, unique: true, index: true },
    profileId: { type: String, required: true, index: true },
    protocolVersion: { type: Number, default: 2 },
    mode: { type: String, enum: ['pre_test', 'post_test'], required: true },
    startedAt: { type: Date, required: true },
    finishedAt: { type: Date, required: true },
    totalDurationSeconds: { type: Number, required: true, min: 0 },

    recognitionHits: { type: Number, required: true, min: 0 },
    recognitionTotal: { type: Number, required: true, min: 0 },
    recognitionAccuracyPct: { type: Number, required: true, min: 0, max: 100 },
    avgRecognitionTimeMs: { type: Number, required: true, min: 0 },

    productionHits: { type: Number, required: true, min: 0 },
    productionTotal: { type: Number, required: true, min: 0 },
    productionAccuracyPct: { type: Number, required: true, min: 0, max: 100 },
    avgProductionTimeMs: { type: Number, required: true, min: 0 },

    overallAccuracyPct: { type: Number, required: true, min: 0, max: 100 },
    recognitionTrials: { type: [Object], default: [] },
    productionTrials: { type: [Object], default: [] },
  },
  {
    collection: 'clinical_assessments',
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false,
  }
);

clinicalAssessmentSchema.index({ profileId: 1, mode: 1, finishedAt: -1 });

export const ClinicalAssessmentModel =
  (mongoose.models.ClinicalAssessment as mongoose.Model<IClinicalAssessment> | undefined) ??
  mongoose.model<IClinicalAssessment>('ClinicalAssessment', clinicalAssessmentSchema);
