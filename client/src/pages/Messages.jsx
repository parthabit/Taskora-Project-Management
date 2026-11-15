import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowLeft, Hash, MessageSquare, Search, SendHorizontal, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useWorkspace } from '../context/WorkspaceContext.jsx';
import { useRealtime, useRealtimeEvents } from '../context/RealtimeContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useFetch } from '../hooks/useFetch.js';
import { chatService } from '../services/index.js';
import { getErrorMessage } from '../services/api.js';
import { Avatar, ConfirmDialog, EmptyState, ErrorState, PageLoader, Spinner } from '../components/ui.jsx';
import LivePill from '../components/LivePill.jsx';

const dayKey = (iso) => new Date(iso).toDateString();
const timeOf = (iso) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
function dayLabel(iso) {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date(); yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
}
function shortTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return timeOf(iso);
  const diff = (now - d) / 86400000;
  return diff < 7 ? d.toLocaleDateString(undefined, { weekday: 'short' }) : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

/** Turns plain text into React nodes, making http(s) links clickable. Nothing is ever injected as HTML. */
function renderBody(text) {
  return text.split(/(https?:\/\/[^\s<]+)/g).map((part, i) => {
    if (i % 2 === 0) return part;
    const url = part.replace(/[.,;:!?)\]]+$/, '');
    const rest = part.slice(url.length);
    return <span key={i}><a href={url} target="_blank" rel="noopener noreferrer">{url}</a>{rest}</span>;
  });
}

const newClientId = () => `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

export default function Messages() {
  const { user } = useAuth();
  const { currentId, members, myRole } = useWorkspace();
  const { online, status, setActiveThread, refreshChatUnread } = useRealtime();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const threadKey = params.get('thread') || 'general';

  const [mobileChat, setMobileChat] = useState(Boolean(params.get('thread')));
  const [filter, setFilter] = useState('');
  const [msgs, setMsgs] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [text, setText] = useState('');
  const [typers, setTypers] = useState({});
  const [deleting, setDeleting] = useState(null);

  const listRef = useRef(null);
  const inputRef = useRef(null);
  const anchor = useRef({ mode: 'bottom' });
  const lastTypingSent = useRef(0);
  const reloadTimer = useRef(null);

  const threads = useFetch(() => chatService.threads(currentId), [currentId], { enabled: Boolean(currentId) });
  const reloadThreads = useCallback(() => {
    clearTimeout(reloadTimer.current);
    reloadTimer.current = setTimeout(() => threads.reload({ silent: true }), 150);
  }, [threads.reload]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => clearTimeout(reloadTimer.current), []);

  const list = threads.data?.threads || [];
  const active = list.find((t) => t.key === threadKey) || list.find((t) => t.key === 'general');
  const memberName = useMemo(() => Object.fromEntries(members.map((m) => [m.user._id, m.user.name])), [members]);
  const onlineCount = members.filter((m) => online.has(m.user._id)).length;
  const nearBottom = () => { const el = listRef.current; return !el || el.scrollHeight - el.scrollTop - el.clientHeight < 140; };

  const markRead = useCallback(() => {
    if (!currentId || document.hidden) return;
    chatService.read({ workspace: currentId, thread: threadKey }).then(() => { reloadThreads(); refreshChatUnread(); }).catch(() => {});
  }, [currentId, threadKey, reloadThreads, refreshChatUnread]);

  // Let the realtime layer know which conversation is on screen (so it doesn't pop a toast for it).
  useEffect(() => { setActiveThread(threadKey); return () => setActiveThread(null); }, [threadKey, setActiveThread]);

  // Load the conversation whenever it changes.
  useEffect(() => {
    if (!currentId) return undefined;
    let alive = true;
    setMsgs([]); setHasMore(false); setLoading(true); setLoadError(''); setTypers({});
    chatService.messages({ workspace: currentId, thread: threadKey, limit: 30 })
      .then((r) => { if (!alive) return; anchor.current = { mode: 'bottom' }; setMsgs(r.data); setHasMore(r.hasMore); setLoading(false); markRead(); })
      .catch((e) => { if (alive) { setLoadError(getErrorMessage(e)); setLoading(false); } });
    return () => { alive = false; };
  }, [currentId, threadKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Mark as read again when the person comes back to the tab.
  useEffect(() => {
    const onVisible = () => { if (!document.hidden) markRead(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [markRead]);

  useLayoutEffect(() => {
    const el = listRef.current;
    const a = anchor.current;
    if (!el || !a) return;
    if (a.mode === 'bottom') el.scrollTop = el.scrollHeight;
    else if (a.mode === 'keep') el.scrollTop = el.scrollHeight - a.height + a.top;
    anchor.current = null;
  }, [msgs]);

  // Typing indicators expire on their own.
  useEffect(() => {
    if (!Object.keys(typers).length) return undefined;
    const t = setInterval(() => setTypers((cur) => Object.fromEntries(Object.entries(cur).filter(([, v]) => v.until > Date.now()))), 1000);
    return () => clearInterval(t);
  }, [typers]);

  const addMessage = useCallback((m, clientId) => {
    setMsgs((prev) => {
      if (prev.some((x) => x._id === m._id)) return prev;
      const i = clientId ? prev.findIndex((x) => x.clientId === clientId) : -1;
      if (i >= 0) { const next = [...prev]; next[i] = m; return next; }
      return [...prev, m];
    });
  }, []);

  const catchUp = useCallback(async () => {
    try {
      const r = await chatService.messages({ workspace: currentId, thread: threadKey, limit: 30 });
      setMsgs((prev) => {
        const pending = prev.filter((m) => m.pending || m.failed);
        const known = new Set(r.data.map((m) => m._id));
        const older = prev.filter((m) => !m.pending && !m.failed && !known.has(m._id) && m.createdAt < (r.data[0]?.createdAt || ''));
        if (nearBottom()) anchor.current = { mode: 'bottom' };
        return [...older, ...r.data, ...pending];
      });
      setHasMore((h) => h || r.hasMore);
    } catch { /* the next event or poll will retry */ }
  }, [currentId, threadKey]);

  useRealtimeEvents((type, d) => {
    if (type === 'refresh') { reloadThreads(); catchUp(); return; }
    if (type === 'chat.read') { reloadThreads(); return; }
    if (!d || (d.workspace || d.message?.workspace) !== currentId) return;

    if (type === 'chat.message') {
      const m = d.message;
      if (m.thread === threadKey) {
        if (m.sender._id === user._id || nearBottom()) anchor.current = { mode: 'bottom' };
        addMessage(m, d.clientId);
        setTypers((cur) => { const n = { ...cur }; delete n[m.sender._id]; return n; });
        if (m.sender._id !== user._id) markRead();
      }
      reloadThreads();
    } else if (type === 'chat.deleted') {
      if (d.thread === threadKey) setMsgs((prev) => prev.filter((m) => m._id !== d.messageId));
      reloadThreads();
    } else if (type === 'chat.typing' && d.thread === threadKey) {
      setTypers((cur) => ({ ...cur, [d.user._id]: { name: d.user.name, until: Date.now() + 4000 } }));
    }
  });

  const loadEarlier = async () => {
    const first = msgs.find((m) => !m.pending && !m.failed);
    if (!first || loadingMore) return;
    setLoadingMore(true);
    try {
      const r = await chatService.messages({ workspace: currentId, thread: threadKey, limit: 30, before: first.createdAt });
      const el = listRef.current;
      anchor.current = { mode: 'keep', height: el.scrollHeight, top: el.scrollTop };
      setMsgs((prev) => { const have = new Set(prev.map((m) => m._id)); return [...r.data.filter((m) => !have.has(m._id)), ...prev]; });
      setHasMore(r.hasMore);
    } catch (e) { toast.error(getErrorMessage(e)); }
    setLoadingMore(false);
  };

  const deliver = async (body, clientId) => {
    try {
      const r = await chatService.send({ workspace: currentId, thread: threadKey, body, clientId });
      addMessage(r.data, clientId);
    } catch (e) {
      setMsgs((prev) => prev.map((m) => (m.clientId === clientId ? { ...m, pending: false, failed: true } : m)));
      toast.error(getErrorMessage(e));
    }
  };

  const send = () => {
    const body = text.trim();
    if (!body || body.length > 2000) return;
    const clientId = newClientId();
    anchor.current = { mode: 'bottom' };
    setMsgs((prev) => [...prev, { _id: `pending-${clientId}`, clientId, pending: true, body, thread: threadKey, createdAt: new Date().toISOString(), sender: { _id: user._id, name: user.name, avatarColor: user.avatarColor } }]);
    setText('');
    if (inputRef.current) inputRef.current.style.height = 'auto';
    deliver(body, clientId);
  };

  const retry = (m) => {
    setMsgs((prev) => prev.map((x) => (x.clientId === m.clientId ? { ...x, failed: false, pending: true } : x)));
    deliver(m.body, m.clientId);
  };

  const onType = (e) => {
    const el = e.target;
    setText(el.value);
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
    if (el.value.trim() && Date.now() - lastTypingSent.current > 2500) {
      lastTypingSent.current = Date.now();
      chatService.typing({ workspace: currentId, thread: threadKey }).catch(() => {});
    }
  };

  const confirmDelete = async () => {
    try {
      await chatService.remove(deleting._id);
      setMsgs((prev) => prev.filter((m) => m._id !== deleting._id));
      reloadThreads();
    } catch (e) { toast.error(getErrorMessage(e)); }
    setDeleting(null);
  };

  const choose = (key) => { setParams({ thread: key }, { replace: true }); setMobileChat(true); setTimeout(() => inputRef.current?.focus(), 50); };

  // Group messages: day separators, and consecutive messages from one person within 5 minutes.
  const rows = useMemo(() => {
    const out = [];
    let prev = null;
    for (const m of msgs) {
      if (!prev || dayKey(prev.createdAt) !== dayKey(m.createdAt)) out.push({ kind: 'day', key: `d-${m.createdAt}`, label: dayLabel(m.createdAt) });
      const grouped = prev && dayKey(prev.createdAt) === dayKey(m.createdAt) && prev.sender._id === m.sender._id && new Date(m.createdAt) - new Date(prev.createdAt) < 5 * 60000;
      out.push({ kind: 'msg', key: m._id, m, first: !grouped });
      prev = m;
    }
    return out;
  }, [msgs]);

  const typingNames = Object.values(typers).map((t) => t.name.split(' ')[0]);
  const typingText = typingNames.length === 0 ? '' : typingNames.length === 1 ? `${typingNames[0]} is typing` : typingNames.length === 2 ? `${typingNames[0]} and ${typingNames[1]} are typing` : 'Several people are typing';
  const canModerate = active?.type === 'channel' && ['owner', 'admin'].includes(myRole);
  const visible = list.filter((t) => !filter || t.name.toLowerCase().includes(filter.toLowerCase()));

  if (threads.error) return <ErrorState message={threads.error} onRetry={threads.reload} />;
  if (!threads.data) return <PageLoader />;

  return (
    <div className={`chat card ${mobileChat ? 'show-chat' : ''}`}>
      <aside className="chat-list" aria-label="Conversations">
        <div className="chat-list-head">
          <div className="row-between"><h1 style={{ fontSize: '1.3rem' }}>Messages</h1><LivePill status={status} /></div>
          <div className="search" style={{ marginTop: 12 }}>
            <Search size={15} />
            <input className="input" style={{ height: 36 }} type="search" placeholder="Find a teammate" aria-label="Find a teammate" value={filter} onChange={(e) => setFilter(e.target.value)} />
          </div>
        </div>
        <ul className="thread-items">
          {visible.map((t) => {
            const sender = t.lastMessage?.sender;
            const prefix = !t.lastMessage ? '' : sender === user._id ? 'You: ' : t.type === 'channel' ? `${(memberName[sender] || 'Someone').split(' ')[0]}: ` : '';
            return (
              <li key={t.key}>
                <button className={`thread ${t.key === active?.key ? 'on' : ''} ${t.unread ? 'unread' : ''}`} onClick={() => choose(t.key)} aria-current={t.key === active?.key}>
                  {t.type === 'channel' ? <span className="channel-tile"><Hash size={18} /></span> : <Avatar user={t.user} size={40} online={online.has(t.user._id)} />}
                  <span className="thread-text">
                    <span className="row-between"><span className="thread-name truncate">{t.name}</span><span className="thread-time">{shortTime(t.lastMessageAt)}</span></span>
                    <span className="row-between"><span className="thread-preview truncate">{t.lastMessage ? `${prefix}${t.lastMessage.preview}` : t.type === 'channel' ? 'Everyone in the workspace' : t.user?.profile?.jobTitle || 'Say hello'}</span>
                      {t.unread > 0 && <b className="unread-badge" aria-label={`${t.unread} unread`}>{t.unread > 99 ? '99+' : t.unread}</b>}</span>
                  </span>
                </button>
              </li>
            );
          })}
          {visible.length === 0 && <li className="muted small" style={{ padding: 16 }}>No one matches “{filter}”.</li>}
        </ul>
      </aside>

      <section className="chat-pane" aria-label="Conversation">
        <header className="chat-head">
          <button className="icon-btn back-btn" onClick={() => setMobileChat(false)} aria-label="Back to conversations"><ArrowLeft size={19} /></button>
          {active?.type === 'channel' ? <span className="channel-tile"><Hash size={18} /></span> : <Avatar user={active?.user} size={38} online={online.has(active?.user?._id)} />}
          <div className="grow">
            <h2 style={{ fontSize: '1.05rem' }}>{active?.type === 'channel' ? 'General' : active?.name}</h2>
            <p className="small muted">
              {active?.type === 'channel' ? `${members.length} members · ${onlineCount} online` : online.has(active?.user?._id) ? 'Online now' : active?.user?.profile?.jobTitle || 'Offline'}
            </p>
          </div>
        </header>

        <div className="chat-scroll" ref={listRef} aria-live="polite">
          {loadError ? <ErrorState message={loadError} onRetry={() => setParams({ thread: threadKey }, { replace: true })} /> : loading ? (
            <div className="page-loader" style={{ minHeight: 200 }}><Spinner /></div>
          ) : msgs.length === 0 ? (
            <EmptyState icon={MessageSquare} title="No messages yet">
              {active?.type === 'channel' ? 'Start the conversation. Everyone in the workspace will see it instantly.' : `Say hello to ${active?.name?.split(' ')[0]}. Only the two of you can see this conversation.`}
            </EmptyState>
          ) : (
            <>
              {hasMore && <div className="center"><button className="btn btn-sm" onClick={loadEarlier} disabled={loadingMore}>{loadingMore ? 'Loading…' : 'Load earlier messages'}</button></div>}
              {rows.map((r) => {
                if (r.kind === 'day') return <div key={r.key} className="day-sep"><span>{r.label}</span></div>;
                const { m } = r;
                const mine = m.sender._id === user._id;
                const canDelete = !m.pending && !m.failed && (mine || canModerate);
                return (
                  <div key={r.key} className={`msg ${mine ? 'mine' : ''} ${r.first ? 'first' : ''} ${m.pending ? 'pending' : ''}`}>
                    <div className="msg-avatar">{!mine && r.first && <Avatar user={m.sender} size={32} />}</div>
                    <div className="msg-col">
                      {r.first && <div className="msg-meta">{!mine && <strong>{m.sender.name}</strong>}<span>{timeOf(m.createdAt)}</span></div>}
                      <div className="bubble-row">
                        {canDelete && <button className="icon-btn msg-del" aria-label="Delete message" onClick={() => setDeleting(m)}><Trash2 size={15} /></button>}
                        <div className={`bubble ${m.failed ? 'failed' : ''}`} title={new Date(m.createdAt).toLocaleString()}>{renderBody(m.body)}</div>
                      </div>
                      {m.failed && <div className="small danger">Not sent · <button className="link-btn" style={{ color: 'inherit', textDecoration: 'underline' }} onClick={() => retry(m)}>Retry</button></div>}
                    </div>
                  </div>
                );
              })}
            </>
          )}
        </div>

        <div className="typing" aria-live="polite">{typingText && <><span className="dots"><i /><i /><i /></span>{typingText}</>}</div>
        <form className="composer" onSubmit={(e) => { e.preventDefault(); send(); }}>
          <textarea ref={inputRef} className="textarea" rows={1} value={text} maxLength={2000} onChange={onType} aria-label="Message"
            placeholder={active?.type === 'channel' ? 'Message everyone in General' : `Message ${active?.name?.split(' ')[0] || ''}`}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} />
          <button className="btn btn-primary send-btn" disabled={!text.trim()} aria-label="Send message"><SendHorizontal size={18} /></button>
        </form>
        {text.length > 1800 && <div className="small faint" style={{ padding: '0 16px 8px', textAlign: 'right' }}>{2000 - text.length} characters left</div>}
      </section>

      {deleting && <ConfirmDialog title="Delete this message?" message="It will be removed for everyone in the conversation." onConfirm={confirmDelete} onCancel={() => setDeleting(null)} />}
    </div>
  );
}
