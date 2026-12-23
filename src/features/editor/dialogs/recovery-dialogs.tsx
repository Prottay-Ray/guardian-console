import { useNavigate } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { failureText } from '@/api/errors';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Notice } from '@/components/ui/notice';
import { useOpenEditor } from '@/features/flows';
import { useEditor, useEditorState } from '../editor-context';
import { downloadGraph } from '../download-graph';
import { differences } from './differences';

/** What the user sees when saving cannot go on by itself. */
export function RecoveryDialogs() {
  const kind = useEditorState((state) => state.save.kind);
  switch (kind) {
    case 'conflict':
      return <ConflictDialog />;
    case 'stale':
      return (
        <SessionOverDialog title="A newer version of this flow exists">
          Someone saved a newer version while you were editing, so these changes can no longer be
          saved. Download your copy to look things up, then start again from the newest version.
        </SessionOverDialog>
      );
    case 'gone':
      return (
        <SessionOverDialog title="This editing session has ended">
          It expired, or it was finalized or discarded in another tab. Changes that are not in a
          draft can only be downloaded now.
        </SessionOverDialog>
      );
    default:
      return null;
  }
}

function DownloadButton() {
  const editor = useEditor();
  return <Button onClick={() => downloadGraph(editor.store.getState())}>Download my copy</Button>;
}

function ConflictDialog() {
  const editor = useEditor();
  const save = useEditorState((state) => state.save);
  const graph = useEditorState((state) => state.graph);
  if (save.kind !== 'conflict') {
    return null;
  }
  const found = differences(graph, save.theirs.graph);
  return (
    <Dialog
      open
      onOpenChange={() => undefined}
      dismissible={false}
      className="max-w-lg"
      title="This flow was also changed in another tab"
      description="Both copies have changes, and only one can be kept."
      footer={
        <>
          <DownloadButton />
          <Button onClick={() => editor.takeTheirs()}>Load the other copy</Button>
          <Button variant="primary" onClick={() => editor.keepMine()}>
            Keep this copy
          </Button>
        </>
      }
    >
      <dl className="grid grid-cols-[10rem_1fr] gap-y-2">
        <DifferenceRow label="Different settings" names={found.changed} />
        <DifferenceRow label="Only in this copy" names={found.onlyMine} />
        <DifferenceRow label="Only in the other copy" names={found.onlyTheirs} />
      </dl>
      {Object.values(found).every((names: string[]) => names.length === 0) && (
        <p>The stages have the same settings. Connectors, positions or flow settings differ.</p>
      )}
    </Dialog>
  );
}

const MOST_NAMES = 5;

function DifferenceRow({ label, names }: { label: string; names: readonly string[] }) {
  if (names.length === 0) {
    return null;
  }
  const rest = names.length - MOST_NAMES;
  return (
    <>
      <dt className="text-muted">{label}</dt>
      <dd className="break-words">
        {names.slice(0, MOST_NAMES).join(', ')}
        {rest > 0 && ` and ${rest} more`}
      </dd>
    </>
  );
}

function SessionOverDialog({ title, children }: { title: string; children: ReactNode }) {
  const navigate = useNavigate();
  const flowId = useEditorState((state) => state.flowId);
  const openEditor = useOpenEditor({ ignoreBlocker: true });
  const leave = () =>
    void (flowId === null
      ? navigate({ to: '/flows', ignoreBlocker: true })
      : navigate({ to: '/flows/$flowId', params: { flowId }, ignoreBlocker: true }));
  return (
    <Dialog
      open
      onOpenChange={() => undefined}
      dismissible={false}
      className="max-w-lg"
      title={title}
      description={children}
      footer={
        <>
          <DownloadButton />
          <Button onClick={leave}>{flowId === null ? 'Go to flows' : 'Go to the flow'}</Button>
          {flowId !== null && (
            <Button
              variant="primary"
              pending={openEditor.isPending}
              onClick={() => openEditor.mutate({ flowId })}
            >
              Edit the newest version
            </Button>
          )}
        </>
      }
    >
      {openEditor.isError && <Notice tone="danger">{failureText(openEditor.error)}</Notice>}
    </Dialog>
  );
}
