import type { NextFunction, Request, Response } from 'express';
import type { ChangePasswordInput, LoginInput, UpdateProfileInput } from '@bengkelkit/shared';
import { env } from '../../lib/env.js';
import * as authService from './service.js';

const REFRESH_COOKIE_NAME = 'refreshToken';

function getRefreshCookieOptions(expiresAt?: Date) {
  return {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'strict' as const,
    path: '/api/v1/auth',
    ...(expiresAt ? { expires: expiresAt } : {}),
  };
}

export async function login(req: Request, res: Response, next: NextFunction) {
  try {
    const input = req.body as LoginInput;
    const result = await authService.loginUser(input, req.ip);
    res.cookie(
      REFRESH_COOKIE_NAME,
      result.refreshToken,
      getRefreshCookieOptions(result.refreshExpiresAt),
    );
    res.json({
      data: {
        accessToken: result.accessToken,
        user: result.user,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function refresh(req: Request, res: Response, next: NextFunction) {
  try {
    const rawToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
    const result = await authService.refreshSession(rawToken);
    res.cookie(
      REFRESH_COOKIE_NAME,
      result.refreshToken,
      getRefreshCookieOptions(result.refreshExpiresAt),
    );
    res.json({
      data: {
        accessToken: result.accessToken,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function logout(req: Request, res: Response, next: NextFunction) {
  try {
    const rawToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
    await authService.logoutUser(rawToken, req.user?.id, req.ip);
    res.clearCookie(REFRESH_COOKIE_NAME, getRefreshCookieOptions());
    res.json({
      data: {
        message: 'Berhasil keluar.',
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function me(req: Request, res: Response, next: NextFunction) {
  try {
    const user = await authService.getMe(req.user!.id);
    res.json({ data: user });
  } catch (err) {
    next(err);
  }
}

export async function updateMe(req: Request, res: Response, next: NextFunction) {
  try {
    const input = req.body as UpdateProfileInput;
    const user = await authService.updateMe(req.user!.id, input);
    res.json({ data: user });
  } catch (err) {
    next(err);
  }
}

export async function changePassword(req: Request, res: Response, next: NextFunction) {
  try {
    const input = req.body as ChangePasswordInput;
    await authService.changePassword(req.user!.id, input, req.ip);
    res.clearCookie(REFRESH_COOKIE_NAME, getRefreshCookieOptions());
    res.json({
      data: {
        message: 'Password berhasil diubah. Silakan login kembali.',
      },
    });
  } catch (err) {
    next(err);
  }
}
