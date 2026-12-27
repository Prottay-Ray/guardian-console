import type { Environment, EnvironmentType, Flow, FlowSetting, FlowVersion } from '@/api/types';
import { runningNow, settingsIn } from '@/features/flows';
import { known } from '@/lib/known';

const IMPORTANCE: Record<EnvironmentType, number> = { PRODUCTION: 0, STAGING: 1, DEVELOPMENT: 2 };

/** One that only a newer server knows comes last. */
function rankOf({ type }: Environment): number {
  return known(IMPORTANCE, type) ?? Infinity;
}

/**
 * The version that says best what a flow does: the one that most people meet. Without one that runs, it is
 * one that waits to start, and otherwise the newest.
 */
export function shownVersion(
  flow: Flow,
  environments: readonly Environment[],
  versions: readonly FlowVersion[],
): {
  version: FlowVersion | undefined;
  environment: Environment | undefined;
  /** What the version was chosen for. Missing when it only runs until the version of the setting starts. */
  setting: FlowSetting | undefined;
  /** Nobody meets it yet. */
  waits: boolean;
} {
  const versionOf = (id: number | undefined) => versions.find((it) => it.id === id);
  const byImportance = environments.toSorted((a, b) => rankOf(a) - rankOf(b));
  // The setting for the whole environment comes first.
  const chosen = byImportance.flatMap((environment) => {
    const setting = settingsIn(flow, environment.id).find((it) => it.enabled);
    return setting ? [{ environment, setting }] : [];
  });
  for (const { environment, setting } of chosen) {
    const version = versionOf(runningNow(setting)[0]?.versionId);
    if (version) {
      const isOfSetting = version.id === setting.versionId;
      return { version, environment, setting: isOfSetting ? setting : undefined, waits: false };
    }
  }
  for (const { environment, setting } of chosen) {
    const version = versionOf(setting.versionId);
    if (version) {
      return { version, environment, setting, waits: true };
    }
  }
  return { version: versions[0], environment: undefined, setting: undefined, waits: false };
}
