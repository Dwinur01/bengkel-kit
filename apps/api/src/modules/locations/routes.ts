import { Router } from 'express';
import {
  createLocationSchema,
  idParamSchema,
  listLocationsQuerySchema,
  qrQuerySchema,
  updateLocationSchema,
} from '@bengkelkit/shared';
import { asyncHandler } from '../../lib/asyncHandler.js';
import { locationQrPayload, qrFileName, renderQr, type QrFormat } from '../../lib/qr.js';
import { authenticate } from '../../middleware/auth.js';
import { requireRole } from '../../middleware/requireRole.js';
import { validate } from '../../middleware/validate.js';
import * as service from './service.js';

export const locationsRouter = Router();
locationsRouter.use(authenticate);

locationsRouter.get(
  '/',
  validate(listLocationsQuerySchema, 'query'),
  asyncHandler(async (req, res) => {
    const flat = (req.query as { flat?: string }).flat === 'true';
    res.json({ data: await service.listLocations(flat) });
  }),
);

locationsRouter.post(
  '/',
  requireRole('ADMIN', 'PETUGAS'),
  validate(createLocationSchema),
  asyncHandler(async (req, res) => {
    res.status(201).json({ data: await service.createLocation(req.body) });
  }),
);

locationsRouter.get(
  '/:id',
  validate(idParamSchema, 'params'),
  asyncHandler(async (req, res) => {
    res.json({ data: await service.getLocation(Number(req.params.id)) });
  }),
);

locationsRouter.patch(
  '/:id',
  requireRole('ADMIN', 'PETUGAS'),
  validate(idParamSchema, 'params'),
  validate(updateLocationSchema),
  asyncHandler(async (req, res) => {
    res.json({ data: await service.updateLocation(Number(req.params.id), req.body) });
  }),
);

locationsRouter.post(
  '/:id/deactivate',
  requireRole('ADMIN'),
  validate(idParamSchema, 'params'),
  asyncHandler(async (req, res) => {
    res.json({ data: await service.deactivateLocation(Number(req.params.id)) });
  }),
);

locationsRouter.get(
  '/:id/qr',
  requireRole('ADMIN', 'PETUGAS'),
  validate(idParamSchema, 'params'),
  validate(qrQuerySchema, 'query'),
  asyncHandler(async (req, res) => {
    const { format, download } = req.query as { format: QrFormat; download?: string };
    const code = await service.getLocationCode(Number(req.params.id));
    const qr = await renderQr(locationQrPayload(code), format);
    res.setHeader('Cache-Control', 'private, max-age=300');
    if (download) {
      res.setHeader('Content-Disposition', `attachment; filename="${qrFileName(code, format)}"`);
    }
    res.type(qr.contentType).send(qr.body);
  }),
);
