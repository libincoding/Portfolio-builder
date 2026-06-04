import mongoose from 'mongoose';

const sectionField = new mongoose.Schema({
  name: { type: String, required: true },
  description: { type: String, default: '' },
  enabled: { type: Boolean, default: true },
  showPreview: { type: Boolean, default: true },
  order: { type: Number, default: 0 },
});

const sectionConfigSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    sections: [sectionField],
  },
  { timestamps: true }
);

export default mongoose.model('SectionConfig', sectionConfigSchema);
