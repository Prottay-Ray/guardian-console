import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { settingsApi } from '@/api/endpoints';
import { ApiError, hasCode } from '@/api/errors';
import { AUDIENCE_ID, MAX_AUDIENCES } from '@/api/limits';
import type { Environment, Flow, FlowSetting, FlowVersion, PublicationState } from '@/api/types';
import { environmentsQuery, refreshEnvironments } from '@/features/environments';
import { flowQuery, refreshFlows, settingsIn } from '@/features/flows';
import {
  canPublishTo,
  planPublish,
  settingChanges,
  settingsTaken,
  type PublishInput,
} from './publish-plan';

/** What the dialog begins with. Everything else is suggested. */
export interface PublishStart {
  versionId?: number;
  environmentId?: number;
  /** The setting to change. */
  setting?: FlowSetting;
  /** What ran before and should run again, with the same audiences and mode. */
  restore?: PublicationState;
}

/** Why the last attempt was refused, when someone else published in the meantime. */
export type Conflict =
  | { kind: 'changed'; before: FlowSetting | null; after: FlowSetting | null }
  | { kind: 'taken'; settings: FlowSetting[] };

interface PublishOptions {
  flow: Flow;
  versions: readonly FlowVersion[];
  start: PublishStart;
  onPublished: (flow: Flow, setting: FlowSetting | undefined, isNewVersion: boolean) => void;
}

function initialInput(start: PublishStart): PublishInput {
  const { versionId, environmentId, setting, restore } = start;
  const audienceIds = (restore ?? setting)?.audienceIds ?? [];
  return {
    versionId: versionId ?? restore?.versionId ?? setting?.versionId ?? null,
    environmentId: environmentId ?? setting?.environmentId ?? null,
    isForAudiences: audienceIds.length > 0,
    audienceIds,
    mode: restore?.enforcementMode ?? null,
    comment: '',
    editingId: setting?.id ?? null,
  };
}

/** Everything about publishing a version except how it looks. */
export function usePublish({ flow, versions, start, onPublished }: PublishOptions) {
  const queryClient = useQueryClient();
  const allEnvironments = useQuery(environmentsQuery).data ?? [];
  /**
   * What the user has seen. The cache can move on while the dialog is open, and replacing a setting
   * that nobody looked at would hide the change of someone else.
   */
  const [seen, setSeen] = useState(flow);
  const [input, setInput] = useState(() => initialInput(start));
  const [conflict, setConflict] = useState<Conflict | null>(null);

  const finalized = versions.filter((it) => it.status === 'FINALIZED');
  const environments = allEnvironments.filter((it) => canPublishTo(flow, it));
  const plan = planPublish(input, { flow: seen, versions: finalized, environments });
  const { environment, replaced, after } = plan;

  /** Shows what someone else did, and keeps everything the user entered. */
  const catchUp = async (error: Error) => {
    if (!environment || !hasCode(error, 'STALE_EDIT', 'SETTING_EXISTS', 'NOT_FOUND')) {
      return;
    }
    const current = await queryClient.query({ ...flowQuery(flow.id), staleTime: 0 });
    // Pins what was only suggested, so that nothing on the screen changes by itself.
    const kept = { ...input, environmentId: environment.id, mode: plan.mode };
    const next = planPublish(kept, { flow: current, versions: finalized, environments }).replaced;
    const taken = hasCode(error, 'SETTING_EXISTS')
      ? settingsTaken(current, environment.id, error instanceof ApiError ? error.audienceIds : [])
      : [];
    const others = taken.filter((setting) => setting.id !== next?.id);
    if (others.length > 0) {
      setConflict({ kind: 'taken', settings: others });
    } else if (replaced?.revision !== next?.revision || replaced?.id !== next?.id) {
      setConflict({ kind: 'changed', before: replaced ?? null, after: next ?? null });
    }
    setInput(kept);
    setSeen(current);
  };

  const publish = useMutation({
    mutationFn: (target: { environment: Environment; after: PublicationState }) => {
      const comment = input.comment.trim();
      const request = {
        versionId: target.after.versionId,
        audienceIds: target.after.audienceIds,
        enforcementMode: target.after.enforcementMode,
        enabled: true,
        ...(comment && { comment }),
      };
      return replaced
        ? settingsApi.replace(flow.id, replaced, request)
        : settingsApi.add(flow.id, target.environment.id, request);
    },
    onMutate: () => setConflict(null),
    onSuccess: (updated, target) => {
      queryClient.setQueryData(flowQuery(flow.id).queryKey, updated);
      const published = settingsIn(updated, target.environment.id).find((setting) =>
        replaced ? setting.id === replaced.id : seen.settings.every((it) => it.id !== setting.id),
      );
      onPublished(updated, published, replaced?.versionId !== target.after.versionId);
    },
    // Whatever cannot be loaded either leaves the first error on the screen.
    onError: (error) => catchUp(error).catch(() => undefined),
    // Even after a failure the version may run, for example when the answer got lost.
    onSettled: () => {
      void refreshFlows(queryClient);
      void refreshEnvironments(queryClient);
    },
  });

  return {
    /** With the settings that the user has seen. */
    flow: seen,
    input,
    change: (changes: Partial<PublishInput>) => {
      setInput((it) => ({ ...it, ...changes }));
      setConflict((it) => (it?.kind === 'taken' ? null : it));
      publish.reset();
    },
    /** The user has seen why the last attempt was refused. */
    acknowledge: () => {
      setConflict(null);
      publish.reset();
    },
    ...plan,
    finalized,
    environments,
    /** False when the same version goes on, for example in another mode. */
    isNewVersion: !replaced || replaced.versionId !== after?.versionId,
    /** Real users depend on it, so the changes are reviewed first. */
    isProtected: environment?.protected ?? false,
    audienceProblem: plan.isForAudiences ? audienceProblem(input.audienceIds) : null,
    changes: after ? settingChanges(replaced ?? null, after) : [],
    conflict,
    error: conflict ? null : publish.error,
    isPending: publish.isPending,
    send: () => {
      if (environment && after) {
        publish.mutate({ environment, after });
      }
    },
  };
}

export type Publishing = ReturnType<typeof usePublish>;

function audienceProblem(ids: readonly string[]): string | null {
  const wrong = ids.find((id) => !AUDIENCE_ID.test(id));
  if (wrong !== undefined) {
    return `“${wrong}” is not possible. Use up to 128 letters, digits, dots, dashes, underscores and colons.`;
  }
  return ids.length > MAX_AUDIENCES ? `Use at most ${MAX_AUDIENCES} audiences` : null;
}
