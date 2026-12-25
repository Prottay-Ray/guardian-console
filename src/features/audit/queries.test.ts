import { QueryClient } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import { expect, it } from 'vitest';
import { auditEvent } from '@/test/records';
import { api, startMockServer } from '@/test/server';
import { auditQuery } from './queries';

const server = startMockServer();
const PAGE_SIZE = 3;

it('keeps the order of the two lists about a person over all pages', async () => {
  const did = [20, 19, 18, 6, 5];
  const wasDone = [17, 16, 15, 14, 13, 12, 6, 1];
  server.use(
    http.get(api('/audit-events'), ({ request }) => {
      const query = new URL(request.url).searchParams;
      const before = Number(query.get('cursor') ?? Infinity);
      const left = (query.has('actorId') ? did : wasDone).filter((id) => id < before);
      const items = left.slice(0, PAGE_SIZE).map((id) => auditEvent({ id }));
      const last = items.at(-1);
      return HttpResponse.json({
        items,
        nextCursor: left.length > PAGE_SIZE ? String(last?.id) : null,
      });
    }),
  );
  const { pages } = await new QueryClient().infiniteQuery({
    ...auditQuery({ person: 4 }),
    pages: 10,
  });
  expect(pages.flatMap(({ items }) => items).map(({ id }) => id)).toEqual([
    20, 19, 18, 17, 16, 15, 14, 13, 12, 6, 5, 1,
  ]);
});
