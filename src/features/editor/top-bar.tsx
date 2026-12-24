import { Link } from '@tanstack/react-router';
import {
  ArrowLeft,
  CircleAlert,
  CircleCheck,
  Command,
  LoaderCircle,
  Redo2,
  TriangleAlert,
  Undo2,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Logo } from '@/components/ui/logo';
import { Segmented } from '@/components/ui/segmented';
import { TextButton, textLink } from '@/components/ui/text-link';
import { Tooltip } from '@/components/ui/tooltip';
import { ModeLabel } from '@/features/flows';
import { plural } from '@/lib/format';
import { useEditor, useEditorState } from './editor-context';
import type { EditorView } from './editor-view';
import { SaveStatus } from './save-status';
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
      <Link
        to="/"
        activeOptions={{ exact: true }}
        title="Home"
        className="rounded-md p-1 transition-colors hover:bg-hover"
      >
        <Logo isCompact />
      </Link>
      <Divider />
      <Button variant="ghost" size="icon" asChild>
        <FlowLink label={flowId === null ? 'Back to flows' : `Back to ${flowName}`}>
          <ArrowLeft aria-hidden />
        </FlowLink>
      </Button>
      <div className="-my-1 flex min-w-0 flex-col gap-0.5">
        <h1 className="max-w-72 truncate" title={flowName}>
          <FlowLink className={textLink({ variant: 'title' })}>{flowName}</FlowLink>
        </h1>
        <div className="flex items-center gap-1.5 text-xs text-muted">
          <span className="whitespace-nowrap">{versionText}</span>
          <span aria-hidden>·</span>
          <TextButton
            variant="muted"
            className="flex py-0.5"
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

interface FlowLinkProps {
  label?: string;
  className?: string;
  children: ReactNode;
}

/** Out of the editor, to the page of the flow. A flow that was never saved has none yet. */
function FlowLink({ label, ...props }: FlowLinkProps) {
  const flowId = useEditorState((state) => state.flowId);
  return flowId === null ? (
    <Link to="/flows" aria-label={label} {...props} />
  ) : (
    <Link to="/flows/$flowId" params={{ flowId }} aria-label={label} {...props} />
  );
}

function Divider() {
  return <div className="h-5 w-px bg-line max-lg:hidden" aria-hidden />;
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
