import type { ApiErrorCode } from '@bengkelkit/shared';

export class AppError extends Error {
  public readonly code: ApiErrorCode;
  public readonly statusCode: number;
  public readonly details?: unknown;

  constructor(
    code: ApiErrorCode,
    statusCode: number,
    message: string,
    details?: unknown,
  ) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
  }

  static badRequest(message: string, details?: unknown) {
    return new AppError('BAD_REQUEST', 400, message, details);
  }

  static unauthorized(message = 'Sesi tidak valid atau telah kedaluwarsa.') {
    return new AppError('UNAUTHORIZED', 401, message);
  }

  static forbidden(message = 'Anda tidak memiliki izin untuk aksi ini.') {
    return new AppError('FORBIDDEN', 403, message);
  }

  static notFound(message = 'Data tidak ditemukan.') {
    return new AppError('NOT_FOUND', 404, message);
  }

  static validation(message = 'Data yang dikirim tidak valid.', details?: unknown) {
    return new AppError('VALIDATION_ERROR', 422, message, details);
  }

  static rateLimited(message = 'Terlalu banyak percobaan. Silakan coba lagi nanti.') {
    return new AppError('RATE_LIMITED', 429, message);
  }
}
