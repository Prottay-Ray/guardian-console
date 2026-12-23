import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from '@tanstack/react-router';
import { render } from '@testing-library/react';
import { http, HttpResponse, type JsonBodyType } from 'msw';
import { createQueryClient } from '@/app/query-client';
import { createAppRouter } from '@/app/router';
import { TooltipProvider } from '@/components/ui/tooltip';
import { api } from './server';

/** Opens a page of the console with its real routes. */
export function openPage(path: string) {
  // jsdom has no scrolling, which the router restores after a navigation.
  window.scrollTo = () => undefined;
  window.history.pushState(null, '', path);
  const queryClient = createQueryClient();
  const router = createAppRouter(queryClient);
  render(
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <RouterProvider router={router} />
      </TooltipProvider>
    </QueryClientProvider>,
  );
  return router;
}

/** Answers with this record or list. */
export function get(path: string, body: JsonBodyType) {
  return http.get(api(path), () => HttpResponse.json(body));
}

export function page(items: JsonBodyType[]) {
  return { items, nextCursor: null };
}
