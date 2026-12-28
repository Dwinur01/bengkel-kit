import { Router } from 'express';
import { scanQuerySchema, type ScanResult } from '@bengkelkit/shared';
import { asyncHandler } from '../../lib/asyncHandler.js';
import { AppError } from '../../lib/errors.js';
import { prisma } from '../../lib/prisma.js';
import { authenticate } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { getItemDetail } from '../items/service.js';
import { getLocation } from '../locations/service.js';
import { computeScanActions, parseScanCode } from './actions.js';

export const scanRouter = Router();
scanRouter.use(authenticate);

scanRouter.get(
  '/resolve',
  validate(scanQuerySchema, 'query'),
  asyncHandler(async (req, res) => {
    const { code } = req.query as unknown as { code: string };
    const role = req.user!.role;
    const parsed = parseScanCode(code);

    if (parsed.kind !== 'LOCATION') {
      const item = await prisma.item.findFirst({ where: { code: parsed.value }, select: { id: true } });
      if (item) {
        const detail = await getItemDetail(item.id);
        const result: ScanResult = {
          type: 'ITEM',
          item: detail,
          allowedActions: computeScanActions({
            kind: detail.kind,
            isActive: detail.isActive,
            totalStock: detail.totalStock,
            role,
          }),
        };
        return res.json({ data: result });
      }
    }

    if (parsed.kind !== 'ITEM') {
      const location = await prisma.location.findFirst({ where: { code: parsed.value }, select: { id: true } });
      if (location) {
        const result: ScanResult = {
          type: 'LOCATION',
          location: await getLocation(location.id),
          allowedActions: [],
        };
        return res.json({ data: result });
      }
    }

    throw AppError.notFound(`Kode "${parsed.value}" tidak dikenal.`);
  }),
);
