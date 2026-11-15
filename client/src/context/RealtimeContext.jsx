import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { API_BASE } from '../services/api.js';
import { bugService, chatService } from '../services/index.js';
import { useAuth } from './AuthContext.jsx';
import { useWorkspace } from './WorkspaceContext.jsx';
import { useToast } from './ToastContext.jsx';

const RealtimeContext = createContext(null);
export const useRealtime = () => useContext(RealtimeContext);

const EVENT_TYPES = [
  'bug.created', 'bug.updated', 'bug.assigned', 'bug.deleted',
  'chat.message', 'chat.deleted', 'chat.typing', 'chat.read', 'presence',
];
const POLL_MS = 15000;
const BASE_TITLE = typeof document !== 'undefined' ? document.title : 'Taskora';

/** Subscribe a component to live events. The handler may change between renders. */
export function useRealtimeEvents(handler) {
  const { subscribe } = useRealtime();
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => subscribe((type, data) => ref.current(type, data)), [subscribe]);
}

/**
 * Keeps one Server-Sent Events connection open while signed in. It carries bug updates, chat messages,
 * typing indicators and who is online. If the stream can't be held open (for example behind a proxy that
 * buffers streaming responses), it falls back to refreshing every 15 seconds so the app never goes stale.
 */
export function RealtimeProvider({ children }) {
  const { user } = useAuth();
  const { currentId } = useWorkspace();
  const toast = useToast();
  const [status, setStatus] = useState('connecting'); // connecting | live | polling
  const [summary, setSummary] = useState({ open: 0, critical: 0, assignedToMe: 0, unassigned: 0 });
  const [chatUnread, setChatUnread] = useState(0);
  const [online, setOnline] = useState(() => new Set());
  const listeners = useRef(new Set());
  const userRef = useRef(user);
  const workspaceRef = useRef(currentId);
  const activeThread = useRef(null);
  const unreadTimer = useRef(null);
  userRef.current = user;
  workspaceRef.current = currentId;

  const subscribe = useCallback((fn) => { listeners.current.add(fn); return () => listeners.current.delete(fn); }, []);
  const emit = useCallback((type, data) => listeners.current.forEach((fn) => fn(type, data)), []);
  /** The Messages page tells us which conversation is open so we don't toast about it. */
  const setActiveThread = useCallback((key) => { activeThread.current = key; }, []);

  const refreshSummary = useCallback(() => {
    if (!currentId) return;
    bugService.summary(currentId).then(setSummary).catch(() => {});
  }, [currentId]);

  const refreshChatUnread = useCallback(() => {
    clearTimeout(unreadTimer.current);
    unreadTimer.current = setTimeout(() => {
      const ws = workspaceRef.current;
      if (ws) chatService.unread(ws).then((d) => setChatUnread(d.unread)).catch(() => {});
    }, 200);
  }, []);

  useEffect(() => { refreshSummary(); }, [refreshSummary]);
  useEffect(() => { setChatUnread(0); refreshChatUnread(); }, [currentId, refreshChatUnread]);
  useEffect(() => () => clearTimeout(unreadTimer.current), []);

  // Show unread work in the browser tab title, e.g. "(3) Taskora".
  useEffect(() => {
    const n = chatUnread + summary.assignedToMe;
    document.title = n > 0 ? `(${n}) ${BASE_TITLE}` : BASE_TITLE;
    return () => { document.title = BASE_TITLE; };
  }, [chatUnread, summary.assignedToMe]);

  // Friendly notifications for things that matter to this person.
  const notify = useCallback((type, d) => {
    const me = userRef.current;
    if (!me) return;
    if (type === 'chat.message') {
      const m = d.message;
      const isDm = m.thread.startsWith('dm:');
      const viewing = activeThread.current === m.thread && !document.hidden;
      if (isDm && m.sender._id !== me._id && !viewing) toast.success(`${m.sender.name}: ${m.body.length > 90 ? `${m.body.slice(0, 90)}…` : m.body}`);
      return;
    }
    if (!d?.actor || d.actor._id === me._id) return;
    const bug = d.bug;
    const id = bug ? `BUG-${bug.number}` : '';
    if (type === 'bug.created') {
      if (bug.assignee?._id === me._id) toast.success(`${d.actor.name} reported ${id} and assigned it to you.`);
      else if (bug.severity === 'Critical') toast.error(`Critical bug reported by ${d.actor.name}: ${id} ${bug.title}`);
    } else if (type === 'bug.assigned' && bug.assignee?._id === me._id) {
      toast.success(`${d.actor.name} assigned you ${id}: ${bug.title}`);
    } else if (type === 'bug.updated' && d.change === 'comment' && bug.assignee?._id === me._id) {
      toast.success(`${d.actor.name} commented on ${id}.`);
    }
  }, [toast]);

  useEffect(() => {
    if (!user) return undefined;
    let es = null;
    let poll = null;
    let retry = null;
    let failures = 0;
    let stopped = false;

    const stopPolling = () => { clearInterval(poll); poll = null; };
    const startPolling = () => {
      if (poll) return;
      poll = setInterval(() => { emit('refresh', {}); emit('bug.refresh', {}); refreshSummary(); refreshChatUnread(); }, POLL_MS);
    };

    const connect = () => {
      if (stopped) return;
      es = new EventSource(`${API_BASE}/events`, { withCredentials: true });
      es.addEventListener('ready', (e) => {
        failures = 0; stopPolling(); setStatus('live');
        try { setOnline(new Set(JSON.parse(e.data).online || [])); } catch { /* ignore */ }
        // After a reconnect we may have missed events, so let pages catch up.
        emit('refresh', {}); emit('bug.refresh', {}); refreshSummary(); refreshChatUnread();
      });
      EVENT_TYPES.forEach((type) => {
        es.addEventListener(type, (e) => {
          const data = JSON.parse(e.data);
          if (type === 'presence') {
            setOnline((prev) => { const next = new Set(prev); data.online ? next.add(data.userId) : next.delete(data.userId); return next; });
            return;
          }
          notify(type, data);
          emit(type, data);
          if (type.startsWith('bug.')) refreshSummary();
          if (type === 'chat.message' || type === 'chat.deleted' || type === 'chat.read') refreshChatUnread();
        });
      });
      es.onerror = () => {
        failures += 1;
        if (es.readyState === EventSource.CLOSED) {
          // The browser gave up (HTTP error, or the response wasn't an event stream). Poll and try again later.
          es.close();
          setStatus('polling'); startPolling();
          retry = setTimeout(connect, POLL_MS);
        } else if (failures >= 2) {
          setStatus('polling'); startPolling(); // the browser keeps retrying on its own
        }
      };
    };
    connect();

    return () => { stopped = true; es?.close(); clearTimeout(retry); stopPolling(); setStatus('connecting'); setOnline(new Set()); };
  }, [user?._id, emit, notify, refreshSummary, refreshChatUnread]); // eslint-disable-line react-hooks/exhaustive-deps

  const value = useMemo(
    () => ({ status, summary, chatUnread, online, subscribe, refreshSummary, refreshChatUnread, setActiveThread }),
    [status, summary, chatUnread, online, subscribe, refreshSummary, refreshChatUnread, setActiveThread]
  );
  return <RealtimeContext.Provider value={value}>{children}</RealtimeContext.Provider>;
}
