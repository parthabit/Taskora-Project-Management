import api, { setCsrfToken } from './api.js';

const unwrap = (p) => p.then((r) => r.data);
const clean = (obj) => Object.fromEntries(Object.entries(obj || {}).filter(([, v]) => v !== '' && v != null));

export const authService = {
  async register(body) { const r = await unwrap(api.post('/auth/register', body)); setCsrfToken(r.data.csrfToken); return r.data; },
  async login(body) { const r = await unwrap(api.post('/auth/login', body)); setCsrfToken(r.data.csrfToken); return r.data; },
  forgotPassword: (body) => unwrap(api.post('/auth/forgot-password', body)).then((r) => r.data),
  resetPassword: (body) => unwrap(api.post('/auth/reset-password', body)).then((r) => r.data),
  async me() { const r = await unwrap(api.get('/auth/me')); setCsrfToken(r.data.csrfToken); return r.data; },
  async logout() { await api.post('/auth/logout'); setCsrfToken(''); },
  updateProfile: (body) => unwrap(api.patch('/auth/profile', body)).then((r) => r.data),
  async changePassword(body) { const r = await unwrap(api.patch('/auth/change-password', body)); setCsrfToken(r.data.csrfToken); return r.data; },
};

export const workspaceService = {
  list: () => unwrap(api.get('/workspaces')).then((r) => r.data),
  get: (id) => unwrap(api.get(`/workspaces/${id}`)).then((r) => r.data),
  create: (name) => unwrap(api.post('/workspaces', { name })).then((r) => r.data),
  rename: (id, name) => unwrap(api.patch(`/workspaces/${id}`, { name })).then((r) => r.data),
  addMember: (id, body) => unwrap(api.post(`/workspaces/${id}/members`, body)).then((r) => r.data),
  removeMember: (id, userId) => unwrap(api.delete(`/workspaces/${id}/members/${userId}`)).then((r) => r.data),
};

export const projectService = {
  list: (params) => unwrap(api.get('/projects', { params: clean(params) })),
  get: (id) => unwrap(api.get(`/projects/${id}`)).then((r) => r.data),
  create: (body) => unwrap(api.post('/projects', body)).then((r) => r.data),
  update: (id, body) => unwrap(api.patch(`/projects/${id}`, body)).then((r) => r.data),
  remove: (id) => unwrap(api.delete(`/projects/${id}`)),
  invite: (id, body) => unwrap(api.post(`/projects/${id}/invite`, body)).then((r) => r.data),
  acceptInvitation: (token) => unwrap(api.post(`/projects/invitations/${token}/accept`)).then((r) => r.data),
};

export const taskService = {
  list: (params) => unwrap(api.get('/tasks', { params: clean(params) })),
  get: (id) => unwrap(api.get(`/tasks/${id}`)).then((r) => r.data),
  create: (body) => unwrap(api.post('/tasks', body)).then((r) => r.data),
  update: (id, body) => unwrap(api.patch(`/tasks/${id}`, body)).then((r) => r.data),
  remove: (id) => unwrap(api.delete(`/tasks/${id}`)),
};

export const dashboardService = {
  stats: (params) => unwrap(api.get('/dashboard/stats', { params: clean(params) })).then((r) => r.data),
  activity: (params) => unwrap(api.get('/dashboard/recent-activity', { params: clean(params) })).then((r) => r.data),
  deadlines: (params) => unwrap(api.get('/dashboard/upcoming-deadlines', { params: clean(params) })).then((r) => r.data),
};

export const bugService = {
  list: (params) => unwrap(api.get('/bugs', { params: clean(params) })),
  summary: (workspace) => unwrap(api.get('/bugs/summary', { params: clean({ workspace }) })).then((r) => r.data),
  get: (id) => unwrap(api.get(`/bugs/${id}`)).then((r) => r.data),
  create: (body) => unwrap(api.post('/bugs', body)).then((r) => r.data),
  update: (id, body) => unwrap(api.patch(`/bugs/${id}`, body)).then((r) => r.data),
  assign: (id, body) => unwrap(api.post(`/bugs/${id}/assign`, body)).then((r) => r.data),
  comment: (id, message) => unwrap(api.post(`/bugs/${id}/comments`, { message })).then((r) => r.data),
  remove: (id) => unwrap(api.delete(`/bugs/${id}`)),
};

export const chatService = {
  threads: (workspace) => unwrap(api.get('/chat/threads', { params: { workspace } })).then((r) => r.data),
  unread: (workspace) => unwrap(api.get('/chat/unread', { params: { workspace } })).then((r) => r.data),
  messages: (params) => unwrap(api.get('/chat/messages', { params: clean(params) })),
  send: (body) => unwrap(api.post('/chat/messages', body)),
  read: (body) => unwrap(api.post('/chat/read', body)),
  typing: (body) => unwrap(api.post('/chat/typing', body)),
  remove: (id) => unwrap(api.delete(`/chat/messages/${id}`)),
};
