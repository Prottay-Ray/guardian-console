import { Link, useRouter } from '@tanstack/react-router';
import type { UserRole } from '@/api/types';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState } from '@/components/ui/states';

const ROLE_NAMES: Record<UserRole, string> = {
  ADMIN: 'administrator',
  EDITOR: 'editor',
  VIEWER: 'viewer',
};

function BackToFlows() {
  return (
    <Button asChild>
      <Link to="/flows">Go to flows</Link>
    </Button>
  );
}

export function NotFoundPage() {
  return (
    <main>
      <title>Not found · Guardian</title>
      <EmptyState title="This page does not exist" action={<BackToFlows />}>
        The link may be wrong, or the item was deleted.
      </EmptyState>
    </main>
  );
}

export function ForbiddenPage({ requiredRole }: { requiredRole: UserRole }) {
  return (
    <main>
      <title>No access · Guardian</title>
      <EmptyState title="You do not have access to this page" action={<BackToFlows />}>
        It needs the {ROLE_NAMES[requiredRole]} role. Ask a Guardian administrator to change yours.
      </EmptyState>
    </main>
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
