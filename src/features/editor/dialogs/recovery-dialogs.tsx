import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { failureText, hasCode } from '@/api/errors';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Notice } from '@/components/ui/notice';
import { flowQuery, refreshFlows, useOpenEditor } from '@/features/flows';
import { projectQuery } from '@/features/projects';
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
      return <StaleDialog />;
    case 'gone':
      return <GoneDialog />;
    case 'denied':
      return <DeniedDialog />;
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

/** The server gives the same answer for a session that ended and for one the user may not see. */
function GoneDialog() {
  const flowId = useEditorState((state) => state.flowId);
  const projectId = useEditorState((state) => state.projectId);
  const options = { refetchOnMount: 'always', refetchOnWindowFocus: false } as const;
  const flow = useQuery({ ...flowQuery(flowId ?? 0), ...options, enabled: flowId !== null });
  const project = useQuery({ ...projectQuery(projectId), ...options, enabled: flowId === null });
  const place = flowId === null ? project : flow;
  if (hasCode(place.error, 'NOT_FOUND')) {
    return (
      <SessionOverDialog title="You no longer have access to this flow" canOpenFlow={false}>
        Your access was removed, or the {flowId === null ? 'project' : 'flow'} was deleted. Changes
        that are not in a draft can only be downloaded now.
      </SessionOverDialog>
    );
  }
  return (
    <SessionOverDialog title="This editing session has ended" isChecking={place.isFetching}>
      It expired, or it was finalized or discarded in another tab. Changes that are not in a draft
      can only be downloaded now.
    </SessionOverDialog>
  );
}

function DeniedDialog() {
  const editor = useEditor();
  const leave = useLeave();
  return (
    <Dialog
      open
      onOpenChange={() => undefined}
      dismissible={false}
      className="max-w-lg"
      title="You can only view this flow now"
      description="Someone changed your access, so your latest changes cannot be saved. Ask a manager for Editor access and try again, or download your copy."
      footer={
        <>
          <DownloadButton />
          <Button onClick={() => void leave()}>Leave the editor</Button>
          <Button variant="primary" onClick={() => editor.resume()}>
            Try again
          </Button>
        </>
      }
    />
  );
}

/** Leaves without asking, to the page of the flow when there is one to see. */
function useLeave(canOpenFlow = true) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const sessionFlowId = useEditorState((state) => state.flowId);
  const flowId = canOpenFlow ? sessionFlowId : null;
  return async () => {
    await (flowId === null
      ? navigate({ to: '/flows', ignoreBlocker: true })
      : navigate({ to: '/flows/$flowId', params: { flowId }, ignoreBlocker: true }));
    // What was loaded before the change or the deletion is out of date.
    await refreshFlows(queryClient);
  };
}

function StaleDialog() {
  const flowId = useEditorState((state) => state.flowId);
  // The flow in the cache can be older than its deletion.
  const flow = useQuery({
    ...flowQuery(flowId ?? 0),
    enabled: flowId !== null,
    refetchOnMount: 'always',
    // Asking again clears the answer for a moment, and the dialog would change back.
    refetchOnWindowFocus: false,
  });
  if (hasCode(flow.error, 'NOT_FOUND')) {
    return (
      <SessionOverDialog title="This flow was deleted" canOpenFlow={false}>
        These changes can no longer be saved. You can only download your copy to look things up.
      </SessionOverDialog>
    );
  }
  return (
    <SessionOverDialog
      title="This flow has changed since you started editing"
      isChecking={flow.isFetching}
    >
      These changes can no longer be saved. Download your copy to look things up, then start again
      from the newest version.
    </SessionOverDialog>
  );
}

interface SessionOverDialogProps {
  title: string;
  children: ReactNode;
  /** False when the flow was deleted, or the user cannot see it any more. */
  canOpenFlow?: boolean;
  /** Whether the flow still exists is not known yet. */
  isChecking?: boolean;
}

function SessionOverDialog({
  title,
  children,
  canOpenFlow = true,
  isChecking = false,
}: SessionOverDialogProps) {
  const sessionFlowId = useEditorState((state) => state.flowId);
  const flowId = canOpenFlow ? sessionFlowId : null;
  const openEditor = useOpenEditor({ ignoreBlocker: true });
  const leave = useLeave(canOpenFlow);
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
          <Button onClick={() => void leave()}>
            {flowId === null ? 'Go to flows' : 'Go to the flow'}
          </Button>
          {flowId !== null && (
            <Button
              variant="primary"
              pending={isChecking || openEditor.isPending}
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
