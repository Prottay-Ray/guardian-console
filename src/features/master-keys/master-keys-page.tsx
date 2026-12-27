import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { toast } from 'sonner';
import { masterKeysApi } from '@/api/endpoints';
import { failureText } from '@/api/errors';
import type { MasterKey, MasterKeyStatus } from '@/api/types';
import { QueryPanel } from '@/components/query-panel';
import { Badge, type Tone } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { Page, SettingsSection } from '@/components/ui/page';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { textLink } from '@/components/ui/text-link';
import { plural } from '@/lib/format';
import { inWords, known } from '@/lib/known';
import { masterKeysQuery } from './queries';

const GUIDE =
  'https://github.com/Prottay-Ray/guardian-server/blob/main/docs/configuration.md#master-key';

/** For the few who replace a key. Everybody else has one key and nothing to do here. */
export function MasterKeysPage() {
  const keys = useQuery(masterKeysQuery);
  return (
    <Page
      title="Master keys"
      back={<Link to="/services">Services</Link>}
      description="Guardian encrypts the secrets of all credentials with a master key. You only need this page to replace that key."
    >
      <QueryPanel query={keys}>{(items) => <KeyTable keys={items} />}</QueryPanel>
      {keys.data && <NextStep keys={keys.data} />}
    </Page>
  );
}

interface Look {
  label: string;
  tone: Tone;
  meaning: (key: MasterKey) => string;
}

const STATUSES: Record<MasterKeyStatus, Look> = {
  ACTIVE: {
    label: 'Active',
    tone: 'success',
    meaning: () => 'Encrypts every new secret.',
  },
  OLD: {
    label: 'Old',
    tone: 'neutral',
    meaning: ({ removable }) =>
      removable
        ? 'Nothing uses it any more. Remove it from the configuration of every instance of guardian-server, and keep a copy for as long as you keep backups from before.'
        : 'Still needed to read these secrets, so do not remove it yet.',
  },
  LOST: {
    label: 'Lost',
    tone: 'danger',
    meaning: () =>
      'Nobody has this key any more. The services with these credentials are refused until you rotate them.',
  },
  MISSING: {
    label: 'Missing',
    tone: 'danger',
    meaning: () =>
      'The instance of guardian-server that answered does not have this key. Add it to the configuration of every instance again.',
  },
};

function KeyTable({ keys }: { keys: MasterKey[] }) {
  return (
    <Table
      label="Master keys"
      head={
        <>
          <Th>ID</Th>
          <Th>Status</Th>
          <Th>Used by</Th>
          <Th>Can be removed</Th>
        </>
      }
    >
      {keys.map((key) => {
        const look = known(STATUSES, key.status);
        return (
          <Tr key={key.id} className="align-top">
            <Td className="font-mono font-medium break-all @2xl:whitespace-nowrap">{key.id}</Td>
            <Td label="Status" className="@2xl:w-full">
              <Badge tone={look?.tone}>{look?.label ?? inWords(key.status)}</Badge>
              {look && <p className="mt-1 max-w-lg text-muted">{look.meaning(key)}</p>}
            </Td>
            <Td label="Used by" className="@2xl:whitespace-nowrap">
              {plural(key.credentials, 'credential')}
            </Td>
            <Td label="Can be removed">{key.removable ? 'Yes' : 'No'}</Td>
          </Tr>
        );
      })}
    </Table>
  );
}

function NextStep({ keys }: { keys: MasterKey[] }) {
  const active = keys.find(({ status }) => status === 'ACTIVE');
  const canMove = keys.some(({ status, credentials }) => status === 'OLD' && credentials > 0);
  if (active && canMove) {
    return <MoveSecrets activeId={active.id} />;
  }
  return (
    <p className="text-muted">
      {keys.length === 1 && 'There is nothing to do. '}
      <a href={GUIDE} target="_blank" rel="noreferrer" className={textLink()}>
        How to replace a master key
      </a>
    </p>
  );
}

function MoveSecrets({ activeId }: { activeId: string }) {
  const queryClient = useQueryClient();
  const move = useMutation({
    mutationFn: masterKeysApi.reEncrypt,
    onSuccess: ({ items }) => {
      queryClient.setQueryData(masterKeysQuery.queryKey, items);
      toast.success(`All secrets that could be read use the key ${activeId} now`);
    },
  });
  const failure = failureText(move.error);
  return (
    <SettingsSection
      title="Move the secrets"
      hint="An old key can be removed once nothing uses it any more."
    >
      <div className="flex max-w-xl flex-col items-start gap-3">
        <p>
          This encrypts all secrets again with the key{' '}
          <code className="font-mono text-xs">{activeId}</code>. The secrets stay the same, so
          services notice nothing. Every instance of guardian-server needs that key first.
        </p>
        {failure && <Notice tone="danger">{failure}</Notice>}
        <Button variant="primary" pending={move.isPending} onClick={() => move.mutate()}>
          Move all secrets to the active key
        </Button>
      </div>
    </SettingsSection>
  );
}
