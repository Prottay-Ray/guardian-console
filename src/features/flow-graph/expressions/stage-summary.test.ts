import { expect, it } from 'vitest';
import type { ResolutionPolicy } from '@/api/types';
import { createStage } from '../model/edits';
import { writeUnfinished } from './syntax';
import { summarizeStage } from './stage-summary';

const stage = createStage({ serviceId: 5, name: 'Pay', position: { x: 0, y: 0 } });

function summary(
  requestValidator: string | null,
  responseValidator: string | null = null,
  resolutionPolicy: ResolutionPolicy = 'COOKIE_ONLY',
) {
  return summarizeStage({
    ...stage,
    identifier: {
      requestMatcher: null,
      lookupParams: null,
      indexParams: null,
      ...stage.identifier,
      resolutionPolicy,
    },
    validator: {
      delayMinMs: 0,
      delayMaxMs: null,
      repeatMin: 1,
      repeatMax: 1,
      ...stage.validator,
      requestValidator,
      responseValidator,
    },
  }).join(' · ');
}

const AMOUNT = 'request.body.amount == context.price';
const SUCCESS = 'response.statusCode >= 200 && response.statusCode < 300';

it.each([
  [null, null, ''],
  [AMOUNT, null, 'Checks amount = price'],
  ['request.body.amount == context.amount', null, 'Checks amount = context.amount'],
  ['request.body.amount <= 100', null, 'Checks amount ≤ 100'],
  [`${AMOUNT} && request.body.id != ""`, null, '2 checks'],
  [AMOUNT, SUCCESS, '2 checks'],
  [null, SUCCESS, 'Checks the response status'],
  [null, 'response.body.state == "OK"', 'Checks response state = "OK"'],
  ['request.body.items.size() > 0', null, '1 check'],
  [`request.body.amount == ${writeUnfinished('')}`, null, '1 check'],
])('%s and %s: %s', (request, response, text) => {
  expect(summary(request, response)).toBe(text);
});

it('says when the run is not only found by the cookie', () => {
  expect(summary(AMOUNT, null, 'IDENTIFIER_ONLY')).toBe('By lookup · Checks amount = price');
  expect(summary(null, null, 'COOKIE_OR_IDENTIFIER')).toBe('By cookie or lookup');
});
