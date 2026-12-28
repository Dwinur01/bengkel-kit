import { Router } from 'express';
import { listUsersQuerySchema, type UserOption } from '@bengkelkit/shared';
import { asyncHandler } from '../../lib/asyncHandler.js';
import { prisma } from '../../lib/prisma.js';
import { authenticate } from '../../middleware/auth.js';
import { requireRole } from '../../middleware/requireRole.js';
import { validate } from '../../middleware/validate.js';

export const usersRouter = Router();
usersRouter.use(authenticate);

/**
 * Daftar ringkas pengguna aktif untuk pemilih "pengambil" (API.md bagian 3, peran P).
 * Pengelolaan pengguna lengkap menyusul di Fase 4.
 */
usersRouter.get(
  '/',
  requireRole('ADMIN', 'PETUGAS'),
  validate(listUsersQuerySchema, 'query'),
  asyncHandler(async (req, res) => {
    const { q } = req.query as { q?: string };
    const rows = await prisma.user.findMany({
      where: {
        isActive: true,
        ...(q ? { OR: [{ name: { contains: q } }, { email: { contains: q } }] } : {}),
      },
      orderBy: { name: 'asc' },
      take: 100,
      select: { id: true, name: true, role: true },
    });
    const data: UserOption[] = rows;
    res.json({ data });
  }),
);
