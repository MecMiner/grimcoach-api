import mongoose, { Schema, type Document } from 'mongoose';

export const MEDIA_PACK_TYPES = ['assessmentVideos', 'tutorialVideos', 'phaseCovers'] as const;
export type MediaPackType = (typeof MEDIA_PACK_TYPES)[number];

export interface IMediaAsset extends Document {
  id: string;
  packType: MediaPackType;
  title: string;
  protocolRole?: 'pre_test' | 'post_test' | 'both';
  taskType?: 'video_identify' | 'video_compare' | 'video_imitate';
  targetEmotion?: string;
  facsTarget?: string;
  facsThreshold?: number;
  requiredHoldMs?: number;
  phaseId?: number;
  phaseKey?: string;
  videoUrl?: string;
  posterUrl?: string;
  thumbnailUrl?: string;
  imageUrl?: string;
  durationSeconds?: number;
  loop?: boolean;
  muted?: boolean;
  resolution?: string;
  codec?: string;
  promptText?: string;
  options?: string[];
  expectedAnswer?: string;
  sha256: string;
  sizeBytes: number;
  version: number;
  cachePolicy: 'preload' | 'on_demand';
  active: boolean;
  deprecated: boolean;
  sortOrder: number;
  updatedAt: Date;
}

const mediaAssetSchema = new Schema<IMediaAsset>(
  {
    id: { type: String, required: true, unique: true, index: true },
    packType: { type: String, enum: MEDIA_PACK_TYPES, required: true, index: true },
    title: { type: String, required: true },

    // Assessment video fields
    protocolRole: { type: String, enum: ['pre_test', 'post_test', 'both'] },
    taskType: { type: String, enum: ['video_identify', 'video_compare', 'video_imitate'] },
    targetEmotion: { type: String },
    facsTarget: { type: String },
    facsThreshold: { type: Number },
    requiredHoldMs: { type: Number },
    promptText: { type: String },
    options: { type: [String] },
    expectedAnswer: { type: String },

    // Tutorial & phase cover fields
    phaseId: { type: Number },
    phaseKey: { type: String },

    // Media URLs & metadata
    videoUrl: { type: String },
    posterUrl: { type: String },
    thumbnailUrl: { type: String },
    imageUrl: { type: String },
    durationSeconds: { type: Number },
    loop: { type: Boolean },
    muted: { type: Boolean },
    resolution: { type: String },
    codec: { type: String },

    sha256: { type: String, default: '' },
    sizeBytes: { type: Number, default: 0, min: 0 },
    version: { type: Number, default: 1, min: 1 },
    cachePolicy: { type: String, enum: ['preload', 'on_demand'], default: 'preload' },
    active: { type: Boolean, default: true, index: true },
    deprecated: { type: Boolean, default: false, index: true },
    sortOrder: { type: Number, default: 0 },
  },
  {
    collection: 'media_assets',
    timestamps: { createdAt: false, updatedAt: true },
    versionKey: false,
  }
);

mediaAssetSchema.index({ packType: 1, active: 1, sortOrder: 1 });

export const MediaAssetModel =
  (mongoose.models.MediaAsset as mongoose.Model<IMediaAsset> | undefined) ??
  mongoose.model<IMediaAsset>('MediaAsset', mediaAssetSchema);
