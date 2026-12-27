import { request, requestFile } from '../client';
import type {
  EnforcementMode,
  Flow,
  FlowListItem,
  FlowListRequest,
  FlowRollout,
  FlowSetting,
  FlowStatus,
  FlowVersion,
  Page,
  Publication,
  PublicationPlan,
  PublicationWarning,
  VersionDetail,
  VersionDiff,
} from '../types';
import type { PageRequest } from './paging';

export interface FlowChanges {
  name?: string;
  description?: string;
  status?: FlowStatus;
  /** Moves the flow. */
  projectId?: number;
}

/** What a flow does in an environment. No `audienceIds` means the whole environment. */
export interface SettingRequest {
  versionId: number;
  audienceIds: string[];
  enforcementMode: EnforcementMode;
  enabled: boolean;
  comment?: string;
}

type SettingReference = Pick<FlowSetting, 'id' | 'environmentId' | 'revision'>;

export const flowsApi = {
  /** A cursor only works with the `sort` and `direction` it came from. */
  list: (list: FlowListRequest & PageRequest) =>
    request<Page<FlowListItem>>('GET', '/api/v1/flows', { query: { ...list } }),
  get: (flowId: number) => request<Flow>('GET', '/api/v1/flows/{flowId}', { path: { flowId } }),
  update: (flowId: number, changes: FlowChanges) =>
    request<Flow>('PATCH', '/api/v1/flows/{flowId}', { path: { flowId }, json: changes }),
  listPublications: (flowId: number, page: PageRequest & { environmentId?: number }) =>
    request<Page<Publication>>('GET', '/api/v1/flows/{flowId}/publications', {
      path: { flowId },
      query: { ...page },
    }),
  /** Entries for each setting in the environment, with each service and each stage of its version. */
  getRollout: (flowId: number, environmentId: number) =>
    request<FlowRollout>('GET', '/api/v1/flows/{flowId}/environments/{environmentId}/rollout', {
      path: { flowId, environmentId },
    }),
  /** What connected instances could not do with a version. None of it stops publishing. */
  checkPublication: (flowId: number, environmentId: number, plan: PublicationPlan) =>
    request<{ warnings: PublicationWarning[] }>(
      'GET',
      '/api/v1/flows/{flowId}/environments/{environmentId}/publication-check',
      {
        path: { flowId, environmentId },
        query: { ...plan, audienceIds: [...plan.audienceIds] },
      },
    ),
  listVersions: (flowId: number, page: PageRequest) =>
    request<Page<FlowVersion>>('GET', '/api/v1/flows/{flowId}/versions', {
      path: { flowId },
      query: { ...page },
    }),
  getVersion: (flowId: number, versionId: number) =>
    request<VersionDetail>('GET', '/api/v1/flows/{flowId}/versions/{versionId}', {
      path: { flowId, versionId },
    }),
  compareVersions: (flowId: number, from: number, to: number) =>
    request<VersionDiff>('GET', '/api/v1/flows/{flowId}/versions/diff', {
      path: { flowId },
      query: { from, to },
    }),
  /** A finalized version, in the form that the tests of an application read. */
  getVersionFile: (flowId: number, versionId: number) =>
    requestFile('/api/v1/flows/{flowId}/versions/{versionId}/file', {
      path: { flowId, versionId },
    }),
  deleteDraft: (flowId: number, versionId: number) =>
    request<unknown>('DELETE', '/api/v1/flows/{flowId}/versions/{versionId}', {
      path: { flowId, versionId },
    }),
};

/** Every request answers with the updated flow. */
export const settingsApi = {
  add: (flowId: number, environmentId: number, setting: SettingRequest) =>
    request<Flow>('POST', '/api/v1/flows/{flowId}/environments/{environmentId}/settings', {
      path: { flowId, environmentId },
      json: setting,
    }),
  /** Replaces all of it, if nobody changed it since that revision. */
  replace: (
    flowId: number,
    { id, environmentId, revision }: SettingReference,
    setting: SettingRequest,
  ) =>
    request<Flow>(
      'PUT',
      '/api/v1/flows/{flowId}/environments/{environmentId}/settings/{settingId}',
      { path: { flowId, environmentId, settingId: id }, json: { revision, ...setting } },
    ),
  remove: (
    flowId: number,
    { id, environmentId, revision }: SettingReference,
    comment: string | undefined,
  ) =>
    request<Flow>(
      'POST',
      '/api/v1/flows/{flowId}/environments/{environmentId}/settings/{settingId}/remove',
      { path: { flowId, environmentId, settingId: id }, json: { revision, comment } },
    ),
  /** Starts a version that waits, although instances are missing. Nothing happens when it has started. */
  startAnyway: (flowId: number, { id, environmentId, revision }: SettingReference) =>
    request<Flow>(
      'POST',
      '/api/v1/flows/{flowId}/environments/{environmentId}/settings/{settingId}/start',
      { path: { flowId, environmentId, settingId: id }, json: { revision } },
    ),
  /** Goes back to what was there before the version that waits. */
  cancel: (
    flowId: number,
    { id, environmentId, revision }: SettingReference,
    comment: string | undefined,
  ) =>
    request<Flow>(
      'POST',
      '/api/v1/flows/{flowId}/environments/{environmentId}/settings/{settingId}/cancel',
      { path: { flowId, environmentId, settingId: id }, json: { revision, comment } },
    ),
};
