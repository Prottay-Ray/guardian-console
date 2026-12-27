import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from '@tanstack/react-router';
import { render } from '@testing-library/react';
import { http, HttpResponse, type JsonBodyType } from 'msw';
import { createQueryClient } from '@/app/query-client';
import { createAppRouter } from '@/app/router';
import { TooltipProvider } from '@/components/ui/tooltip';
import { connections, ENVIRONMENTS, project, service, user } from './records';
import { api, csrfTokens } from './server';

/** Opens a page of the console with its real routes. */
export function openPage(path: string) {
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

/**
 * What almost every page loads besides its own data: a member with one project that they may edit, on
 * a server without email.
 * Pass these to `server.use` on their own. Handlers of a later call win over them, those of the same
 * call do not.
 */
export function background() {
  return [
    csrfTokens(),
    get('/auth/me', user()),
    get('/auth/options', { emailEnabled: false }),
    get('/projects', { items: [project()] }),
    get('/flows', page([])),
    get('/agent-tokens/options', { enabled: false, url: 'http://localhost/mcp' }),
    get('/environments/:id/audiences', { audienceIds: [] }),
    get('/environments', { items: ENVIRONMENTS }),
    get('/services', page([service()])),
    get('/services/:id/connections', connections()),
    get('/services/:id/environments/:environmentId/instances', { items: [] }),
    get('/flows/:id/environments/:environmentId/rollout', {
      items: [],
      stages: [],
      settings: [],
    }),
    get('/flows/:id/environments/:environmentId/publication-check', { warnings: [] }),
    get('/services/:id/usage', { projects: [] }),
    get('/editor-sessions', { items: [] }),
  ];
}

/** Answers with this record or list. */
export function get(path: string, body: JsonBodyType) {
  return http.get(api(path), () => HttpResponse.json(body));
}

export function page(items: JsonBodyType[]) {
  return { items, nextCursor: null };
}
