import mongoose from 'mongoose';

/** The last moment a user read a given conversation. Anything newer counts as unread. */
const readStateSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  workspace: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', required: true },
  thread: { type: String, required: true },
  lastReadAt: { type: Date, required: true },
});

readStateSchema.index({ user: 1, workspace: 1, thread: 1 }, { unique: true });

export default mongoose.model('ReadState', readStateSchema);
