import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, expect, it } from 'vitest';
import { background, get, openPage, page } from '@/test/app';
import { bookingFlow } from '@/test/booking-flow';
import { editorSession, flow, flowVersion, openSession, project, service } from '@/test/records';
import { api, problem, startMockServer } from '@/test/server';

const server = startMockServer();
const TEXT = '{ "formatVersion": 1,\n  "name": "Booking" }\n';
const file = (text = TEXT, name = 'booking.json') => new File([text], name);

/** What was sent, in order. */
let sent: unknown[];

/** Answers each import in turn. The last answer stays. */
function answer(...answers: (() => Response)[]) {
  server.use(
    http.post(api('/editor-sessions/import'), async ({ request }) => {
      sent.push(await request.json());
      const next = answers[Math.min(sent.length, answers.length) - 1];
      return next?.();
    }),
  );
}
const opened = () => HttpResponse.json(editorSession(bookingFlow()), { status: 201 });
const missing = (...services: string[]) => problem(409, 'SERVICE_NOT_IN_PROJECT', { services });
const mistakes = (...errors: { field: string; message: string }[]) =>
  problem(400, 'INVALID_REQUEST', { errors });

beforeEach(() => {
  sent = [];
  server.use(...background());
  server.use(
    get('/flows', page([flow()])),
    get('/flows/3', flow()),
    get('/flows/3/versions', page([flowVersion()])),
    get('/flows/:id/versions/:versionId', { version: flowVersion(), graph: bookingFlow() }),
    get('/services', page([service(), service({ id: 6, name: 'payments' })])),
    get('/editor-sessions/session-1', editorSession(bookingFlow())),
    http.post(api('/editor-sessions/:id/validate'), () =>
      HttpResponse.json({ valid: true, errors: [], warnings: [] }),
    ),
  );
});

async function openDialog() {
  openPage('/flows');
  await userEvent.click(await screen.findByRole('button', { name: 'Import' }));
  return within(await screen.findByRole('dialog', { name: 'Import a flow' }));
}
const submit = { name: 'Open in the editor' };

it('opens the file as a new flow in the editor, without changing a character', async () => {
  answer(opened);
  const dialog = await openDialog();
  await userEvent.click(dialog.getByRole('button', submit));
  expect(dialog.getByText('Choose a file')).toBeInTheDocument();
  expect(sent).toEqual([]);
  await userEvent.upload(dialog.getByLabelText('File'), file());
  expect(dialog.getByText('booking.json')).toBeInTheDocument();
  expect(dialog.queryByText('Choose a file')).not.toBeInTheDocument();
  await userEvent.click(dialog.getByRole('button', submit));
  await waitFor(() => expect(window.location.pathname).toBe('/editor/session-1'));
  expect(sent).toEqual([{ projectId: 1, file: TEXT }]);
});

it('takes a file that is dropped', async () => {
  answer(opened);
  const dialog = await openDialog();
  fireEvent.drop(dialog.getByLabelText('File'), { dataTransfer: { files: [file()] } });
  expect(dialog.getByText('booking.json')).toBeInTheDocument();
});

it('keeps the page when a file lands beside the field', async () => {
  await openDialog();
  // The browser opens the file when nobody prevents it.
  expect(fireEvent.drop(document.body)).toBe(false);
});

it('says where the mistakes of a file are, until another file is chosen', async () => {
  answer(
    () =>
      mistakes(
        { field: 'file.stages[2].ttlMs', message: 'must be greater than 0' },
        ...Array.from({ length: 11 }, (_, index) => ({
          field: `file.stages[${index}].colour`,
          message: 'is not a known field',
        })),
      ),
    () => mistakes({ field: 'file', message: 'is not valid JSON. See line 3, column 7' }),
  );
  const dialog = await openDialog();
  await userEvent.upload(dialog.getByLabelText('File'), file());
  await userEvent.click(dialog.getByRole('button', submit));
  const alert = await dialog.findByRole('alert');
  expect(alert).toHaveTextContent('stages[2].ttlMs must be greater than 0.');
  expect(alert).toHaveTextContent('And 2 more mistakes.');
  await userEvent.upload(dialog.getByLabelText('File'), file('{', 'other.json'));
  expect(dialog.queryByRole('alert')).not.toBeInTheDocument();
  await userEvent.click(dialog.getByRole('button', submit));
  expect(await dialog.findByRole('alert')).toHaveTextContent(
    'The text is not valid JSON. See line 3, column 7.',
  );
});

const paste = async (dialog: Awaited<ReturnType<typeof openDialog>>, text: string) => {
  await userEvent.click(dialog.getByRole('radio', { name: 'Paste JSON' }));
  fireEvent.change(dialog.getByLabelText('JSON of the flow'), { target: { value: text } });
};

it('takes JSON that is pasted, without changing a character', async () => {
  answer(opened);
  const dialog = await openDialog();
  await userEvent.click(dialog.getByRole('radio', { name: 'Paste JSON' }));
  await userEvent.click(dialog.getByRole('button', submit));
  expect(dialog.getByText('Paste the JSON of a flow')).toBeInTheDocument();
  await paste(dialog, TEXT);
  await userEvent.click(dialog.getByRole('button', submit));
  await waitFor(() => expect(sent).toEqual([{ projectId: 1, file: TEXT }]));
});

it('refuses pasted text that is far too large', async () => {
  const dialog = await openDialog();
  await paste(dialog, 'x'.repeat(5_000_001));
  await userEvent.click(dialog.getByRole('button', submit));
  expect(await dialog.findByText('This is too large for a flow')).toBeInTheDocument();
  expect(sent).toEqual([]);
});

it('loses nothing when somebody looks at the other way, and shows only what belongs to it', async () => {
  answer(
    () => missing('payment-service'),
    () => mistakes({ field: 'file.name', message: 'is missing' }),
    opened,
  );
  const dialog = await openDialog();
  await userEvent.upload(dialog.getByLabelText('File'), file());
  await userEvent.click(dialog.getByRole('button', submit));
  await userEvent.click(await dialog.findByRole('combobox', { name: 'payment-service' }));
  await userEvent.click(await screen.findByRole('option', { name: 'payments' }));
  await userEvent.click(dialog.getByRole('radio', { name: 'Paste JSON' }));
  expect(dialog.queryByRole('combobox', { name: 'payment-service' })).not.toBeInTheDocument();
  await userEvent.click(dialog.getByRole('radio', { name: 'From a file' }));
  expect(dialog.getByText('booking.json')).toBeInTheDocument();
  expect(dialog.getByRole('combobox', { name: 'payment-service' })).toHaveTextContent('payments');

  await paste(dialog, '{}');
  await userEvent.click(dialog.getByRole('button', submit));
  expect(await dialog.findByRole('alert')).toHaveTextContent('name is missing.');
  // The choice was about the file.
  expect(sent.at(-1)).toEqual({ projectId: 1, file: '{}' });
  await userEvent.click(dialog.getByRole('radio', { name: 'From a file' }));
  expect(dialog.queryByRole('alert')).not.toBeInTheDocument();
  await userEvent.click(dialog.getByRole('radio', { name: 'Paste JSON' }));
  expect(dialog.getByLabelText('JSON of the flow')).toHaveValue('{}');
  expect(dialog.getByRole('alert')).toBeInTheDocument();
});

it('refuses a file that is far too large without reading it', async () => {
  const dialog = await openDialog();
  const large = file();
  Object.defineProperty(large, 'size', { value: 6_000_000_000 });
  await userEvent.upload(dialog.getByLabelText('File'), large);
  await userEvent.click(dialog.getByRole('button', submit));
  expect(await dialog.findByText(/too large for a flow/)).toBeInTheDocument();
  expect(sent).toEqual([]);
});

it('asks for a service of the project for every name that it does not have', async () => {
  answer(() => missing('constructor', 'payment-service'), opened);
  const dialog = await openDialog();
  await userEvent.upload(dialog.getByLabelText('File'), file());
  await userEvent.click(dialog.getByRole('button', submit));
  const region = await dialog.findByRole('region', { name: /does not have/ });
  expect(region).toHaveFocus();
  await userEvent.click(dialog.getByRole('button', submit));
  expect(dialog.getAllByText('Choose a service')).toHaveLength(2);
  for (const name of ['constructor', 'payment-service']) {
    await userEvent.click(dialog.getByRole('combobox', { name }));
    await userEvent.click(await screen.findByRole('option', { name: 'payments' }));
  }
  await userEvent.click(dialog.getByRole('button', submit));
  await waitFor(() => expect(window.location.pathname).toBe('/editor/session-1'));
  expect(sent.at(-1)).toEqual({
    projectId: 1,
    file: TEXT,
    services: { constructor: 6, 'payment-service': 6 },
  });
});

it('asks again when the chosen service is no longer in the project', async () => {
  answer(() => missing('payment-service'));
  const dialog = await openDialog();
  await userEvent.upload(dialog.getByLabelText('File'), file());
  await userEvent.click(dialog.getByRole('button', submit));
  const choice = await dialog.findByRole('combobox', { name: 'payment-service' });
  await userEvent.click(choice);
  await userEvent.click(await screen.findByRole('option', { name: 'payments' }));
  server.use(get('/services', page([service()])));
  await userEvent.click(dialog.getByRole('button', submit));
  await waitFor(() => expect(choice).toHaveTextContent('Choose a service of this project'));
});

it('says who can help when the project has no service, and goes on when they did', async () => {
  server.use(get('/services', page([])));
  answer(() => missing('payment-service'), opened);
  const dialog = await openDialog();
  await userEvent.upload(dialog.getByLabelText('File'), file());
  await userEvent.click(dialog.getByRole('button', submit));
  expect(await dialog.findByText(/this project has no active service/)).toBeInTheDocument();
  await userEvent.click(dialog.getByRole('button', submit));
  await waitFor(() => expect(window.location.pathname).toBe('/editor/session-1'));
});

it('makes the next draft of a flow, and warns about changes that are open', async () => {
  answer(opened);
  server.use(get('/editor-sessions', { items: [openSession()] }));
  openPage('/flows/3');
  await userEvent.click(await screen.findByRole('button', { name: 'More actions for this flow' }));
  await userEvent.click(await screen.findByRole('menuitem', { name: 'Import the next version' }));
  const dialog = within(await screen.findByRole('dialog', { name: 'Import the next version' }));
  expect(dialog.getByText(/Saving it makes a new version/)).toBeInTheDocument();
  expect(dialog.getByText(/the other can no longer be saved/)).toBeInTheDocument();
  expect(dialog.queryByLabelText('Project')).not.toBeInTheDocument();
  await userEvent.upload(dialog.getByLabelText('File'), file());
  await userEvent.click(dialog.getByRole('button', submit));
  await waitFor(() => expect(sent).toEqual([{ flowId: 3, file: TEXT }]));
});

it('is not there for somebody who cannot edit', async () => {
  server.use(
    get('/projects', { items: [project({ accessLevel: 'VIEWER' })] }),
    get('/flows', page([flow({ accessLevel: 'VIEWER' })])),
  );
  openPage('/flows');
  expect(await screen.findByRole('link', { name: 'Booking checkout' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Import' })).not.toBeInTheDocument();
});
