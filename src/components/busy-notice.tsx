import type { ApiError } from '@/api/errors';
import { Button } from './ui/button';
import { Notice } from './ui/notice';
import { useMustWait } from './use-must-wait';

interface BusyNoticeProps {
  error: ApiError;
  /** Missing when a button of the dialog does it. */
  retry?: { label: string; onRetry: () => void };
}

/** The server has too much to do. Nobody made a mistake, so this does not look like one. */
export function BusyNotice({ error, retry }: BusyNoticeProps) {
  const mustWait = useMustWait(error);
  return (
    <div role="status">
      <Notice
        action={
          retry && (
            <Button size="sm" pending={mustWait} onClick={retry.onRetry}>
              {retry.label}
            </Button>
          )
        }
      >
        {error.message}.
      </Notice>
    </div>
  );
}
