import mongoose from 'mongoose';

const projectInvitationSchema = new mongoose.Schema(
  {
    project: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true },
    workspace: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', required: true },
    inviter: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    invitedUser: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    email: { type: String, required: true, lowercase: true, trim: true, maxlength: 254 },
    role: { type: String, enum: ['admin', 'member'], default: 'member' },
    tokenHash: { type: String, required: true, select: false },
    status: { type: String, enum: ['pending', 'accepted', 'expired', 'cancelled'], default: 'pending' },
    expiresAt: { type: Date, required: true },
    acceptedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

projectInvitationSchema.index({ project: 1, email: 1, status: 1 });
projectInvitationSchema.index({ tokenHash: 1 }, { unique: true });
projectInvitationSchema.index({ expiresAt: 1 });

export default mongoose.model('ProjectInvitation', projectInvitationSchema);
