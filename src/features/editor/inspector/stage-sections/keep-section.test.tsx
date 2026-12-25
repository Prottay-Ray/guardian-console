import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { EditorContext } from '../../editor-context';
import { bookingFlow, KEYS } from '@/test/booking-flow';
import { editorSession } from '@/test/records';
import { Editor } from '../../store/editor';
import { KeepSection } from './keep-section';

function show(stageKey: string) {
  const graph = bookingFlow();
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
