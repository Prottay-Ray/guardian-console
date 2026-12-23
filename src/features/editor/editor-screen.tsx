import { useEffect, useMemo, useState } from 'react';
import { useStore } from 'zustand';
import type { IssueCounts } from '@/features/flow-graph';
import { rememberSession, forgetSession } from '@/features/flows';
import { useMe, useSession } from '@/features/auth';
import { useMediaQuery } from '@/lib/use-media-query';
import { CommandMenu } from './command-menu';
import { LeaveGuard } from './dialogs/leave-guard';
import { RecoveryDialogs } from './dialogs/recovery-dialogs';
import { EditorCanvas } from './editor-canvas';
import { EditorContext, useEditor, useEditorState } from './editor-context';
import type { EditorView } from './editor-view';
import { Inspector } from './inspector/inspector';
import { OutlineView } from './outline/outline-view';
import { ProblemsDrawer } from './problems/problems-drawer';
import { ServicePalette } from './service-palette';
import { Editor, type EditorSource } from './store/editor';
import { hasUnsavedDraft } from './store/editor-store';
import { TopBar } from './top-bar';
import { useShortcuts } from './use-shortcuts';
import { useSaving } from './use-saving';

export function EditorScreen({ source }: { source: EditorSource }) {
  const [editor] = useState(() => new Editor(source));
  const signInCount = useSession((state) => state.signInCount);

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
    if (signInCount > 0) {
      editor.resume();
    }
  }, [editor, signInCount]);

  return (
    <EditorContext value={editor}>
      <Workspace />
    </EditorContext>
  );
}

function Workspace() {
  const editor = useEditor();
  const [view, setView] = useState<EditorView>('canvas');
  const [showsProblems, setShowsProblems] = useState(false);
  const [showsCommands, setShowsCommands] = useState(false);
  const flowName = useEditorState((state) => state.flowName);
  const isWide = useMediaQuery('(min-width: 1024px)');
  const saving = useSaving({ onProblems: () => setShowsProblems(true) });
  const issues = useIssueCounts();

  useEffect(() => editor.store.setState({ isReadOnly: !isWide }), [editor, isWide]);
  useRememberedSession();
  useShortcuts({
    onSave: saving.saveDraft,
    onCommands: () => setShowsCommands(true),
  });

  return (
    <div className="flex h-dvh flex-col">
      <title>{`${flowName} · Editor · Guardian`}</title>
      <TopBar
        view={view}
        onViewChange={setView}
        showsProblems={showsProblems}
        onToggleProblems={() => setShowsProblems(!showsProblems)}
        onCommands={() => setShowsCommands(true)}
        saving={saving}
      />
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {isWide && <ServicePalette />}
        <main className="relative flex min-h-0 min-w-0 flex-1 flex-col">
          <div className="min-h-0 flex-1">
            {view === 'canvas' ? <EditorCanvas issues={issues} /> : <OutlineView issues={issues} />}
          </div>
          {showsProblems && <ProblemsDrawer onClose={() => setShowsProblems(false)} />}
        </main>
        <Inspector />
      </div>
      <CommandMenu
        open={showsCommands}
        onOpenChange={setShowsCommands}
        view={view}
        onViewChange={setView}
        onShowProblems={() => setShowsProblems(true)}
        saving={saving}
      />
      {saving.dialog}
      <RecoveryDialogs />
      <LeaveGuard saving={saving} />
    </div>
  );
}

function useIssueCounts(): ReadonlyMap<string, IssueCounts> {
  const report = useStore(useEditor().store, (state) => state.validation.report);
  return useMemo(() => {
    const counts = new Map<string, IssueCounts>();
    const add = (stageKey: string | null, kind: keyof IssueCounts) => {
      if (stageKey !== null) {
        const count = counts.get(stageKey) ?? { errors: 0, warnings: 0 };
        counts.set(stageKey, { ...count, [kind]: count[kind] + 1 });
      }
    };
    report?.errors.forEach((issue) => add(issue.stageKey, 'errors'));
    report?.warnings.forEach((issue) => add(issue.stageKey, 'warnings'));
    return counts;
  }, [report]);
}

/** Lets the flow pages offer "Continue editing" while there is something to continue. */
function useRememberedSession(): void {
  const userId = useMe().id;
  const isUnsaved = useEditorState(hasUnsavedDraft);
  const id = useEditorState((state) => state.sessionId);
  const flowId = useEditorState((state) => state.flowId);
  const flowName = useEditorState((state) => state.flowName);
  const expiresAt = useEditorState((state) => state.expiresAt);
  const isGone = useEditorState((state) => ['gone', 'stale'].includes(state.save.kind));
  useEffect(() => {
    if (isUnsaved && !isGone) {
      rememberSession(userId, { id, flowId, flowName, expiresAt });
    } else {
      forgetSession(userId, id);
    }
  }, [userId, isUnsaved, isGone, id, flowId, flowName, expiresAt]);
}
