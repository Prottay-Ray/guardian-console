import { Link } from '@tanstack/react-router';
import { Fragment, useState } from 'react';
import type { Environment, Flow, FlowSetting, PublicationState } from '@/api/types';
import { DateTime } from '@/components/ui/date-time';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { textLink } from '@/components/ui/text-link';
import { useMustWait } from '@/components/use-must-wait';
import { ActorName } from '@/features/auth';
import {
  audienceText,
  HealthState,
  isWaiting,
  ModeLabel,
  PartOfSetting,
  runningNow,
  SettingProblems,
  WaitsMark,
} from '@/features/flows';
import { PublishFailure, VersionStart } from '@/features/publishing';
import { RemoveSettingDialog } from './remove-setting-dialog';
import { SwitchDialog, useSwitchSetting } from './switch-setting';

interface SettingTableProps {
  flow: Flow;
  environment: Environment;
  settings: FlowSetting[];
  canChange: boolean;
  onChange: (setting: FlowSetting) => void;
}

/** One row for the whole environment, and one for each group of audiences. */
export function SettingTable(props: SettingTableProps) {
  const { flow, environment, settings, canChange, onChange } = props;
  const [asked, setAsked] = useState<{ kind: 'switch' | 'remove'; setting: FlowSetting } | null>(
    null,
  );
  const change = useSwitchSetting(flow, environment);
  const mustWait = useMustWait(change.error);
  const close = () => setAsked(null);
  return (
    <>
      {change.error && (
        <div className="p-4 pb-2">
          <PublishFailure error={change.error} flow={flow} versionId={change.variables.versionId} />
        </div>
      )}
      {settings.map((setting) => (
        <Fragment key={setting.id}>
          <VersionStart
            flow={flow}
            setting={setting}
            environment={environment}
            className="mx-4 my-3 sm:mx-5"
          />
          <SettingProblems
            flowId={flow.id}
            setting={setting}
            where={
              setting.audienceIds.length === 0
                ? ` in ${environment.name}`
                : ` for ${audienceText(setting)}`
            }
            className="mx-4 my-3 sm:mx-5"
          />
        </Fragment>
      ))}
      <Table
        label={`Settings in ${environment.name}`}
        head={
          <>
            {/* The same widths everywhere, so that environments can be compared at a glance. */}
            <Th className="w-[27%]">Applies to</Th>
            <Th className="w-[14%]">Version</Th>
            <Th className="w-[16%]">Mode</Th>
            <Th className="w-[12%]">On</Th>
            <Th>Last change</Th>
            {canChange && (
              <Th>
                <span className="sr-only">Actions</span>
              </Th>
            )}
          </>
        }
      >
        {settings.map((setting) => (
          <SettingRow
            key={setting.id}
            flow={flow}
            setting={setting}
            isSwitching={(change.isPending || mustWait) && change.variables?.id === setting.id}
            onSwitch={
              canChange
                ? () => {
                    if (environment.protected) {
                      change.reset();
                      setAsked({ kind: 'switch', setting });
                    } else {
                      change.mutate(setting);
                    }
                  }
                : undefined
            }
            onChange={() => onChange(setting)}
            onRemove={() => setAsked({ kind: 'remove', setting })}
          />
        ))}
      </Table>
      {asked?.kind === 'switch' && (
        <SwitchDialog
          flow={flow}
          environment={environment}
          setting={asked.setting}
          onClose={close}
        />
      )}
      {asked?.kind === 'remove' && (
        <RemoveSettingDialog
          flow={flow}
          environment={environment}
          setting={asked.setting}
          onClose={close}
        />
      )}
    </>
  );
}

interface SettingRowProps {
  flow: Flow;
  setting: FlowSetting;
  isSwitching: boolean;
  /** Missing when the user may only look. */
  onSwitch: (() => void) | undefined;
  onChange: () => void;
  onRemove: () => void;
}

function SettingRow({ flow, setting, isSwitching, onSwitch, onChange, onRemove }: SettingRowProps) {
  const target = audienceText(setting);
  // What applies until the version of the setting starts, one line for each in both cells. The
  // links stay far enough apart for a finger.
  const before = isWaiting(setting) ? runningNow(setting) : [];
  return (
    <Tr>
      <Td className="max-w-64 min-w-36 break-words">
        {setting.audienceIds.length === 0 ? (
          target
        ) : (
          <>
            <span className="font-mono text-xs">{target}</span>
            <div className="text-xs text-muted">Wins for these audiences</div>
          </>
        )}
        <HealthState flowId={flow.id} setting={setting} isArchived={flow.status === 'ARCHIVED'} />
      </Td>
      <Td label="Version" className="@2xl:whitespace-nowrap">
        {before.map((state) => (
          <div key={`${state.versionId} ${state.audienceIds.join()}`} className="mb-1">
            <VersionLink flow={flow} state={state} />{' '}
            <PartOfSetting setting={setting} state={state} />
          </div>
        ))}
        <span className="flex flex-wrap items-center gap-x-2 @2xl:flex-nowrap">
          <VersionLink flow={flow} state={setting} />
          {isWaiting(setting) && <WaitsMark start={setting.start} />}
        </span>
      </Td>
      <Td label="Mode">
        {before.map((state) => (
          <div key={`${state.versionId} ${state.audienceIds.join()}`} className="mb-1">
            <ModeLabel mode={state.enforcementMode} />
          </div>
        ))}
        <ModeLabel mode={setting.enforcementMode} />
      </Td>
      <Td label="On">
        {onSwitch ? (
          <Switch
            aria-label={`On for ${target}`}
            checked={setting.enabled}
            pending={isSwitching}
            onCheckedChange={onSwitch}
          />
        ) : setting.enabled ? (
          'On'
        ) : (
          <span className="text-muted">Off</span>
        )}
      </Td>
      <Td label="Last change">
        <span className="@2xl:whitespace-nowrap">
          <DateTime at={setting.modifiedAt} />
        </span>
        <div className="text-xs text-muted">
          <ActorName
            id={setting.modifiedBy}
            name={setting.modifiedByName}
            agent={setting.modifiedByAgent}
          />
        </div>
      </Td>
      {onSwitch && (
        <Td className="py-1.5 text-right @2xl:pl-0">
          <div className="flex justify-end gap-1">
            <Button size="sm" aria-label={`Change for ${target}`} onClick={onChange}>
              Change
            </Button>
            <Button
              variant="ghost"
              size="sm"
              aria-label={`Remove for ${target}`}
              onClick={onRemove}
            >
              Remove
            </Button>
          </div>
        </Td>
      )}
    </Tr>
  );
}

function VersionLink({ flow, state }: { flow: Flow; state: PublicationState }) {
  return (
    <Link
      to="/flows/$flowId/versions/$versionId"
      params={{ flowId: flow.id, versionId: state.versionId }}
      className={textLink({ variant: 'title' })}
    >
      Version {state.version}
    </Link>
  );
}
