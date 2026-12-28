import { Router } from 'express';
import {
  checkCodeQuerySchema,
  createItemSchema,
  idParamSchema,
  listItemsQuerySchema,
  itemHistoryQuerySchema,
  qrQuerySchema,
  updateItemSchema,
  type ListItemsQuery,
} from '@bengkelkit/shared';
import { asyncHandler } from '../../lib/asyncHandler.js';
import { itemQrPayload, qrFileName, renderQr, type QrFormat } from '../../lib/qr.js';
import { authenticate } from '../../middleware/auth.js';
import { requireRole } from '../../middleware/requireRole.js';
import { validate } from '../../middleware/validate.js';
import { listItemHistory } from '../transactions/service.js';
import { photoUpload } from './photoUpload.js';
import * as service from './service.js';

export const itemsRouter = Router();
itemsRouter.use(authenticate);

itemsRouter.get(
  '/',
  validate(listItemsQuerySchema, 'query'),
  asyncHandler(async (req, res) => {
    const result = await service.listItems(req.query as unknown as ListItemsQuery);
    res.json(result);
  }),
);

itemsRouter.post(
  '/',
  requireRole('ADMIN', 'PETUGAS'),
  validate(createItemSchema),
  asyncHandler(async (req, res) => {
    res.status(201).json({ data: await service.createItem(req.body, req.user!.id) });
  }),
);

// Harus sebelum "/:id" agar tidak dianggap sebagai id.
itemsRouter.get(
  '/check-code',
  requireRole('ADMIN', 'PETUGAS'),
  validate(checkCodeQuerySchema, 'query'),
  asyncHandler(async (req, res) => {
    const { code, excludeId } = req.query as unknown as { code: string; excludeId?: number };
    res.json({ data: { available: await service.isCodeAvailable(code, excludeId) } });
  }),
);

itemsRouter.get(
  '/:id',
  validate(idParamSchema, 'params'),
  asyncHandler(async (req, res) => {
    res.json({ data: await service.getItemDetail(Number(req.params.id)) });
  }),
);

itemsRouter.get(
  '/:id/history',
  validate(idParamSchema, 'params'),
  validate(itemHistoryQuerySchema, 'query'),
  asyncHandler(async (req, res) => {
    const query = req.query as unknown as { page: number; pageSize: number };
    res.json(
      await listItemHistory(Number(req.params.id), query, { id: req.user!.id, role: req.user!.role }),
    );
  }),
);

itemsRouter.patch(
  '/:id',
  requireRole('ADMIN', 'PETUGAS'),
  validate(idParamSchema, 'params'),
  validate(updateItemSchema),
  asyncHandler(async (req, res) => {
    res.json({ data: await service.updateItem(Number(req.params.id), req.body) });
  }),
);

itemsRouter.post(
  '/:id/deactivate',
  requireRole('ADMIN'),
  validate(idParamSchema, 'params'),
  asyncHandler(async (req, res) => {
    res.json({ data: await service.deactivateItem(Number(req.params.id)) });
  }),
);

itemsRouter.post(
  '/:id/photo',
  requireRole('ADMIN', 'PETUGAS'),
  validate(idParamSchema, 'params'),
  photoUpload,
  asyncHandler(async (req, res) => {
    res.json({ data: await service.setItemPhoto(Number(req.params.id), req.file?.buffer) });
  }),
);

itemsRouter.get(
  '/:id/qr',
  requireRole('ADMIN', 'PETUGAS'),
  validate(idParamSchema, 'params'),
  validate(qrQuerySchema, 'query'),
  asyncHandler(async (req, res) => {
    const { format, download } = req.query as unknown as { format: QrFormat; download?: string };
    const code = await service.getItemCode(Number(req.params.id));
    const qr = await renderQr(itemQrPayload(code), format);
    res.setHeader('Cache-Control', 'private, max-age=300');
    if (download) {
      res.setHeader('Content-Disposition', `attachment; filename="${qrFileName(code, format)}"`);
    }
    res.type(qr.contentType).send(qr.body);
  }),
);
