import { Router } from 'express';
import {
  correctTransactionSchema,
  createInSchema,
  createMoveSchema,
  createOutSchema,
  exportTransactionsQuerySchema,
  idParamSchema,
  listTransactionsQuerySchema,
  type ExportTransactionsQuery,
  type ListTransactionsQuery,
} from '@bengkelkit/shared';
import { asyncHandler } from '../../lib/asyncHandler.js';
import { authenticate } from '../../middleware/auth.js';
import { requireRole } from '../../middleware/requireRole.js';
import { validate } from '../../middleware/validate.js';
import * as service from './service.js';

export const transactionsRouter = Router();
transactionsRouter.use(authenticate);

const actorOf = (req: { user?: { id: number; role: service.Actor['role'] } }): service.Actor => ({
  id: req.user!.id,
  role: req.user!.role,
});

transactionsRouter.post(
  '/in',
  requireRole('ADMIN', 'PETUGAS'),
  validate(createInSchema),
  asyncHandler(async (req, res) => {
    res.status(201).json({ data: await service.createIn(req.body, actorOf(req)) });
  }),
);

// Anggota boleh mencatat keluar atas nama sendiri; aturannya dijaga di service.
transactionsRouter.post(
  '/out',
  validate(createOutSchema),
  asyncHandler(async (req, res) => {
    res.status(201).json({ data: await service.createOut(req.body, actorOf(req)) });
  }),
);

transactionsRouter.post(
  '/move',
  requireRole('ADMIN', 'PETUGAS'),
  validate(createMoveSchema),
  asyncHandler(async (req, res) => {
    res.status(201).json({ data: await service.createMove(req.body, actorOf(req)) });
  }),
);

// Harus sebelum "/:id" agar "export" tidak dianggap id.
transactionsRouter.get(
  '/export',
  requireRole('ADMIN', 'PETUGAS'),
  validate(exportTransactionsQuerySchema, 'query'),
  asyncHandler(async (req, res) => {
    const file = await service.exportTransactionsCsv(
      req.query as unknown as ExportTransactionsQuery,
      actorOf(req),
    );
    res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
    res.type('text/csv; charset=utf-8').send(file.content);
  }),
);

transactionsRouter.get(
  '/',
  validate(listTransactionsQuerySchema, 'query'),
  asyncHandler(async (req, res) => {
    res.json(await service.listTransactions(req.query as unknown as ListTransactionsQuery, actorOf(req)));
  }),
);

transactionsRouter.get(
  '/:id',
  validate(idParamSchema, 'params'),
  asyncHandler(async (req, res) => {
    res.json({ data: await service.getTransaction(Number(req.params.id), actorOf(req)) });
  }),
);

transactionsRouter.post(
  '/:id/correct',
  requireRole('ADMIN'),
  validate(idParamSchema, 'params'),
  validate(correctTransactionSchema),
  asyncHandler(async (req, res) => {
    res
      .status(201)
      .json({ data: await service.correctTransaction(Number(req.params.id), req.body, actorOf(req)) });
  }),
);
