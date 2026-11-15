import { ApiError } from '../utils/ApiError.js';

/**
 * Validates body / query / params with zod schemas.
 * Parsed (coerced and trimmed) values are exposed on req.valid.
 */
export const validate = (schemas) => (req, _res, next) => {
  req.valid = {};
  for (const part of ['params', 'query', 'body']) {
    if (!schemas[part]) continue;
    const result = schemas[part].safeParse(req[part] ?? {});
    if (!result.success) return next(result.error);
    req.valid[part] = result.data;
  }
  next();
};

export function zodToFieldErrors(error) {
  const fields = {};
  for (const issue of error.issues) {
    const key = issue.path.join('.') || '_';
    if (!fields[key]) fields[key] = issue.message;
  }
  return fields;
}

export { ApiError };
