import mongoose from 'mongoose';

const incidentEventSchema = new mongoose.Schema(
  {
    incidentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Incident', required: true },
    type: {
      type: String,
      enum: ['created', 'alert_linked', 'status_changed', 'assigned', 'note_added', 'deployment_associated'],
      required: true,
    },
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    alertId: { type: mongoose.Schema.Types.ObjectId, ref: 'Alert', default: null },
    deploymentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Deployment', default: null },
    details: { type: mongoose.Schema.Types.Mixed, default: {} },
    occurredAt: { type: Date, required: true, default: Date.now },
  },
  { timestamps: true },
);

incidentEventSchema.index({ incidentId:  1, occurredAt: 1 });
incidentEventSchema.index(
  { alertId: 1, type: 1 },
  { unique: true, partialFilterExpression: { alertId: { $type: 'objectId' } } },
);
incidentEventSchema.index(
  { incidentId: 1, deploymentId: 1, type: 1 },
  { unique: true, partialFilterExpression: { deploymentId: { $type: 'objectId' } } },
);

export default mongoose.model('IncidentEvent', incidentEventSchema);
