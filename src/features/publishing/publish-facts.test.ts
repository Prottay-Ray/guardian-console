import { describe, expect, it } from 'vitest';
import type { EnforcementMode } from '@/api/types';
import { formatDateTime } from '@/lib/format';
import { ENVIRONMENTS, flow, publication, publicationState, setting } from '@/test/records';
import { connectedFact, elsewhereFact, monitorFact } from './publish-facts';

const at = (day: number) => `2026-01-0${day}T08:00:00Z`;
const inMode = (enforcementMode: EnforcementMode, versionId = 7) =>
  publicationState({ enforcementMode, versionId });

describe('the services of a version', () => {
  const booking = { name: 'booking', connectedInstances: 2 };
  const payment = { name: 'payment', connectedInstances: 1 };
  const away = { name: 'refund', connectedInstances: 0 };
  it.each([
    [[booking], 'booking, 2 instances', false],
    [[booking, payment], 'All 2 services, 3 instances', false],
    [[booking, away], '1 of 2 services. No instance of refund', true],
    [[away], 'No instance of refund, so nothing is checked yet', true],
  ])('%j: %s', (services, text, isWarning) => {
    expect(connectedFact(services)).toEqual({ text, isWarning });
  });
});

describe('where else a version runs', () => {
  const [development] = ENVIRONMENTS;
  const others = ENVIRONMENTS.slice(0, 2);
  const stopped = publication({
    environmentId: 1,
    before: inMode('MONITOR'),
    after: inMode('MONITOR', 8),
    publishedAt: at(4),
  });

  it('names the environments with the mode, and the audiences', () => {
    const settings = [
      setting(),
      setting({ id: 12, environmentId: 2, audienceIds: ['team-a'], enforcementMode: 'ENFORCE' }),
      setting({ id: 13, environmentId: 2, versionId: 8 }),
    ];
    expect(elsewhereFact(flow({ settings }), 7, others, [stopped]).text).toBe(
      'Development (Monitor), Staging for team-a (Enforce)',
    );
  });

  it('says until when it ran, or that it never did', () => {
    expect(elsewhereFact(flow(), 7, others, [stopped])).toEqual({
      text: `${development?.name}, until ${formatDateTime(at(4))}`,
      isWarning: false,
    });
    expect(elsewhereFact(flow(), 9, others, [stopped]).isWarning).toBe(true);
  });
});

describe('whether a version was watched in Monitor', () => {
  const began = publication({ after: inMode('MONITOR'), publishedAt: at(1) });
  const ended = publication({
    before: inMode('MONITOR'),
    after: inMode('ENFORCE'),
    publishedAt: at(3),
  });

  it('says since when, and until when', () => {
    expect(monitorFact(7, [began]).text).toBe(`Since ${formatDateTime(at(1))}`);
    expect(monitorFact(7, [ended, began]).text).toBe(
      `${formatDateTime(at(1))} to ${formatDateTime(at(3))}`,
    );
  });

  it('means this version, for everybody', () => {
    const someone = publicationState({ audienceIds: ['team-a'] });
    expect(monitorFact(8, [ended, began]).isWarning).toBe(true);
    expect(monitorFact(7, [publication({ after: someone })]).isWarning).toBe(true);
  });
});
