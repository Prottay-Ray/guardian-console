import { describe, expect, it } from 'vitest';
import type { ServiceRollout, SettingRollout } from '@/api/types';
import { healthOf } from '@/features/flows';
import {
  instanceProblem,
  readiness,
  serviceRollout,
  settingRollout,
  stageActivity,
} from '@/test/health-records';
import { setting } from '@/test/records';
import { versionStart, waits } from '@/test/start-records';
import { isAsExpected, switchHeadline, switchOf, switchText } from './switch-texts';

const started = setting({ version: 2, enforcementMode: 'ENFORCE', start: versionStart() });
const all = readiness({ readyInstances: 2, missing: [] });

function known(items: ServiceRollout[], changes: Partial<SettingRollout> = {}) {
  return {
    health: healthOf(started, { items, stages: [stageActivity()] }),
    readiness: settingRollout({ start: started.start, services: [all], ...changes }),
    readAt: 1000,
    isOutdated: false,
  };
}

const context = { isNewVersion: true, startedAtOnce: false, isSlow: false };
const payment = { serviceId: 6, serviceName: 'payment-service' };

describe('how far the instances are after a start', () => {
  it.each([
    ['done', [serviceRollout()], /^is in use by all 2 connected instances$/],
    ['switching', [serviceRollout({ updatedInstances: 1 })], /^has started: 1 of 2 instances/],
    [
      'nobody',
      [serviceRollout({ connectedInstances: 0, updatedInstances: 0 })],
      /^has started, but no instance is connected$/,
    ],
    [
      'unusable',
      [serviceRollout({ problems: [instanceProblem({ code: 'RULE_UNKNOWN', stageKey: null })] })],
      /^has started, but not every instance can use it$/,
    ],
  ] as const)('is %s', (step, items, headline) => {
    const found = switchOf(started, known([...items]));
    expect(found.step).toBe(step);
    expect(switchHeadline(found, true)).toMatch(headline);
  });

  it('says of a single instance when to try a request', () => {
    const one = serviceRollout({ connectedInstances: 1, updatedInstances: 0 });
    const found = switchOf(started, known([one]));
    expect(switchHeadline(found, true)).toBe(
      'has started, and the connected instance now switches to it',
    );
    expect(switchText(started, found, context)).toBe(
      'This takes up to 30 seconds, and can take a little longer to show here. Until then, the instance goes on as before. Before you try a request, wait until this says that the instance uses it.',
    );
  });

  it('does not take an answer about what was there before for this one', () => {
    const before = known([serviceRollout()]);
    expect(switchOf(started, before, 1001).step).toBe('asking');
    expect(switchOf(started, before, 1000).step).toBe('done');
    const waiting = known([serviceRollout()], { start: waits() });
    expect(switchOf(started, waiting).step).toBe('asking');
    const older = versionStart({ waitingSince: '2025-01-01T00:00:00Z' });
    expect(switchOf(started, known([serviceRollout()], { start: older })).step).toBe('asking');
  });

  it('claims nothing when nobody knows', () => {
    const items = [serviceRollout()];
    expect(switchOf(started, { ...known(items), isOutdated: true }).step).toBe('unreachable');
    expect(switchOf(started, known(items, { instancesKnown: false })).step).toBe('listening');
    expect(switchOf(started, { ...known(items), health: undefined }).step).toBe('asking');
  });

  it('names the service that takes too long, and what to do', () => {
    const items = [serviceRollout(), serviceRollout({ ...payment, updatedInstances: 1 })];
    const found = switchOf(started, known(items));
    expect(isAsExpected(found, false)).toBe(true);
    expect(isAsExpected(found, true)).toBe(false);
    expect(switchText(started, found, { ...context, isSlow: true })).toMatch(
      /longer than usual at payment-service\..* Restart those that are missing\./,
    );
  });

  it('speaks of a change when the version stays the same', () => {
    const changed = { ...context, isNewVersion: false };
    const one = serviceRollout({ connectedInstances: 1, updatedInstances: 0 });
    expect(switchHeadline(switchOf(started, known([one])), false)).toMatch(/^is changed, and/);
    expect(switchText(started, switchOf(started, known([serviceRollout()])), changed)).toBe(
      'It runs there in Enforce.',
    );
  });
});
