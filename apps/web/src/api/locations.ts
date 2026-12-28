import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  CreateLocationInput,
  LocationDetail,
  LocationNode,
  UpdateLocationInput,
} from '@bengkelkit/shared';
import { apiRequest } from './client';

export const locationKeys = {
  all: ['locations'] as const,
  tree: ['locations', 'tree'] as const,
  flat: ['locations', 'flat'] as const,
  detail: (id: number) => ['locations', 'detail', id] as const,
};

export function useLocationTree() {
  return useQuery({
    queryKey: locationKeys.tree,
    queryFn: () => apiRequest<LocationNode[]>('/locations'),
  });
}

export function useLocationList() {
  return useQuery({
    queryKey: locationKeys.flat,
    queryFn: () => apiRequest<LocationNode[]>('/locations?flat=true'),
    staleTime: 30_000,
  });
}

export function useLocation(id: number | null) {
  return useQuery({
    queryKey: locationKeys.detail(id ?? 0),
    queryFn: () => apiRequest<LocationDetail>(`/locations/${id}`),
    enabled: id !== null,
  });
}

export function useCreateLocation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateLocationInput) =>
      apiRequest<LocationDetail>('/locations', { method: 'POST', body: input }),
    onSuccess: () => qc.invalidateQueries({ queryKey: locationKeys.all }),
  });
}

export function useUpdateLocation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: number; input: UpdateLocationInput }) =>
      apiRequest<LocationDetail>(`/locations/${id}`, { method: 'PATCH', body: input }),
    onSuccess: () => qc.invalidateQueries({ queryKey: locationKeys.all }),
  });
}

export function useDeactivateLocation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) =>
      apiRequest<LocationDetail>(`/locations/${id}/deactivate`, { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: locationKeys.all }),
  });
}
