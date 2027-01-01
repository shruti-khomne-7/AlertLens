import mongoose from 'mongoose';

const incidentSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 500 },
    service: { type: String, required: true, trim: true, lowercase: true, maxlength: 160 },
    environment: { type: String, required: true, trim: true, lowercase: true, maxlength: 100 },
    correlationKey: { type: String, required: true, maxlength: 300 },
    status: { type: String, enum: ['open', 'acknowledged', 'investigating', 'resolved'], default: 'open', required: true },
    severity: { type: String, enum: ['critical', 'high', 'medium', 'low', 'info'], required: true },
    firstAlertAt: { type: Date, required: true },
    lastAlertAt: { type: Date, required: true },
    alertCount: { type: Number, min: 1, default: 1 },
    assigneeId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    resolvedAt: { type: Date, default: null },
    resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    version: { type: Number, default: 0 },
  },
  { timestamps: true },
);

incidentSchema.index(
  { service: 1, environment: 1, correlationKey: 1 },
  {
    unique: true,
    partialFilterExpression: { status: { $in: ['open', 'acknowledged', 'investigating'] } },
  },
);
incidentSchema.index({ status: 1, severity: 1, lastAlertAt: -1 });
incidentSchema.index({ assigneeId: 1, status: 1 });

export default mongoose.model('Incident', incidentSchema);
