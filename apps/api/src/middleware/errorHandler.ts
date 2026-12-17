import type { NextFunction, Request, Response } from 'express';
import type { ApiErrorPayload } from '@bengkelkit/shared';
import { AppError } from '../lib/errors.js';
import { logger } from '../lib/logger.js';

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
) {
  if (err instanceof AppError) {
    const payload: ApiErrorPayload = {
      error: {
        code: err.code,
        message: err.message,
        ...(err.details !== undefined ? { details: err.details } : {}),
      },
    };
    return res.status(err.statusCode).json(payload);
  }

  // Tangani JSON syntax error dari express.json()
  if (err instanceof SyntaxError && 'body' in err) {
    const payload: ApiErrorPayload = {
      error: {
        code: 'BAD_REQUEST',
        message: 'Format JSON tidak valid.',
      },
    };
    return res.status(400).json(payload);
  }

  logger.error(
    {
      err,
      requestId: req.requestId,
      method: req.method,
      path: req.originalUrl,
    },
    'Unhandled error',
  );

  const payload: ApiErrorPayload = {
    error: {
      code: 'INTERNAL',
      message: 'Terjadi kesalahan pada server.',
    },
  };
  return res.status(500).json(payload);
}

export function notFoundHandler(_req: Request, _res: Response, next: NextFunction) {
  next(AppError.notFound('Endpoint tidak ditemukan.'));
}
