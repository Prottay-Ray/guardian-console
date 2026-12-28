import type { EnforcementMode, SettingStart } from '@/api/types';

const CREATED = '2026-01-01T00:00:00Z';

/** It has started long ago. */
export function versionStart(changes: Partial<SettingStart> = {}): SettingStart {
  return {
    state: 'STARTED',
    waitingSince: CREATED,
    startedAt: CREATED,
    late: false,
    newRuns: [],
    ...changes,
  };
}

/** What a version is, as `newRuns` names it. */
interface Running {
  versionId: number;
  version: number;
  enforcementMode: EnforcementMode;
}

const NOTHING = { versionId: null, version: null, enforcementMode: null };

/** It waits, and new runs use this version until it starts. Without one, the flow does not run yet. */
export function waits(
  running: Running | null = null,
  changes: Partial<SettingStart> = {},
): SettingStart {
  return versionStart({
    state: 'WAITING',
    startedAt: null,
    newRuns: [{ audienceIds: [], ...(running ?? NOTHING) }],
    ...changes,
  });
}

/**
 * A setting for audiences becomes one for the whole environment. Until its version starts, only the audiences
 * have one, as the server names it.
 */
export function isExtended(
  running: Running,
  audienceIds: string[] = ['team-a'],
  changes: Partial<SettingStart> = {},
): SettingStart {
  return waits(null, {
    newRuns: [
      { audienceIds: [], ...NOTHING },
      { audienceIds, ...running },
    ],
    ...changes,
  });
}
