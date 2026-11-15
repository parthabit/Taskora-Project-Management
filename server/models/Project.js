import mongoose from 'mongoose';
import { PROJECT_STATUSES, PRIORITIES } from './constants.js';

const projectSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    description: { type: String, trim: true, maxlength: 2000, default: '' },
    workspace: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', required: true, index: true },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    startDate: { type: Date, default: null },
    deadline: { type: Date, default: null },
    status: { type: String, enum: PROJECT_STATUSES, default: 'Planning' },
    priority: { type: String, enum: PRIORITIES, default: 'Medium' },
  },
  { timestamps: true }
);

projectSchema.path('deadline').validate(function (value) {
  return !value || !this.startDate || value >= this.startDate;
}, 'The deadline cannot be before the start date.');

projectSchema.index({ workspace: 1, status: 1 });
projectSchema.index({ workspace: 1, updatedAt: -1 });

export default mongoose.model('Project', projectSchema);
