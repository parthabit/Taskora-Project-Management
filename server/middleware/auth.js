import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import User from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { timingSafeEqualStr } from '../utils/helpers.js';
import { clearAuthCookie } from '../services/token.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Authenticates the request from the HttpOnly session cookie.
 * For state-changing requests it also checks the CSRF token that is embedded
 * in the session JWT and handed to the frontend in the login / me response.
 */
export const protect = asyncHandler(async (req, res, next) => {
  const token = req.cookies?.[env.cookie.name];
  if (!token) throw new ApiError(401, 'Please sign in to continue.');

  let payload;
  try {
    payload = jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] });
  } catch {
    clearAuthCookie(res);
    throw new ApiError(401, 'Your session has expired. Please sign in again.');
  }

  const user = await User.findById(payload.sub).select('+tokenVersion');
  if (!user) {
    clearAuthCookie(res);
    throw new ApiError(401, 'Your session is no longer valid. Please sign in again.');
  }
  if ((payload.v ?? 0) !== (user.tokenVersion ?? 0)) {
    clearAuthCookie(res);
    throw new ApiError(401, 'Your password was changed. Please sign in again.');
  }

  if (!SAFE_METHODS.has(req.method)) {
    const header = req.get('x-csrf-token');
    if (!header || !timingSafeEqualStr(header, payload.csrf)) {
      throw new ApiError(403, 'Security check failed. Refresh the page and try again.');
    }
  }

  req.user = user;
  req.csrfToken = payload.csrf;
  next();
});
