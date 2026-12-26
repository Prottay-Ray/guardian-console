import { Link } from '@tanstack/react-router';
import {
  ArrowLeft,
  CircleAlert,
  CircleCheck,
  CircleDashed,
  Command,
  FlaskConical,
  LoaderCircle,
  Redo2,
  TriangleAlert,
  Undo2,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Logo } from '@/components/ui/logo';
import { Segmented } from '@/components/ui/segmented';
import { textLink } from '@/components/ui/text-link';
import { Tooltip } from '@/components/ui/tooltip';
import { plural } from '@/lib/format';
import { useEditor, useEditorState } from './editor-context';
import type { EditorView } from './editor-view';
import { useIssues, type Issues } from './problems/issues';
import { SaveStatus } from './save-status';
import type { Saving } from './use-saving';

interface TopBarProps {
  view: EditorView;
  onViewChange: (view: EditorView) => void;
  showsProblems: boolean;
  onToggleProblems: () => void;
  showsTryOut: boolean;
  onToggleTryOut: () => void;
  onCommands: () => void;
  saving: Saving;
}

export function TopBar({
  view,
  onViewChange,
  showsProblems,
  onToggleProblems,
  showsTryOut,
  onToggleTryOut,
  onCommands,
  saving,
}: TopBarProps) {
  const editor = useEditor();
  const flowId = useEditorState((state) => state.flowId);
  const flowName = useEditorState((state) => state.flowName);
  const draftVersion = useEditorState((state) => state.draftVersion);
  const canUndo = useEditorState((state) => state.past.length > 0);
  const canRedo = useEditorState((state) => state.future.length > 0);
  const versionText =
    draftVersion !== null
      ? `Draft version ${draftVersion}`
      : flowId === null
        ? 'New flow'
        : 'New version';
  return (
    <header className="flex flex-wrap items-center gap-x-2 gap-y-2 border-b border-line bg-surface px-3 py-2 sm:gap-x-3">
      <Link
        to="/"
        activeOptions={{ exact: true }}
        title="Home"
        className="rounded-md p-1 transition-colors hover:bg-hover max-sm:hidden"
      >
        <Logo isCompact />
      </Link>
      <Divider />
      <Button variant="ghost" size="icon" asChild>
        <FlowLink label={flowId === null ? 'Back to flows' : `Back to ${flowName}`}>
          <ArrowLeft aria-hidden />
        </FlowLink>
      </Button>
      <div className="-my-1 flex min-w-0 flex-col gap-0.5 max-sm:flex-1 max-sm:basis-32">
        <h1 className="max-w-72 truncate" title={flowName}>
          <FlowLink className={textLink({ variant: 'title' })}>{flowName}</FlowLink>
        </h1>
        <span className="text-xs whitespace-nowrap text-muted">{versionText}</span>
      </div>
      <Divider />
      <SaveStatus />
      <div className="flex-1 max-sm:hidden" />
      <ProblemsButton isOpen={showsProblems} onToggle={onToggleProblems} />
      <Button
        variant="ghost"
        title="Try it out"
        aria-expanded={showsTryOut}
        aria-controls="try-out"
        onClick={onToggleTryOut}
      >
        <FlaskConical aria-hidden />
        <span className="max-sm:sr-only lg:max-xl:sr-only">Try it out</span>
      </Button>
      <Segmented
        label="View"
        value={view}
        options={[
          { value: 'canvas', label: 'Canvas' },
          { value: 'outline', label: 'Outline' },
        ]}
        onChange={onViewChange}
      />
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
      <Button pending={saving.isSavingDraft} disabled={saving.isBusy} onClick={saving.saveDraft}>
        Save draft
      </Button>
      <Button variant="primary" disabled={saving.isBusy} onClick={saving.startFinalize}>
        Finalize
      </Button>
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
  missing: { Icon: CircleDashed, color: 'text-muted', button: '' },
  warning: { Icon: TriangleAlert, color: 'text-warning', button: '' },
  good: { Icon: CircleCheck, color: 'text-success', button: '' },
} as const;

function lookOf({ errors, missing, warnings }: Issues): keyof typeof LOOKS {
  if (errors.length > 0) {
    return 'error';
  }
  if (missing.length > 0) {
    return 'missing';
  }
  return warnings.length > 0 ? 'warning' : 'good';
}

function ProblemsButton({ isOpen, onToggle }: { isOpen: boolean; onToggle: () => void }) {
  const { kind, report } = useEditorState((state) => state.validation);
  const isEmpty = useEditorState((state) => state.graph.stages.length === 0);
  const issues = useIssues();
  if (isEmpty) {
    return null;
  }
  const { errors, missing, warnings } = issues;
  const text = [
    errors.length > 0 && plural(errors.length, 'problem'),
    missing.length > 0 && `${missing.length} still missing`,
    warnings.length > 0 && plural(warnings.length, 'warning'),
  ]
    .filter(Boolean)
    .join(', ');
  const isUnknown = report === null || kind === 'failed';
  const { Icon, color, button } = LOOKS[lookOf(issues)];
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
