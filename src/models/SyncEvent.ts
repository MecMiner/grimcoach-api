import mongoose, { Schema, type Document } from 'mongoose';

export const SYNC_EVENT_TYPES = [
  'ASSESSMENT_COMPLETED',
  'PHASE_SESSION_COMPLETED',
  'SHOP_PURCHASE',
  'MISSION_CLAIMED',
  'MASCOT_UPDATED',
] as const;

export type SyncEventType = (typeof SYNC_EVENT_TYPES)[number];

export interface ISyncEvent extends Document {
  clientEventId: string;
  profileId: string;
  deviceId: string;
  type: SyncEventType;
  status: 'processed' | 'rejected';
  occurredAt: Date;
  processedAt: Date;
  reason?: string;
  payload?: Record<string, unknown>;
}

const syncEventSchema = new Schema<ISyncEvent>(
  {
    clientEventId: { type: String, required: true, unique: true, index: true },
    profileId: { type: String, required: true, index: true },
    deviceId: { type: String, default: '' },
    type: { type: String, enum: SYNC_EVENT_TYPES, required: true },
    status: { type: String, enum: ['processed', 'rejected'], default: 'processed' },
    occurredAt: { type: Date, required: true },
    processedAt: { type: Date, default: () => new Date() },
    reason: { type: String },
    payload: { type: Schema.Types.Mixed },
  },
  {
    collection: 'sync_events',
    versionKey: false,
  }
);

syncEventSchema.index({ profileId: 1, processedAt: -1 });

export const SyncEventModel =
  (mongoose.models.SyncEvent as mongoose.Model<ISyncEvent> | undefined) ??
  mongoose.model<ISyncEvent>('SyncEvent', syncEventSchema);
