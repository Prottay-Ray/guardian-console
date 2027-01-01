import { useQuery } from '@tanstack/react-query';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import type { User, UserStatus } from '@/api/types';
import { DateTime } from '@/components/ui/date-time';
import { Avatar } from '@/components/ui/avatar';
import { Badge, type Tone } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { Page, Panel } from '@/components/ui/page';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { TextButton } from '@/components/ui/text-link';
import { useMe, useSignInOptions } from '@/features/auth';
import { inWords, known } from '@/lib/known';
import { AddUserDialog } from './add-user-dialog';
import { usersQuery } from './queries';
import { UserDrawer } from './user-drawer';
import { ROLES } from './user-form';

const STATUSES: Record<UserStatus, { label: string; tone: Tone }> = {
  ACTIVE: { label: 'Active', tone: 'success' },
  INVITED: { label: 'Invited', tone: 'warning' },
  INACTIVE: { label: 'Inactive', tone: 'neutral' },
};

function UserStatusBadge({ status }: { status: UserStatus }) {
  const { label, tone } = known(STATUSES, status) ?? { label: inWords(status), tone: 'neutral' };
  return <Badge tone={tone}>{label}</Badge>;
}

/** Linked accounts have no password, and an invited one has not chosen it yet. */
function isUsableInEmergency({ emergency, status }: User): boolean {
  return emergency && status === 'ACTIVE';
}

function SignInWay({ user, provider }: { user: User; provider: string }) {
  if (user.emergency) {
    return (
      <>
        A password
        <div className="text-xs text-muted">Emergency account</div>
      </>
    );
  }
  return (
    <>
      {provider}
      {!user.linked && <div className="text-xs text-muted">Not used yet</div>}
    </>
  );
}

export function UsersPage() {
  const me = useMe();
  const users = useQuery(usersQuery);
  const options = useSignInOptions();
  const provider = options?.ssoName;
  const [isAdding, setAdding] = useState(false);
  const { user: openId } = useSearch({ from: '/signed-in/layout/users' });
  const navigate = useNavigate({ from: '/users' });
  const show = (user: number | undefined) => void navigate({ search: { user }, replace: true });
  const open = users.data?.find((user) => user.id === openId);
  return (
    <Page
      title="Users"
      description="Everyone who can sign in to this console."
      actions={
        <Button variant="primary" onClick={() => setAdding(true)}>
          <Plus aria-hidden /> Add user
        </Button>
      }
    >
      {provider && users.data && !users.data.some(isUsableInEmergency) && (
        <Notice tone="warning">
          There is no emergency account. It lets an administrator sign in with a password when{' '}
          {provider} is down. Until there is one, administrators who have a password keep using it.
          Add a user for it, or open one of these administrators.
        </Notice>
      )}
      <Panel>
        {users.isPending || !options ? (
          <LoadingRows />
        ) : users.isLoadingError ? (
          <ErrorState error={users.error} onRetry={() => void users.refetch()} />
        ) : (
          <Table
            label="Users"
            head={
              <>
                <Th>Name</Th>
                <Th>Role</Th>
                <Th>Status</Th>
                {provider && <Th>Signs in with</Th>}
                <Th>Last sign-in</Th>
              </>
            }
          >
            {users.data.map((user) => (
              <Tr key={user.id}>
                <Td>
                  <div className="flex items-center gap-3">
                    <Avatar name={user.displayName} />
                    <div>
                      <TextButton variant="title" onClick={() => show(user.id)}>
                        {user.displayName}
                      </TextButton>
                      {user.id === me.id && <span className="text-muted"> (you)</span>}
                      <div className="min-w-44 break-all text-muted">{user.email}</div>
                    </div>
                  </div>
                </Td>
                <Td label="Role">{known(ROLES, user.role)?.label ?? inWords(user.role)}</Td>
                <Td label="Status">
                  <UserStatusBadge status={user.status} />
                </Td>
                {provider && (
                  <Td label="Signs in with">
                    <SignInWay user={user} provider={provider} />
                  </Td>
                )}
                <Td label="Last sign-in" className="text-muted @2xl:whitespace-nowrap">
                  {user.lastLoginAt ? <DateTime at={user.lastLoginAt} /> : 'Never'}
                </Td>
              </Tr>
            ))}
          </Table>
        )}
      </Panel>
      {isAdding && <AddUserDialog onClose={() => setAdding(false)} />}
      {open && <UserDrawer key={open.id} user={open} onClose={() => show(undefined)} />}
    </Page>
  );
}
