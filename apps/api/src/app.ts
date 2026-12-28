import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { env } from './lib/env.js';
import { getUploadRoot, UPLOADS_URL_PREFIX } from './lib/uploads.js';
import { logger } from './lib/logger.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { generalRateLimiter } from './middleware/rateLimit.js';
import { requestIdMiddleware } from './middleware/requestId.js';
import { authRouter } from './modules/auth/routes.js';
import { itemsRouter } from './modules/items/routes.js';
import { locationsRouter } from './modules/locations/routes.js';
import { scanRouter } from './modules/scan/routes.js';
import { transactionsRouter } from './modules/transactions/routes.js';
import { usersRouter } from './modules/users/routes.js';
import { categoriesRouter, projectsRouter, unitsRouter } from './modules/master-data/routes.js';
import { healthRouter } from './modules/health/routes.js';

export function createApp() {
  const app = express();

  app.set('trust proxy', env.TRUST_PROXY);
  app.use(requestIdMiddleware);
  app.use(helmet());
  app.use(
    cors({
      origin: env.APP_URL,
      credentials: true,
    }),
  );
  app.use(cookieParser());
  app.use(express.json({ limit: '1mb' }));

  if (env.NODE_ENV !== 'test') {
    app.use(
      pinoHttp({
        logger,
        genReqId: (req) => (req as express.Request).requestId ?? '',
      }),
    );
  }

  // Foto barang: nama berkas acak (tidak dapat ditebak). Web dan API berbeda origin saat
  // pengembangan, sehingga CORP dilonggarkan hanya untuk rute ini (helmet bawaan: same-origin).
  app.use(
    UPLOADS_URL_PREFIX,
    (_req, res, next) => {
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      next();
    },
    express.static(getUploadRoot(), { index: false, dotfiles: 'deny', maxAge: '7d', immutable: true }),
  );

  app.use('/api/v1', generalRateLimiter);
  app.use('/api/v1/health', healthRouter);
  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/categories', categoriesRouter);
  app.use('/api/v1/units', unitsRouter);
  app.use('/api/v1/projects', projectsRouter);
  app.use('/api/v1/locations', locationsRouter);
  app.use('/api/v1/items', itemsRouter);
  app.use('/api/v1/transactions', transactionsRouter);
  app.use('/api/v1/scan', scanRouter);
  app.use('/api/v1/users', usersRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
