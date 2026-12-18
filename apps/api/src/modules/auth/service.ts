import crypto from 'node:crypto';
import argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import type {
  AuthUser,
  ChangePasswordInput,
  LoginInput,
  Theme,
  UpdateProfileInput,
} from '@bengkelkit/shared';
import { env } from '../../lib/env.js';
import { AppError } from '../../lib/errors.js';
import { prisma } from '../../lib/prisma.js';

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function generateRefreshToken(): string {
  return crypto.randomBytes(48).toString('hex');
}

function parseDurationMs(ttl: string): number {
  const match = /^(\d+)([smhd])$/.exec(ttl.trim());
  if (!match) {
    return 7 * 24 * 60 * 60 * 1000;
  }
  const value = Number(match[1]);
  const unit = match[2];
  switch (unit) {
    case 's':
      return value * 1000;
    case 'm':
      return value * 60 * 1000;
    case 'h':
      return value * 60 * 60 * 1000;
    case 'd':
      return value * 24 * 60 * 60 * 1000;
    default:
      return 7 * 24 * 60 * 60 * 1000;
  }
}

function signAccessToken(userId: number, role: AuthUser['role']): string {
  return jwt.sign({ sub: String(userId), role }, env.JWT_ACCESS_SECRET, {
    expiresIn: env.ACCESS_TOKEN_TTL as jwt.SignOptions['expiresIn'],
  });
}

function toAuthUser(user: {
  id: number;
  name: string;
  email: string;
  username: string | null;
  role: AuthUser['role'];
  isActive: boolean;
  avatarUrl: string | null;
  theme: string;
  lastLoginAt: Date | null;
  createdAt: Date;
}): AuthUser {
  const theme: Theme =
    user.theme === 'light' || user.theme === 'dark' || user.theme === 'system'
      ? user.theme
      : 'system';

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    username: user.username,
    role: user.role,
    isActive: user.isActive,
    avatarUrl: user.avatarUrl,
    theme,
    lastLoginAt: user.lastLoginAt ? user.lastLoginAt.toISOString() : null,
    createdAt: user.createdAt.toISOString(),
  };
}

// Dummy hash argon2 valid yang dibuat saat modul dimuat agar waktu verifikasi sebanding saat user tidak ditemukan
const dummyHashPromise = argon2.hash(crypto.randomBytes(32).toString('hex'));

export async function loginUser(input: LoginInput, ip?: string) {
  const user = await prisma.user.findFirst({
    where: {
      OR: [{ email: input.identifier }, { username: input.identifier }],
    },
  });

  const passwordValid = user
    ? await argon2.verify(user.passwordHash, input.password)
    : await argon2.verify(await dummyHashPromise, input.password).then(() => false);

  if (!user || !passwordValid) {
    throw AppError.unauthorized('Email/username atau password salah.');
  }

  if (!user.isActive) {
    throw AppError.unauthorized('Akun Anda tidak aktif. Hubungi administrator.');
  }

  const rawRefreshToken = generateRefreshToken();
  const tokenHash = hashToken(rawRefreshToken);
  const refreshTtlMs = parseDurationMs(env.REFRESH_TOKEN_TTL);
  const expiresAt = new Date(Date.now() + refreshTtlMs);
  const now = new Date();

  const updatedUser = await prisma.$transaction(async (tx) => {
    await tx.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt,
      },
    });

    const updated = await tx.user.update({
      where: { id: user.id },
      data: { lastLoginAt: now },
    });

    await tx.auditLog.create({
      data: {
        userId: user.id,
        action: 'LOGIN',
        entity: 'User',
        entityId: user.id,
        ip: ip ?? null,
      },
    });

    return updated;
  });

  const accessToken = signAccessToken(updatedUser.id, updatedUser.role);

  return {
    accessToken,
    refreshToken: rawRefreshToken,
    refreshExpiresAt: expiresAt,
    user: toAuthUser(updatedUser),
  };
}

export async function refreshSession(rawRefreshToken: string | undefined) {
  if (!rawRefreshToken) {
    throw AppError.unauthorized('Refresh token tidak ditemukan.');
  }

  const tokenHash = hashToken(rawRefreshToken);
  const existing = await prisma.refreshToken.findUnique({
    where: { tokenHash },
    include: { user: true },
  });

  if (!existing || existing.revokedAt !== null || existing.expiresAt <= new Date()) {
    throw AppError.unauthorized('Sesi refresh tidak valid atau telah kedaluwarsa.');
  }

  if (!existing.user.isActive) {
    throw AppError.unauthorized('Akun Anda tidak aktif.');
  }

  const newRawRefreshToken = generateRefreshToken();
  const newTokenHash = hashToken(newRawRefreshToken);
  const expiresAt = new Date(Date.now() + parseDurationMs(env.REFRESH_TOKEN_TTL));

  await prisma.$transaction(async (tx) => {
    const revoked = await tx.refreshToken.updateMany({
      where: { id: existing.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (revoked.count !== 1) {
      throw AppError.unauthorized('Sesi refresh tidak valid atau telah kedaluwarsa.');
    }
    await tx.refreshToken.create({
      data: {
        userId: existing.userId,
        tokenHash: newTokenHash,
        expiresAt,
      },
    });
  });

  const accessToken = signAccessToken(existing.user.id, existing.user.role);

  return {
    accessToken,
    refreshToken: newRawRefreshToken,
    refreshExpiresAt: expiresAt,
  };
}

export async function logoutUser(
  rawRefreshToken: string | undefined,
  actorUserId?: number,
  ip?: string,
) {
  let userId = actorUserId;

  if (rawRefreshToken) {
    const tokenHash = hashToken(rawRefreshToken);
    const existing = await prisma.refreshToken.findUnique({
      where: { tokenHash },
    });

    if (existing) {
      userId = userId ?? existing.userId;
      if (existing.revokedAt === null) {
        await prisma.refreshToken.update({
          where: { id: existing.id },
          data: { revokedAt: new Date() },
        });
      }
    }
  }

  if (userId) {
    await prisma.auditLog.create({
      data: {
        userId,
        action: 'LOGOUT',
        entity: 'User',
        entityId: userId,
        ip: ip ?? null,
      },
    });
  }
}

export async function getMe(userId: number): Promise<AuthUser> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    throw AppError.notFound('Pengguna tidak ditemukan.');
  }
  return toAuthUser(user);
}

export async function updateMe(userId: number, input: UpdateProfileInput): Promise<AuthUser> {
  const updated = await prisma.user.update({
    where: { id: userId },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.avatarUrl !== undefined ? { avatarUrl: input.avatarUrl } : {}),
      ...(input.theme !== undefined ? { theme: input.theme } : {}),
    },
  });
  return toAuthUser(updated);
}

export async function changePassword(
  userId: number,
  input: ChangePasswordInput,
  ip?: string,
) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    throw AppError.notFound('Pengguna tidak ditemukan.');
  }

  const valid = await argon2.verify(user.passwordHash, input.currentPassword);
  if (!valid) {
    throw AppError.badRequest('Password saat ini salah.');
  }

  const newHash = await argon2.hash(input.newPassword);

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: userId },
      data: { passwordHash: newHash },
    });

    // Cabut semua refresh token aktif agar sesi lain harus login ulang
    await tx.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    await tx.auditLog.create({
      data: {
        userId,
        action: 'CHANGE_PASSWORD',
        entity: 'User',
        entityId: userId,
        ip: ip ?? null,
      },
    });
  });
}
