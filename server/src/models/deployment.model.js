import mongoose from 'mongoose';

const deploymentSchema = new mongoose.Schema(
  {
    source: { type: String, required: true, trim: true, maxlength: 120 },
    externalId: { type: String, required: true, trim: true, maxlength: 240 },
    service: { type: String, required: true, trim: true, lowercase: true, maxlength: 160 },
    environment: { type: String, required: true, trim: true, lowercase: true, maxlength: 100 },
    version: { type: String, required: true, trim: true, maxlength: 240 },
    deployedAt: { type: Date, required: true },
    actor: { type: String, default: '', maxlength: 240 },
    url: { type: String, default: '', maxlength: 2000 },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true },
);

deploymentSchema.index({ source: 1, externalId: 1 }, { unique: true });
deploymentSchema.index({ service: 1, environment: 1, deployedAt: -1 });

export default mongoose.model('Deployment', deploymentSchema);
