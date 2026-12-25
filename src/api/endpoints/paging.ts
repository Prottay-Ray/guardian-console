import type { Page } from '../types';

const MAX_PAGE_SIZE = 100;

export interface PageRequest {
  cursor?: string | null;
  limit?: number;
}

/** For lists that a screen needs as a whole, such as the services to choose from. */
export async function loadAll<T>(loadPage: (page: PageRequest) => Promise<Page<T>>): Promise<T[]> {
  const items: T[] = [];
  let cursor: string | null = null;
  do {
    const page: Page<T> = await loadPage({ cursor, limit: MAX_PAGE_SIZE });
    items.push(...page.items);
    cursor = page.nextCursor;
  } while (cursor !== null);
  return items;
}
