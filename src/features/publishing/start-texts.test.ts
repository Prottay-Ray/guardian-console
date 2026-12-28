import { describe, expect, it } from 'vitest';
import { publicationState, setting } from '@/test/records';
import { isExtended, versionStart, waits } from '@/test/start-records';
import { readiness, settingRollout } from '@/test/health-records';
import { cancelText, lostText, meanwhileText, missingText, startAnywayText } from './start-texts';

const first = { versionId: 7, version: 1, enforcementMode: 'MONITOR' } as const;
const waiting = setting({ versionId: 8, version: 2, start: waits(first) });

describe('what cancelling means', () => {
  it.each([
    ['the same as now', waiting, publicationState(first), /go on with version 1 in Monitor, so/],
    [
      'a stricter mode',
      waiting,
      publicationState({ ...first, enforcementMode: 'ENFORCE' }),
      /use version 1 in Enforce, which blocks requests/,
    ],
    ['nothing', setting({ start: waits() }), null, /does not run here then, as it does not now/],
    ['off', setting({ start: waits() }), publicationState({ enabled: false }), /does not run here/],
  ] as const)('says that it brings back %s', (_, shown, restores, text) => {
    expect(cancelText(shown, restores)).toMatch(text);
  });
});

it('names everybody else after the audiences that have a version', () => {
  expect(meanwhileText(setting({ start: isExtended(first) }))).toBe(
    'Until then, new runs use version 1 in Monitor (team-a) and no version (everybody else).',
  );
});

it('promises no error only where nothing is blocked', () => {
  expect(startAnywayText(setting({ enforcementMode: 'ENFORCE' }))).toMatch(/can get an error/);
  expect(startAnywayText(setting())).toMatch(/Nobody gets an error.*checks nothing/);
  expect(startAnywayText(setting({ enforcementMode: 'CONTEXT_ONLY' }))).toMatch(/no context/);
  // A mode that only a newer server knows could block.
  expect(startAnywayText(setting({ enforcementMode: 'STRICTER' as never }))).toMatch(/an error/);
});

it('has words for a reason that only a newer SDK knows', () => {
  const missing = { reason: 'SOMETHING_NEW', instances: 2, instanceIds: [] };
  expect(missingText(missing, 'booking-service')).toEqual({
    what: 'They cannot use this version: Something new.',
    toDo: 'The log of booking-service says why. Usually the Guardian SDK there has to be updated.',
  });
});

it('counts the instances that went away, also after the start', () => {
  const services = [
    readiness({ lostInstances: 2 }),
    readiness({ serviceId: 6, serviceName: 'payment-service', lostInstances: 1 }),
  ];
  expect(lostText(settingRollout({ services, start: versionStart() }), 2)).toBe(
    '3 instances of booking-service and payment-service went away while version 2 waited. If they were stopped, all is well. If they still run, their users stay on what ran before.',
  );
  expect(lostText(settingRollout(), 2)).toBeNull();
});
