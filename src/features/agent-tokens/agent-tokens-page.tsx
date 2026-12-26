import { useQuery } from '@tanstack/react-query';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { Globe, Plus } from 'lucide-react';
import { useState } from 'react';
import { failureText } from '@/api/errors';
import type { IssuedAgentToken } from '@/api/types';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { Page } from '@/components/ui/page';
import { Tabs } from '@/components/ui/tabs';
import { useIsAdmin } from '@/features/auth';
import { PersonFilter } from '@/features/users';
import { BrowserConnectDialog } from './browser-connect-dialog';
import { ConnectDialog } from './connect-dialog';
import { CreateDialog } from './create-dialog';
import { agentOptionsQuery } from './queries';
import { TokenList } from './token-list';

export function AgentTokensPage() {
  const isAdmin = useIsAdmin();
  const options = useQuery(agentOptionsQuery);
  const { token } = useSearch({ from: '/signed-in/layout/agent-tokens' });
  const [isCreating, setCreating] = useState(false);
  const [isConnecting, setConnecting] = useState(false);
  // Kept only here, so the secret is gone from memory once the dialog is closed.
  const [issued, setIssued] = useState<IssuedAgentToken | null>(null);
  return (
    <Page
      title="Agent tokens"
      description={
        <div className="flex max-w-3xl flex-col gap-1">
          <p>
            A token lets a coding agent, such as Claude Code, Codex or Cursor, work in Guardian for
            you. An agent that signs in with the browser gets one by itself.
          </p>
          <p>
            An agent can never change Production or another protected environment, accounts, access
            or credentials, and never delete anything. The history names it beside you.
          </p>
        </div>
      }
      actions={
        options.data?.enabled && (
          <>
            <Button onClick={() => setCreating(true)}>
              <Plus aria-hidden /> Create token
            </Button>
            <Button variant="primary" onClick={() => setConnecting(true)}>
              <Globe aria-hidden /> Connect with the browser
            </Button>
          </>
        )
      }
    >
      {options.isLoadingError && (
        <Notice
          tone="danger"
          action={
            <Button size="sm" onClick={() => void options.refetch()}>
              Try again
            </Button>
          }
        >
          Nobody can create a token now. {failureText(options.error)}
        </Notice>
      )}
      {options.data?.enabled === false && <SwitchedOff isAdmin={isAdmin} />}
      {isAdmin ? <OwnOrAll /> : <TokenList scope="own" linkedId={token} />}
      {isConnecting && options.data && (
        <BrowserConnectDialog url={options.data.url} onClose={() => setConnecting(false)} />
      )}
      {isCreating && (
        <CreateDialog
          onClose={() => setCreating(false)}
          onCreated={(next) => {
            setCreating(false);
            setIssued(next);
          }}
        />
      )}
      {issued && options.data && (
        <ConnectDialog issued={issued} url={options.data.url} onClose={() => setIssued(null)} />
      )}
    </Page>
  );
}

function SwitchedOff({ isAdmin }: { isAdmin: boolean }) {
  return (
    <Notice>
      <p className="font-medium">Coding agents are switched off, so no token works.</p>
      <p>
        {isAdmin ? (
          <>
            To switch them on, set{' '}
            <code className="font-mono text-xs break-all">GUARDIAN_MCP_ENABLED=true</code> for
            guardian-server and start it again.
          </>
        ) : (
          'An administrator of Guardian can switch them on.'
        )}
      </p>
    </Notice>
  );
}

/** Administrators have tokens of their own, and look after those of everybody. */
function OwnOrAll() {
  const { view, person, token } = useSearch({ from: '/signed-in/layout/agent-tokens' });
  const navigate = useNavigate({ from: '/agent-tokens' });
  return (
    <Tabs
      label="Whose tokens"
      value={view ?? 'own'}
      onChange={(next) =>
        void navigate({
          search: { view: next === 'all' ? next : undefined, person: undefined, token: undefined },
          replace: true,
        })
      }
      tabs={[
        {
          value: 'own',
          label: 'Yours',
          content: <TokenList scope="own" linkedId={token} />,
        },
        {
          value: 'all',
          label: 'Everybody’s',
          content: (
            <div className="flex flex-col gap-4">
              <PersonFilter
                value={person}
                onChange={(next) =>
                  void navigate({
                    search: { view: 'all', person: next, token: undefined },
                    replace: true,
                  })
                }
              />
              <TokenList key={person} scope={{ person }} linkedId={token} />
            </div>
          ),
        },
      ]}
    />
  );
}
