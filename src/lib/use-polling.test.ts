import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { usePolling } from './use-polling';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

it('stops when nobody uses the page, so that the session can end, and goes on afterwards', () => {
  const { result } = renderHook(() => usePolling(5000));
  const wait = (minutes: number) => {
    act(() => {
      vi.advanceTimersByTime(minutes * 60_000);
    });
  };
  const press = () => {
    act(() => {
      window.dispatchEvent(new Event('keydown'));
    });
  };
  wait(9);
  press();
  wait(9);
  expect(result.current).toBe(5000);
  wait(2);
  expect(result.current).toBe(false);
  press();
  expect(result.current).toBe(5000);
});
