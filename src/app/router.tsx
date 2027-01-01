import type { QueryClient } from '@tanstack/react-query';
import {
  createRootRouteWithContext,
  createRoute,
  createRouter,
  lazyRouteComponent,
  Outlet,
  redirect,
  type ErrorComponentProps,
} from '@tanstack/react-router';
import { AccountPage } from '@/features/account';
import {
  AgentTokensPage,
  ConnectAgentPage,
  parseAgentTokenSearch,
  parseConnectionSearch,
} from '@/features/agent-tokens';
import { AuditPage, parseAuditSearch } from '@/features/audit';
import {
  ForgotPasswordPage,
  IdleWarning,
  parseSignInSearch,
  SessionDialogs,
  SetPasswordPage,
  SignedInPage,
  SignInPage,
} from '@/features/auth';
import { EnvironmentsPage } from '@/features/environments';
import { FlowPage, parseFlowSearch } from '@/features/flow-page';
import { FlowsPage, parseFlowsSearch } from '@/features/flows';
import { parseProjectSearch, ProjectPage } from '@/features/project-page';
import { ProjectsPage } from '@/features/home';
import { MasterKeysPage } from '@/features/master-keys';
import { projectsQuery } from '@/features/projects';
import { parseServiceSearch, ServicePage } from '@/features/service-page';
import { ServicesPage } from '@/features/services';
import { UsersPage } from '@/features/users';
import { parseId } from '@/lib/ids';
import { focusContent } from '@/lib/focus';
import { AppLayout } from './app-layout';
import { ForbiddenError, requireAdmin, requireSignIn } from './route-guards';
import { ForbiddenPage, NotFoundPage, RouteErrorPage } from './status-pages';

interface RouterContext {
  queryClient: QueryClient;
}

const rootRoute = createRootRouteWithContext<RouterContext>()({
  component: () => (
    <>
      <Outlet />
      <SessionDialogs />
    </>
  ),
  notFoundComponent: NotFoundPage,
  errorComponent: RouteErrorPage,
});

const signInRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/sign-in',
  validateSearch: parseSignInSearch,
  component: SignInPage,
});

/** Where the second tab ends in which people sign in with the identity provider. */
const providerDoneRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/sign-in/done',
  component: () => <SignedInPage />,
});

const forgotPasswordRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/forgot-password',
  component: ForgotPasswordPage,
});

const setPasswordRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/set-password',
  component: SetPasswordPage,
});

/** A program sends people here. It is no part of the console, so there is no navigation. */
const connectAgentRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/connect-agent',
  validateSearch: parseConnectionSearch,
  // Why a program cannot ask is for everybody, and a request is for somebody who is signed in.
  beforeLoad: async ({ context, location, search }) => {
    if (search.request !== undefined) {
      await requireSignIn(context.queryClient, location.href);
    }
  },
  component: () => (
    <>
      <ConnectAgentPage />
      {connectAgentRoute.useSearch().request !== undefined && <IdleWarning />}
    </>
  ),
  errorComponent: RouteErrorPage,
});

const signedInRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: 'signed-in',
  component: () => (
    <>
      <Outlet />
      <IdleWarning />
    </>
  ),
  beforeLoad: async ({ context, location }) => ({
    me: await requireSignIn(context.queryClient, location.href),
  }),
  errorComponent: RouteErrorPage,
});

const layoutRoute = createRoute({
  getParentRoute: () => signedInRoute,
  id: 'layout',
  component: AppLayout,
  notFoundComponent: NotFoundPage,
  errorComponent: RouteErrorPage,
});

/**
 * The home page. Whatever leads home links to "/", so that only this decides where that is. Someone
 * who only has single flows would find an empty list of projects, so they start at their flows.
 */
const indexRoute = createRoute({
  getParentRoute: () => layoutRoute,
  path: '/',
  beforeLoad: async ({ context: { me, queryClient } }) => {
    // The page itself says so when the projects cannot be loaded.
    const projects = await queryClient.query(projectsQuery).catch(() => null);
    const to = projects?.length === 0 && me.role !== 'ADMIN' ? '/flows' : '/projects';
    // eslint-disable-next-line @typescript-eslint/only-throw-error -- TanStack Router's API.
    throw redirect({ to, replace: true });
  },
});

const flowsRoute = createRoute({
  getParentRoute: () => layoutRoute,
  path: '/flows',
  validateSearch: parseFlowsSearch,
  component: FlowsPage,
});

const flowRoute = createRoute({
  getParentRoute: () => layoutRoute,
  path: '/flows/$flowId',
  params: numericParam('flowId'),
  validateSearch: parseFlowSearch,
  component: FlowPage,
});

const versionRoute = createRoute({
  getParentRoute: () => layoutRoute,
  path: '/flows/$flowId/versions/$versionId',
  params: {
    parse: (raw: { flowId: string; versionId: string }) => ({
      flowId: toId(raw.flowId),
      versionId: toId(raw.versionId),
    }),
    stringify: (params: { flowId: number; versionId: number }) => ({
      flowId: String(params.flowId),
      versionId: String(params.versionId),
    }),
  },
  component: lazyRouteComponent(() => import('@/features/versions'), 'VersionPage'),
});

const compareRoute = createRoute({
  getParentRoute: () => layoutRoute,
  path: '/flows/$flowId/compare',
  params: numericParam('flowId'),
  validateSearch: (search: Record<string, unknown>): { from?: number; to?: number } => ({
    from: parseId(search.from),
    to: parseId(search.to),
  }),
  component: lazyRouteComponent(() => import('@/features/versions'), 'ComparePage'),
});

const editorRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: '/editor/$sessionId',
  component: lazyRouteComponent(() => import('@/features/editor'), 'EditorPage'),
});

const servicesRoute = createRoute({
  getParentRoute: () => layoutRoute,
  path: '/services',
  component: ServicesPage,
});

const serviceRoute = createRoute({
  getParentRoute: () => layoutRoute,
  path: '/services/$serviceId',
  params: numericParam('serviceId'),
  validateSearch: parseServiceSearch,
  component: ServicePage,
});

const projectsRoute = createRoute({
  getParentRoute: () => layoutRoute,
  path: '/projects',
  component: ProjectsPage,
});

const projectRoute = createRoute({
  getParentRoute: () => layoutRoute,
  path: '/projects/$projectId',
  params: numericParam('projectId'),
  validateSearch: parseProjectSearch,
  component: ProjectPage,
});

const environmentsRoute = createRoute({
  getParentRoute: () => layoutRoute,
  path: '/environments',
  beforeLoad: ({ context }) => requireAdmin(context.me),
  errorComponent: AdminErrorPage,
  component: EnvironmentsPage,
});

const masterKeysRoute = createRoute({
  getParentRoute: () => layoutRoute,
  path: '/master-keys',
  beforeLoad: ({ context }) => requireAdmin(context.me),
  errorComponent: AdminErrorPage,
  component: MasterKeysPage,
});

const usersRoute = createRoute({
  getParentRoute: () => layoutRoute,
  path: '/users',
  // The user whose drawer is open.
  validateSearch: (search: Record<string, unknown>): { user?: number | undefined } => ({
    user: parseId(search.user),
  }),
  beforeLoad: ({ context }) => requireAdmin(context.me),
  errorComponent: AdminErrorPage,
  component: UsersPage,
});

const auditRoute = createRoute({
  getParentRoute: () => layoutRoute,
  path: '/audit',
  validateSearch: parseAuditSearch,
  beforeLoad: ({ context }) => requireAdmin(context.me),
  errorComponent: AdminErrorPage,
  component: AuditPage,
});

const accountRoute = createRoute({
  getParentRoute: () => layoutRoute,
  path: '/account',
  component: AccountPage,
});

const agentTokensRoute = createRoute({
  getParentRoute: () => layoutRoute,
  path: '/agent-tokens',
  validateSearch: parseAgentTokenSearch,
  component: AgentTokensPage,
});

const routeTree = rootRoute.addChildren([
  signInRoute,
  providerDoneRoute,
  forgotPasswordRoute,
  setPasswordRoute,
  connectAgentRoute,
  signedInRoute.addChildren([
    editorRoute,
    layoutRoute.addChildren([
      indexRoute,
      projectsRoute,
      projectRoute,
      flowsRoute,
      flowRoute,
      versionRoute,
      compareRoute,
      servicesRoute,
      serviceRoute,
      environmentsRoute,
      masterKeysRoute,
      usersRoute,
      auditRoute,
      accountRoute,
      agentTokensRoute,
    ]),
  ]),
]);

export function createAppRouter(queryClient: QueryClient) {
  const router = createRouter({
    routeTree,
    context: { queryClient },
    defaultPreload: false,
    scrollRestoration: true,
  });
  router.subscribe('onRendered', ({ fromLocation, pathChanged }) => {
    // A page that was just opened begins at its top, as everywhere.
    if (fromLocation && pathChanged) {
      focusContent();
    }
  });
  return router;
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}

/** Keeps the navigation, so that people can go on from here. */
function AdminErrorPage(props: ErrorComponentProps) {
  return props.error instanceof ForbiddenError ? <ForbiddenPage /> : <RouteErrorPage {...props} />;
}

function numericParam<const Name extends string>(name: Name) {
  return {
    parse: (raw: Record<Name, string>) => ({ [name]: toId(raw[name]) }) as Record<Name, number>,
    stringify: (params: Record<Name, number>) =>
      ({ [name]: String(params[name]) }) as Record<Name, string>,
  };
}

/** An ID that is not a number becomes one that no record has, which shows the not-found page. */
function toId(value: string): number {
  return parseId(value) ?? 0;
}
