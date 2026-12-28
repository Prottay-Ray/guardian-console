import type {
  EnforcementMode,
  Flow,
  FlowSetting,
  MissingInstances,
  PublicationState,
  ServiceReadiness,
  SettingRollout,
} from '@/api/types';
import {
  audienceText,
  isWaiting,
  listed,
  MODE_LABELS,
  partText,
  runningNow,
} from '@/features/flows';
import { plural } from '@/lib/format';
import { inWords, known, textFor } from '@/lib/known';

/** Both pass by themselves within 30 seconds, unless something is wrong with the instance. */
const PASSES_BY_ITSELF = ['NOT_CONFIRMED', 'NOT_REPORTED'];

/** What keeps a version from starting. */
export type Obstacle =
  /** Nothing. The instances only need a moment. */
  | 'none'
  /** An instance said that it cannot use the version, so waiting alone does not help. */
  | 'unusable'
  /** It takes much longer than it should. */
  | 'late'
  /** Guardian was away, and does not know yet which instances there are. */
  | 'listening'
  /** The console gets no answer, so nobody knows how far it is. */
  | 'unreachable';

export function obstacleOf(
  { start }: FlowSetting,
  readiness: SettingRollout | undefined,
  isOutdated: boolean,
): Obstacle {
  if (isOutdated) {
    return 'unreachable';
  }
  if (readiness?.instancesKnown === false) {
    return 'listening';
  }
  if (start.late) {
    return 'late';
  }
  return readiness?.services.some((it) => it.missing.some(isUnusable)) ? 'unusable' : 'none';
}

export const isUnusable = ({ reason }: MissingInstances) => !PASSES_BY_ITSELF.includes(reason);

export function countsOf(services: readonly ServiceReadiness[]): { ready: number; total: number } {
  return {
    ready: services.reduce((sum, it) => sum + it.readyInstances, 0),
    total: services.reduce((sum, it) => sum + it.connectedInstances, 0),
  };
}

/** Follows on the name of the version. Without numbers while nobody knows them. */
export function waitingHeadline(
  { start }: FlowSetting,
  readiness: SettingRollout | undefined,
  obstacle: Obstacle,
): string {
  const waits = start.late ? 'still waits' : 'waits';
  const { ready, total } = countsOf(readiness?.services ?? []);
  if (obstacle === 'listening' || obstacle === 'unreachable' || total === 0) {
    return `${waits} until all instances are ready`;
  }
  return total === 1
    ? `${waits} for the connected instance`
    : `${waits}: ${ready} of ${total} instances are ready`;
}

const inMode = ({
  version,
  enforcementMode,
}: Pick<PublicationState, 'version' | 'enforcementMode'>) =>
  `version ${version} in ${textFor(MODE_LABELS, enforcementMode)}`;

/** What applies until the version starts. Audiences can differ. */
export function meanwhileText(setting: FlowSetting): string {
  const now = runningNow(setting);
  if (now.length === 0) {
    return 'Until then, the flow does not run, so nothing is checked.';
  }
  // The server names everybody else first, and their name only makes sense after the others.
  const newRuns = setting.start.newRuns.toSorted(
    (a, b) => Number(a.audienceIds.length === 0) - Number(b.audienceIds.length === 0),
  );
  const parts = newRuns.map((it) => {
    const state =
      it.version === null || it.enforcementMode === null
        ? 'no version'
        : inMode({ version: it.version, enforcementMode: it.enforcementMode });
    const part = partText(setting, it);
    return part ? `${state} (${part})` : state;
  });
  return `Until then, new runs use ${listed(parts, 10)}.`;
}

/** Why instances are missing, and what to do about it. */
export function missingText({ reason, instances }: MissingInstances, service: string) {
  const isOne = instances === 1;
  const it = isOne ? 'It' : 'They';
  const has = isOne ? 'has' : 'have';
  const update = `Update the Guardian SDK in ${service}.`;
  const look = `Restart ${isOne ? 'it' : 'them'}. If that does not help, look for errors of Guardian in the log of ${service}.`;
  const texts: Record<string, { what: string; toDo: string }> = {
    NOT_CONFIRMED: {
      what: `${it} still ${isOne ? 'does' : 'do'} not have the version, although it usually takes less than 30 seconds.`,
      toDo: look,
    },
    NOT_REPORTED: {
      what: `${it} ${has} the version, but did not say whether it works there.`,
      toDo: look,
    },
    SERVER_STORAGE_MISSING: {
      what: `The version needs server-side storage, and ${isOne ? 'it has' : 'they have'} none.`,
      toDo: `Set guardian.redis.url in the configuration of ${service}.`,
    },
    RULE_UNKNOWN: {
      what: `${it} cannot use this version, because the Guardian SDK there is too old for it.`,
      toDo: update,
    },
    SETTING_UNREADABLE: {
      what: `${it} cannot read the setting of this flow, because the Guardian SDK there is too old.`,
      toDo: update,
    },
  };
  return (
    known(texts, reason) ?? {
      what: `${it} cannot use this version: ${inWords(reason)}.`,
      toDo: `The log of ${service} says why. Usually the Guardian SDK there has to be updated.`,
    }
  );
}

const WITHOUT_IT: Record<EnforcementMode, string> = {
  ENFORCE:
    'Users who reach an instance that does not have it can get an error, until that instance has it.',
  MONITOR: 'Nobody gets an error, but an instance that does not have it checks nothing until then.',
  CONTEXT_ONLY:
    'Nobody gets an error, but an instance that does not have it passes no context until then.',
};

/** Says that it worked, and also when what was there before cannot run at once. */
export function cancelledText(
  { id, version }: FlowSetting,
  environment: string,
  { settings }: Pick<Flow, 'settings'>,
): string {
  const cancelled = `Version ${version} is cancelled in ${environment}`;
  const back = settings.find((it) => it.id === id);
  return back && isWaiting(back)
    ? `${cancelled}. Version ${back.version} waits until all instances have it, and then starts by itself.`
    : cancelled;
}

/** What starting it now means for users. */
export function startAnywayText({ version, enforcementMode }: FlowSetting): string {
  const effect = known(WITHOUT_IT, enforcementMode) ?? WITHOUT_IT.ENFORCE;
  return `New runs use version ${version} at once. ${effect}`;
}

/** What cancelling means for users. `restores` is `null` when nothing was there before. */
export function cancelText(setting: FlowSetting, restores: PublicationState | null): string {
  const never = `Version ${setting.version} does not start.`;
  if (!restores && runningNow(setting).length > 0) {
    return `${never} These audiences go on with the setting for the whole environment.`;
  }
  if (!restores?.enabled) {
    return `${never} The flow does not run here then, as it does not now, so users notice nothing.`;
  }
  const isForOthers = audienceText(restores) !== audienceText(setting);
  const whose = isForOthers ? ` for ${whoIn(restores)}` : '';
  const now = runsOf(setting, restores);
  const runsAlready = now.every((it) => it?.versionId === restores.versionId);
  if (runsAlready && now.every((it) => it?.enforcementMode === restores.enforcementMode)) {
    return `${never} New runs${whose} go on with ${inMode(restores)}, so users notice nothing.`;
  }
  const blocks =
    restores.enforcementMode === 'ENFORCE' ? ', which blocks requests that break the flow' : '';
  const mayWait = runsAlready
    ? ''
    : ` If instances no longer have version ${restores.version}, it waits for them first.`;
  return `${never} New runs${whose} use ${inMode(restores)}${blocks}.${mayWait}`;
}

const whoIn = (state: PublicationState) =>
  state.audienceIds.length === 0 ? 'the whole environment' : audienceText(state);

/** What those in a state use now, while the setting waits. `undefined` for whoever has no version. */
function runsOf(setting: FlowSetting, { audienceIds }: PublicationState) {
  const now = runningNow(setting);
  const ofEverybody =
    setting.audienceIds.length === 0 ? now.find((it) => it.audienceIds.length === 0) : undefined;
  return audienceIds.length === 0
    ? [ofEverybody]
    : audienceIds.map((id) => now.find((it) => it.audienceIds.includes(id)) ?? ofEverybody);
}

/** Instances that went away while the version waited. Nobody can tell whether they still run. */
export function lostText({ services, start }: SettingRollout, version: number): string | null {
  const lost = services.filter((it) => it.lostInstances > 0);
  const count = lost.reduce((sum, it) => sum + it.lostInstances, 0);
  if (count === 0) {
    return null;
  }
  const isOne = count === 1;
  const who = `${plural(count, 'instance')} of ${listed(lost.map((it) => it.serviceName))}`;
  const what =
    start.state === 'WAITING'
      ? `${isOne ? 'is' : 'are'} no longer connected, so version ${version} does not wait for ${isOne ? 'it' : 'them'}`
      : `went away while version ${version} waited`;
  return `${who} ${what}. If ${
    isOne ? 'it was' : 'they were'
  } stopped, all is well. If ${isOne ? 'it still runs, its' : 'they still run, their'} users stay on what ran before.`;
}
