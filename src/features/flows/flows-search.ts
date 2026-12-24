import type {
  FlowListRequest,
  FlowSort,
  FlowStatus,
  FlowVersionStatus,
  SortDirection,
} from '@/api/types';
import { parseId } from '@/lib/ids';

/** The server refuses longer ones. */
export const MAX_NAME_FILTER = 128;

export const SHARED = 'shared';

/** What the address of the flow list keeps. Only what differs from the start is in it. */
export interface FlowsSearch {
  q?: string | undefined;
  /** `shared` finds the flows that the user has without their project. */
  project?: number | typeof SHARED | undefined;
  status?: FlowStatus | undefined;
  /** Whether the flow is on: in `environment`, or in any of them without one. */
  running?: boolean | undefined;
  environment?: number | undefined;
  newest?: FlowVersionStatus | undefined;
  service?: number | undefined;
  sort?: SortableColumn | undefined;
  direction?: SortDirection | undefined;
}

/** The way each column is sorted first: names from A, dates from the latest. */
const FIRST_DIRECTION = {
  NAME: 'ASC',
  PUBLISHED_AT: 'DESC',
  NEWEST_VERSION_MODIFIED_AT: 'DESC',
} as const satisfies Partial<Record<FlowSort, SortDirection>>;

export type SortableColumn = keyof typeof FIRST_DIRECTION;

const DEFAULT_SORT: SortableColumn = 'NEWEST_VERSION_MODIFIED_AT';

export const NO_FILTERS = {
  q: undefined,
  project: undefined,
  status: undefined,
  running: undefined,
  environment: undefined,
  newest: undefined,
  service: undefined,
} satisfies FlowsSearch;

/** Names what it ignores as `undefined`, because the router keeps values that are left out. */
export function parseFlowsSearch(search: Record<string, unknown>): FlowsSearch {
  const { q } = search;
  const running = typeof search.running === 'boolean' ? search.running : undefined;
  return {
    q: typeof q === 'string' && q !== '' && q.length <= MAX_NAME_FILTER ? q : undefined,
    project: search.project === SHARED ? SHARED : numericId(search.project),
    status: oneOf(search.status, 'ACTIVE', 'ARCHIVED'),
    running,
    // It only says where to look, so it means nothing on its own.
    environment: running === undefined ? undefined : numericId(search.environment),
    newest: oneOf(search.newest, 'DRAFT', 'FINALIZED'),
    service: numericId(search.service),
    sort: oneOf(search.sort, 'NAME', 'PUBLISHED_AT', 'NEWEST_VERSION_MODIFIED_AT'),
    direction: oneOf(search.direction, 'ASC', 'DESC'),
  };
}

export function hasFilters(search: FlowsSearch): boolean {
  return (
    Boolean(search.q?.trim()) ||
    [search.project, search.status, search.running, search.newest, search.service].some(
      (filter) => filter !== undefined,
    )
  );
}

export interface FlowOrder {
  sort: SortableColumn;
  direction: SortDirection;
}

export function orderOf({ sort = DEFAULT_SORT, direction }: FlowsSearch): FlowOrder {
  return { sort, direction: direction ?? FIRST_DIRECTION[sort] };
}

/** Sorts by a column, or turns it around when the list is already sorted by it. */
export function sortBy(column: SortableColumn, current: FlowOrder) {
  const isTurned = column === current.sort && current.direction === FIRST_DIRECTION[column];
  return {
    sort: column === DEFAULT_SORT ? undefined : column,
    direction: isTurned ? opposite(FIRST_DIRECTION[column]) : undefined,
  };
}

/** `name` is separate from `q`, because the server is only asked once the typing pauses. */
export function toRequest(search: FlowsSearch, name: string): FlowListRequest {
  return {
    ...withoutMissing({
      name: name || undefined,
      status: search.status,
      projectId: search.project === SHARED ? undefined : search.project,
      sharedWithMe: search.project === SHARED ? true : undefined,
      published: search.running,
      environmentId: search.environment,
      newestVersionStatus: search.newest,
      serviceId: search.service,
    }),
    ...orderOf(search),
  };
}

function opposite(direction: SortDirection): SortDirection {
  return direction === 'ASC' ? 'DESC' : 'ASC';
}

function numericId(value: unknown): number | undefined {
  return typeof value === 'number' ? parseId(value) : undefined;
}

function oneOf<const T extends string>(value: unknown, ...allowed: T[]): T | undefined {
  return allowed.find((it) => it === value);
}

type WithoutMissing<T> = { [Key in keyof T]?: Exclude<T[Key], undefined> };

function withoutMissing<T extends object>(record: T): WithoutMissing<T> {
  return Object.fromEntries(
    Object.entries(record).filter(([, value]) => value !== undefined),
  ) as WithoutMissing<T>;
}
