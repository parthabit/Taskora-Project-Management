import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

const cookieOptions = () => ({
  httpOnly: true,
  secure: env.cookie.secure,
  sameSite: env.cookie.sameSite,
  path: '/',
});

/** Creates a session JWT that also carries a random CSRF token. */
export function issueSession(res, userId, version = 0) {
  const csrf = crypto.randomBytes(24).toString('hex');
  const token = jwt.sign({ sub: String(userId), csrf, v: version }, env.jwtSecret, { expiresIn: '7d', algorithm: 'HS256' });
  res.cookie(env.cookie.name, token, { ...cookieOptions(), maxAge: env.cookie.maxAgeMs });
  return csrf;
}

export function clearAuthCookie(res) {
  res.clearCookie(env.cookie.name, cookieOptions());
}
