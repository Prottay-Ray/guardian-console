import { act, fireEvent, render, screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TooltipProvider } from '@/components/ui/tooltip';
import { user } from '@/test/records';
import { api, startMockServer } from '@/test/server';
import { IdleWarning, noteAnswer } from './idle-warning';

const server = startMockServer();
const MINUTE = 60_000;
const pass = (minutes: number) => act(() => vi.advanceTimersByTimeAsync(minutes * MINUTE));
const requests = vi.fn();

beforeEach(() => {
  vi.useFakeTimers();
  requests.mockClear();
  server.use(
    http.get(api('/auth/me'), () => {
      requests();
      return HttpResponse.json(user());
    }),
  );
  act(noteAnswer);
  render(<IdleWarning />, { wrapper: TooltipProvider });
});

afterEach(() => vi.useRealTimers());

describe('IdleWarning', () => {
  it('warns two minutes before the session ends', async () => {
    await pass(27);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await pass(1.5);
    expect(screen.getByRole('dialog', { name: 'Are you still there?' })).toBeInTheDocument();
    expect(requests).not.toHaveBeenCalled();
  });

  it('goes away once the server answers again', async () => {
    await pass(28.5);
    fireEvent.click(screen.getByRole('button', { name: 'Stay signed in' }));
    await pass(0);
    expect(requests).toHaveBeenCalledOnce();
    act(noteAnswer);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('does not ask someone who is typing', async () => {
    await pass(20);
    fireEvent.keyDown(document.body, { key: 'a' });
    await pass(8.1);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(requests).toHaveBeenCalled();
  });
});
