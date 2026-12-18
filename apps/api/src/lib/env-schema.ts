import { z } from 'zod';

const trustProxySchema = z
  .string()
  .default('false')
  .transform((val, ctx): boolean | number => {
    const trimmed = val.trim().toLowerCase();
    if (trimmed === 'false') return false;
    if (trimmed === 'true') return true;
    if (/^\d+$/.test(trimmed)) {
      return Number(trimmed);
    }
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'TRUST_PROXY harus berupa "false", "true", atau bilangan bulat non-negatif (jumlah hop)',
    });
    return z.NEVER;
  });

export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(3000),
    DATABASE_URL: z.string().min(1, 'DATABASE_URL wajib diisi'),
    JWT_ACCESS_SECRET: z
      .string()
      .min(32, 'JWT_ACCESS_SECRET minimal 32 karakter'),
    ACCESS_TOKEN_TTL: z.string().default('15m'),
    REFRESH_TOKEN_TTL: z.string().default('7d'),
    APP_URL: z.string().url('APP_URL harus berupa URL valid').default('http://localhost:5173'),
    TRUST_PROXY: trustProxySchema,
    UPLOAD_DIR: z.string().default('./uploads'),
    MAX_UPLOAD_MB: z.coerce.number().positive().default(5),
    TZ: z.string().default('Asia/Jakarta'),
  })
  .superRefine((data, ctx) => {
    if (
      data.NODE_ENV === 'production' &&
      /(ganti-dengan|changeme)/i.test(data.JWT_ACCESS_SECRET)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['JWT_ACCESS_SECRET'],
        message: 'JWT_ACCESS_SECRET tidak boleh menggunakan nilai placeholder di mode production',
      });
    }
  });

export type AppEnv = z.infer<typeof envSchema>;

export function parseEnv(rawEnv: Record<string, string | undefined>) {
  return envSchema.safeParse(rawEnv);
}

export function assertSeedPasswordNotPlaceholder(
  nodeEnv: string | undefined,
  password: string,
): void {
  if (
    nodeEnv === 'production' &&
    (password === 'Admin123!ChangeMe' || /(ganti-dengan|changeme)/i.test(password))
  ) {
    throw new Error(
      'ADMIN_INITIAL_PASSWORD tidak boleh menggunakan nilai placeholder di mode production.',
    );
  }
}
