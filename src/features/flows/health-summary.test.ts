import { describe, expect, it } from 'vitest';
import type { FlowHealth } from '@/api/types';
import { counted, flowHealth, serviceRollout, stageActivity } from '@/test/health-records';
import { flowListItem, setting } from '@/test/records';
import { formatTime } from '@/lib/format';
import { healthOf } from './health';
import { doubtsOf, doubtSummary, healthSummary } from './health-summary';

const NOW = Date.parse('2026-06-01T12:00:00Z');
const summary = (changes: Partial<FlowHealth>) =>
  healthSummary(flowListItem({ settings: [setting()], health: [flowHealth(changes)] }), 1, NOW);

describe('what a list says about a flow', () => {
  const failing = { failingStages: counted('Pay') };
  const away = { missingServices: counted('payment-service') };
  const monitored = { monitoringServices: counted('refund-service') };
  const silent = { silentInstances: 1 };
  const idle = { stagesWithoutRequest: counted('Pay', 'Verify') };

  it('is only the most urgent, and nothing when all is well', () => {
    expect(summary({ ...failing, ...monitored, ...away, ...silent, ...idle })).toEqual({
      text: 'Pay does not work',
      tone: 'danger',
    });
    // Somebody decided it, so it is no fault, but "Enforce" stands right above it.
    expect(summary({ ...monitored, ...away, ...silent, ...idle })).toEqual({
      text: 'refund-service only monitors it',
      tone: 'warning',
    });
    expect(summary({ ...away, ...silent, ...idle })).toEqual({
      text: 'payment-service not connected',
      tone: 'warning',
    });
    expect(summary({ ...silent, ...idle })).toEqual({
      text: 'Not known whether it works',
      tone: 'warning',
    });
    expect(summary(idle)).toEqual({ text: 'No request yet at Pay and Verify', tone: 'muted' });
    expect(summary({})).toBeNull();
  });

  it.each<[string, Partial<FlowHealth>]>([
    ['2 stages do not work', { failingStages: counted('Pay', 'Verify') }],
    ['booking-service cannot use this version', { failingServices: counted('booking-service') }],
    ['a and b only monitor it', { monitoringServices: counted('a', 'b') }],
    ['2 problems', { ...failing, failingServices: counted('booking-service') }],
    ['A stage does not work', { failingStages: { count: 1, names: [] } }],
    ['No request yet', { stages: 2, ...idle }],
    [
      'No request yet at A, B, C and 2 more',
      { stagesWithoutRequest: counted('A', 'B', 'C', 'D', 'E') },
    ],
    ['No request yet at 2 stages', { stagesWithoutRequest: { count: 2, names: [] } }],
    ['No request yet at A and 1 more', { stagesWithoutRequest: { count: 2, names: ['A'] } }],
  ])('counts what it cannot name: %s', (text, changes) => {
    expect(summary(changes)?.text).toBe(text);
  });

  it('is as urgent as what happens to the requests when a service cannot use the version', () => {
    const one = { failingServices: counted('booking-service') };
    expect(summary({ ...one, usesOlderVersion: false })).toEqual({
      text: 'Users are blocked now: booking-service cannot use this version',
      tone: 'danger',
    });
    expect(summary({ ...one, usesOlderVersion: null })?.tone).toBe('danger');
    expect(summary({ ...one, usesOlderVersion: true })).toEqual({
      text: 'booking-service is not up to date',
      tone: 'warning',
    });
    expect(summary({ failingServices: counted('a', 'b'), usesOlderVersion: true })?.text).toBe(
      'a and b are not up to date',
    );
    // A stage that does not work stays red.
    expect(summary({ ...one, ...failing, usesOlderVersion: true })).toEqual({
      text: '2 problems',
      tone: 'danger',
    });
  });

  it('says when users will be blocked, while the version still waits for its time', () => {
    const health = [flowHealth({ failingServices: counted('a'), usesOlderVersion: false })];
    const at = (...times: string[]) => {
      const settings = times.map((effectiveAt, index) =>
        setting({
          id: index,
          effectiveAt,
          enforcementMode: 'ENFORCE',
          audienceIds: index === 0 ? [] : [`team-${index}`],
        }),
      );
      return healthSummary(flowListItem({ settings, health }), 1, NOW)?.text;
    };
    const later = '2026-06-01T12:00:30Z';
    expect(at(later)).toBe(
      `Users will be blocked from ${formatTime(later)} on: a cannot use this version`,
    );
    // Nobody can tell which of the two it is.
    expect(at(later, '2026-05-01T00:00:00Z')).toBe('a cannot use this version');
    expect(at('2026-06-01T12:00:00Z')).toBe('Users are blocked now: a cannot use this version');
  });

  it('never takes silence of the server for good news', () => {
    const unknown = { text: 'Not known whether it works', tone: 'muted' };
    const settings = [setting()];
    expect(healthSummary(flowListItem({ settings, health: null }), 1, NOW)).toEqual(unknown);
    // The setting is newer than what is known.
    expect(healthSummary(flowListItem({ settings, health: [] }), 1, NOW)).toEqual(unknown);
  });

  it('is nothing where the flow is off', () => {
    const settings = [setting({ enabled: false })];
    expect(healthSummary(flowListItem({ settings, health: null }), 1, NOW)).toBeNull();
    expect(healthSummary(flowListItem({ settings, health: null }), 2, NOW)).toBeNull();
  });
});

it('says the same about a single setting', () => {
  const text = (...rollout: Parameters<typeof serviceRollout>) =>
    doubtSummary(
      doubtsOf(
        healthOf(setting(), {
          items: [serviceRollout(...rollout)],
          stages: [stageActivity({ lastRequestAt: null })],
        }),
      ),
    )?.text;
  expect(text({ connectedInstances: 0 })).toBe('booking-service not connected');
  expect(text({ reportingInstances: 1 })).toBe('Not known whether it works');
  expect(text()).toBe('No request yet');
});
