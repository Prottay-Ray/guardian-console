import { useEffect, useState } from 'react';
import type { FlowSetting } from '@/api/types';
import { isWaiting, useHealth } from '@/features/flows';
import { useNow } from '@/lib/use-now';
import { switchOf, type Switch } from './switch-texts';

/** The SDK asks every 30 seconds, and the answer to one request is only confirmed by the next. */
const SLOW_AFTER_MS = 90_000;
/** Whoever opens the page this soon after a start still wants to know who uses the version. */
const RECENT_MS = 3 * 60_000;

/** Follows the instances from the start of a version until all of them use it. */
export function useSwitch(flowId: number, setting: FlowSetting, since: number | undefined) {
  const known = useHealth({ flowId, setting });
  const { waitingSince, startedAt } = setting.start;
  const waits = isWaiting(setting);
  const found: Switch = switchOf(setting, known, since);
  const isSwitching = setting.enabled && !waits && found.step === 'switching';
  const now = useNow();
  const isRecent = startedAt !== null && now - Date.parse(startedAt) < RECENT_MS;
  const [seen, setSeen] = useState<{ start: string; waited: boolean } | null>(null);
  if ((waits || (isSwitching && isRecent)) && seen?.start !== waitingSince) {
    setSeen({ start: waitingSince, waited: waits });
  }
  const isSeen = seen?.start === waitingSince;
  return {
    ...known,
    found,
    waits,
    /** Whether somebody has followed it here, so that the end of it is news. */
    isSeen,
    sawItWait: isSeen && seen.waited,
    isSlow: useIsSlow(isSwitching),
  };
}

/** Measured here, because the clock of the server can be another one. */
function useIsSlow(isSwitching: boolean): boolean {
  const [isSlow, setSlow] = useState(false);
  useEffect(() => {
    if (!isSwitching) {
      return undefined;
    }
    const timer = setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    return () => {
      clearTimeout(timer);
      setSlow(false);
    };
  }, [isSwitching]);
  return isSwitching && isSlow;
}
