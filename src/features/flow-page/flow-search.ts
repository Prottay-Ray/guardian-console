import { parseId } from '@/lib/ids';

const TABS = ['overview', 'versions', 'history', 'people', 'environments', 'settings'] as const;
export type FlowTab = (typeof TABS)[number];

export interface FlowSearch {
  tab?: FlowTab | undefined;
  /** Filters the history. */
  environment?: number | undefined;
}

export function parseFlowSearch(search: Record<string, unknown>): FlowSearch {
  const tab = TABS.find((it) => it === search.tab);
  return {
    tab: tab === 'overview' ? undefined : tab,
    environment:
      tab === 'history' && typeof search.environment === 'number'
        ? parseId(search.environment)
        : undefined,
  };
}
