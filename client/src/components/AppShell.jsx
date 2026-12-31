import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, FolderKanban, ListChecks, Columns3, CalendarDays, Users, Settings, PanelLeftClose, PanelLeftOpen,
  Menu, Moon, Sun, Plus, LogOut, Bug, MessageSquare,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useWorkspace } from '../context/WorkspaceContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useTaskEditor } from './TaskEditor.jsx';
import { useBugEditor } from './BugForm.jsx';
import { useRealtime } from '../context/RealtimeContext.jsx';
import { Avatar, Logo, PageLoader } from './ui.jsx';

const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/projects', label: 'Projects', icon: FolderKanban },
  { to: '/tasks', label: 'Tasks', icon: ListChecks },
  { to: '/bugs', label: 'Bugs', icon: Bug, badge: 'bugs' },
  { to: '/messages', label: 'Messages', icon: MessageSquare, badge: 'chat' },
  { to: '/board', label: 'Board', icon: Columns3 },
  { to: '/calendar', label: 'Calendar', icon: CalendarDays },
  { to: '/team', label: 'Team', icon: Users },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export default function AppShell() {
  const { user, logout } = useAuth();
  const { workspaces, currentId, setCurrentId, loading } = useWorkspace();
  const { resolved, toggle } = useTheme();
  const toast = useToast();
  const { openTask } = useTaskEditor();
  const { openBug } = useBugEditor();
  const { summary, chatUnread } = useRealtime();
  const badges = { bugs: summary.assignedToMe, chat: chatUnread };
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('taskora-sidebar') === '1');
  const [drawer, setDrawer] = useState(false);
  const [menu, setMenu] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => { setDrawer(false); setMenu(false); }, [location.pathname]);
  useEffect(() => {
    const close = (e) => menuRef.current && !menuRef.current.contains(e.target) && setMenu(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const toggleCollapsed = () => {
    setCollapsed((c) => { localStorage.setItem('taskora-sidebar', c ? '0' : '1'); return !c; });
  };
  const signOut = async () => {
    await logout();
    toast.success('You’ve been signed out.');
    navigate('/login', { replace: true });
  };

  return (
    <div className={`shell ${collapsed ? 'collapsed' : ''} ${drawer ? 'drawer-open' : ''}`}>
      <aside className="sidebar" aria-label="Main navigation">
        <a className="brand" href="/" onClick={(e) => { e.preventDefault(); navigate('/'); }}>
          <Logo />
          <span className="brand-name">Taskora</span>
        </a>
        <div className="ws-switch">
          <label className="sr-only" htmlFor="ws-select">Workspace</label>
          <select id="ws-select" className="select" value={currentId} onChange={(e) => setCurrentId(e.target.value)}>
            {workspaces.map((w) => <option key={w._id} value={w._id}>{w.name}</option>)}
          </select>
        </div>
        <nav className="nav">
          {NAV.map(({ to, label, icon: Icon, end, badge }) => (
            <NavLink key={to} to={to} end={end} title={label}>
              <Icon size={19} /><span>{label}</span>
              {badge && badges[badge] > 0 && <b className="nav-badge" aria-label={badge === 'chat' ? `${badges[badge]} unread messages` : `${badges[badge]} bugs assigned to you`}>{badges[badge] > 99 ? '99+' : badges[badge]}</b>}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-foot">
          <button className="collapse-btn" onClick={toggleCollapsed} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
            {collapsed ? <PanelLeftOpen size={19} /> : <PanelLeftClose size={19} />}<span>Collapse</span>
          </button>
        </div>
      </aside>
      {drawer && <div className="scrim" onClick={() => setDrawer(false)} />}

      <div className="main">
        <header className="topbar">
          <button className="icon-btn menu-btn" onClick={() => setDrawer(true)} aria-label="Open menu"><Menu size={20} /></button>
          <div className="spacer" />
          <button className="btn btn-sm" onClick={() => openBug({})} disabled={!currentId}>
            <Bug size={16} /> <span className="hide-sm">Report bug</span>
          </button>
          <button className="btn btn-primary btn-sm" onClick={() => openTask({})} disabled={!currentId}>
            <Plus size={16} /> <span className="hide-sm">New task</span>
          </button>
          <button className="icon-btn" onClick={toggle} aria-label={resolved === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}>
            {resolved === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <div className="user-menu" ref={menuRef}>
            <button className="user-btn" onClick={() => setMenu((m) => !m)} aria-haspopup="menu" aria-expanded={menu}>
              <Avatar user={user} size={30} />
              <span className="hide-sm small" style={{ fontWeight: 600 }}>{user.name.split(' ')[0]}</span>
            </button>
            {menu && (
              <div className="dropdown" role="menu">
                <div className="dd-head"><div style={{ fontWeight: 600 }}>{user.name}</div><div className="small muted truncate">{user.email}</div></div>
                <NavLink to="/settings" role="menuitem"><Settings size={16} /> Profile & settings</NavLink>
                <button role="menuitem" onClick={signOut}><LogOut size={16} /> Sign out</button>
              </div>
            )}
          </div>
        </header>
        <main className="content">{loading ? <PageLoader /> : <Outlet />}</main>
      </div>
      <nav className="mobile-nav" aria-label="Quick navigation">
        <NavLink to="/" end aria-label="Dashboard">
          <LayoutDashboard size={20} /><span>Home</span>
        </NavLink>
        <NavLink to="/projects" aria-label="Projects">
          <FolderKanban size={20} /><span>Projects</span>
        </NavLink>
        <NavLink to="/tasks" aria-label="Tasks">
          <ListChecks size={20} /><span>Tasks</span>
        </NavLink>
        <NavLink to="/messages" aria-label={chatUnread > 0 ? `Messages, ${chatUnread} unread` : 'Messages'}>
          <span className="mobile-nav-icon">
            <MessageSquare size={20} />
            {chatUnread > 0 && <b>{chatUnread > 99 ? '99+' : chatUnread}</b>}
          </span>
          <span>Chat</span>
        </NavLink>
        <button type="button" onClick={() => setDrawer(true)} aria-label="Open more navigation">
          <Menu size={20} /><span>More</span>
        </button>
      </nav>
    </div>
  );
}
