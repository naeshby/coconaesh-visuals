/**
 * The response envelope used by every API endpoint.
 *
 *   success: { success: true, data }
 *   failure: { success: false, error: { code, message } }
 *
 * A failure may also carry `data` when the body is still useful to the
 * caller (for example the health report that accompanies a 503).
 */
export interface ApiErrorBody {
  code: string;
  message: string;
}

export interface ApiSuccess<T> {
  success: true;
  data: T;
}

export interface ApiFailure<TData = undefined> {
  success: false;
  error: ApiErrorBody;
  data?: TData;
}

export type ApiEnvelope<TData, TFailureData = undefined> =
  | ApiSuccess<TData>
  | ApiFailure<TFailureData>;