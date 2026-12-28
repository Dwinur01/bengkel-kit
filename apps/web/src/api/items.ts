import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  CreateItemInput,
  ItemDetail,
  ItemListEntry,
  Paginated,
  UpdateItemInput,
} from '@bengkelkit/shared';
import { apiBlob, apiRequest, apiRequestPaged } from './client';

export interface ItemListParams {
  page: number;
  pageSize: number;
  q: string;
  categoryId: string;
  kind: string;
  locationId: string;
  stockStatus: string;
  isActive: string;
  sort: string;
}

export const itemKeys = {
  all: ['items'] as const,
  list: (params: ItemListParams) => ['items', 'list', params] as const,
  detail: (id: number) => ['items', 'detail', id] as const,
};

export function buildItemQueryString(params: ItemListParams): string {
  const search = new URLSearchParams();
  search.set('page', String(params.page));
  search.set('pageSize', String(params.pageSize));
  search.set('sort', params.sort);
  search.set('isActive', params.isActive);
  for (const key of ['q', 'categoryId', 'kind', 'locationId', 'stockStatus'] as const) {
    if (params[key]) search.set(key, params[key]);
  }
  return search.toString();
}

export function useItems(params: ItemListParams) {
  return useQuery({
    queryKey: itemKeys.list(params),
    queryFn: () => apiRequestPaged<Paginated<ItemListEntry>>(`/items?${buildItemQueryString(params)}`),
    placeholderData: keepPreviousData,
  });
}

export function useItem(id: number | null) {
  return useQuery({
    queryKey: itemKeys.detail(id ?? 0),
    queryFn: () => apiRequest<ItemDetail>(`/items/${id}`),
    enabled: id !== null,
  });
}

export function checkItemCode(code: string, excludeId?: number) {
  const search = new URLSearchParams({ code });
  if (excludeId) search.set('excludeId', String(excludeId));
  return apiRequest<{ available: boolean }>(`/items/check-code?${search.toString()}`);
}

export function useCreateItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateItemInput) =>
      apiRequest<ItemDetail>('/items', { method: 'POST', body: input }),
    onSuccess: () => qc.invalidateQueries({ queryKey: itemKeys.all }),
  });
}

export function useUpdateItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: number; input: UpdateItemInput }) =>
      apiRequest<ItemDetail>(`/items/${id}`, { method: 'PATCH', body: input }),
    onSuccess: () => qc.invalidateQueries({ queryKey: itemKeys.all }),
  });
}

export function useDeactivateItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => apiRequest<ItemDetail>(`/items/${id}/deactivate`, { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: itemKeys.all }),
  });
}

export function uploadItemPhoto(id: number, file: File) {
  const form = new FormData();
  form.append('photo', file);
  return apiRequest<ItemDetail>(`/items/${id}/photo`, { method: 'POST', body: form });
}

export type QrTarget = { kind: 'items' | 'locations'; id: number };

export function fetchQrBlob(target: QrTarget, download = false) {
  return apiBlob(`/${target.kind}/${target.id}/qr${download ? '?download=1' : ''}`);
}
