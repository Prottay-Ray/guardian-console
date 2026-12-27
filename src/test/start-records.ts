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

/** It waits, and new runs use this version until it starts. Without one, the flow does not run yet. */
export function waits(
  running: { versionId: number; version: number; enforcementMode: EnforcementMode } | null = null,
  changes: Partial<SettingStart> = {},
): SettingStart {
  const nothing = { versionId: null, version: null, enforcementMode: null };
  return versionStart({
    state: 'WAITING',
    startedAt: null,
    newRuns: [{ audienceIds: [], ...(running ?? nothing) }],
    ...changes,
  });
}
