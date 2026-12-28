import type { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { env } from '../../lib/env.js';
import { AppError } from '../../lib/errors.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.MAX_UPLOAD_MB * 1024 * 1024, files: 1 },
});

/** Menerima satu berkas pada field `photo` dan menerjemahkan galat multer ke format API. */
export function photoUpload(req: Request, res: Response, next: NextFunction) {
  upload.single('photo')(req, res, (err: unknown) => {
    if (!err) return next();
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return next(AppError.validation(`Ukuran foto maksimal ${env.MAX_UPLOAD_MB} MB.`));
      }
      return next(AppError.validation('Berkas foto tidak valid.'));
    }
    return next(err);
  });
}
