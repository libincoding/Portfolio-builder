import mongoose from 'mongoose';

const portfolioSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  builderPortfolioId: { type: String, trim: true },
  title: { type: String, required: true },
  description: { type: String },
  data: { type: mongoose.Schema.Types.Mixed, default: {} },
  status: { type: String, enum: ['draft', 'published'], default: 'draft' },
  views: { type: Number, default: 0 },
  visitors: { type: Number, default: 0 },
  items: [{
    kind: { type: String },
    title: { type: String },
    url: { type: String },
    tech: [{ type: String }],
    description: { type: String }
  }]
}, { timestamps: true });

portfolioSchema.pre('validate', function syncUserFields(next) {
  if (!this.userId && this.user) this.userId = this.user;
  if (!this.user && this.userId) this.user = this.userId;
  next();
});

portfolioSchema.index(
  { user: 1, builderPortfolioId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      builderPortfolioId: { $exists: true, $type: 'string', $ne: '' },
    },
  }
);

export default mongoose.model('Portfolio', portfolioSchema);
