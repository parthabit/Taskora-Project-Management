import { useCallback } from 'react';
import { taskService } from '../services/index.js';
import { getErrorMessage } from '../services/api.js';
import { useToast } from '../context/ToastContext.jsx';

/** Optimistic status change that is saved to the API and rolled back on failure. */
export function useMoveTask(tasks, setTasks, onSaved) {
  const toast = useToast();
  return useCallback(async (task, status) => {
    const previous = tasks;
    setTasks(tasks.map((t) => (t._id === task._id ? { ...t, status } : t)));
    try {
      await taskService.update(task._id, { status });
      toast.success(`Moved to ${status}.`);
      onSaved?.();
    } catch (err) {
      setTasks(previous);
      toast.error(getErrorMessage(err));
    }
  }, [tasks, setTasks, onSaved, toast]);
}
