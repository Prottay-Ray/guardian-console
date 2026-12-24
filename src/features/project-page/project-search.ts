const TABS = ['flows', 'services', 'people', 'settings'] as const;
export type ProjectTab = (typeof TABS)[number];

export interface ProjectSearch {
  tab?: ProjectTab | undefined;
}

export function parseProjectSearch(search: Record<string, unknown>): ProjectSearch {
  const tab = TABS.find((it) => it === search.tab);
  return { tab: tab === 'flows' ? undefined : tab };
}
