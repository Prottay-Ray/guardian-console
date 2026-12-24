import { Link } from '@tanstack/react-router';
import {
  ArrowLeft,
  CircleAlert,
  CircleCheck,
  CircleDashed,
  Command,
  LoaderCircle,
  Redo2,
  TriangleAlert,
  Undo2,
  type LucideIcon,
} from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { Button } from '@/components/ui/button';
import { Segmented } from '@/components/ui/segmented';
import { TextButton } from '@/components/ui/text-link';
import { Tooltip } from '@/components/ui/tooltip';
import { ModeLabel } from '@/features/flows';
import { cn } from '@/lib/cn';
import { formatDateTime, plural } from '@/lib/format';
import { useNow } from '@/lib/use-now';
import { useEditor, useEditorState } from './editor-context';
import type { EditorView } from './editor-view';
import { hasUnsavedDraft, type EditorState } from './store/editor-store';
import type { Saving } from './use-saving';

interface TopBarProps {
  view: EditorView;
  onViewChange: (view: EditorView) => void;
  showsProblems: boolean;
  onToggleProblems: () => void;
  onCommands: () => void;
  saving: Saving;
}

export function TopBar({
  view,
  onViewChange,
  showsProblems,
  onToggleProblems,
  onCommands,
  saving,
}: TopBarProps) {
  const editor = useEditor();
  const flowId = useEditorState((state) => state.flowId);
  const flowName = useEditorState((state) => state.flowName);
  const draftVersion = useEditorState((state) => state.draftVersion);
  const mode = useEditorState((state) => state.graph.enforcementMode);
  const canUndo = useEditorState((state) => state.past.length > 0);
  const canRedo = useEditorState((state) => state.future.length > 0);
  const isReadOnly = useEditorState((state) => state.isReadOnly);
  const versionText =
    draftVersion !== null
      ? `Draft version ${draftVersion}`
      : flowId === null
        ? 'New flow'
        : 'New version';
  return (
    <header className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line bg-surface px-3 py-2">
      <Button variant="ghost" size="icon" asChild>
        {flowId === null ? (
          <Link to="/flows" aria-label="Back to flows">
            <ArrowLeft aria-hidden />
          </Link>
        ) : (
          <Link to="/flows/$flowId" params={{ flowId }} aria-label={`Back to ${flowName}`}>
            <ArrowLeft aria-hidden />
          </Link>
        )}
      </Button>
      <div className="min-w-0">
        <h1 className="max-w-72 truncate" title={flowName}>
          {flowName}
        </h1>
        <div className="flex items-center gap-1.5 text-xs text-muted">
          <span className="whitespace-nowrap">{versionText}</span>
          <span aria-hidden>·</span>
          <TextButton
            variant="muted"
            className="flex"
            onClick={() => editor.goTo(null, 'enforcementMode')}
          >
            <span className="sr-only">Mode: </span>
            <ModeLabel mode={mode} />
          </TextButton>
        </div>
      </div>
      <Divider />
      <SaveStatus />
      <div className="flex-1" />
      <ProblemsButton isOpen={showsProblems} onToggle={onToggleProblems} />
      <Segmented
        label="View"
        value={view}
        options={[
          { value: 'canvas', label: 'Canvas' },
          { value: 'outline', label: 'Outline' },
        ]}
        onChange={onViewChange}
      />
      {!isReadOnly && (
        <>
          <div className="flex">
            <Tooltip label="Undo">
              <Button
                variant="ghost"
                size="icon"
                aria-label="Undo"
                disabled={!canUndo}
                onClick={() => editor.history.undo()}
              >
                <Undo2 aria-hidden />
              </Button>
            </Tooltip>
            <Tooltip label="Redo">
              <Button
                variant="ghost"
                size="icon"
                aria-label="Redo"
                disabled={!canRedo}
                onClick={() => editor.history.redo()}
              >
                <Redo2 aria-hidden />
              </Button>
            </Tooltip>
            <Tooltip label="Commands (Cmd or Ctrl + K)">
              <Button variant="ghost" size="icon" aria-label="Commands" onClick={onCommands}>
                <Command aria-hidden />
              </Button>
            </Tooltip>
          </div>
          <Divider />
          <Button
            pending={saving.isSavingDraft}
            disabled={saving.isBusy}
            onClick={saving.saveDraft}
          >
            Save draft
          </Button>
          <Button variant="primary" disabled={saving.isBusy} onClick={saving.startFinalize}>
            Finalize
          </Button>
        </>
      )}
    </header>
  );
}

function Divider() {
  return <div className="h-5 w-px bg-line max-lg:hidden" aria-hidden />;
}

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

function SaveStatus() {
  const now = useNow();
  const status = useEditorState(useShallow((state) => describeSave(state, now)));
  const Icon = status.isProblem ? CircleAlert : status.Icon;
  return (
    <Tooltip label={status.detail}>
      {/* A button, so the explanation is available without a mouse. */}
      <button
        type="button"
        className={cn(
          'flex cursor-default items-center gap-1.5 rounded px-1 text-xs',
          status.isProblem ? 'font-medium text-danger' : 'text-muted',
        )}
      >
        {Icon && (
          <Icon className={cn('size-3.5', Icon === LoaderCircle && 'animate-spin')} aria-hidden />
        )}
        <span role="status">{status.text}</span>
      </button>
    </Tooltip>
  );
}

const LOOKS = {
  error: {
    Icon: CircleAlert,
    color: 'text-danger',
    button: 'bg-danger-soft text-danger hover:bg-danger-soft hover:underline',
  },
  warning: { Icon: TriangleAlert, color: 'text-warning', button: '' },
  good: { Icon: CircleCheck, color: 'text-success', button: '' },
} as const;

function ProblemsButton({ isOpen, onToggle }: { isOpen: boolean; onToggle: () => void }) {
  const { kind, report } = useEditorState((state) => state.validation);
  const isEmpty = useEditorState((state) => state.graph.stages.length === 0);
  const errors = report?.errors.length ?? 0;
  const warnings = report?.warnings.length ?? 0;
  if (isEmpty) {
    return null;
  }
  const text = [
    errors > 0 && plural(errors, 'problem'),
    warnings > 0 && plural(warnings, 'warning'),
  ]
    .filter(Boolean)
    .join(', ');
  const isUnknown = report === null || kind === 'failed';
  const { Icon, color, button } = LOOKS[errors > 0 ? 'error' : warnings > 0 ? 'warning' : 'good'];
  return (
    <Button
      variant="ghost"
      aria-expanded={isOpen}
      aria-controls="problems"
      onClick={onToggle}
      className={button}
    >
      {kind === 'checking' ? (
        <LoaderCircle className="animate-spin text-muted" aria-hidden />
      ) : (
        !isUnknown && <Icon className={color} aria-hidden />
      )}
      <span aria-live="polite">
        {kind === 'failed' ? 'Not checked' : report === null ? 'Checking' : text || 'No problems'}
      </span>
    </Button>
  );
}
