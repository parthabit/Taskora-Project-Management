import { useState } from 'react';
import { Search } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext.jsx';
import { useFetch } from '../hooks/useFetch.js';
import { useDebounce } from '../hooks/useDebounce.js';
import { useMoveTask } from '../hooks/useMoveTask.js';
import { projectService, taskService } from '../services/index.js';
import { useTaskEditor } from '../components/TaskEditor.jsx';
import KanbanBoard from '../components/KanbanBoard.jsx';
import { ErrorState, PageLoader } from '../components/ui.jsx';

export default function Board() {
  const { currentId, members } = useWorkspace();
  const { openTask } = useTaskEditor();
  const [project, setProject] = useState('');
  const [assignee, setAssignee] = useState('');
  const [text, setText] = useState('');
  const search = useDebounce(text);

  const projects = useFetch(() => projectService.list({ workspace: currentId, limit: 100, sort: 'name' }), [currentId], { enabled: Boolean(currentId) });
  const { data, loading, error, reload, setData } = useFetch(
    () => taskService.list({ workspace: currentId, project, assignee, search, limit: 200, sort: 'dueDate' }),
    [currentId, project, assignee, search], { enabled: Boolean(currentId) }
  );
  const tasks = data?.data || [];
  const move = useMoveTask(tasks, (list) => setData((d) => ({ ...d, data: list })), () => reload({ silent: true }));

  return (
    <>
      <div className="page-head"><div><h1>Board</h1><p>Move cards by dragging or using each card’s menu. Swipe horizontally to browse columns on mobile.</p></div></div>
      <div className="filters">
        <div className="search grow" style={{ minWidth: 200 }}>
          <Search size={16} />
          <input className="input" type="search" placeholder="Search tasks" aria-label="Search tasks" value={text} onChange={(e) => setText(e.target.value)} />
        </div>
        <select className="select" aria-label="Filter by project" value={project} onChange={(e) => setProject(e.target.value)}>
          <option value="">All projects</option>{(projects.data?.data || []).map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
        </select>
        <select className="select" aria-label="Filter by assignee" value={assignee} onChange={(e) => setAssignee(e.target.value)}>
          <option value="">Anyone</option><option value="me">Assigned to me</option><option value="unassigned">Unassigned</option>
          {members.map((m) => <option key={m.user._id} value={m.user._id}>{m.user.name}</option>)}
        </select>
      </div>
      {error ? <ErrorState message={error} onRetry={reload} /> : loading && !data ? <PageLoader /> : (
        <>
          <KanbanBoard tasks={tasks} onMove={move} onOpen={(t) => openTask({ task: t, onSaved: () => reload({ silent: true }) })}
            onAdd={(status) => openTask({ status, project, onSaved: () => reload({ silent: true }) })} />
          {data.pagination.total > tasks.length && <p className="muted small" style={{ marginTop: 12 }}>Showing the first {tasks.length} of {data.pagination.total} tasks. Use the filters to narrow the board.</p>}
        </>
      )}
    </>
  );
}
