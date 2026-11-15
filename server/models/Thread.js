import mongoose from 'mongoose';

/**
 * One conversation per workspace channel ("general") or per pair of people ("dm:<idA>:<idB>", ids sorted).
 * It stores a small summary so the conversation list is a single cheap query.
 */
const threadSchema = new mongoose.Schema(
  {
    workspace: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', required: true },
    key: { type: String, required: true },
    type: { type: String, enum: ['channel', 'dm'], required: true },
    participants: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }], default: [] },
    lastMessageAt: { type: Date, default: null },
    lastMessage: {
      sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      preview: { type: String, default: '' },
    },
  },
  { timestamps: true }
);

threadSchema.index({ workspace: 1, key: 1 }, { unique: true });
threadSchema.index({ workspace: 1, participants: 1 });

export default mongoose.model('Thread', threadSchema);
