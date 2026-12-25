import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from '@tanstack/react-router';
import { configureClient } from '@/api/client';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import { askForPassword, meQuery, noteAnswer, useSession } from '@/features/auth';
import { createQueryClient } from './query-client';
import { createAppRouter } from './router';

// Created once per page and not while rendering, because it configures the API client.
const { queryClient, router } = createApp();

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider delayDuration={300}>
        <RouterProvider router={router} />
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

function createApp() {
  const queryClient = createQueryClient();
  configureClient({
    onAnswer: noteAnswer,
    // Without a known user this is the first visit, and the router sends them to the sign-in page.
    onUnauthenticated: () => {
      if (queryClient.getQueryData(meQuery.queryKey)) {
        useSession.getState().markExpired();
      }
    },
    onNetworkNotAllowed: useSession.getState().markNetworkRefused,
    confirmPassword: askForPassword,
  });
  return { queryClient, router: createAppRouter(queryClient) };
}
