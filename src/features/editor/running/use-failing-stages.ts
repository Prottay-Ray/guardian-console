import { useQueries, useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import type { Environment, FlowRollout, FlowSetting, Stage, VersionDetail } from '@/api/types';
import { environmentsQuery } from '@/features/environments';
import type { HealthMark } from '@/features/flow-graph';
import {
  flowQuery,
  healthOf,
  rolloutQuery,
  versionQuery,
  type HealthProblem,
} from '@/features/flows';
import { useEditorState } from '../editor-context';

/** A stage that does not work in the version that runs now. */
export interface FailingStage {
  /** As it is in the version that runs. */
  stage: Stage;
  setting: FlowSetting;
  environment: Environment;
  problems: HealthProblem[];
}

/** What does not work where the flow runs, in the order of the environments. */
export function useFailingStages(): readonly FailingStage[] {
  const flowId = useEditorState((state) => state.flowId) ?? 0;
  const settings = useQuery({ ...flowQuery(flowId), enabled: flowId > 0 }).data?.settings;
  const environments = useQuery(environmentsQuery).data;
  const running = useMemo(() => (settings ?? []).filter((it) => it.enabled), [settings]);
  const environmentIds = [...new Set(running.map((it) => it.environmentId))];
  const rollouts = useQueries({
    queries: environmentIds.map((id) => rolloutQuery(flowId, id)),
    combine: loaded<FlowRollout>,
  });
  const broken = useMemo(
    () =>
      (environments ?? []).flatMap((environment) =>
        running
          .filter((it) => it.environmentId === environment.id)
          .map((setting) => ({ environment, setting, problems: problemsOf(setting, rollouts) }))
          .filter((it) => it.problems.length > 0),
      ),
    [environments, running, rollouts],
  );
  const versionIds = [...new Set(broken.map((it) => it.setting.versionId))];
  const versions = useQueries({
    queries: versionIds.map((id) => versionQuery(flowId, id)),
    combine: loaded<VersionDetail>,
  });
  return useMemo(
    () =>
      broken.flatMap(({ problems, ...place }) => {
        const detail = versions.find((it) => it.version.id === place.setting.versionId);
        return (detail?.graph.stages ?? []).flatMap((stage) => {
          const own = problems.filter((it) => it.stageKey === stage.stageKey);
          return own.length > 0 ? [{ ...place, stage, problems: own }] : [];
        });
      }),
    [broken, versions],
  );
}

/** Whoever cannot find out says nothing here. The page of the flow says that nothing is known. */
const loaded = <T>(results: readonly { data: T | undefined }[]): T[] =>
  results.flatMap((it) => it.data ?? []);

const problemsOf = (setting: FlowSetting, rollouts: readonly FlowRollout[]) =>
  rollouts.flatMap((it) => healthOf(setting, it).problems).filter((it) => it.stageKey !== null);

/** What is known of the running version says nothing about a stage with another request or service. */
export function stillFails(stage: Stage, { stage: running }: FailingStage): boolean {
  return (
    stage.stageKey === running.stageKey &&
    stage.serviceId === running.serviceId &&
    stage.identifier?.requestMatcher === running.identifier?.requestMatcher
  );
}

export function useFailingMarks(): ReadonlyMap<string, HealthMark> {
  const stages = useEditorState((state) => state.graph.stages);
  const failing = useFailingStages();
  return useMemo(
    () =>
      new Map(
        stages
          .filter((stage) => failing.some((it) => stillFails(stage, it)))
          .map((stage) => [stage.stageKey, 'failing']),
      ),
    [stages, failing],
  );
}
