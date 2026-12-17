import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { loginSchema, type LoginInput } from '@bengkelkit/shared';
import { Eye, EyeOff, Lock, User, Wrench } from 'lucide-react';
import { ApiClientError } from '../api/client';
import { Button, Input } from '../components/ui';
import { useAuth } from '../hooks/useAuth';

export function LoginPage() {
  const { isAuthenticated, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const fromPath = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname ?? '/';

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      identifier: '',
      password: '',
    },
  });

  if (isAuthenticated) {
    return <Navigate to={fromPath} replace />;
  }

  const onSubmit = async (values: LoginInput) => {
    setServerError(null);
    try {
      await login(values);
      navigate(fromPath, { replace: true });
    } catch (err) {
      if (err instanceof ApiClientError) {
        setServerError(err.message);
      } else {
        setServerError('Tidak dapat terhubung ke server. Periksa koneksi Anda.');
      }
    }
  };

  return (
    <div className="grid min-h-screen bg-background lg:grid-cols-2">
      {/* Kolom Kiri (Desktop) */}
      <div className="hidden lg:flex flex-col justify-between border-r border-outline bg-surface-variant p-10">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <Wrench className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="text-xl font-bold text-foreground">BengkelKit</span>
        </div>

        <div className="max-w-md space-y-4">
          <h1 className="text-3xl font-semibold leading-tight text-foreground">
            Sistem Inventaris Workshop yang Cepat &amp; Terlacak
          </h1>
          <p className="text-sm leading-relaxed text-foreground-muted">
            Kelola barang habis pakai, alat pinjaman, lokasi rak bertingkat, dan riwayat keluar
            masuk workshop dalam satu tempat.
          </p>
        </div>

        <p className="text-xs text-foreground-muted">
          BengkelKit &middot; Fase 0 Fondasi
        </p>
      </div>

      {/* Kolom Kanan / Form Login */}
      <div className="flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-sm space-y-6">
          <div className="flex items-center gap-2.5 lg:hidden">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Wrench className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="text-lg font-bold text-foreground">BengkelKit</span>
          </div>

          <div>
            <h2 className="text-2xl font-semibold text-foreground">Masuk ke BengkelKit</h2>
            <p className="mt-1 text-sm text-foreground-muted">
              Gunakan email atau username akun workshop Anda.
            </p>
          </div>

          {serverError && (
            <div
              role="alert"
              className="rounded-lg border border-danger bg-danger-soft px-4 py-3 text-sm font-medium text-danger-foreground"
            >
              {serverError}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <Input
              label="Email atau Username"
              placeholder="nama@bengkelkit.local"
              autoComplete="username"
              leftAddon={<User className="h-4 w-4" />}
              error={errors.identifier?.message}
              {...register('identifier')}
            />

            <Input
              label="Password"
              type={showPassword ? 'text' : 'password'}
              placeholder="Masukkan password"
              autoComplete="current-password"
              leftAddon={<Lock className="h-4 w-4" />}
              rightAddon={
                <button
                  type="button"
                  aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                  onClick={() => setShowPassword((v) => !v)}
                  className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded text-foreground-muted hover:text-foreground"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              }
              error={errors.password?.message}
              {...register('password')}
            />

            <div className="flex justify-end">
              <button
                type="button"
                className="text-xs font-medium text-primary hover:underline"
                onClick={() =>
                  setServerError('Hubungi Admin workshop untuk mereset password akun Anda.')
                }
              >
                Lupa password?
              </button>
            </div>

            <Button type="submit" className="w-full" size="lg" isLoading={isSubmitting}>
              Masuk
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
