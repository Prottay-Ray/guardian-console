import type { Environment, Flow, FlowSetting, PublicationState } from '@/api/types';

/** Audience IDs are free of spaces and commas, so this reads as a list. */
export function audienceText({ audienceIds }: { audienceIds: readonly string[] }): string {
  return audienceIds.length === 0 ? 'Whole environment' : audienceIds.join(', ');
}

/** What a flow does in an environment: for all of it first, then for its audiences. */
export function settingsIn(flow: Flow, environmentId: number): FlowSetting[] {
  return flow.settings
    .filter((setting) => setting.environmentId === environmentId)
    .toSorted(
      (a, b) =>
        Number(a.audienceIds.length > 0) - Number(b.audienceIds.length > 0) ||
        audienceText(a).localeCompare(audienceText(b)),
    );
}

/** Whether the version waits until all connected instances have it. Where the flow is off, nobody waits. */
export const isWaiting = ({ enabled, start }: Pick<FlowSetting, 'enabled' | 'start'>) =>
  enabled && start.state === 'WAITING';

/**
 * What new runs really use now. That is another version while the one of the setting waits, and none
 * when nothing ran before. Audiences can differ then, so there can be several.
 */
export function runningNow(setting: FlowSetting): PublicationState[] {
  if (!setting.enabled) {
    return [];
  }
  if (!isWaiting(setting)) {
    return [setting];
  }
  return setting.start.newRuns.flatMap(({ versionId, version, enforcementMode, audienceIds }) =>
    versionId === null || version === null || enforcementMode === null
      ? []
      : [{ versionId, version, enforcementMode, audienceIds, enabled: true }],
  );
}

/**
 * Whether there is a version for everybody that the setting is for. While a setting for audiences is extended
 * to the whole environment, only those audiences have one.
 */
export const runsForAll = (setting: FlowSetting) =>
  setting.enabled &&
  (!isWaiting(setting) || setting.start.newRuns.every((it) => it.versionId !== null));

/** Whom a part of what runs now is for, or `null` when it is for everybody that the setting is for. */
export function partText(
  { start }: Pick<FlowSetting, 'start'>,
  { audienceIds }: { audienceIds: readonly string[] },
): string | null {
  if (start.state !== 'WAITING' || start.newRuns.length < 2) {
    return null;
  }
  return audienceIds.length === 0 ? 'everybody else' : audienceText({ audienceIds });
}

/** The environments where new runs use a version now. */
export function environmentsUsing(
  flow: Flow,
  environments: readonly Environment[],
  versionId: number,
): Environment[] {
  return environments.filter((environment) =>
    settingsIn(flow, environment.id)
      .flatMap(runningNow)
      .some((it) => it.versionId === versionId),
  );
}

/** The settings with a version that waits to start, in the order of the environments. */
export function waitingFor(
  flow: Flow,
  environments: readonly Environment[],
  versionId: number,
): { environment: Environment; setting: FlowSetting }[] {
  return environments.flatMap((environment) => {
    const setting = settingsIn(flow, environment.id).find(
      (it) => isWaiting(it) && it.versionId === versionId,
    );
    return setting ? [{ environment, setting }] : [];
  });
}

/** The environments that a flow is on in, also where its first version still waits. */
export function environmentsRunning(
  flow: Flow,
  environments: readonly Environment[],
): Environment[] {
  return environments.filter((environment) =>
    settingsIn(flow, environment.id).some((setting) => setting.enabled),
  );
}
