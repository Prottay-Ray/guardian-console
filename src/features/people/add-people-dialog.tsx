import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { ACCESS_LABELS } from '@/api/access';
import type { MemberTarget } from '@/api/endpoints';
import { failureText } from '@/api/errors';
import type { AccessLevel, MemberCandidate } from '@/api/types';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Radio, RadioGroup } from '@/components/ui/choice';
import { Dialog } from '@/components/ui/dialog';
import { Notice } from '@/components/ui/notice';
import { SearchInput } from '@/components/ui/search-input';
import { useSettled } from '@/lib/use-settled';
import { textFor } from '@/lib/known';
import { LEVELS } from './access-levels';
import { candidatesQuery } from './queries';
import { useMemberChanges } from './use-member-changes';

/** The most that the server returns. */
const MAX_CANDIDATES = 20;
/** The server refuses longer texts. */
const MAX_QUERY = 128;

interface AddPeopleDialogProps {
  target: MemberTarget;
  what: string;
  onClose: () => void;
}

/** Stays open after each person, because people are often added one after the other. */
export function AddPeopleDialog({ target, what, onClose }: AddPeopleDialogProps) {
  const [text, setText] = useState('');
  const [level, setLevel] = useState<AccessLevel>('VIEWER');
  const search = useSettled(text.trim());
  const candidates = useQuery(candidatesQuery(target, search));
  const found = search === '' ? undefined : candidates.data;
  const add = useMemberChanges(target);
  const failure = failureText(add.error) ?? failureText(candidates.error);
  return (
    <Dialog
      open
      onOpenChange={onClose}
      className="max-w-lg"
      title="Add people"
      description={`They get access to ${what} at once.`}
      footer={<Button onClick={onClose}>Done</Button>}
    >
      <div className="flex flex-col gap-4">
        {failure && <Notice tone="danger">{failure}</Notice>}
        <RadioGroup legend="Access">
          {LEVELS.map(({ value, label, can }) => (
            <Radio
              key={value}
              name="level"
              label={label}
              hint={can}
              checked={value === level}
              onChange={() => setLevel(value)}
            />
          ))}
        </RadioGroup>
        <SearchInput
          label="Find by name or email"
          maxLength={MAX_QUERY}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <ul aria-label="Accounts" className="flex h-64 flex-col overflow-y-auto">
          {search === '' && (
            <li className="py-4 text-center text-muted">
              Search for the people who should get access.
            </li>
          )}
          {found?.map((candidate) => (
            <Candidate
              key={candidate.userId}
              candidate={candidate}
              level={level}
              isAdding={add.isPending && add.variables.userId === candidate.userId}
              onAdd={() => add.mutate({ userId: candidate.userId, accessLevel: level })}
            />
          ))}
          {found?.length === 0 && (
            <li className="py-4 text-center text-muted">
              <span role="status">
                No account matches. An administrator can add one. Administrators are not listed,
                because they have access already.
              </span>
            </li>
          )}
          {found?.length === MAX_CANDIDATES && (
            <li className="py-2 text-xs text-muted">
              These are the first {MAX_CANDIDATES}. Type more of the name to find others.
            </li>
          )}
        </ul>
      </div>
    </Dialog>
  );
}

interface CandidateProps {
  candidate: MemberCandidate;
  level: AccessLevel;
  isAdding: boolean;
  onAdd: () => void;
}

function Candidate({ candidate, level, isAdding, onAdd }: CandidateProps) {
  const { displayName, email, accessLevel } = candidate;
  return (
    <li className="flex items-center gap-3 border-b border-line py-2 last:border-0">
      <Avatar name={displayName} />
      <div className="min-w-0 flex-1">
        <div className="truncate font-medium">{displayName}</div>
        <div className="truncate text-xs text-muted">{email}</div>
      </div>
      {accessLevel && (
        <span className="text-xs text-muted">{textFor(ACCESS_LABELS, accessLevel)}</span>
      )}
      {accessLevel !== level && (
        <Button
          size="sm"
          pending={isAdding}
          aria-label={`${accessLevel ? 'Change' : 'Add'} ${displayName}`}
          onClick={onAdd}
        >
          {accessLevel ? 'Change' : 'Add'}
        </Button>
      )}
    </li>
  );
}
