import mongoose, { Schema, type Document } from 'mongoose';

export const WEBHOOK_EVENT_TYPES = [
  'VIDEO_PROCESSED',
  'VIDEO_REJECTED',
  'CAPTURE_REVIEWED',
] as const;

export type WebhookEventType = (typeof WEBHOOK_EVENT_TYPES)[number];

export interface IMediaWebhookEvent extends Document {
  event: WebhookEventType;
  occurredAt: Date;
  receivedAt: Date;
  requestId?: string;
  data: Record<string, unknown>;
}

const mediaWebhookEventSchema = new Schema<IMediaWebhookEvent>(
  {
    event: { type: String, enum: WEBHOOK_EVENT_TYPES, required: true, index: true },
    occurredAt: { type: Date, required: true },
    receivedAt: { type: Date, default: () => new Date(), index: true },
    requestId: { type: String },
    data: { type: Schema.Types.Mixed, default: {} },
  },
  {
    collection: 'media_webhook_events',
    versionKey: false,
  }
);

export const MediaWebhookEventModel =
  (mongoose.models.MediaWebhookEvent as mongoose.Model<IMediaWebhookEvent> | undefined) ??
  mongoose.model<IMediaWebhookEvent>('MediaWebhookEvent', mediaWebhookEventSchema);
