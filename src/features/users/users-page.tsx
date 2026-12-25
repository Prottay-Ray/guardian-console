import { useQuery } from '@tanstack/react-query';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import type { UserStatus } from '@/api/types';
import { Avatar } from '@/components/ui/avatar';
import { Badge, type Tone } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Page, Panel } from '@/components/ui/page';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { TextButton } from '@/components/ui/text-link';
import { useMe } from '@/features/auth';
import { formatDateTime } from '@/lib/format';
import { known } from '@/lib/known';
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
  const { label, tone } = known(STATUSES, status) ?? { label: status, tone: 'neutral' };
  return <Badge tone={tone}>{label}</Badge>;
}

export function UsersPage() {
  const me = useMe();
  const users = useQuery(usersQuery);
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
      <Panel>
        {users.isPending ? (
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
                <Td label="Role">{known(ROLES, user.role)?.label ?? user.role}</Td>
                <Td label="Status">
                  <UserStatusBadge status={user.status} />
                </Td>
                <Td label="Last sign-in" className="whitespace-nowrap text-muted">
                  {user.lastLoginAt ? formatDateTime(user.lastLoginAt) : 'Never'}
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
