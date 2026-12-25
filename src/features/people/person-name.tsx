import type { Member } from '@/api/types';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { useMe } from '@/features/auth';

type Person = Pick<Member, 'userId' | 'displayName' | 'email' | 'status'>;

export function PersonName({ person }: { person: Person }) {
  const me = useMe();
  return (
    <div className="flex items-center gap-3">
      <Avatar name={person.displayName} />
      <div>
        <span className="font-medium">{person.displayName}</span>
        {person.userId === me.id && <span className="text-muted"> (you)</span>}{' '}
        {person.status === 'INVITED' && <Badge tone="warning">Invited</Badge>}
        {person.status === 'INACTIVE' && <Badge>Inactive</Badge>}
        <div className="min-w-44 break-all text-muted">{person.email}</div>
      </div>
    </div>
  );
}
