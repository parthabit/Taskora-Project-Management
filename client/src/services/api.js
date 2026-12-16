import axios from 'axios';

export const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const api = axios.create({
  baseURL: API_BASE,
  withCredentials: true, // send the HttpOnly session cookie
  timeout: 30000,
});

// The CSRF token lives in memory only; /auth/me restores it after a page reload.
let csrfToken = '';
export const setCsrfToken = (t) => { csrfToken = t || ''; };

let onUnauthorized = null;
export const setUnauthorizedHandler = (fn) => { onUnauthorized = fn; };

api.interceptors.request.use((config) => {
  if (csrfToken && config.method && config.method.toLowerCase() !== 'get') {
    config.headers['X-CSRF-Token'] = csrfToken;
  }
  return config;
});

const PUBLIC_PATHS = ['/auth/login', '/auth/register', '/auth/forgot-password', '/auth/reset-password', '/auth/me'];
api.interceptors.response.use(
  (res) => res,
  (err) => {
    const url = err.config?.url || '';
    if (err.response?.status === 401 && !PUBLIC_PATHS.some((p) => url.startsWith(p))) {
      onUnauthorized?.();
    }
    return Promise.reject(err);
  }
);

export function getErrorMessage(err, fallback = 'Something went wrong. Please try again.') {
  if (err?.response?.data?.message) return err.response.data.message;
  if (err?.code === 'ECONNABORTED') return 'The server took too long to respond. Please try again.';
  if (err?.request && !err.response) return 'Cannot reach the server. Check your connection and try again.';
  return fallback;
}

export const getFieldErrors = (err) => err?.response?.data?.errors || {};

export default api;
