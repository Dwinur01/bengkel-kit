import { z } from 'zod';

export const RoleSchema = z.enum(['ADMIN', 'PETUGAS', 'ANGGOTA']);
export type Role = z.infer<typeof RoleSchema>;

export const ThemeSchema = z.enum(['light', 'dark', 'system']);
export type Theme = z.infer<typeof ThemeSchema>;

export const loginSchema = z.object({
  identifier: z.string().trim().min(1, 'Email atau username wajib diisi').max(160),
  password: z.string().min(1, 'Password wajib diisi').max(200),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const updateProfileSchema = z
  .object({
    name: z.string().trim().min(2, 'Nama minimal 2 karakter').max(120).optional(),
    avatarUrl: z.string().trim().url('URL avatar tidak valid').max(255).nullable().optional(),
    theme: ThemeSchema.optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Minimal satu kolom harus diisi',
  });
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Password saat ini wajib diisi'),
    newPassword: z
      .string()
      .min(8, 'Password baru minimal 8 karakter')
      .max(128, 'Password baru maksimal 128 karakter'),
  })
  .refine((data) => data.currentPassword !== data.newPassword, {
    message: 'Password baru tidak boleh sama dengan password saat ini',
    path: ['newPassword'],
  });
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  username: string | null;
  role: Role;
  isActive: boolean;
  avatarUrl: string | null;
  theme: Theme;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface LoginResponse {
  accessToken: string;
  user: AuthUser;
}

export interface RefreshResponse {
  accessToken: string;
}
