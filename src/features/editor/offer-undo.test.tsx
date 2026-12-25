import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { Toaster } from '@/components/ui/toaster';
import { bookingFlow, KEYS } from '@/test/booking-flow';
import { editorSession } from '@/test/records';
import { offerUndo } from './offer-undo';
import { Editor } from './store/editor';

let editor: Editor;
const names = () => editor.store.getState().graph.stages.map((stage) => stage.name);
// A message closes by itself after four seconds, so one that is gone within one was closed.
const expectClosed = () =>
  waitFor(() => expect(screen.queryByText('1 stage deleted')).not.toBeInTheDocument(), {
    timeout: 1000,
  });

beforeEach(async () => {
  editor = new Editor({ session: editorSession(bookingFlow()), base: null });
  render(<Toaster />);
  editor.select([KEYS.create]);
  editor.removeSelection();
  offerUndo(editor, '1 stage deleted');
  await screen.findByText('1 stage deleted');
});

afterEach(() => {
  editor.stop();
  toast.dismiss();
});

it('undoes the edit that the message is about', async () => {
  expect(names()).not.toContain('Create booking');
  await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
  expect(names()).toContain('Create booking');
  await expectClosed();
});

it('ends the offer with the next edit, so that it never undoes another one', async () => {
  editor.editStage(KEYS.complete, (stage) => ({ ...stage, name: 'Finish' }));
  await expectClosed();
  expect(names()).toContain('Finish');
});
