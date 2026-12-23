import { useQuery } from '@tanstack/react-query';
import { Plus, X } from 'lucide-react';
import type { Stage } from '@/api/types';
import { Button } from '@/components/ui/button';
import { Field, Input, NativeSelect } from '@/components/ui/field';
import { Menu, MenuItem } from '@/components/ui/menu';
import { LIMITS, nameOf, topologyOf } from '@/features/flow-graph';
import { servicesQuery } from '@/features/services';
import { FieldBlock } from '../field-issues';
import { useStageEditing } from './use-stage-editing';

export function Basics({ stage }: { stage: Stage }) {
  const { editor, graph, disabled, edit } = useStageEditing(stage);
  const services = useQuery(servicesQuery).data ?? [];
  const { stageKey } = stage;
  const next = topologyOf(graph)
    .successorsOf(stageKey)
    .filter((key) => key !== stageKey);
  const stageName = (key: string) => {
    const found = graph.stages.find((it) => it.stageKey === key);
    return found ? nameOf(found) : 'Unknown stage';
  };
  const others = graph.stages.filter(
    (it) => it.stageKey !== stageKey && !next.includes(it.stageKey),
  );
  const choices = services.filter(
    (service) => service.status === 'ACTIVE' || service.id === stage.serviceId,
  );
  return (
    <section className="flex flex-col gap-3 px-4 pb-4">
      <FieldBlock stageKey={stageKey} fields={['name']}>
        <Field label="Name">
          {(control) => (
            <Input
              {...control}
              value={stage.name ?? ''}
              maxLength={LIMITS.nameLength}
              disabled={disabled}
              autoComplete="off"
              onChange={(event) =>
                edit((it) => ({ ...it, name: event.target.value || null }), 'name')
              }
            />
          )}
        </Field>
      </FieldBlock>
      <FieldBlock stageKey={stageKey} fields={['serviceId']}>
        <Field label="Service">
          {(control) => (
            <NativeSelect
              {...control}
              value={stage.serviceId ?? ''}
              disabled={disabled}
              onChange={(event) =>
                edit((it) => ({ ...it, serviceId: Number(event.target.value) || null }))
              }
            >
              {stage.serviceId === null && <option value="">Choose a service</option>}
              {choices.map((service) => (
                <option key={service.id} value={service.id}>
                  {service.name}
                  {service.status === 'INACTIVE' && ' (inactive)'}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
      </FieldBlock>
      <FieldBlock stageKey={stageKey} fields={['connectors']}>
        <span className="font-medium">Goes to</span>
        {next.length > 0 && (
          <ul className="flex flex-col gap-1">
            {next.map((key) => (
              <li
                key={key}
                className="flex items-center gap-1 rounded-md border border-line pl-2.5"
              >
                <button
                  type="button"
                  className="min-w-0 flex-1 truncate text-left hover:underline"
                  onClick={() => editor.goTo(key)}
                >
                  {stageName(key)}
                </button>
                <Button
                  variant="ghost"
                  size="icon"
                  disabled={disabled}
                  aria-label={`Disconnect from ${stageName(key)}`}
                  onClick={() => editor.disconnect({ fromStageKey: stageKey, toStageKey: key })}
                >
                  <X aria-hidden />
                </Button>
              </li>
            ))}
          </ul>
        )}
        {others.length > 0 ? (
          <Menu
            align="start"
            trigger={
              <Button size="sm" className="self-start" disabled={disabled}>
                <Plus aria-hidden />{' '}
                {next.length > 0 ? 'Add another next stage' : 'Choose the next stage'}
              </Button>
            }
          >
            {others.map((it) => (
              <MenuItem key={it.stageKey} onSelect={() => editor.connect(stageKey, it.stageKey)}>
                {nameOf(it)}
              </MenuItem>
            ))}
          </Menu>
        ) : (
          next.length === 0 && (
            <p className="text-xs text-muted">Add another stage to connect to it.</p>
          )
        )}
      </FieldBlock>
    </section>
  );
}
