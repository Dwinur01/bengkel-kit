export type ApiErrorCode =
  | 'BAD_REQUEST'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CODE_TAKEN'
  | 'ITEM_ON_LOAN'
  | 'ITEM_IS_TOOL'
  | 'LOCATION_NOT_EMPTY'
  | 'VALIDATION_ERROR'
  | 'INSUFFICIENT_STOCK'
  | 'RATE_LIMITED'
  | 'INTERNAL';

export interface ApiErrorPayload {
  error: {
    code: ApiErrorCode;
    message: string;
    details?: unknown;
  };
}
