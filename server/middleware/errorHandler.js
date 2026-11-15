import { ZodError } from 'zod';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';
import { zodToFieldErrors } from './validate.js';

export function notFound(req, _res, next) {
  next(new ApiError(404, `Route not found: ${req.method} ${req.originalUrl.split('?')[0]}`));
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, _next) {
  let status = err.status || err.statusCode || 500;
  let message = err.message;
  let errors = err.errors;

  if (err instanceof ZodError) {
    status = 400;
    errors = zodToFieldErrors(err);
    message = Object.values(errors)[0] || 'Please check the highlighted fields.';
  } else if (err instanceof mongoose.Error.ValidationError) {
    status = 400;
    errors = Object.fromEntries(Object.entries(err.errors).map(([k, v]) => [k, v.message]));
    message = Object.values(errors)[0];
  } else if (err instanceof mongoose.Error.CastError) {
    status = 400;
    message = 'Invalid id or value.';
  } else if (err.code === 11000) {
    status = 409;
    message = 'That value is already in use.';
  } else if (err.type === 'entity.parse.failed') {
    status = 400;
    message = 'The request body is not valid JSON.';
  } else if (err.type === 'entity.too.large') {
    status = 413;
    message = 'The request body is too large.';
  } else if (err.message === 'Not allowed by CORS') {
    status = 403;
    message = 'This origin is not allowed.';
  }

  if (status >= 500) {
    console.error(err);
    if (env.isProd) message = 'Something went wrong on our side. Please try again.';
  }

  const body = { success: false, message };
  if (errors) body.errors = errors;
  if (!env.isProd && status >= 500) body.stack = err.stack;
  res.status(status).json(body);
}
