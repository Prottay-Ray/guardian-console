import type { ReactNode } from 'react';
import type { FlowSetting, SettingRollout } from '@/api/types';
import { DateTime } from '@/components/ui/date-time';
import { MODE_LABELS, names, type Health } from '@/features/flows';
import { textFor } from '@/lib/known';

/** How far the instances are with a version that has started, or with a change that needs no start. */
export type Switch =
  /** The answer about it is still on its way. */
  | { step: 'asking' }
  /** The console gets no answer. */
  | { step: 'unreachable' }
  /** Guardian was away, and does not know yet which instances there are. */
  | { step: 'listening' }
  | { step: 'nobody' }
  /** An instance said that it cannot use the version, so not everybody will ever have it. */
  | { step: 'unusable' }
  | { step: 'switching'; updated: number; total: number; late: string }
  | { step: 'done'; total: number };

interface Known {
  health: Health | undefined;
  readiness: SettingRollout | undefined;
  /** When the answer arrived. */
  readAt: number;
  isOutdated: boolean;
}

/** `since` is when somebody changed the setting here. An older answer is about what was there before. */
export function switchOf({ start }: FlowSetting, known: Known, since = 0): Switch {
  const { health, readiness, readAt, isOutdated } = known;
  if (isOutdated) {
    return { step: 'unreachable' };
  }
  const isCurrent =
    readAt >= since &&
    readiness?.start.state === start.state &&
    readiness.start.waitingSince === start.waitingSince;
  if (!health || !isCurrent) {
    return { step: 'asking' };
  }
  if (!readiness.instancesKnown) {
    return { step: 'listening' };
  }
  const total = sum(health.connected.map((it) => it.connectedInstances));
  if (total === 0) {
    return { step: 'nobody' };
  }
  // Such an instance has it, but goes on with an older version or checks nothing.
  if (health.problems.some((it) => it.stageKey === null)) {
    return { step: 'unusable' };
  }
  const updated = sum(health.connected.map((it) => it.updatedInstances));
  return health.late.length > 0
    ? { step: 'switching', updated, total, late: names(health.late) }
    : { step: 'done', total };
}

/**
 * A change of only the mode does not start the version again. Everybody can see that in the setting, so the
 * dialog after the change and the page of the flow say the same.
 */
export function isChangedSinceStart({ start: { startedAt }, modifiedAt }: FlowSetting): boolean {
  return startedAt !== null && Date.parse(startedAt) < Date.parse(modifiedAt);
}

/** Follows on the name of the version. */
export function switchHeadline(found: Switch, isNewVersion: boolean): string {
  const what = isNewVersion ? 'has started' : 'is changed';
  switch (found.step) {
    case 'nobody':
      return `${what}, but no instance is connected`;
    case 'unusable':
      return `${what}, but not every instance can use it`;
    case 'switching':
      return found.total === 1
        ? `${what}, and the connected instance now switches to it`
        : `${what}: ${found.updated} of ${found.total} instances use it so far`;
    case 'done':
      return `is in use by ${found.total === 1 ? 'the connected instance' : `all ${found.total} connected instances`}`;
    default:
      return what;
  }
}

export interface SwitchContext {
  isNewVersion: boolean;
  /** It started without waiting for anybody. */
  startedAtOnce: boolean;
  /** It takes much longer than it should. */
  isSlow: boolean;
}

/** What it means for requests now, and whether there is something to wait for. */
export function switchText(setting: FlowSetting, found: Switch, context: SwitchContext): ReactNode {
  const { isNewVersion, startedAtOnce, isSlow } = context;
  const mode = textFor(MODE_LABELS, setting.enforcementMode);
  switch (found.step) {
    case 'asking':
      return 'Looking which instances use it.';
    case 'unreachable':
      return 'Guardian does not answer right now, so nobody can see which instances use it. This page tries again by itself.';
    case 'listening':
      return 'Guardian was away for a moment, and does not know yet which instances use it. That takes up to 90 seconds.';
    case 'nobody':
      return `So nothing is checked yet. Instances use it in ${mode} as soon as they connect.`;
    case 'unusable':
      return `The others use it in ${mode}. What is wrong stands below.`;
    case 'switching':
      return switchingText(found, isSlow);
    case 'done': {
      if (!isNewVersion) {
        return `It runs there in ${mode}.`;
      }
      const { startedAt } = setting.start;
      return (
        <>
          {startedAtOnce
            ? 'It did not have to wait, because all connected instances had it already. '
            : startedAt !== null && (
                <>
                  It started at <DateTime at={startedAt} seconds timeOnly />.{' '}
                </>
              )}
          New runs use it in {mode}. Runs that started before stay on their version.
        </>
      );
    }
  }
}

/** The page can only know it after the next request of an instance, so it is a little behind. */
function switchingText({ total, late }: { total: number; late: string }, isSlow: boolean): string {
  const isOne = total === 1;
  if (isSlow) {
    return `This takes longer than usual at ${late}. Until an instance has switched, it goes on as before. Restart ${isOne ? 'it' : 'those that are missing'}. If that does not help, look for errors of Guardian in the log of ${late}.`;
  }
  return `This takes up to 30 seconds, and can take a little longer to show here. Until then, ${
    isOne ? 'the instance goes' : 'the others go'
  } on as before. Before you try a request, wait until this says that ${
    isOne ? 'the instance uses it' : 'all instances use it'
  }.`;
}

export const isAsExpected = ({ step }: Switch, isSlow: boolean) =>
  step !== 'unusable' && step !== 'unreachable' && !(step === 'switching' && isSlow);

const sum = (counts: readonly number[]) => counts.reduce((total, count) => total + count, 0);
