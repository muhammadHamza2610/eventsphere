import { AppError } from '../utils/errors.js';
import { sendError } from '../utils/response.js';
import { env } from '../config/env.js';

export function notFoundHandler(req, res) {
  return sendError(res, {
    status: 404,
    code: 'ROUTE_NOT_FOUND',
    message: `API route not found: ${req.method} ${req.originalUrl}`,
  });
}

export function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  // Zod validation error
  if (err?.name === 'ZodError') {
    return sendError(res, {
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Please check the submitted fields',
      errors: err.errors.map((e) => ({ field: e.path.join('.'), message: e.message })),
    });
  }

  // Multer upload errors
  if (err?.code === 'LIMIT_FILE_SIZE') {
    return sendError(res, {
      status: 400,
      code: 'FILE_TOO_LARGE',
      message: `Uploaded file exceeds maximum allowed size (${env.maxFileSizeBytes / (1024 * 1024)}MB)`,
    });
  }

  // MySQL duplicate entry / FK constraint
  if (err?.code === 'ER_DUP_ENTRY') {
    return sendError(res, {
      status: 409,
      code: 'DUPLICATE_RECORD',
      message: 'A record with the same unique value already exists',
    });
  }
  if (err?.code === 'ER_NO_REFERENCED_ROW_2') {
    return sendError(res, {
      status: 400,
      code: 'INVALID_REFERENCE',
      message: 'Referenced record does not exist',
    });
  }

  if (err instanceof AppError) {
    return sendError(res, {
      status: err.statusCode,
      code: err.code,
      message: err.message,
      errors: err.details,
    });
  }

  console.error('[EventSphere API Error]', err);
  return sendError(res, {
    status: 500,
    code: 'INTERNAL_ERROR',
    message: env.isProd ? 'An unexpected server error occurred' : err.message || 'Internal server error',
  });
}
