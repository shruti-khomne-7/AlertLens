import mongoose from 'mongoose';

const alertSchema = new mongoose.Schema(
  {
    source: { type: String, required: true, trim: true, maxlength: 120 },
    externalId: { type: String, trim: true, maxlength: 240 },
    idempotencyKey: { type: String, required: true, maxlength: 300 },
    title: { type: String, required: true, trim: true, maxlength: 500 },
    description: { type: String, default: '', maxlength: 10000 },
    service: { type: String, required: true, trim: true, lowercase: true, maxlength: 160 },
    environment: { type: String, required: true, trim: true, lowercase: true, maxlength: 100 },
    severity: { type: String, enum: ['critical', 'high', 'medium', 'low', 'info'], required: true },
    status: { type: String, enum: ['firing', 'resolved'], default: 'firing', required: true },
    fingerprint: { type: String, required: true, maxlength: 300 },
    correlationKey: { type: String, required: true, maxlength: 300 },
    labels: { type: Map, of: String, default: {} },
    firstSeenAt: { type: Date, required: true },
    lastSeenAt: { type: Date, required: true },
    occurrenceCount: { type: Number, min: 1, default: 1 },
    incidentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Incident', default: null, index: true },
    rawPayload: { type: mongoose.Schema.Types.Mixed, required: true, select: false },
  },
  { timestamps: true },
);

alertSchema.index({ source: 1, idempotencyKey: 1 }, { unique: true });
alertSchema.index({ service: 1, environment: 1, firstSeenAt: -1 });
alertSchema.index({ severity: 1, status: 1, lastSeenAt: -1 });

export default mongoose.model('Alert', alertSchema);
