import { AppError } from '../utils/AppError.js';

/**
 * Validates req.body against a Zod schema and replaces req.body with parsed/sanitized data.
 */
export function validateBody(schema) {
  return (req, _res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const formattedErrors = {};
      for (const issue of result.error.issues) {
        const field = issue.path.join('.') || 'body';
        if (!formattedErrors[field]) {
          formattedErrors[field] = issue.message;
        }
      }
      const firstMessage = result.error.issues[0]?.message || 'Validation failed';
      return next(new AppError(firstMessage, 400, formattedErrors));
    }

    req.body = result.data;
    return next();
  };
}
