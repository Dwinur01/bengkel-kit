import type { ScanResult, UserOption } from '@bengkelkit/shared';
import { useQuery } from '@tanstack/react-query';
import { apiRequest } from './client';

export function resolveScanCode(code: string) {
  return apiRequest<ScanResult>(`/scan/resolve?code=${encodeURIComponent(code)}`);
}

/** Daftar ringkas pengguna aktif untuk pemilih pengambil (hanya Admin/Petugas yang boleh memanggil). */
export function useUserOptions(enabled: boolean) {
  return useQuery({
    queryKey: ['users', 'options'],
    queryFn: () => apiRequest<UserOption[]>('/users'),
    enabled,
    staleTime: 60_000,
  });
}
