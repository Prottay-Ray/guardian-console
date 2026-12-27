import { ApiError, hasCode } from '@/api/errors';

/** The page shows the current state after this, so there is something new to decide about. */
export function explainStale(error: unknown): unknown {
  return error instanceof ApiError && hasCode(error, 'STALE_EDIT', 'NOT_FOUND')
    ? new ApiError({
        code: error.code,
        status: error.status,
        message:
          'Someone else changed this setting in the meantime, so nothing was changed. The page now shows the current state.',
      })
    : error;
}
