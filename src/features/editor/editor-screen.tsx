import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SkipLink } from '@/components/skip-link';
import type { IssueCounts } from '@/features/flow-graph';
import { useSession } from '@/features/auth';
import { TryOutPanel, useTryOut, type TryOut } from '@/features/try-out';
import { cn } from '@/lib/cn';
import { focusContent } from '@/lib/focus';
import { useMediaQuery } from '@/lib/use-media-query';
import { CommandMenu } from './command-menu';
import { useLeaveGuard } from './dialogs/leave-guard';
import { RecoveryDialogs } from './dialogs/recovery-dialogs';
import { EditorCanvas } from './editor-canvas';
import { EditorContext, useEditor, useEditorState } from './editor-context';
import type { EditorView } from './editor-view';
import { Inspector } from './inspector/inspector';
import { OutlineView } from './outline/outline-view';
import { useIssues } from './problems/issues';
import { ProblemsDrawer } from './problems/problems-drawer';
import { useFailingMarks } from './running/use-failing-stages';
import { ServicePalette } from './service-palette';
import { Editor } from './store/editor';
import type { EditorSource } from './store/editor-source';
import { TopBar } from './top-bar';
import { useShortcuts } from './use-shortcuts';
import { useSaving } from './use-saving';

const ALL_PROBLEMS = { stageKey: null };

export function EditorScreen({ source }: { source: EditorSource }) {
  const [editor] = useState(() => new Editor(source));
  const resumeCount = useSession((state) => state.resumeCount);

  useEffect(() => {
    editor.start();
    const retry = () => editor.resume();
    window.addEventListener('online', retry);
    return () => {
      window.removeEventListener('online', retry);
      editor.stop();
    };
  }, [editor]);

  useEffect(() => {
    if (resumeCount > 0) {
      editor.resume();
    }
  }, [editor, resumeCount]);

  // It is about the stages, and the bar and the services before them are many stops.
  useEffect(focusContent, []);

  return (
    <EditorContext value={editor}>
      <Workspace />
    </EditorContext>
  );
}

function Workspace() {
  const editor = useEditor();
  const [chosenView, setView] = useState<EditorView | null>(null);
  /** The problems that are open: of one stage, or of the whole flow. */
  const [problems, setProblems] = useState<{ stageKey: string | null } | null>(null);
  const [showsCommands, setShowsCommands] = useState(false);
  const flowName = useEditorState((state) => state.flowName);
  // The same width as "lg", which also depends on the text size of the browser.
  const isWide = useMediaQuery('(min-width: 64rem)');
  // Beside the settings, a canvas needs more room than a phone or a zoomed page has.
  const view = chosenView ?? (isWide ? 'canvas' : 'outline');
  // Between the services and the settings, the panel for trying out needs more room than the canvas.
  const isRoomy = useMediaQuery('(min-width: 80rem)');
  const isBelowAll = isWide && !isRoomy;
  const main = useKeptFocus();
  const saving = useSaving({
    onProblems: () => {
      editor.store.setState({ newStageKey: null });
      showTryOut(false);
      setProblems(ALL_PROBLEMS);
    },
  });
  const leaving = useLeaveGuard(saving);
  const issues = useIssueCounts();
  const tryOut = useEditorTryOut();
  const health = useFailingMarks();
  const selectedKey = useEditorState((state) => state.selection.stageKeys[0]);
  // Both are below the stages, so only one of them is open.
  const { setOpen: setTryingOut } = tryOut;
  const showProblems = useCallback(
    (next: { stageKey: string | null }) => {
      setTryingOut(false);
      setProblems(next);
    },
    [setTryingOut],
  );
  const showIssues = useCallback((stageKey: string) => showProblems({ stageKey }), [showProblems]);
  const showTryOut = (isOpen: boolean) => {
    setProblems(null);
    setTryingOut(isOpen);
  };

  useShortcuts({
    onSave: saving.saveDraft,
    onCommands: () => setShowsCommands(true),
  });

  const tryOutPanel = tryOut.isOpen && (
    <TryOutPanel
      tryOut={tryOut}
      selectedStageKey={selectedKey}
      onGoTo={(stageKey, field) => editor.goTo(stageKey, field)}
      className="shrink-0 lg:h-[45%] lg:min-h-60"
    />
  );

  return (
    <div className="flex min-h-dvh flex-col lg:h-dvh">
      <title>{`${flowName} · Editor · Guardian`}</title>
      <SkipLink target="stages">Skip to the stages</SkipLink>
      <TopBar
        view={view}
        onViewChange={setView}
        showsProblems={problems !== null}
        onToggleProblems={() =>
          problems?.stageKey === null ? setProblems(null) : showProblems(ALL_PROBLEMS)
        }
        showsTryOut={tryOut.isOpen}
        onToggleTryOut={() => showTryOut(!tryOut.isOpen)}
        onCommands={() => setShowsCommands(true)}
        saving={saving}
      />
      <div className="flex flex-1 flex-col lg:min-h-0 lg:flex-row">
        {isWide && <ServicePalette askToLeave={leaving.askToLeave} />}
        <main
          ref={main}
          id="stages"
          tabIndex={-1}
          className="relative flex min-w-0 flex-col outline-none lg:min-h-0 lg:flex-1"
        >
          <div className={cn('lg:h-auto lg:min-h-0 lg:flex-1', view === 'canvas' && 'h-[70dvh]')}>
            {view === 'canvas' ? (
              <EditorCanvas
                issues={issues}
                tries={tryOut.marks}
                health={health}
                sharesSpace={tryOut.isOpen}
                onShowIssues={showIssues}
              />
            ) : (
              <OutlineView
                issues={issues}
                tries={tryOut.marks}
                health={health}
                onShowIssues={showIssues}
              />
            )}
          </div>
          {problems && (
            <ProblemsDrawer
              stageKey={problems.stageKey}
              onShowAll={() => setProblems(ALL_PROBLEMS)}
              onClose={() => setProblems(null)}
            />
          )}
          {!isBelowAll && tryOutPanel}
        </main>
        <Inspector />
      </div>
      {isBelowAll && tryOutPanel}
      <CommandMenu
        open={showsCommands}
        onOpenChange={setShowsCommands}
        view={view}
        onViewChange={setView}
        onShowProblems={() => showProblems(ALL_PROBLEMS)}
        onTryOut={() => showTryOut(true)}
        saving={saving}
      />
      {saving.dialog}
      <RecoveryDialogs />
      {leaving.dialog}
    </div>
  );
}

function useEditorTryOut(): TryOut {
  const editor = useEditor();
  const id = useEditorState((state) => state.sessionId);
  const graph = useEditorState((state) => state.graph);
  const revision = useEditorState((state) => state.editRevision);
  const isStored = useEditorState((state) => state.save.kind === 'saved');
  return useTryOut({
    id,
    graph,
    revision,
    isStored,
    send: (attempt, signal) => editor.tryOut(attempt, signal),
  });
}

/**
 * A control that disappears takes the focus with it, such as the button that deletes a stage.
 * Without this, the next Tab would start again at the top of the page.
 */
function useKeptFocus() {
  const main = useRef<HTMLElement>(null);
  const graph = useEditorState((state) => state.graph);
  const selection = useEditorState((state) => state.selection);
  const [start] = useState({ graph, selection });
  useEffect(() => {
    const hasChanged = graph !== start.graph || selection !== start.selection;
    if (hasChanged && document.activeElement === document.body) {
      main.current?.focus({ preventScroll: true });
    }
  }, [graph, selection, start]);
  return main;
}

function useIssueCounts(): ReadonlyMap<string, IssueCounts> {
  const { errors, warnings } = useIssues();
  return useMemo(() => {
    const counts = new Map<string, IssueCounts>();
    const add = (stageKey: string | null, kind: keyof IssueCounts) => {
      if (stageKey !== null) {
        const count = counts.get(stageKey) ?? { errors: 0, warnings: 0 };
        counts.set(stageKey, { ...count, [kind]: count[kind] + 1 });
      }
    };
    errors.forEach((issue) => add(issue.stageKey, 'errors'));
    warnings.forEach((issue) => add(issue.stageKey, 'warnings'));
    return counts;
  }, [errors, warnings]);
}
