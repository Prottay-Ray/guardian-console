const TABS = ['connection', 'flows', 'settings'] as const;
export type ServiceTab = (typeof TABS)[number];

export interface ServiceSearch {
  tab?: ServiceTab | undefined;
}

export function parseServiceSearch(search: Record<string, unknown>): ServiceSearch {
  const tab = TABS.find((it) => it === search.tab);
  return { tab: tab === 'connection' ? undefined : tab };
}
