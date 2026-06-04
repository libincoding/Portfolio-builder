import mongoose from 'mongoose';

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, trim: true, lowercase: true },
  password: { type: String, select: false },
  authProviders: {
    type: [{ type: String, enum: ['password', 'google'] }],
    default: [],
  },
  googleId: { type: String },
  picture: { type: String },
  profileImage: { type: String, default: '' },
  bio: { type: String, default: '' },
  socialLinks: {
    github: { type: String, default: '' },
    linkedin: { type: String, default: '' },
    website: { type: String, default: '' },
  },
  themePreference: {
    type: String,
    enum: ['light', 'dark'],
    default: 'light',
  },
  portfolioCount: { type: Number, default: 0 },
}, { timestamps: true });

export default mongoose.model('User', userSchema);
