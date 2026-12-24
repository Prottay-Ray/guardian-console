import { Link, Outlet } from '@tanstack/react-router';
import { FolderOpen, Layers, Server, Users, Workflow } from 'lucide-react';
import { Logo } from '@/components/ui/logo';
import { AccountMenu } from '@/features/account';
import { useIsAdmin } from '@/features/auth';

const navLink =
  'text-muted transition-colors hover:bg-hover hover:text-ink data-[status=active]:bg-accent-soft data-[status=active]:text-accent flex h-8 items-center gap-2 rounded-md px-2 font-medium [&_svg]:size-4';

export function AppLayout() {
  const isAdmin = useIsAdmin();
  return (
    <div className="flex min-h-full flex-col md:flex-row">
      <a
        href="#content"
        className="sr-only z-50 rounded bg-surface p-2 focus:not-sr-only focus:absolute"
      >
        Skip to content
      </a>
      <aside className="flex shrink-0 items-center gap-2 border-b border-line bg-surface px-3 py-2 md:sticky md:top-0 md:h-dvh md:w-60 md:flex-col md:items-stretch md:gap-4 md:border-r md:border-b-0 md:py-4">
        <Link
          to="/"
          activeOptions={{ exact: true }}
          className="rounded-md px-2 py-1 transition-colors hover:bg-hover max-sm:hidden"
        >
          <Logo />
        </Link>
        <nav aria-label="Main" className="flex flex-1 gap-1 md:flex-col">
          <Link to="/projects" className={navLink}>
            <FolderOpen aria-hidden /> Projects
          </Link>
          <Link to="/flows" className={navLink}>
            <Workflow aria-hidden /> Flows
          </Link>
          <Link to="/services" className={navLink}>
            <Server aria-hidden /> Services
          </Link>
          {isAdmin && (
            <>
              <Link to="/environments" className={navLink}>
                <Layers aria-hidden /> Environments
              </Link>
              <Link to="/users" className={navLink}>
                <Users aria-hidden /> Users
              </Link>
            </>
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
