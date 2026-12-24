import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import type { Environment, Flow, FlowSetting } from '@/api/types';
import { Button } from '@/components/ui/button';
import { Menu, MenuItem } from '@/components/ui/menu';
import { Switch } from '@/components/ui/switch';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { textLink } from '@/components/ui/text-link';
import { useActorName } from '@/features/auth';
import { audienceText, ModeLabel } from '@/features/flows';
import { PublishFailure } from '@/features/publishing';
import { formatDateTime } from '@/lib/format';
import { Ellipsis, Pencil, Trash2 } from 'lucide-react';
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
  const close = () => setAsked(null);
  return (
    <>
      {change.error && (
        <div className="p-4 pb-2">
          <PublishFailure error={change.error} flow={flow} versionId={change.variables.versionId} />
        </div>
      )}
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
            isSwitching={change.isPending && change.variables.id === setting.id}
            onSwitch={
              canChange
                ? () => {
                    if (environment.type === 'PRODUCTION') {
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
  const actorName = useActorName();
  const target = audienceText(setting);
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
      </Td>
      <Td className="whitespace-nowrap">
        <Link
          to="/flows/$flowId/versions/$versionId"
          params={{ flowId: flow.id, versionId: setting.versionId }}
          className={textLink({ variant: 'title' })}
        >
          Version {setting.version}
        </Link>
      </Td>
      <Td>
        <ModeLabel mode={setting.enforcementMode} />
      </Td>
      <Td>
        {onSwitch ? (
          <Switch
            aria-label={`On for ${target}`}
            checked={setting.enabled}
            disabled={isSwitching}
            onCheckedChange={onSwitch}
          />
        ) : setting.enabled ? (
          'On'
        ) : (
          <span className="text-muted">Off</span>
        )}
      </Td>
      <Td className="whitespace-nowrap">
        {formatDateTime(setting.modifiedAt)}
        <div className="text-xs text-muted">
          {actorName(setting.modifiedBy, setting.modifiedByName)}
        </div>
      </Td>
      {onSwitch && (
        <Td className="py-1.5 text-right">
          <Menu
            trigger={
              <Button variant="ghost" size="icon" aria-label={`Actions for ${target}`}>
                <Ellipsis aria-hidden />
              </Button>
            }
          >
            <MenuItem onSelect={onChange}>
              <Pencil aria-hidden /> Change
            </MenuItem>
            <MenuItem destructive onSelect={onRemove}>
              <Trash2 aria-hidden /> Remove
            </MenuItem>
          </Menu>
        </Td>
      )}
    </Tr>
  );
}
