import { expect, it } from 'vitest';
import type { ValidationIssue } from '@/api/types';
import { problemText } from './problem-text';

const issue = (changes: Partial<ValidationIssue>): ValidationIssue => ({
  code: 'REQUIRED',
  field: null,
  message: 'What the server says',
  stageKey: null,
  ...changes,
});

it('uses the words of the settings, and otherwise those of the server', () => {
  expect(problemText(issue({ field: 'ttlMs' }))).toMatch(/^Set how long to keep the context/);
  expect(problemText(issue({ code: 'INVALID_TIMING', field: 'ttlMs' }))).toBe(
    'What the server says',
  );
  expect(problemText(issue({ code: 'START_COUNT' }))).toBe('What the server says');
});
