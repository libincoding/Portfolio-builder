import mongoose from 'mongoose';

const builderDocumentSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    portfolioId: { type: String, required: true, index: true },
    doc: { type: mongoose.Schema.Types.Mixed, required: true },
    clientUpdatedAt: { type: String },
    serverRevision: { type: Number, default: 0 },
  },
  { timestamps: true }
);

builderDocumentSchema.index({ user: 1, portfolioId: 1 }, { unique: true });

export default mongoose.model('BuilderDocument', builderDocumentSchema);
