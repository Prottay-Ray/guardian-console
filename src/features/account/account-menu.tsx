import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { Bot, ChevronsUpDown, LogOut, UserRound } from 'lucide-react';
import { toast } from 'sonner';
import { authApi } from '@/api/endpoints';
import { hasCode, messageOf } from '@/api/errors';
import { Avatar } from '@/components/ui/avatar';
import { Menu, MenuChoice, MenuItem, MenuSeparator } from '@/components/ui/menu';
import { useMe } from '@/features/auth';
import { cn } from '@/lib/cn';
import { useTheme } from '@/lib/theme';
import { THEMES } from './themes';

interface AccountMenuProps {
  /** Shows only the picture, where there is no room for the name. */
  isCompact?: boolean;
  /** Resolves to false when the user wants to stay, for example to save something first. */
  beforeSignOut?: () => Promise<boolean>;
}

/** Who is signed in, the theme, and the way out. */
export function AccountMenu({ isCompact = false, beforeSignOut }: AccountMenuProps) {
  const me = useMe();
  const theme = useTheme();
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
      await navigate({ to: '/sign-in', ignoreBlocker: true });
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
          className={cn(
            'flex min-w-0 items-center gap-2.5 rounded-md text-left transition-colors hover:bg-hover',
            isCompact ? 'p-0.5' : 'px-2 py-1.5',
          )}
        >
          <Avatar name={me.displayName} />
          <span className={cn('min-w-0 flex-1', isCompact ? 'sr-only' : 'max-sm:sr-only')}>
            <span className="block truncate font-medium">{me.displayName}</span>
            <span className="block truncate text-xs text-muted">{me.email}</span>
          </span>
          {!isCompact && <ChevronsUpDown className="size-4 shrink-0 text-muted" aria-hidden />}
        </button>
      }
    >
      <MenuItem onSelect={() => void navigate({ to: '/account' })}>
        <UserRound aria-hidden /> Your account
      </MenuItem>
      <MenuItem onSelect={() => void navigate({ to: '/agent-tokens' })}>
        <Bot aria-hidden /> Agent tokens
      </MenuItem>
      <MenuSeparator />
      <MenuChoice label="Theme" value={theme.choice} options={THEMES} onChange={theme.choose} />
      <MenuSeparator />
      <MenuItem
        onSelect={() => {
          void (beforeSignOut?.() ?? Promise.resolve(true)).then(
            (isReady) => isReady && signOut.mutate(),
          );
        }}
      >
        <LogOut aria-hidden /> Sign out
      </MenuItem>
    </Menu>
  );
}
