import { Link, Outlet } from '@tanstack/react-router';
import {
  FolderOpen,
  Layers,
  Menu as MenuIcon,
  ScrollText,
  Server,
  Users,
  Workflow,
} from 'lucide-react';
import { SkipLink } from '@/components/skip-link';
import { Button } from '@/components/ui/button';
import { Logo } from '@/components/ui/logo';
import { Menu, MenuItem } from '@/components/ui/menu';
import { AccountMenu } from '@/features/account';
import { useIsAdmin } from '@/features/auth';

const PAGES = [
  { to: '/projects', label: 'Projects', Icon: FolderOpen },
  { to: '/flows', label: 'Flows', Icon: Workflow },
  { to: '/services', label: 'Services', Icon: Server },
] as const;

const ADMIN_PAGES = [
  { to: '/environments', label: 'Environments', Icon: Layers },
  { to: '/users', label: 'Users', Icon: Users },
  { to: '/audit', label: 'Audit log', Icon: ScrollText },
] as const;

const navLink =
  'text-muted transition-colors hover:bg-hover hover:text-ink data-[status=active]:bg-accent-soft data-[status=active]:text-accent flex h-8 items-center gap-2 rounded-md px-2 font-medium [&_svg]:size-4';

export function AppLayout() {
  const isAdmin = useIsAdmin();
  const pages = isAdmin ? [...PAGES, ...ADMIN_PAGES] : PAGES;
  return (
    <div className="flex min-h-full flex-col md:flex-row">
      <SkipLink target="content">Skip to content</SkipLink>
      <aside className="flex shrink-0 items-center gap-2 border-b border-line bg-surface px-3 py-2 md:sticky md:top-0 md:h-dvh md:w-60 md:flex-col md:items-stretch md:gap-4 md:border-r md:border-b-0 md:py-4">
        <Link
          to="/"
          activeOptions={{ exact: true }}
          className="rounded-md px-2 py-1 transition-colors hover:bg-hover"
        >
          <Logo />
        </Link>
        <nav aria-label="Main" className="flex flex-1 flex-col gap-1 max-md:hidden">
          {pages.map(({ to, label, Icon }) => (
            <Link key={to} to={to} className={navLink}>
              <Icon aria-hidden /> {label}
            </Link>
          ))}
        </nav>
        {/* The names of all pages do not fit beside each other on a phone. */}
        <div className="ml-auto md:hidden">
          <Menu
            trigger={
              <Button variant="ghost">
                <MenuIcon aria-hidden /> Menu
              </Button>
            }
          >
            {pages.map(({ to, label, Icon }) => (
              <MenuItem key={to} asChild>
                <Link to={to} className="data-[status=active]:text-accent">
                  <Icon aria-hidden /> {label}
                </Link>
              </MenuItem>
            ))}
          </Menu>
        </div>
        <AccountMenu />
      </aside>
      <main id="content" tabIndex={-1} className="min-w-0 flex-1 outline-none">
        <Outlet />
      </main>
    </div>
  );
}
