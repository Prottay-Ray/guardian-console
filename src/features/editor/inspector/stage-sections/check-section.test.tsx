import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { updateStage, withValidator, writeMatcher } from '@/features/flow-graph';
import { bookingFlow, KEYS } from '@/test/booking-flow';
import { editorSession } from '@/test/records';
import { EditorContext, useEditorState } from '../../editor-context';
import { Editor } from '../../store/editor';
import { CheckSection } from './check-section';

function Section({ stageKey }: { stageKey: string }) {
  const stage = useEditorState((state) =>
    state.graph.stages.find((it) => it.stageKey === stageKey),
  );
  return stage && <CheckSection stage={stage} />;
}

function show(graph = bookingFlow(), stageKey = KEYS.verify) {
  const editor = new Editor({ session: editorSession(graph), base: null });
  render(
    <EditorContext value={editor}>
      <Section stageKey={stageKey} />
    </EditorContext>,
  );
  return editor;
}

it('says how long a stage has without a latest time', async () => {
  show();
  const text = 'Now it is 30 min, because Process payment keeps the run that long.';
  expect(screen.getByText(text)).toBeVisible();
  await userEvent.type(screen.getByLabelText('Latest after the previous stage'), '5');
  expect(screen.queryByText(text)).not.toBeInTheDocument();
});

it('names every stage before, when there are several', () => {
  const graph = bookingFlow();
  graph.connectors.push({ fromStageKey: KEYS.create, toStageKey: KEYS.verify });
  show(graph);
  expect(
    screen.getByText(/keeps the run: 5 min after Create booking, 30 min after Process payment\.$/),
  ).toBeVisible();
});

it('says what counts without a response check, and with one', async () => {
  const conditions = updateStage(bookingFlow(), KEYS.verify, (stage) =>
    withValidator(stage, { responseValidator: 'response.body.status == "OK"' }),
  );
  show(conditions);
  expect(screen.getByText(/an error status can count too/)).toBeVisible();
  await userEvent.click(screen.getByRole('button', { name: 'Remove condition 1' }));
  expect(screen.getByText('Without a check, every status below 400 counts.')).toBeVisible();
  await userEvent.click(screen.getByRole('checkbox', { name: /The status is from 200 to 299/ }));
  expect(screen.queryByText(/below 400|error status/)).not.toBeInTheDocument();
});

it('keeps an error from counting when the first condition is added, until somebody wants it', async () => {
  const editor = show();
  const status = () => screen.getByRole('checkbox', { name: /The status is from 200 to 299/ });
  const add = async () => {
    // The request check has the same button, further up.
    const buttons = screen.getAllByRole('button', { name: 'Add a condition' });
    await userEvent.click(buttons.at(-1) ?? document.body);
  };
  expect(status()).not.toBeChecked();
  await add();
  expect(status()).toBeChecked();
  await userEvent.click(status());
  expect(screen.getByText(/an error status can count too/)).toBeVisible();
  // Only the first one does it.
  await add();
  expect(status()).not.toBeChecked();
  const check = editor.store.getState().graph.stages.find((it) => it.stageKey === KEYS.verify);
  expect(check?.validator?.responseValidator).not.toContain('statusCode');
});

it('offers to check the changing part of the path, and writes it as a text', async () => {
  const requestMatcher = writeMatcher({ method: 'POST', path: '/trips/{}/pay', conditions: [] });
  const editor = show(
    updateStage(bookingFlow(), KEYS.verify, (stage) => ({
      ...stage,
      identifier: stage.identifier && { ...stage.identifier, requestMatcher },
    })),
  );
  expect(screen.getByText(/^Nothing checks that \/trips\/\{\} belongs to this run/)).toBeVisible();
  await userEvent.click(screen.getByRole('button', { name: 'Check /trips/{}' }));
  await userEvent.type(
    screen.getByRole('combobox', { name: 'Condition 1, second value' }),
    'context.tripId',
  );
  const check = () =>
    editor.store.getState().graph.stages.find((it) => it.stageKey === KEYS.verify)?.validator;
  expect(check()?.requestValidator).toBe('request.segments[1] == string(context.tripId)');
  expect(screen.getByRole('combobox', { name: 'Condition 1, second value' })).toHaveValue(
    'context.tripId',
  );
  expect(screen.getByText(/compared as a text$/)).toBeVisible();
  expect(screen.queryByText(/^Nothing checks/)).not.toBeInTheDocument();
});
