import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from '@tanstack/react-router';
import { Toaster } from 'sonner';
import { configureClient } from '@/api/client';
import { TooltipProvider } from '@/components/ui/tooltip';
import { askForPassword, meQuery, useSession } from '@/features/auth';
import { useTheme } from '@/lib/theme';
import { createQueryClient } from './query-client';
import { createAppRouter } from './router';

// Created once per page and not while rendering, because it configures the API client.
const { queryClient, router } = createApp();

export function App() {
  const theme = useTheme((state) => state.choice);
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider delayDuration={300}>
        <RouterProvider router={router} />
        <Toaster position="bottom-center" theme={theme} closeButton />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

function createApp() {
  const queryClient = createQueryClient();
  configureClient({
    // Without a known user this is the first visit, and the router sends them to the sign-in page.
    onUnauthenticated: () => {
      if (queryClient.getQueryData(meQuery.queryKey)) {
        useSession.getState().markExpired();
      }
    },
    confirmPassword: askForPassword,
  });
  return { queryClient, router: createAppRouter(queryClient) };
}
