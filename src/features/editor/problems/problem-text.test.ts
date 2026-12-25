import { expect, it } from 'vitest';
import type { ValidationIssue } from '@/api/types';
import { bookingFlow, KEYS } from '@/test/booking-flow';
import { problemText } from './problem-text';

const issue = (changes: Partial<ValidationIssue>): ValidationIssue => ({
  code: 'REQUIRED',
  field: null,
  message: 'What the server says',
  stageKey: null,
  ...changes,
});

it('uses the words of the settings, and otherwise those of the server', () => {
  expect(problemText(issue({ field: 'ttlMs' }))).toMatch(/^Set how long to keep the run/);
  expect(problemText(issue({ code: 'INVALID_TIMING', field: 'ttlMs' }))).toBe(
    'What the server says',
  );
  expect(problemText(issue({ code: 'START_COUNT' }))).toBe('What the server says');
});

it('tells apart what is too long for a cookie and what is too long for any run', () => {
  const tooLong = issue({ code: 'INVALID_STORAGE', field: 'ttlMs' });
  const stage = bookingFlow().stages.find((it) => it.stageKey === KEYS.create);
  const days = (count: number) => stage && { ...stage, ttlMs: count * 86_400_000 };
  expect(problemText(tooLong, days(2))).toMatch(/^A cookie can keep the run/);
  expect(problemText(tooLong, days(31))).toMatch(/^Every run ends 30 days/);
});
