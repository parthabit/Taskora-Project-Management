import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';

const handler = (message) => (_req, res) => res.status(429).json({ success: false, message });
const skip = () => env.isTest; // rate limits are only skipped under NODE_ENV=test

export const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 1500,
  standardHeaders: true,
  legacyHeaders: false,
  skip,
  handler: handler('Too many requests. Please slow down and try again shortly.'),
});

export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  skip,
  handler: handler('Too many sign-in attempts. Try again in 15 minutes.'),
});

export const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  skip,
  handler: handler('Too many accounts created from this network. Try again later.'),
});

export const passwordResetRequestLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  skip,
  handler: handler('Too many password reset requests. Try again in 15 minutes.'),
});

export const passwordResetLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  skip,
  handler: handler('Too many password reset attempts. Try again in 15 minutes.'),
});

// Chat: at most 40 messages a minute per person, so a script or a stuck key can't flood a channel.
export const messageLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 40,
  keyGenerator: (req) => String(req.user?._id || req.ip),
  standardHeaders: true,
  legacyHeaders: false,
  skip,
  handler: handler('You’re sending messages too quickly. Wait a moment and try again.'),
});
