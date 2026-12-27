export function sendSuccess(res, { message = 'Success', data = null, meta = null, status = 200 } = {}) {
  const payload = { success: true, message, data };
  if (meta) payload.meta = meta;
  return res.status(status).json(payload);
}

export function sendError(res, { message = 'An error occurred', status = 500, code = 'INTERNAL_ERROR', errors = null } = {}) {
  const payload = { success: false, message, code };
  if (errors) payload.errors = errors;
  return res.status(status).json(payload);
}

export function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

export function parsePagination(queryParams, defaultLimit = 12, maxLimit = 100) {
  const page = Math.max(1, parseInt(queryParams.page, 10) || 1);
  const limit = Math.min(maxLimit, Math.max(1, parseInt(queryParams.limit, 10) || defaultLimit));
  const offset = (page - 1) * limit;
  return { page, limit, offset };
}

export function buildPaginationMeta(total, page, limit) {
  return {
    total: Number(total),
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(Number(total) / limit)),
    hasNext: page * limit < Number(total),
    hasPrev: page > 1,
  };
}
