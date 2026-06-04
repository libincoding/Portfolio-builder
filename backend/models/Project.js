import mongoose from 'mongoose';

const projectSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: { type: String, required: true, trim: true },
    description: { type: String, trim: true, default: '' },
    duration: { type: String, trim: true, default: '' },
    technologies: [{ type: String, trim: true }],
    status: {
      type: String,
      enum: ['completed', 'in-progress', 'needs-attention'],
      default: 'needs-attention',
    },
    githubUrl: { type: String, trim: true, default: '' },
    liveUrl: { type: String, trim: true, default: '' },
  },
  { timestamps: true }
);

projectSchema.index({ userId: 1, updatedAt: -1 });

export default mongoose.model('Project', projectSchema);
