import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { failureText } from '@/api/errors';
import type { Service } from '@/api/types';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { Select } from '@/components/ui/select';
import { useIsAdmin } from '@/features/auth';
import { projectServicesQuery, servicesQuery, useAssignService } from '@/features/services';
import { focusOnMount } from '@/lib/focus';

interface ServiceChoices {
  /** Undefined until they are known. */
  options: Service[] | undefined;
  /** IDs by the name in the flow. */
  chosen: ReadonlyMap<string, number>;
  /** IDs of services outside the project that have such a name. Only administrators can assign them. */
  assignable: ReadonlyMap<string, number>;
  /** Whether it is worth asking the server again. */
  canContinue: boolean;
  choose: (name: string, serviceId: number) => void;
  reset: () => void;
}

const isActive = ({ status }: Service) => status === 'ACTIVE';

/** Which services of a project take the place of those that it does not have. */
export function useServiceChoices(
  projectId: number | undefined,
  missing: readonly string[],
): ServiceChoices {
  const isAdmin = useIsAdmin();
  const [choices, setChoices] = useState<ReadonlyMap<string, number>>(new Map());
  const isAsked = projectId !== undefined && missing.length > 0;
  const services = useQuery({ ...projectServicesQuery(projectId ?? 0), enabled: isAsked });
  const all = useQuery({ ...servicesQuery, enabled: isAsked && isAdmin });
  // Administrators can also choose from the others, so both lists have to be there.
  const options = isAdmin && all.isPending ? undefined : services.data?.filter(isActive);
  const assignable = new Map(
    (options && isAdmin ? (all.data ?? []) : [])
      .filter((it) => isActive(it) && missing.includes(it.name))
      .filter(({ id }) => !options?.some((service) => service.id === id))
      .map(({ id, name }) => [name, id]),
  );
  // Somebody can take a service out of the project after it was chosen here.
  const chosen = new Map(
    [...choices].filter(([, id]) => !options || options.some((service) => service.id === id)),
  );
  const hasNothingToOffer = options?.length === 0 && assignable.size === 0;
  return {
    options,
    chosen,
    assignable,
    // With nothing to choose, somebody has to assign a service, and has perhaps done so by now.
    canContinue: hasNothingToOffer || missing.every((name) => chosen.has(name)),
    choose: (name, serviceId) => setChoices((current) => new Map(current).set(name, serviceId)),
    reset: () => setChoices(new Map()),
  };
}

interface MissingServicesProps {
  projectId: number;
  names: readonly string[];
  choices: ServiceChoices;
  hasTried: boolean;
}

/** One choice for each service of the flow that the project does not have. */
export function MissingServices({ projectId, names, choices, hasTried }: MissingServicesProps) {
  const isAdmin = useIsAdmin();
  const { options, assignable } = choices;
  if (options?.length === 0 && assignable.size === 0) {
    return (
      <Notice tone="warning">
        The stages of this flow belong to {names.join(', ')}, and this project has no active
        service.{' '}
        {isAdmin ? 'Assign one on the page of the project.' : 'An administrator can assign one.'}{' '}
        Then try again.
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
          Choose which service of the project gets their requests
          {!isAdmin
            ? ', or ask an administrator to assign the missing one'
            : assignable.size > 0 && ', or assign the missing one to the project'}
          .
        </p>
      </div>
      {names.map((name) => (
        <MissingService key={name} {...{ projectId, name, choices, hasTried }} />
      ))}
    </section>
  );
}

function placeholderFor(options: Service[] | undefined): string {
  if (!options) {
    return 'Loading…';
  }
  return options.length === 0
    ? 'This project has no active service'
    : 'Choose a service of this project';
}

interface MissingServiceProps extends Omit<MissingServicesProps, 'names'> {
  name: string;
}

function MissingService({ projectId, name, choices, hasTried }: MissingServiceProps) {
  const { options, chosen, assignable, choose } = choices;
  const assign = useAssignService(projectId);
  const assignableId = assignable.get(name);
  return (
    <Field
      label={<span className="wrap-anywhere">{name}</span>}
      error={failureText(assign.error) ?? (hasTried && !chosen.has(name) && 'Choose a service')}
    >
      {(control) => (
        <div className="flex flex-wrap gap-2">
          <Select<number | null>
            {...control}
            className="w-auto min-w-56 flex-1"
            value={chosen.get(name) ?? null}
            options={(options ?? []).map(({ id, name: label }) => ({ value: id, label }))}
            placeholder={placeholderFor(options)}
            onChange={(serviceId) => serviceId !== null && choose(name, serviceId)}
          />
          {assignableId !== undefined && (
            <Button
              pending={assign.isPending}
              onClick={() =>
                assign.mutate(assignableId, {
                  onSuccess: () => {
                    choose(name, assignableId);
                    // The button goes away, and the keyboard would start at the top again.
                    document.getElementById(control.id)?.focus();
                  },
                })
              }
            >
              Assign it to the project <span className="sr-only">({name})</span>
            </Button>
          )}
        </div>
      )}
    </Field>
  );
}
