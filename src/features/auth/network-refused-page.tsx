import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { ShieldX } from 'lucide-react';
import { Dialog as Primitive } from 'radix-ui';
import { authApi } from '@/api/endpoints';
import { failureText, hasCode } from '@/api/errors';
import { Button } from '@/components/ui/button';
import { useSession } from './session';

/**
 * Lies over everything else instead of replacing it. The network can change while someone works, for
 * example when a VPN disconnects, and their unsaved work has to survive that.
 */
export function NetworkRefusedPage() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const retry = useMutation({
    mutationFn: authApi.options,
    onSuccess: async () => {
      useSession.getState().markNetworkAllowed();
      await Promise.all([queryClient.invalidateQueries(), router.invalidate()]);
    },
  });
  const failure = hasCode(retry.error, 'NETWORK_NOT_ALLOWED')
    ? 'Still not allowed from here.'
    : failureText(retry.error);
  return (
    <Primitive.Root open>
      <Primitive.Portal>
        <Primitive.Content
          onEscapeKeyDown={(event) => event.preventDefault()}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-1 overflow-y-auto bg-canvas px-6 py-14 text-center"
        >
          <title>Network not allowed · Guardian</title>
          <span className="mb-3 flex size-10 items-center justify-center rounded-full bg-hover text-muted">
            <ShieldX className="size-5" aria-hidden />
          </span>
          <Primitive.Title className="text-lg">
            Guardian cannot be used from this network
          </Primitive.Title>
          <Primitive.Description className="max-w-md text-muted">
            It only accepts certain networks, such as that of your company. Connect to it, for
            example with a VPN, and try again. If you are connected already, ask the people who run
            Guardian to allow your network.
          </Primitive.Description>
          <Button className="mt-3" pending={retry.isPending} onClick={() => retry.mutate()}>
            Try again
          </Button>
          <p role="status" className="min-h-5 text-muted">
            {!retry.isPending && failure}
          </p>
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
}
