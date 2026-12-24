import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, Outlet, useNavigate } from '@tanstack/react-router';
import { ChevronsUpDown, LogOut, Server, UserRound, Users, Workflow } from 'lucide-react';
import { toast } from 'sonner';
import { authApi } from '@/api/endpoints';
import { hasCode, messageOf } from '@/api/errors';
import { Avatar } from '@/components/ui/avatar';
import { Logo } from '@/components/ui/logo';
import { Menu, MenuItem } from '@/components/ui/menu';
import { useHasRole, useMe } from '@/features/auth';

const navLink =
  'text-muted transition-colors hover:bg-hover hover:text-ink data-[status=active]:bg-accent-soft data-[status=active]:text-accent flex h-8 items-center gap-2 rounded-md px-2 font-medium [&_svg]:size-4';

export function AppLayout() {
  const isAdmin = useHasRole('ADMIN');
  return (
    <div className="flex min-h-full flex-col md:flex-row">
      <a
        href="#content"
        className="sr-only z-50 rounded bg-surface p-2 focus:not-sr-only focus:absolute"
      >
        Skip to content
      </a>
      <aside className="flex shrink-0 items-center gap-2 border-b border-line bg-surface px-3 py-2 md:sticky md:top-0 md:h-dvh md:w-60 md:flex-col md:items-stretch md:gap-4 md:border-r md:border-b-0 md:py-4">
        <Logo className="px-2 max-sm:sr-only" />
        <nav aria-label="Main" className="flex flex-1 gap-1 md:flex-col">
          <Link to="/flows" className={navLink}>
            <Workflow aria-hidden /> Flows
          </Link>
          <Link to="/services" className={navLink}>
            <Server aria-hidden /> Services
          </Link>
          {isAdmin && (
            <Link to="/users" className={navLink}>
              <Users aria-hidden /> Users
            </Link>
          )}
        </nav>
        <AccountMenu />
      </aside>
      <main id="content" tabIndex={-1} className="min-w-0 flex-1 outline-none">
        <Outlet />
      </main>
    </div>
  );
}

function AccountMenu() {
  const me = useMe();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const signOut = useMutation({
    mutationFn: async () => {
      try {
        await authApi.signOut();
      } catch (error) {
        // Already signed out is what the user wanted.
        if (!hasCode(error, 'UNAUTHENTICATED')) {
          throw error;
        }
      }
    },
    onSuccess: async () => {
      queryClient.clear();
      await navigate({ to: '/sign-in' });
    },
    onError: (error) => toast.error(messageOf(error)),
  });
  return (
    <Menu
      side="top"
      align="start"
      trigger={
        <button
          type="button"
          className="flex min-w-0 items-center gap-2.5 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-hover"
        >
          <Avatar name={me.displayName} />
          <span className="min-w-0 flex-1 max-sm:sr-only">
            <span className="block truncate font-medium">{me.displayName}</span>
            <span className="block truncate text-xs text-muted">{me.email}</span>
          </span>
          <ChevronsUpDown className="size-4 shrink-0 text-muted" aria-hidden />
        </button>
      }
    >
      <MenuItem onSelect={() => void navigate({ to: '/account' })}>
        <UserRound aria-hidden /> Your account
      </MenuItem>
      <MenuItem onSelect={() => signOut.mutate()}>
        <LogOut aria-hidden /> Sign out
      </MenuItem>
    </Menu>
  );
}
