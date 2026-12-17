import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute, GuestRoute } from './components/ProtectedRoute.jsx';
import AppShell from './components/AppShell.jsx';
import { TaskEditorProvider } from './components/TaskEditor.jsx';
import { WorkspaceProvider } from './context/WorkspaceContext.jsx';
import { RealtimeProvider } from './context/RealtimeContext.jsx';
import { BugEditorProvider } from './components/BugForm.jsx';
import { PageLoader } from './components/ui.jsx';

const Bugs = lazy(() => import('./pages/Bugs.jsx'));
const Messages = lazy(() => import('./pages/Messages.jsx'));
const ForgotPasswordPage = lazy(() => import('./pages/AuthPages.jsx').then((m) => ({ default: m.ForgotPasswordPage })));
const LoginPage = lazy(() => import('./pages/AuthPages.jsx').then((m) => ({ default: m.LoginPage })));
const RegisterPage = lazy(() => import('./pages/AuthPages.jsx').then((m) => ({ default: m.RegisterPage })));
const ResetPasswordPage = lazy(() => import('./pages/AuthPages.jsx').then((m) => ({ default: m.ResetPasswordPage })));
const Dashboard = lazy(() => import('./pages/Dashboard.jsx'));
const Projects = lazy(() => import('./pages/Projects.jsx'));
const ProjectDetail = lazy(() => import('./pages/ProjectDetail.jsx'));
const Tasks = lazy(() => import('./pages/Tasks.jsx'));
const Board = lazy(() => import('./pages/Board.jsx'));
const Calendar = lazy(() => import('./pages/Calendar.jsx'));
const Team = lazy(() => import('./pages/Team.jsx'));
const Settings = lazy(() => import('./pages/Settings.jsx'));
const NotFound = lazy(() => import('./pages/NotFound.jsx'));

function RouteLoader() {
  return <PageLoader />;
}

export default function App() {
  return (
    <Suspense fallback={<RouteLoader />}>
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
    </Suspense>
  );
}
