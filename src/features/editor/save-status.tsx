import {
  CircleAlert,
  CircleCheck,
  CircleDashed,
  LoaderCircle,
  type LucideIcon,
} from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { Tooltip } from '@/components/ui/tooltip';
import { cn } from '@/lib/cn';
import { formatDateTime } from '@/lib/date-time';
import { useNow } from '@/lib/use-now';
import { useEditorState } from './editor-context';
import { hasUnsavedDraft, type EditorState } from './store/editor-store';

const HOUR = 3_600_000;

interface StatusText {
  text: string;
  detail: string;
  isProblem: boolean;
  Icon?: LucideIcon;
}

/** Tells the autosaved working copy apart from the draft that the user saves. */
function describeSave(state: EditorState, now: number): StatusText {
  const { save, expiresAt, draftVersion } = state;
  switch (save.kind) {
    case 'saving':
      return {
        text: 'Saving…',
        Icon: LoaderCircle,
        detail: 'Your changes are being saved.',
        isProblem: false,
      };
    case 'retrying':
      return {
        text: 'Not saved, retrying',
        detail: `${save.message} Keep this tab open.`,
        isProblem: true,
      };
    case 'rejected':
      return { text: 'Not saved', detail: save.message, isProblem: true };
    case 'saved':
      break;
    default:
      return { text: 'Not saved', detail: 'Saving has stopped.', isProblem: true };
  }
  if (!hasUnsavedDraft(state)) {
    return draftVersion === null
      ? { text: 'No changes yet', detail: 'There is nothing to save.', isProblem: false }
      : {
          text: 'Draft saved',
          Icon: CircleCheck,
          detail: 'The draft contains all your changes.',
          isProblem: false,
        };
  }
  const until = formatDateTime(expiresAt);
  return Date.parse(expiresAt) - now < HOUR
    ? {
        text: 'Save a draft soon',
        detail: `These changes are deleted on ${until} unless you save a draft or keep editing.`,
        isProblem: true,
      }
    : {
        text: 'Changes kept, not in a draft yet',
        Icon: CircleDashed,
        detail: `You can continue with them until ${until}. Save a draft to keep them for good.`,
        isProblem: false,
      };
}

export function SaveStatus() {
  const now = useNow();
  const status = useEditorState(useShallow((state) => describeSave(state, now)));
  const Icon = status.isProblem ? CircleAlert : status.Icon;
  return (
    <Tooltip label={status.detail}>
      {/* A button, so the explanation is available without a mouse. */}
      <button
        type="button"
        className={cn(
          'flex cursor-default items-center gap-1.5 rounded px-1 text-left text-xs max-sm:max-w-32',
          status.isProblem ? 'font-medium text-danger' : 'text-muted',
        )}
      >
        {Icon && (
          <Icon
            className={cn('size-3.5 shrink-0', Icon === LoaderCircle && 'animate-spin')}
            aria-hidden
          />
        )}
        <span role="status">{status.text}</span>
      </button>
    </Tooltip>
  );
}
