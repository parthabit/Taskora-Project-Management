import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { workspaceService } from '../services/index.js';
import { useAuth } from './AuthContext.jsx';

const WorkspaceContext = createContext(null);
export const useWorkspace = () => useContext(WorkspaceContext);

export function WorkspaceProvider({ children }) {
  const { user } = useAuth();
  const [workspaces, setWorkspaces] = useState([]);
  const [currentId, setCurrentId] = useState(() => localStorage.getItem('taskora-workspace') || '');
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadList = useCallback(async () => {
    const list = await workspaceService.list();
    setWorkspaces(list);
    setCurrentId((id) => (list.some((w) => w._id === id) ? id : list[0]?._id || ''));
    return list;
  }, []);

  useEffect(() => {
    if (!user) { setWorkspaces([]); setDetail(null); setLoading(false); return; }
    setLoading(true);
    loadList().catch(() => {}).finally(() => setLoading(false));
  }, [user?._id, loadList]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadDetail = useCallback(async () => {
    if (!currentId) return null;
    const d = await workspaceService.get(currentId);
    setDetail(d);
    return d;
  }, [currentId]);

  useEffect(() => {
    if (!currentId || !user) { setDetail(null); return; }
    localStorage.setItem('taskora-workspace', currentId);
    setDetail(null);
    loadDetail().catch(() => {});
  }, [currentId, user?._id]); // eslint-disable-line react-hooks/exhaustive-deps

  const refresh = useCallback(async () => { await loadList(); await loadDetail(); }, [loadList, loadDetail]);

  const value = useMemo(
    () => ({
      workspaces,
      currentId,
      current: workspaces.find((w) => w._id === currentId) || null,
      detail,
      members: detail?.members || [],
      myRole: detail?.myRole || workspaces.find((w) => w._id === currentId)?.myRole,
      loading,
      setCurrentId,
      refresh,
    }),
    [workspaces, currentId, detail, loading, refresh]
  );
  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}
