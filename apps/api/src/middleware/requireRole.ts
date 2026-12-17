import type { NextFunction, Request, Response } from 'express';
import type { Role } from '@bengkelkit/shared';
import { AppError } from '../lib/errors.js';

export function requireRole(...allowedRoles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(AppError.unauthorized());
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(AppError.forbidden('Anda tidak memiliki izin untuk mengakses sumber daya ini.'));
    }
    return next();
  };
}
