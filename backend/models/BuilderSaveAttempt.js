import mongoose from 'mongoose';

const builderSaveAttemptSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    portfolioId: { type: String, required: true, index: true },
    requestId: { type: String, index: true },
    status: { type: String, required: true, enum: ['success', 'failure'] },
    clientUpdatedAt: { type: String },
    payloadBytes: { type: Number },
    attempt: { type: Number },
    errorMessage: { type: String },
    errorCode: { type: String },
  },
  { timestamps: true }
);

builderSaveAttemptSchema.index({ user: 1, portfolioId: 1, createdAt: -1 });

export default mongoose.model('BuilderSaveAttempt', builderSaveAttemptSchema);
