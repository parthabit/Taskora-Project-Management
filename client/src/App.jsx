import { Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute, GuestRoute } from './components/ProtectedRoute.jsx';
import AppShell from './components/AppShell.jsx';
import { TaskEditorProvider } from './components/TaskEditor.jsx';
import { WorkspaceProvider } from './context/WorkspaceContext.jsx';
import { RealtimeProvider } from './context/RealtimeContext.jsx';
import { BugEditorProvider } from './components/BugForm.jsx';
import Bugs from './pages/Bugs.jsx';
import Messages from './pages/Messages.jsx';
import { ForgotPasswordPage, LoginPage, RegisterPage, ResetPasswordPage } from './pages/AuthPages.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Projects from './pages/Projects.jsx';
import ProjectDetail from './pages/ProjectDetail.jsx';
import Tasks from './pages/Tasks.jsx';
import Board from './pages/Board.jsx';
import Calendar from './pages/Calendar.jsx';
import Team from './pages/Team.jsx';
import Settings from './pages/Settings.jsx';
import NotFound from './pages/NotFound.jsx';

export default function App() {
  return (
    <Routes>
      <Route element={<GuestRoute />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
      </Route>
      <Route element={<ProtectedRoute />}>
        <Route element={<WorkspaceProvider><RealtimeProvider><TaskEditorProvider><BugEditorProvider><AppShell /></BugEditorProvider></TaskEditorProvider></RealtimeProvider></WorkspaceProvider>}>
          <Route index element={<Dashboard />} />
          <Route path="projects" element={<Projects />} />
          <Route path="projects/:id" element={<ProjectDetail />} />
          <Route path="tasks" element={<Tasks />} />
          <Route path="bugs" element={<Bugs />} />
          <Route path="messages" element={<Messages />} />
          <Route path="board" element={<Board />} />
          <Route path="calendar" element={<Calendar />} />
          <Route path="team" element={<Team />} />
          <Route path="settings" element={<Settings />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
