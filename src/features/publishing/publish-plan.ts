import { hasAccess } from '@/api/access';
import type {
  EnforcementMode,
  Environment,
  Flow,
  FlowSetting,
  FlowVersion,
  PublicationState,
} from '@/api/types';
import { audienceText, MODE_LABELS, runningNow, runsForAll, settingsIn } from '@/features/flows';
import { textFor } from '@/lib/known';

export function canPublishTo(flow: Flow, environment: Environment): boolean {
  return (
    flow.status === 'ACTIVE' &&
    environment.status === 'ACTIVE' &&
    hasAccess(flow, environment.protected ? 'MANAGER' : 'EDITOR')
  );
}

/** Whether a version can run in this mode. Without context there is nothing left to do then. */
export function canSkipChecks(version: FlowVersion): boolean {
  return version.contextPropagationEnabled;
}

/** Where a version goes next: the first environment that does not run it for everyone yet. */
export function nextEnvironment(
  flow: Flow,
  environments: readonly Environment[],
  versionId: number,
  after?: Environment,
): Environment | undefined {
  const start = after ? environments.findIndex((it) => it.id === after.id) + 1 : 0;
  return environments
    .slice(start)
    .find(
      (environment) =>
        canPublishTo(flow, environment) &&
        !settingsIn(flow, environment.id).some(
          (setting) =>
            setting.enabled && setting.audienceIds.length === 0 && setting.versionId === versionId,
        ),
    );
}

export interface PublishInput {
  /** `null` suggests the newest one. */
  versionId: number | null;
  /** `null` suggests the next one that does not run the version yet. */
  environmentId: number | null;
  isForAudiences: boolean;
  audienceIds: string[];
  /** `null` until the user chooses one. */
  mode: EnforcementMode | null;
  comment: string;
  /** The setting that the user opened to change it, whatever audiences it gets now. */
  editingId: number | null;
}

interface PublishContext {
  flow: Flow;
  /** Only finalized ones, newest first. */
  versions: readonly FlowVersion[];
  /** Only those that the user can publish to. */
  environments: readonly Environment[];
}

/** What publishing would do with this input. */
export function planPublish(input: PublishInput, context: PublishContext) {
  const { flow, versions, environments } = context;
  const version =
    input.versionId === null ? versions[0] : versions.find((it) => it.id === input.versionId);
  // Never another one than chosen, not even when the chosen one is gone.
  const environment =
    input.environmentId === null
      ? ((version && nextEnvironment(flow, environments, version.id)) ?? environments[0])
      : environments.find((it) => it.id === input.environmentId);
  const isForAudiences = input.isForAudiences && !environment?.protected;
  const audienceIds = isForAudiences ? input.audienceIds : [];
  const replaced =
    environment &&
    settingToReplace(settingsIn(flow, environment.id), { ...input, isForAudiences, audienceIds });
  const mode = possibleMode(version, input.mode ?? replaced?.enforcementMode ?? 'MONITOR');
  const after: PublicationState | undefined = version && {
    versionId: version.id,
    version: version.version,
    audienceIds,
    enforcementMode: mode,
    enabled: true,
  };
  return { version, environment, isForAudiences, replaced, mode, after };
}

function possibleMode(version: FlowVersion | undefined, mode: EnforcementMode): EnforcementMode {
  return mode === 'CONTEXT_ONLY' && version && !canSkipChecks(version) ? 'MONITOR' : mode;
}

type Target = Pick<PublishInput, 'isForAudiences' | 'audienceIds' | 'editingId'>;

/** The setting that publishing replaces, or `undefined` when it adds one. */
function settingToReplace(
  settings: readonly FlowSetting[],
  { isForAudiences, audienceIds, editingId }: Target,
): FlowSetting | undefined {
  const opened = settings.find((setting) => setting.id === editingId);
  if (opened || (isForAudiences && audienceIds.length === 0)) {
    return opened;
  }
  const key = (ids: readonly string[]) => ids.toSorted().join();
  return settings.find((setting) => key(setting.audienceIds) === key(audienceIds));
}

/**
 * What applies now to those whom publishing is about. Audiences without their own setting share the common one.
 * Where audiences differ, it is the state of those who notice the change most.
 */
export function appliesNow(
  flow: Flow,
  { environment, replaced }: Pick<ReturnType<typeof planPublish>, 'environment' | 'replaced'>,
  after: PublicationState,
): PublicationState | null {
  const setting =
    replaced ?? settingsIn(flow, environment?.id ?? 0).find((it) => it.audienceIds.length === 0);
  if (!setting || (isBlocking(after) && !runsForAll(setting))) {
    return null;
  }
  const running = runningNow(setting);
  return running.find((it) => !isBlocking(it)) ?? running[0] ?? null;
}

/** The settings that already cover these audiences, or the whole environment without any. */
export function settingsTaken(
  flow: Flow,
  environmentId: number,
  audienceIds: readonly string[],
): FlowSetting[] {
  return settingsIn(flow, environmentId).filter((setting) =>
    audienceIds.length === 0
      ? setting.audienceIds.length === 0
      : setting.audienceIds.some((id) => audienceIds.includes(id)),
  );
}

export interface SettingChange {
  label: string;
  /** `null` when there was nothing before. */
  from: string | null;
  to: string;
}

const ASPECTS: readonly { label: string; show: (state: PublicationState) => string }[] = [
  { label: 'Version', show: (state) => `Version ${state.version}` },
  { label: 'Mode', show: (state) => textFor(MODE_LABELS, state.enforcementMode) },
  { label: 'Applies to', show: audienceText },
  { label: 'State', show: (state) => (state.enabled ? 'On' : 'Off') },
];

/** What differs between two states of a setting. */
export function settingChanges(
  before: PublicationState | null,
  after: PublicationState,
): SettingChange[] {
  return ASPECTS.map(({ label, show }) => ({
    label,
    from: before && show(before),
    to: show(after),
  })).filter(({ from, to }) => from !== to);
}

const isBlocking = (state: PublicationState | null) =>
  state !== null && state.enabled && state.enforcementMode === 'ENFORCE';

/**
 * Tells what the change means for requests, when it is something to think about first. `isBroken` when
 * it is known that the flow would not be protected there, so that nobody relies on it.
 */
export function effectOnRequests(
  before: PublicationState | null,
  after: PublicationState,
  isBroken = false,
): string | null {
  if (isBlocking(after) && !isBlocking(before)) {
    const effect = isBroken
      ? 'Enforce would not protect the whole flow, for the reasons above.'
      : 'Guardian will block requests that break this flow.';
    return `${effect} ${whoStartsAgain(before)}`;
  }
  return isBlocking(before) && !isBlocking(after)
    ? 'Guardian will stop blocking requests that break this flow.'
    : null;
}

/** A run that was not checked, or that broke the rules, is not trusted once the flow enforces. */
function whoStartsAgain(before: PublicationState | null): string {
  if (!before?.enabled) {
    return 'Nothing runs for these users yet, so whoever is in the middle of the process has no run and is blocked at the next step. Choose Monitor first: runs begin there, and Enforce finds them later.';
  }
  return before.enforcementMode === 'CONTEXT_ONLY'
    ? 'Nothing was checked until now, so everyone in the middle of the flow has to start it again. Choose Monitor first, to see what would be blocked.'
    : 'Until now, requests that break the flow got through. Users whose run has already broken the flow have to start it again. Nobody else notices the change.';
}
