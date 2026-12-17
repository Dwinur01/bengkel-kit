import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import type { Role } from '@bengkelkit/shared';
import { env } from '../lib/env.js';
import { AppError } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';

export interface AccessTokenPayload {
  sub: string;
  role: Role;
}

export interface AuthenticatedUser {
  id: number;
  role: Role;
  name: string;
  email: string;
}

declare module 'express-serve-static-core' {
  interface Request {
    user?: AuthenticatedUser;
  }
}

export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  const header = req.header('authorization');
  if (!header || !header.startsWith('Bearer ')) {
    return next(AppError.unauthorized('Token akses diperlukan.'));
  }

  const token = header.slice('Bearer '.length).trim();
  if (!token) {
    return next(AppError.unauthorized('Token akses tidak valid.'));
  }

  try {
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessTokenPayload;
    const userId = Number(decoded.sub);
    if (!Number.isInteger(userId) || userId <= 0) {
      return next(AppError.unauthorized('Token akses tidak valid.'));
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, role: true, name: true, email: true, isActive: true },
    });

    if (!user || !user.isActive) {
      return next(AppError.unauthorized('Akun tidak aktif atau tidak ditemukan.'));
    }

    req.user = {
      id: user.id,
      role: user.role,
      name: user.name,
      email: user.email,
    };
    return next();
  } catch {
    return next(AppError.unauthorized('Token akses tidak valid atau kedaluwarsa.'));
  }
}
