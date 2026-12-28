import { Router } from 'express';
import {
  createCategorySchema,
  createProjectSchema,
  createUnitSchema,
  idParamSchema,
  listProjectsQuerySchema,
  updateCategorySchema,
  updateProjectSchema,
} from '@bengkelkit/shared';
import { asyncHandler } from '../../lib/asyncHandler.js';
import { authenticate } from '../../middleware/auth.js';
import { requireRole } from '../../middleware/requireRole.js';
import { validate } from '../../middleware/validate.js';
import * as service from './service.js';

export const categoriesRouter = Router();
categoriesRouter.use(authenticate);
categoriesRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    res.json({ data: await service.listCategories() });
  }),
);
categoriesRouter.post(
  '/',
  requireRole('ADMIN'),
  validate(createCategorySchema),
  asyncHandler(async (req, res) => {
    res.status(201).json({ data: await service.createCategory(req.body) });
  }),
);
categoriesRouter.patch(
  '/:id',
  requireRole('ADMIN'),
  validate(idParamSchema, 'params'),
  validate(updateCategorySchema),
  asyncHandler(async (req, res) => {
    res.json({ data: await service.updateCategory(Number(req.params.id), req.body) });
  }),
);

export const unitsRouter = Router();
unitsRouter.use(authenticate);
unitsRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    res.json({ data: await service.listUnits() });
  }),
);
unitsRouter.post(
  '/',
  requireRole('ADMIN'),
  validate(createUnitSchema),
  asyncHandler(async (req, res) => {
    res.status(201).json({ data: await service.createUnit(req.body) });
  }),
);

export const projectsRouter = Router();
projectsRouter.use(authenticate);
projectsRouter.get(
  '/',
  validate(listProjectsQuerySchema, 'query'),
  asyncHandler(async (req, res) => {
    const active = (req.query as { active?: 'true' | 'false' }).active;
    res.json({ data: await service.listProjects(active === undefined ? undefined : active === 'true') });
  }),
);
projectsRouter.post(
  '/',
  requireRole('ADMIN', 'PETUGAS'),
  validate(createProjectSchema),
  asyncHandler(async (req, res) => {
    res.status(201).json({ data: await service.createProject(req.body) });
  }),
);
projectsRouter.patch(
  '/:id',
  requireRole('ADMIN'),
  validate(idParamSchema, 'params'),
  validate(updateProjectSchema),
  asyncHandler(async (req, res) => {
    res.json({ data: await service.updateProject(Number(req.params.id), req.body) });
  }),
);
