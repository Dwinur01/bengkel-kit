import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  CorrectTransactionInput,
  CreateInInput,
  CreateMoveInput,
  CreateOutInput,
  Paginated,
  PaginatedItemHistory,
  TransactionDetail,
  TransactionListEntry,
  TransactionResult,
} from '@bengkelkit/shared';
import { apiBlob, apiRequest, apiRequestPaged } from './client';

export interface TransactionFilters {
  from: string;
  to: string;
  type: string;
  itemId: string;
  actorId: string;
  locationId: string;
  projectId: string;
  q: string;
}

export interface TransactionListParams extends TransactionFilters {
  page: number;
  pageSize: number;
}

export const trxKeys = {
  all: ['transactions'] as const,
  list: (p: TransactionListParams) => ['transactions', 'list', p] as const,
  detail: (id: number) => ['transactions', 'detail', id] as const,
  history: (itemId: number, page: number) => ['items', 'history', itemId, page] as const,
};

const FILTER_KEYS = ['from', 'to', 'type', 'itemId', 'actorId', 'locationId', 'projectId', 'q'] as const;

export function buildFilterQuery(filters: TransactionFilters): URLSearchParams {
  const search = new URLSearchParams();
  for (const key of FILTER_KEYS) if (filters[key]) search.set(key, filters[key]);
  return search;
}

export function useTransactions(params: TransactionListParams) {
  return useQuery({
    queryKey: trxKeys.list(params),
    queryFn: () => {
      const search = buildFilterQuery(params);
      search.set('page', String(params.page));
      search.set('pageSize', String(params.pageSize));
      return apiRequestPaged<Paginated<TransactionListEntry>>(`/transactions?${search.toString()}`);
    },
    placeholderData: keepPreviousData,
  });
}

export function useTransaction(id: number | null) {
  return useQuery({
    queryKey: trxKeys.detail(id ?? 0),
    queryFn: () => apiRequest<TransactionDetail>(`/transactions/${id}`),
    enabled: id !== null,
  });
}

export function useItemHistory(itemId: number, page: number) {
  return useQuery({
    queryKey: trxKeys.history(itemId, page),
    queryFn: () => apiRequestPaged<PaginatedItemHistory>(`/items/${itemId}/history?page=${page}&pageSize=10`),
    placeholderData: keepPreviousData,
  });
}

/** Stok berubah di banyak tempat sekaligus, jadi semua cache terkait ikut dibatalkan. */
function useInvalidateStock() {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ['transactions'] }),
      qc.invalidateQueries({ queryKey: ['items'] }),
      qc.invalidateQueries({ queryKey: ['locations'] }),
    ]);
}

export function useCreateIn() {
  const invalidate = useInvalidateStock();
  return useMutation({
    mutationFn: (input: CreateInInput) =>
      apiRequest<TransactionResult>('/transactions/in', { method: 'POST', body: input }),
    onSuccess: invalidate,
  });
}

export function useCreateOut() {
  const invalidate = useInvalidateStock();
  return useMutation({
    mutationFn: (input: CreateOutInput) =>
      apiRequest<TransactionResult>('/transactions/out', { method: 'POST', body: input }),
    onSuccess: invalidate,
  });
}

export function useCreateMove() {
  const invalidate = useInvalidateStock();
  return useMutation({
    mutationFn: (input: CreateMoveInput) =>
      apiRequest<TransactionResult>('/transactions/move', { method: 'POST', body: input }),
    onSuccess: invalidate,
  });
}

export function useCorrectTransaction() {
  const invalidate = useInvalidateStock();
  return useMutation({
    mutationFn: ({ id, input }: { id: number; input: CorrectTransactionInput }) =>
      apiRequest<TransactionResult>(`/transactions/${id}/correct`, { method: 'POST', body: input }),
    onSuccess: invalidate,
  });
}

/** Mengunduh CSV sesuai filter aktif (butuh header Authorization, jadi lewat fetch + blob). */
export async function downloadTransactionsCsv(filters: TransactionFilters) {
  const search = buildFilterQuery(filters);
  search.set('format', 'csv');
  const blob = await apiBlob(`/transactions/export?${search.toString()}`);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `riwayat-${new Date().toISOString().slice(0, 10).replaceAll('-', '')}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
