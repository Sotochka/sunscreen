import type { MembershipStatus } from '../../shared/access';
import { t } from '../../shared/i18n';
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string,
    public membershipStatus?: MembershipStatus | 'unregistered',
  ) {
    super(message);
  }
}
let accessFailure: ((error: ApiError) => void) | undefined;
export function onAccessFailure(handler: (error: ApiError) => void) {
  accessFailure = handler;
}
export async function api<T>(
  path: string,
  options?: { method?: string; body?: unknown },
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method: options?.method ?? 'GET',
      redirect: 'manual',
      headers:
        options?.body === undefined
          ? {}
          : { 'Content-Type': 'application/json' },
      body:
        options?.body === undefined ? undefined : JSON.stringify(options.body),
    });
  } catch {
    throw new ApiError(t('Could not connect. Please try again.'), 0);
  }
  if (
    response.type === 'opaqueredirect' ||
    response.redirected ||
    (response.status >= 300 && response.status < 400) ||
    !response.headers.get('content-type')?.includes('application/json')
  ) {
    const error = new ApiError(
      t('Your session expired. Please sign in again.'),
      401,
      'AUTH_REQUIRED',
    );
    accessFailure?.(error);
    throw error;
  }
  let data: T & {
    error?: string;
    code?: string;
    status?: MembershipStatus | 'unregistered';
  };
  try {
    data = await response.json();
  } catch {
    throw new ApiError(
      t('Something went wrong saving your family table. Please try again.'),
      response.status,
    );
  }
  if (!response.ok) {
    const error = new ApiError(
      data.error ?? t('Could not connect. Please try again.'),
      response.status,
      data.code,
      data.status,
    );
    if (response.status === 401 || data.code === 'MEMBERSHIP_REQUIRED')
      accessFailure?.(error);
    throw error;
  }
  return data;
}
