import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { loginRateLimiter } from '../../middleware/rateLimit.js';
import { validate } from '../../middleware/validate.js';
import * as controller from './controller.js';
import { changePasswordSchema, loginSchema, updateProfileSchema } from './schema.js';

export const authRouter = Router();

authRouter.post('/login', loginRateLimiter, validate(loginSchema), controller.login);
authRouter.post('/refresh', controller.refresh);
authRouter.post('/logout', controller.logout);
authRouter.get('/me', authenticate, controller.me);
authRouter.patch('/me', authenticate, validate(updateProfileSchema), controller.updateMe);
authRouter.post(
  '/change-password',
  authenticate,
  validate(changePasswordSchema),
  controller.changePassword,
);
