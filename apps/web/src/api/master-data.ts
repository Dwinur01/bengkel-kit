import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  CategoryDto,
  CreateCategoryInput,
  CreateProjectInput,
  CreateUnitInput,
  ProjectDto,
  UnitDto,
  UpdateCategoryInput,
  UpdateProjectInput,
} from '@bengkelkit/shared';
import { apiRequest } from './client';

export const masterKeys = {
  categories: ['categories'] as const,
  units: ['units'] as const,
  projects: ['projects'] as const,
};

export function useCategories() {
  return useQuery({
    queryKey: masterKeys.categories,
    queryFn: () => apiRequest<CategoryDto[]>('/categories'),
    staleTime: 60_000,
  });
}

export function useUnits() {
  return useQuery({
    queryKey: masterKeys.units,
    queryFn: () => apiRequest<UnitDto[]>('/units'),
    staleTime: 60_000,
  });
}

export function useProjects() {
  return useQuery({
    queryKey: masterKeys.projects,
    queryFn: () => apiRequest<ProjectDto[]>('/projects'),
    staleTime: 60_000,
  });
}

export function useCreateCategory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateCategoryInput) =>
      apiRequest<CategoryDto>('/categories', { method: 'POST', body: input }),
    onSuccess: () => qc.invalidateQueries({ queryKey: masterKeys.categories }),
  });
}

export function useUpdateCategory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: number; input: UpdateCategoryInput }) =>
      apiRequest<CategoryDto>(`/categories/${id}`, { method: 'PATCH', body: input }),
    onSuccess: () => qc.invalidateQueries({ queryKey: masterKeys.categories }),
  });
}

export function useCreateUnit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateUnitInput) =>
      apiRequest<UnitDto>('/units', { method: 'POST', body: input }),
    onSuccess: () => qc.invalidateQueries({ queryKey: masterKeys.units }),
  });
}

export function useCreateProject() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateProjectInput) =>
      apiRequest<ProjectDto>('/projects', { method: 'POST', body: input }),
    onSuccess: () => qc.invalidateQueries({ queryKey: masterKeys.projects }),
  });
}

export function useUpdateProject() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: number; input: UpdateProjectInput }) =>
      apiRequest<ProjectDto>(`/projects/${id}`, { method: 'PATCH', body: input }),
    onSuccess: () => qc.invalidateQueries({ queryKey: masterKeys.projects }),
  });
}
