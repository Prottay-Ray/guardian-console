import { useQuery } from '@tanstack/react-query';
import { Plus, Users } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { ACCESS_LABELS } from '@/api/access';
import type { MemberTarget } from '@/api/endpoints';
import { failureText } from '@/api/errors';
import type { AccessLevel, Member } from '@/api/types';
import { QueryPanel } from '@/components/query-panel';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Select } from '@/components/ui/select';
import { EmptyState } from '@/components/ui/states';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { useActorName, useIsAdmin, useMe } from '@/features/auth';
import { formatDateTime } from '@/lib/format';
import { LEVELS } from './access-levels';
import { AddPeopleDialog } from './add-people-dialog';
import { membersQuery } from './queries';
import { useMemberChanges } from './use-member-changes';

interface PeoplePanelProps {
  target: MemberTarget;
  /** What the people get access to, such as "this flow". */
  what: string;
  /** Says who else has access without being in the list. */
  children: ReactNode;
}

/** Who has access to a project or a flow. Only its managers can open this. */
export function PeoplePanel({ target, what, children }: PeoplePanelProps) {
  const members = useQuery(membersQuery(target));
  const [isAdding, setAdding] = useState(false);
  const [change, setChange] = useState<PendingChange | null>(null);
  const addButton = (
    <Button variant="primary" onClick={() => setAdding(true)}>
      <Plus aria-hidden /> Add people
    </Button>
  );
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1 basis-64 text-muted">{children}</div>
        {members.data?.length !== 0 && addButton}
      </div>
      <QueryPanel query={members}>
        {(items) =>
          items.length === 0 ? (
            <EmptyState title="Nobody was added yet" icon={Users} action={addButton}>
              Add the people who should see or change {what}.
            </EmptyState>
          ) : (
            <MemberTable target={target} members={items} onAsk={setChange} />
          )
        }
      </QueryPanel>
      {isAdding && <AddPeopleDialog target={target} what={what} onClose={() => setAdding(false)} />}
      {change && (
        <ConfirmChange
          target={target}
          what={what}
          change={change}
          onClose={() => setChange(null)}
        />
      )}
    </div>
  );
}

/** A change to confirm first. `null` removes the person. */
interface PendingChange {
  member: Member;
  accessLevel: AccessLevel | null;
}

interface MemberTableProps {
  target: MemberTarget;
  members: Member[];
  onAsk: (change: PendingChange) => void;
}

function MemberTable({ target, members, onAsk }: MemberTableProps) {
  const me = useMe();
  const isAdmin = useIsAdmin();
  const actorName = useActorName();
  const { mutate, isPending } = useMemberChanges(target, {
    onError: (error) => toast.error(failureText(error)),
    onSuccess: () => toast.success('Access changed'),
  });
  const change = (member: Member, accessLevel: AccessLevel) => {
    // Managers who lower their own level cannot take that back.
    if (member.userId === me.id && !isAdmin) {
      onAsk({ member, accessLevel });
    } else if (accessLevel !== member.accessLevel) {
      mutate({ userId: member.userId, accessLevel });
    }
  };
  return (
    <Table
      label="People"
      head={
        <>
          <Th>Name</Th>
          <Th>Access</Th>
          <Th>Last change</Th>
          <Th>
            <span className="sr-only">Actions</span>
          </Th>
        </>
      }
    >
      {members.map((member) => (
        <Tr key={member.userId}>
          <Td>
            <div className="flex items-center gap-3">
              <Avatar name={member.displayName} />
              <div>
                <span className="font-medium">{member.displayName}</span>
                {member.userId === me.id && <span className="text-muted"> (you)</span>}{' '}
                {member.status === 'INVITED' && <Badge tone="warning">Invited</Badge>}
                {member.status === 'INACTIVE' && <Badge>Inactive</Badge>}
                <div className="min-w-44 break-all text-muted">{member.email}</div>
              </div>
            </div>
          </Td>
          <Td label="Access">
            <Select
              aria-label={`Access of ${member.displayName}`}
              className="w-32"
              value={member.accessLevel}
              options={LEVELS}
              disabled={isPending}
              onChange={(accessLevel) => change(member, accessLevel)}
            />
          </Td>
          <Td label="Last change" className="whitespace-nowrap">
            {formatDateTime(member.modifiedAt)}
            <div className="text-xs text-muted">
              {actorName(member.modifiedBy, member.modifiedByName)}
            </div>
          </Td>
          <Td className="text-right">
            <Button
              size="sm"
              aria-label={`Remove ${member.displayName}`}
              onClick={() => onAsk({ member, accessLevel: null })}
            >
              Remove
            </Button>
          </Td>
        </Tr>
      ))}
    </Table>
  );
}

interface ConfirmChangeProps {
  target: MemberTarget;
  what: string;
  change: PendingChange;
  onClose: () => void;
}

function ConfirmChange({ target, what, change, onClose }: ConfirmChangeProps) {
  const me = useMe();
  const isAdmin = useIsAdmin();
  const { member, accessLevel } = change;
  const isRemoval = accessLevel === null;
  const isSelf = member.userId === me.id;
  const name = isSelf ? 'yourself' : member.displayName;
  const send = useMemberChanges(target, {
    onSuccess: () => {
      toast.success(isRemoval ? `${member.displayName} removed` : 'Access changed');
      onClose();
    },
  });
  return (
    <ConfirmDialog
      open
      onOpenChange={onClose}
      title={
        isRemoval ? `Remove ${name}?` : `Change your own access to ${ACCESS_LABELS[accessLevel]}?`
      }
      confirmLabel={isRemoval ? 'Remove' : 'Change access'}
      tone={isRemoval ? 'danger' : 'primary'}
      pending={send.isPending}
      error={failureText(send.error)}
      onConfirm={() => send.mutate({ userId: member.userId, accessLevel })}
    >
      {isSelf && !isAdmin ? (
        <p>Another manager or an administrator has to give you this access back.</p>
      ) : (
        <p>
          {isSelf ? 'You keep' : `${member.displayName} loses`} the access to {what}
          {isSelf
            ? ', because you are an administrator.'
            : ' that was given here. Drafts and versions stay.'}
        </p>
      )}
    </ConfirmDialog>
  );
}
