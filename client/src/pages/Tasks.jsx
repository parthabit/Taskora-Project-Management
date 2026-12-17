import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ListChecks, Plus } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext.jsx';
import { useFetch } from '../hooks/useFetch.js';
import { useDebounce } from '../hooks/useDebounce.js';
import { useMoveTask } from '../hooks/useMoveTask.js';
import { projectService, taskService } from '../services/index.js';
import { useTaskEditor } from '../components/TaskEditor.jsx';
import TaskTable from '../components/TaskTable.jsx';
import TaskFilters, { EMPTY_FILTERS } from '../components/TaskFilters.jsx';
import { EmptyState, ErrorState, Pagination, Skeleton } from '../components/ui.jsx';
import { todayStr } from '../utils/date.js';

export default function Tasks() {
  const { currentId, members } = useWorkspace();
  const { openTask } = useTaskEditor();
  const [params, setParams] = useSearchParams();
  const openedTaskId = useRef('');
  const [filters, setFilters] = useState({
    ...EMPTY_FILTERS, project: params.get('project') || '', status: params.get('status') || '',
    assignee: params.get('assignee') || '', overdue: params.get('overdue') === '1',
  });
  const [page, setPage] = useState(1);
  const search = useDebounce(filters.search);

  useEffect(() => setPage(1), [search, filters.project, filters.status, filters.priority, filters.assignee, filters.sort, filters.overdue, currentId]);

  const projects = useFetch(() => projectService.list({ workspace: currentId, limit: 100, sort: 'name' }), [currentId], { enabled: Boolean(currentId) });
  const { data, loading, error, reload, setData } = useFetch(
    () => taskService.list({
      workspace: currentId, search, project: filters.project, status: filters.status, priority: filters.priority, assignee: filters.assignee,
      overdue: filters.overdue ? 'true' : '', today: todayStr(), sort: filters.sort, page, limit: 20,
    }),
    [currentId, search, filters.project, filters.status, filters.priority, filters.assignee, filters.sort, filters.overdue, page], { enabled: Boolean(currentId) }
  );
  const tasks = data?.data || [];
  const move = useMoveTask(tasks, (list) => setData((d) => ({ ...d, data: list })), () => reload({ silent: true }));
  const filtered = filters.search || filters.project || filters.status || filters.priority || filters.assignee || filters.overdue;

  useEffect(() => {
    const taskId = params.get('task');
    if (!taskId || openedTaskId.current === taskId) return;
    openedTaskId.current = taskId;
    taskService.get(taskId)
      .then((task) => {
        openTask({ task, onSaved: () => reload({ silent: true }) });
        const next = new URLSearchParams(params);
        next.delete('task');
        setParams(next, { replace: true });
      })
      .catch(() => {});
  }, [params, openTask, reload, setParams]);

  return (
    <>
      <div className="page-head">
        <div><h1>Tasks</h1><p>Search, filter and update every task in this workspace.</p></div>
        <button className="btn btn-primary" onClick={() => openTask({ onSaved: () => reload({ silent: true }) })}><Plus size={16} /> New task</button>
      </div>
      <TaskFilters filters={filters} onChange={setFilters} projects={projects.data?.data || []} members={members} />
      <section className="card" style={{ marginTop: 14 }}>
        {error ? <ErrorState message={error} onRetry={reload} /> : loading && !data ? (
          <div className="card-pad stack">{Array.from({ length: 5 }, (_, i) => <Skeleton key={i} h={36} />)}</div>
        ) : (
          <div style={{ opacity: loading ? 0.6 : 1 }}>
            <TaskTable tasks={tasks} onOpen={(t) => openTask({ task: t, onSaved: () => reload({ silent: true }) })} onStatus={move}
              empty={<EmptyState icon={ListChecks} title={filtered ? 'No tasks match those filters' : 'No tasks yet'}
                action={!filtered && <button className="btn btn-primary" onClick={() => openTask({ onSaved: () => reload({ silent: true }) })}><Plus size={16} /> Create a task</button>}>
                {filtered ? 'Try clearing a filter or searching for something else.' : 'Create a project, then add tasks to it.'}</EmptyState>} />
          </div>
        )}
      </section>
      {data && <Pagination pagination={data.pagination} onPage={setPage} />}
    </>
  );
}
