import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { GripVertical } from 'lucide-react';
import { http, HttpResponse } from 'msw';
import { beforeEach, expect, it, vi } from 'vitest';
import { background, get, openPage } from '@/test/app';
import { bookingFlow } from '@/test/booking-flow';
import { editorSession, flow, flowVersion } from '@/test/records';
import { api, startMockServer } from '@/test/server';

const server = startMockServer();

// Every service in the list has this icon, and nothing else does. So it tells how often they are drawn.
vi.mock(import('lucide-react'), async (original) => ({
  ...(await original()),
  GripVertical: vi.fn(() => null) as never,
}));

beforeEach(() => {
  // A wide window, because only there the services have a panel.
  const media = window.matchMedia('');
  vi.spyOn(window, 'matchMedia').mockImplementation((query) =>
    Object.assign(Object.create(media) as MediaQueryList, {
      matches: query.includes('min-width'),
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }),
  );
  server.use(...background());
  server.use(
    get('/editor-sessions/:id', editorSession(bookingFlow())),
    get('/flows/:id', flow()),
    get('/flows/:id/versions', { items: [flowVersion()], nextCursor: null }),
    get('/flows/:id/versions/:versionId', { version: flowVersion(), graph: bookingFlow() }),
    http.post(api('/editor-sessions/:id/validate'), () =>
      HttpResponse.json({ valid: true, errors: [], warnings: [] }),
    ),
  );
});

it('does not draw the services again for every letter, because there can be hundreds', async () => {
  openPage('/editor/session-1');
  const list = await screen.findByRole('complementary', { name: 'Services' }, { timeout: 4000 });
  await within(list).findByRole('button', { name: /booking-service/ });
  await userEvent.click(screen.getByRole('radio', { name: 'Outline' }));
  await userEvent.click(screen.getByRole('button', { name: 'Create booking' }));
  const name = await screen.findByLabelText('Name');
  const before = vi.mocked(GripVertical).mock.calls.length;
  expect(before).toBeGreaterThan(0);
  await userEvent.type(name, ' now');
  expect(name).toHaveValue('Create booking now');
  expect(vi.mocked(GripVertical).mock.calls).toHaveLength(before);
});
