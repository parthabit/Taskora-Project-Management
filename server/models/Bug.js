import mongoose from 'mongoose';
import { BUG_SEVERITIES, BUG_STATUSES } from './constants.js';

const timelineSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  type: { type: String, enum: ['reported', 'assigned', 'status', 'severity', 'comment'], required: true },
  message: { type: String, maxlength: 1200, default: '' },
  at: { type: Date, default: Date.now },
});

const bugSchema = new mongoose.Schema(
  {
    number: { type: Number, required: true },
    title: { type: String, required: true, trim: true, minlength: 3, maxlength: 140 },
    description: { type: String, trim: true, maxlength: 4000, default: '' },
    steps: { type: String, trim: true, maxlength: 4000, default: '' },
    severity: { type: String, enum: BUG_SEVERITIES, default: 'Medium' },
    status: { type: String, enum: BUG_STATUSES, default: 'Open' },
    project: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true },
    workspace: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', required: true },
    reporter: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    assignee: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    resolvedAt: { type: Date, default: null },
    timeline: { type: [timelineSchema], default: [] },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

bugSchema.index({ workspace: 1, number: 1 }, { unique: true });
bugSchema.index({ workspace: 1, status: 1, updatedAt: -1 });
bugSchema.index({ workspace: 1, assignee: 1 });
bugSchema.index({ project: 1 });

export default mongoose.model('Bug', bugSchema);
