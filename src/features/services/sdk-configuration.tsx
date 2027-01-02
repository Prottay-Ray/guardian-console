import { useQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import type { Environment } from '@/api/types';
import { CodeBlock } from '@/components/ui/code-block';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { Segmented } from '@/components/ui/segmented';
import { textLink } from '@/components/ui/text-link';
import { safeStorage } from '@/lib/storage';
import { ConnectionCheck } from './connection-check';
import { connectionsQuery } from './queries';
import {
  BUILD_TOOLS,
  dependencyFor,
  EXAMPLE_ADDRESS,
  FORMATS,
  IS_PUBLISHED,
  KEY_COMMAND,
  KEY_VARIABLE,
  REDIS_CLIENT,
  REDIS_GUIDE,
  REDIS_VARIABLE,
  SECRET_VARIABLE,
  settingsFor,
  type BuildTool,
  type Format,
} from './sdk-texts';

const ADDRESS_KEY = 'guardian.server-address';
const TOOL_LABELS: Record<BuildTool, string> = { gradle: 'Gradle', maven: 'Maven' };
const FORMAT_LABELS: Record<Format, string> = {
  properties: 'Properties',
  yaml: 'YAML',
  environment: 'Environment',
};

const FORMAT_PLACES: Record<Format, string> = {
  properties: 'For application.properties.',
  yaml: 'For application.yaml.',
  environment: 'As environment variables.',
};

interface SdkConfigurationProps {
  serviceId: number;
  serviceName: string;
  environment: Environment;
  credentialId: number;
  /** Only right after it was created. Nobody can see it again later. */
  secret?: string;
}

/** What to paste into a service so that it uses Guardian in this environment. */
export function SdkConfiguration(props: SdkConfigurationProps) {
  const { serviceId, serviceName, environment, credentialId, secret } = props;
  const [tool, setTool] = useState<BuildTool>('gradle');
  const [format, setFormat] = useState<Format>('properties');
  const serverUrl = useQuery(connectionsQuery(serviceId)).data?.serverUrl;
  const [typed, setTyped] = useState<string | null>(null);
  // What someone typed is the same for every service, so nobody has to type it twice.
  const address = typed ?? serverUrl ?? safeStorage.get(ADDRESS_KEY) ?? '';
  return (
    <ol className="flex flex-col gap-6">
      <Step number={1} title="Add the SDK">
        <Segmented
          label="Build tool"
          className="self-start"
          value={tool}
          options={BUILD_TOOLS.map((value) => ({ value, label: TOOL_LABELS[value] }))}
          onChange={setTool}
        />
        <CodeBlock label="Dependency" code={dependencyFor(tool)} />
        {!IS_PUBLISHED && (
          <p className="text-xs text-muted">
            This version is not released yet. Run <Code>./gradlew publishToMavenLocal</Code> in
            guardian-java-sdk first
            {tool === 'gradle' && (
              <>
                , and add <Code>mavenLocal()</Code> to the repositories of your build
              </>
            )}
            .
          </p>
        )}
      </Step>
      <Step number={2} title="Say how to connect">
        <Field
          label="Address of guardian-server"
          hint="As your services reach it. It is not the address of this console."
        >
          {(control) => (
            <Input
              {...control}
              type="url"
              placeholder={EXAMPLE_ADDRESS}
              value={address}
              onChange={(event) => {
                setTyped(event.target.value);
                if (!serverUrl) {
                  safeStorage.set(ADDRESS_KEY, event.target.value);
                }
              }}
            />
          )}
        </Field>
        <Segmented
          label="Format"
          className="self-start"
          value={format}
          options={FORMATS.map((value) => ({ value, label: FORMAT_LABELS[value] }))}
          onChange={setFormat}
        />
        <CodeBlock
          label="Settings"
          code={settingsFor(format, { serviceName, credentialId, address })}
        />
        <p className="text-xs text-muted">
          {FORMAT_PLACES[format]} Nothing here is secret. The credential belongs to{' '}
          {environment.name}, so other environments need another ID.
        </p>
      </Step>
      <Step number={3} title="Give it the secret of its credential">
        {secret === undefined ? (
          <p className="text-muted">
            Set the environment variable <Code>{SECRET_VARIABLE}</Code> to the secret that was shown
            when the credential was created. If it is lost, rotate the credential to get another
            one.
          </p>
        ) : (
          <>
            <p className="text-muted">
              Only as an environment variable, and never in a file that people commit.
            </p>
            <CodeBlock label="Line for the terminal" code={`export ${SECRET_VARIABLE}=${secret}`} />
            <p className="text-xs text-muted">
              For the terminal that you start the service in. Elsewhere, such as in the settings of
              a container, <Code>{SECRET_VARIABLE}</Code> is the name and the secret is the value.
            </p>
          </>
        )}
      </Step>
      <Step number={4} title={`Give it the key that all services in ${environment.name} share`}>
        <p className="text-muted">
          It encrypts the runs that clients keep, so{' '}
          <strong className="font-medium text-ink">
            every service in {environment.name} needs the same key
          </strong>
          . If another one has it already, use that. Otherwise create it once:
        </p>
        <CodeBlock label="Command" code={KEY_COMMAND} />
        <p className="text-muted">
          Set it as the environment variable <Code>{KEY_VARIABLE}</Code>. Guardian never sees this
          key and cannot show it again, so keep it with your other secrets. Use another one in every
          environment. At startup, the log of each service shows a fingerprint of its key, so you
          can compare them.
        </p>
        <p className="text-muted">
          A client keeps its run in a cookie, and a browser sends that only to the host that set it.
          So all services of a flow must be reachable under the same host name, for example
          shop.example.com/bookings and shop.example.com/payments.
        </p>
      </Step>
      <Step number={5} title="Set up server-side storage, if a flow uses it">
        <p className="text-muted">
          Flows that keep runs server-side need a Redis that all their services in{' '}
          {environment.name} share. Add <Code>{REDIS_CLIENT}</Code> to the service, and set the
          environment variable <Code>{REDIS_VARIABLE}</Code> to the address. The guide{' '}
          <a href={REDIS_GUIDE} target="_blank" rel="noreferrer" className={textLink()}>
            Server-side storage
          </a>{' '}
          says how to run it in production. Flows that only keep runs client-side need none.
        </p>
      </Step>
      <Step number={6} title="Start the service">
        <p className="text-muted">
          The line at the bottom of this window says when it has connected.
        </p>
      </Step>
    </ol>
  );
}

interface ConfigurationDialogProps extends Omit<SdkConfigurationProps, 'secret'> {
  onClose: () => void;
}

export function ConfigurationDialog({ onClose, ...connection }: ConfigurationDialogProps) {
  return (
    <Dialog
      open
      onOpenChange={onClose}
      startsAtTitle
      className="max-w-3xl"
      title={`Connect ${connection.serviceName} to ${connection.environment.name}`}
      description="For a Spring Boot application."
      status={
        <ConnectionCheck
          serviceId={connection.serviceId}
          environmentId={connection.environment.id}
          credentialId={connection.credentialId}
        />
      }
      footer={<Button onClick={onClose}>Done</Button>}
    >
      <SdkConfiguration {...connection} />
    </Dialog>
  );
}

function Step({ number, title, children }: { number: number; title: string; children: ReactNode }) {
  return (
    <li className="flex flex-col gap-2">
      <h3>
        {number}. {title}
      </h3>
      {children}
    </li>
  );
}

function Code({ children }: { children: string }) {
  return <code className="font-mono text-xs break-words text-ink">{children}</code>;
}
