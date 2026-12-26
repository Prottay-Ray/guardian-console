import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import type { Stage } from '@/api/types';
import { updateStage } from '@/features/flow-graph';
import { EditorContext, useEditorState } from '../../editor-context';
import { bookingFlow, KEYS } from '@/test/booking-flow';
import { editorSession } from '@/test/records';
import { Editor } from '../../store/editor';
import { KeepSection } from './keep-section';

function Section({ stageKey }: { stageKey: string }) {
  const stage = useEditorState((state) =>
    state.graph.stages.find((it) => it.stageKey === stageKey),
  );
  return stage && <KeepSection stage={stage} />;
}

function show(stageKey: string, changes: Partial<Stage> = {}) {
  const graph = updateStage(bookingFlow(), stageKey, (stage) => ({ ...stage, ...changes }));
  const editor = new Editor({ session: editorSession(graph), base: null });
  render(
    <EditorContext value={editor}>
      <Section stageKey={stageKey} />
    </EditorContext>,
  );
  return () => editor.store.getState().graph.stages.find((it) => it.stageKey === stageKey);
}
const serverSide = () => screen.getByRole('radio', { name: /^Server-side/ });

it('says at the first stage that anyone could fill the store, before it is chosen', () => {
  show(KEYS.create);
  expect(serverSide()).not.toBeChecked();
  expect(serverSide()).toHaveAccessibleName(/many requests can fill the store/);
});

it('does not say so later, where the run exists already', () => {
  show(KEYS.initiate);
  expect(serverSide()).toBeChecked();
  expect(serverSide()).not.toHaveAccessibleName(/fill the store/);
});

const clientSide = () => screen.getByRole('radio', { name: /^Client-side/ });

it('offers nothing client-side after a lookup, and says why', () => {
  show(KEYS.process, { storagePolicy: 'SERVER' });
  expect(clientSide()).toBeDisabled();
  expect(clientSide()).toHaveAccessibleName(/finds its run by lookup/);
});

it('shows client-side storage of an older flow, and lets people leave it', () => {
  show(KEYS.process, { storagePolicy: 'CLIENT' });
  expect(clientSide()).toBeChecked();
  expect(clientSide()).toBeEnabled();
  expect(serverSide()).toBeEnabled();
});

it('says which values make a run findable', () => {
  show(KEYS.initiate);
  expect(screen.getByText(/new for every run and hard to guess/)).toBeInTheDocument();
});

it('lets a last stage count exactly once, without anything to keep', async () => {
  const stage = show(KEYS.complete);
  expect(screen.queryByRole('radio')).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('switch', { name: 'Count exactly once' }));
  expect(stage()).toMatchObject({ storagePolicy: 'SERVER', ttlMs: null, contextWhitelist: null });
  expect(screen.getByText(/because your services remember that it happened/)).toBeInTheDocument();
  await userEvent.click(screen.getByRole('switch', { name: 'Count exactly once' }));
  expect(stage()?.storagePolicy).toBeNull();
});

it('clears what a last stage cannot keep, but not that it counts exactly once', async () => {
  const stage = show(KEYS.complete, { storagePolicy: 'SERVER', ttlMs: 1000 });
  await userEvent.click(screen.getByRole('button', { name: 'Clear storage settings' }));
  expect(stage()).toMatchObject({ storagePolicy: 'SERVER', ttlMs: null });
});
