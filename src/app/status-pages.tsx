import { Link, useRouter } from '@tanstack/react-router';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState } from '@/components/ui/states';

function BackHome() {
  return (
    <Button asChild>
      <Link to="/">Go to projects</Link>
    </Button>
  );
}

export function NotFoundPage() {
  return (
    <main>
      <title>Not found · Guardian</title>
      <EmptyState isPage title="This page does not exist" action={<BackHome />}>
        The link may be wrong, or the item was deleted.
      </EmptyState>
    </main>
  );
}

/** Beside the navigation, which has the main part of the page already. */
export function ForbiddenPage() {
  return (
    <>
      <title>No access · Guardian</title>
      <EmptyState isPage title="You do not have access to this page" action={<BackHome />}>
        Only administrators of Guardian can open it.
      </EmptyState>
    </>
  );
}

export function RouteErrorPage({ error, reset }: { error: unknown; reset: () => void }) {
  const router = useRouter();
  return (
    <main>
      <title>Error · Guardian</title>
      <ErrorState
        error={error}
        onRetry={() => {
          reset();
          void router.invalidate();
        }}
      />
    </main>
  );
}
