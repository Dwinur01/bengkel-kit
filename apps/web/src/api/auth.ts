import type {
  AuthUser,
  ChangePasswordInput,
  LoginInput,
  LoginResponse,
  UpdateProfileInput,
} from '@bengkelkit/shared';
import { apiRequest } from './client';

export function loginApi(input: LoginInput) {
  return apiRequest<LoginResponse>('/auth/login', {
    method: 'POST',
    body: input,
    skipAuthRefresh: true,
  });
}

export function logoutApi() {
  return apiRequest<{ message: string }>('/auth/logout', {
    method: 'POST',
    skipAuthRefresh: true,
  });
}

export function getMeApi() {
  return apiRequest<AuthUser>('/auth/me');
}

export function updateMeApi(input: UpdateProfileInput) {
  return apiRequest<AuthUser>('/auth/me', {
    method: 'PATCH',
    body: input,
  });
}

export function changePasswordApi(input: ChangePasswordInput) {
  return apiRequest<{ message: string }>('/auth/change-password', {
    method: 'POST',
    body: input,
  });
}
