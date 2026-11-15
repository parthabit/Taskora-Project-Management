import mongoose from 'mongoose';

const messageSchema = new mongoose.Schema(
  {
    workspace: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', required: true },
    thread: { type: String, required: true },
    sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    body: { type: String, required: true, trim: true, minlength: 1, maxlength: 2000 },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    toJSON: { transform(_d, ret) { delete ret.__v; return ret; } },
  }
);

messageSchema.index({ workspace: 1, thread: 1, createdAt: -1 });

export default mongoose.model('Message', messageSchema);
