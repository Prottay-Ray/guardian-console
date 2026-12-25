import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { render, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { flowQuery } from '@/features/flows';
import { bookingFlow } from '@/test/booking-flow';
import { editorSession, flow } from '@/test/records';
import { api, csrfTokens, problem, startMockServer } from '@/test/server';
import { EditorContext } from '../editor-context';
import { Editor } from '../store/editor';
import { RecoveryDialogs } from './recovery-dialogs';

const server = startMockServer();
let editor: Editor;
let queryClient: QueryClient;

beforeEach(() => {
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  editor = new Editor({
    session: { ...editorSession(bookingFlow()), stale: true },
    base: null,
  });
  editor.start();
});

afterEach(() => editor.stop());

function showDialogs() {
  const router = createRouter({
    routeTree: createRootRoute({ component: RecoveryDialogs }),
    history: createMemoryHistory(),
  });
  render(
    <QueryClientProvider client={queryClient}>
      <EditorContext value={editor}>
        <RouterProvider router={router as never} />
      </EditorContext>
    </QueryClientProvider>,
  );
}

const buttons = () => screen.getAllByRole('button').map((button) => button.textContent);

it('says that the flow was deleted, even if it is still in the cache', async () => {
  queryClient.setQueryData(flowQuery(3).queryKey, flow());
  server.use(http.get(api('/flows/3'), () => problem(404, 'NOT_FOUND')));
  showDialogs();
  expect(await screen.findByRole('dialog', { name: 'This flow was deleted' })).toBeInTheDocument();
  expect(buttons()).toEqual(['Download my copy', 'Go to flows']);
});

it('offers the newest version when the flow still exists, once that is known', async () => {
  let answer: () => void = () => undefined;
  const isKnown = new Promise<void>((resolve) => (answer = resolve));
  server.use(
    http.get(api('/flows/3'), async () => {
      await isKnown;
      return HttpResponse.json(flow());
    }),
  );
  showDialogs();
  expect(await screen.findByRole('dialog', { name: /has changed since/ })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Download my copy' })).toBeEnabled();
  const edit = screen.getByRole('button', { name: 'Edit the newest version' });
  expect(edit).toHaveAttribute('aria-disabled', 'true');
  answer();
  await waitFor(() => expect(edit).toBeEnabled());
});

it('does not call the flow deleted when that could not be checked', async () => {
  server.use(http.get(api('/flows/3'), () => problem(503, 'DEPENDENCY_UNAVAILABLE')));
  showDialogs();
  const edit = await screen.findByRole('button', { name: 'Edit the newest version' });
  await waitFor(() => expect(edit).toBeEnabled());
  expect(screen.getByRole('dialog', { name: /has changed since/ })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Download my copy' })).toBeEnabled();
});

it('says that the access is gone when the session and the flow are', async () => {
  editor.stop();
  server.use(
    csrfTokens(),
    http.put(api('/editor-sessions/session-1/graph'), () => problem(404, 'NOT_FOUND')),
    http.get(api('/flows/3'), () => problem(404, 'NOT_FOUND')),
  );
  editor = new Editor({ session: editorSession(bookingFlow()), base: null });
  editor.start();
  editor.edit((graph) => ({ ...graph, contextPropagationEnabled: false }));
  showDialogs();
  expect(
    await screen.findByRole('dialog', { name: 'You no longer have access to this flow' }),
  ).toBeInTheDocument();
  expect(buttons()).toEqual(['Download my copy', 'Go to flows']);
});
