import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import type { Service } from '@/api/types';
import { Field } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { Select } from '@/components/ui/select';
import { projectServicesQuery } from '@/features/services';
import { focusOnMount } from '@/lib/focus';

interface ServiceChoices {
  /** Undefined until they are known. */
  options: Service[] | undefined;
  /** IDs by the name in the file. */
  chosen: ReadonlyMap<string, number>;
  /** Whether it is worth asking the server again. */
  canContinue: boolean;
  choose: (name: string, serviceId: number) => void;
  reset: () => void;
}

/** Which services of a project take the place of those that it does not have. */
export function useServiceChoices(
  projectId: number | undefined,
  missing: readonly string[],
): ServiceChoices {
  const [choices, setChoices] = useState<ReadonlyMap<string, number>>(new Map());
  const services = useQuery({
    ...projectServicesQuery(projectId ?? 0),
    enabled: projectId !== undefined && missing.length > 0,
  });
  const options = services.data?.filter(({ status }) => status === 'ACTIVE');
  // Somebody can take a service out of the project after it was chosen here.
  const chosen = new Map(
    [...choices].filter(([, id]) => !options || options.some((service) => service.id === id)),
  );
  return {
    options,
    chosen,
    // With nothing to choose, only a manager can help, and has perhaps done so by now.
    canContinue: options?.length === 0 || missing.every((name) => chosen.has(name)),
    choose: (name, serviceId) => setChoices((current) => new Map(current).set(name, serviceId)),
    reset: () => setChoices(new Map()),
  };
}

interface MissingServicesProps {
  names: readonly string[];
  choices: ServiceChoices;
  hasTried: boolean;
}

/** One choice for each service of the file that the project does not have. */
export function MissingServices({ names, choices, hasTried }: MissingServicesProps) {
  const { options, chosen, choose } = choices;
  if (options?.length === 0) {
    return (
      <Notice tone="warning">
        The stages of this file belong to {names.join(', ')}, and this project has no active
        service. A manager of the project can assign one. Then try again.
      </Notice>
    );
  }
  return (
    <section
      ref={focusOnMount}
      tabIndex={-1}
      aria-labelledby="missing-services"
      className="flex flex-col gap-3 outline-none"
    >
      <div>
        <h3 id="missing-services">Services that this project does not have</h3>
        <p className="text-muted">
          Choose which service of the project gets their requests, or ask a manager of the project
          to assign the missing one.
        </p>
      </div>
      {names.map((name) => (
        <Field
          key={name}
          label={<span className="wrap-anywhere">{name}</span>}
          error={hasTried && !chosen.has(name) && 'Choose a service'}
        >
          {(control) => (
            <Select<number | null>
              {...control}
              value={chosen.get(name) ?? null}
              options={(options ?? []).map(({ id, name: label }) => ({ value: id, label }))}
              placeholder={options ? 'Choose a service of this project' : 'Loading…'}
              onChange={(serviceId) => serviceId !== null && choose(name, serviceId)}
            />
          )}
        </Field>
      ))}
    </section>
  );
}
