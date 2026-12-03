import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import { ERROR_CODES, HTTP_STATUS } from '../constants.js';
import { AppError } from '../errors.js';
import { logger } from '../logger.js';

export const notFoundHandler: RequestHandler = (req, res) => {
  res.status(HTTP_STATUS.NOT_FOUND).json({
    error: { code: ERROR_CODES.NOT_FOUND, message: `Route not found: ${req.method} ${req.path}` },
  });
};

// express.json() throws this for a malformed body; it is the client's fault, not a server bug.
const isBodyParseError = (err: unknown): boolean =>
  typeof err === 'object' && err !== null && 'type' in err && err.type === 'entity.parse.failed';

// Every error leaves the API in the same shape: { error: { code, message } }.
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof AppError) {
    res.status(err.status).json({ error: { code: err.code, message: err.message } });
    return;
  }

  if (err instanceof ZodError) {
    res.status(HTTP_STATUS.BAD_REQUEST).json({
      error: {
        code: ERROR_CODES.VALIDATION,
        message: 'Invalid request',
        details: err.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
      },
    });
    return;
  }

  if (isBodyParseError(err)) {
    res
      .status(HTTP_STATUS.BAD_REQUEST)
      .json({ error: { code: ERROR_CODES.VALIDATION, message: 'Request body is not valid JSON' } });
    return;
  }

  logger.error('Unhandled error', { error: err instanceof Error ? err.message : String(err) });
  // Never leak internals to the client.
  res
    .status(HTTP_STATUS.INTERNAL_SERVER_ERROR)
    .json({ error: { code: ERROR_CODES.INTERNAL, message: 'Something went wrong' } });
};
