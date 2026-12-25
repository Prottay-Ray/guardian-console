import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import type { Stage } from '@/api/types';
import { updateStage } from '@/features/flow-graph';
import { EditorContext } from '../../editor-context';
import { bookingFlow, KEYS } from '@/test/booking-flow';
import { editorSession } from '@/test/records';
import { Editor } from '../../store/editor';
import { KeepSection } from './keep-section';

function show(stageKey: string, changes: Partial<Stage> = {}) {
  const graph = updateStage(bookingFlow(), stageKey, (stage) => ({ ...stage, ...changes }));
  const editor = new Editor({ session: editorSession(graph), base: null });
  render(
    <EditorContext value={editor}>
      {graph.stages
        .filter((stage) => stage.stageKey === stageKey)
        .map((stage) => (
          <KeepSection key={stageKey} stage={stage} />
        ))}
    </EditorContext>,
  );
}
const redis = () => screen.getByRole('radio', { name: /^Redis/ });

it('says at the first stage that anyone could fill Redis, before it is chosen', () => {
  show(KEYS.create);
  expect(redis()).not.toBeChecked();
  expect(redis()).toHaveAccessibleName(/many requests can fill Redis/);
});

it('does not say so later, where the run exists already', () => {
  show(KEYS.initiate);
  expect(redis()).toBeChecked();
  expect(redis()).not.toHaveAccessibleName(/fill Redis/);
});

const cookie = () => screen.getByRole('radio', { name: /^Browser cookie/ });

it('offers no cookie after a lookup, and says why', () => {
  show(KEYS.process, { storagePolicy: 'SERVER' });
  expect(cookie()).toBeDisabled();
  expect(cookie()).toHaveAccessibleName(/finds its run by lookup/);
});

it('shows the cookie of an older flow, and lets people leave it', () => {
  show(KEYS.process, { storagePolicy: 'CLIENT' });
  expect(cookie()).toBeChecked();
  expect(cookie()).toBeEnabled();
  expect(redis()).toBeEnabled();
});

it('says which values make a run findable', () => {
  show(KEYS.initiate);
  expect(screen.getByText(/new for every run and hard to guess/)).toBeInTheDocument();
});
