import mongoose from 'mongoose';

const AnalyzerResultSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    profession: { type: String, required: true, index: true },
    score: { type: Number, required: true, min: 0, max: 100 },
    matchedKeywords: {
      type: [{ keyword: { type: String, required: true }, weight: { type: Number, required: true } }],
      default: [],
    },
    missingKeywords: {
      type: [{ keyword: { type: String, required: true }, weight: { type: Number, required: true } }],
      default: [],
    },
    suggestions: { type: [String], default: [] },
    improvementTips: { type: [String], default: [] },
    fileQualityWarnings: { type: [String], default: [] },
    fileName: { type: String, required: true },
    originalFileName: { type: String, required: true },
    fingerprint: { type: String, required: true, index: true },
  },
  { timestamps: true }
);

export default mongoose.model('AnalyzerResult', AnalyzerResultSchema);
