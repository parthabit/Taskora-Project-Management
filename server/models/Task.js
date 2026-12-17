import mongoose from 'mongoose';
import { TASK_STATUSES, PRIORITIES } from './constants.js';
import { FAR_FUTURE } from '../utils/helpers.js';

const subtaskSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 140 },
  done: { type: Boolean, default: false },
});

const taskSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, minlength: 1, maxlength: 140 },
    description: { type: String, trim: true, maxlength: 4000, default: '' },
    project: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true },
    workspace: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', required: true },
    assignee: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    creator: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    status: { type: String, enum: TASK_STATUSES, default: 'To Do' },
    priority: { type: String, enum: PRIORITIES, default: 'Medium' },
    dueDate: { type: Date, default: null },
    // Sort helper: tasks without a due date sort last when ordering by nearest deadline.
    dueKey: { type: Date, default: FAR_FUTURE },
    labels: { type: [{ type: String, trim: true, maxlength: 24 }], default: [] },
    subtasks: { type: [subtaskSchema], default: [] },
    completedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.dueKey;
        delete ret.__v;
        return ret;
      },
    },
  }
);

taskSchema.pre('validate', function setDerivedFields(next) {
  this.dueKey = this.dueDate || FAR_FUTURE;
  if (this.isModified('status')) {
    this.completedAt = this.status === 'Completed' ? new Date() : null;
  }
  next();
});

taskSchema.index({ workspace: 1, status: 1 });
taskSchema.index({ project: 1, status: 1 });
taskSchema.index({ workspace: 1, assignee: 1 });
taskSchema.index({ workspace: 1, dueKey: 1 });
taskSchema.index({ workspace: 1, status: 1, dueDate: 1 });

export default mongoose.model('Task', taskSchema);
