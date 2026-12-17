import express from 'express';
import request from 'supertest';
import { z } from 'zod';
import { describe, expect, it } from 'vitest';
import { AppError } from '../lib/errors.js';
import { errorHandler } from './errorHandler.js';
import { requireRole } from './requireRole.js';
import { validate } from './validate.js';

describe('API Middleware & Error Contract', () => {
  it('mengembalikan format galat sesuai kontrak { error: { code, message, details } }', async () => {
    const app = express();
    app.use(express.json());
    app.post(
      '/test-validate',
      validate(z.object({ name: z.string().min(3) })),
      (_req, res) => res.json({ data: { ok: true } }),
    );
    app.get('/test-error', () => {
      throw new AppError('INSUFFICIENT_STOCK', 422, 'Stok tidak cukup', { available: '2.000' });
    });
    app.use(errorHandler);

    const valRes = await request(app).post('/test-validate').send({ name: 'a' });
    expect(valRes.status).toBe(422);
    expect(valRes.body.error.code).toBe('VALIDATION_ERROR');
    expect(Array.isArray(valRes.body.error.details)).toBe(true);

    const errRes = await request(app).get('/test-error');
    expect(errRes.status).toBe(422);
    expect(errRes.body).toEqual({
      error: {
        code: 'INSUFFICIENT_STOCK',
        message: 'Stok tidak cukup',
        details: { available: '2.000' },
      },
    });
  });

  it('requireRole menolak peran yang tidak diizinkan dengan 403 FORBIDDEN', async () => {
    const app = express();
    app.use((req, _res, next) => {
      req.user = { id: 2, role: 'PETUGAS', name: 'Budi', email: 'budi@bengkelkit.local' };
      next();
    });
    app.get('/admin-only', requireRole('ADMIN'), (_req, res) => {
      res.json({ data: { ok: true } });
    });
    app.use(errorHandler);

    const res = await request(app).get('/admin-only');
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });
});
