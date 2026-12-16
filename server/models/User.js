import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 60 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
    },
    passwordHash: { type: String, required: true, select: false },
    passwordResetTokenHash: { type: String, select: false },
    passwordResetExpires: { type: Date, select: false },
    tokenVersion: { type: Number, default: 0, select: false },
    avatarColor: { type: String, default: '#6D4AFF' },
    profile: {
      jobTitle: { type: String, trim: true, maxlength: 80, default: '' },
      bio: { type: String, trim: true, maxlength: 400, default: '' },
      location: { type: String, trim: true, maxlength: 80, default: '' },
    },
    preferences: {
      theme: { type: String, enum: ['light', 'dark', 'system'], default: 'system' },
      notifications: {
        assignments: { type: Boolean, default: true },
        deadlines: { type: Boolean, default: true },
        weeklyDigest: { type: Boolean, default: false },
      },
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.passwordHash;
        delete ret.tokenVersion;
        delete ret.__v;
        return ret;
      },
    },
  }
);

export default mongoose.model('User', userSchema);
