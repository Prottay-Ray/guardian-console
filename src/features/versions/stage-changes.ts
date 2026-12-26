import type { Identifier, Stage, StageChange, Validator } from '@/api/types';
import {
  POLICY_LABELS,
  serviceNameOf,
  STORAGE_LABELS,
  validatorOf,
  whitelistLabel,
} from '@/features/flow-graph';
import { formatDuration } from '@/lib/format';
import { fieldInWords, textFor } from '@/lib/known';

export interface FieldChange {
  label: string;
  from: string;
  to: string;
  isCode: boolean;
}

type ServiceNames = ReadonlyMap<number, string>;
interface FieldView {
  label: string;
  isCode?: boolean;
  show: (stage: Stage, serviceNames: ServiceNames) => string;
}

const NOT_SET = 'Not set';
const text = (value: string | null | undefined) => value ?? NOT_SET;
const duration = (ms: number | null) => (ms === null ? NOT_SET : formatDuration(ms));

const identifier = (label: string, field: keyof Identifier): FieldView => ({
  label,
  isCode: true,
  show: (stage) => text(stage.identifier?.[field]),
});
const validator = (label: string, show: (validator: Validator) => string): FieldView => ({
  label,
  show: (stage) => show(validatorOf(stage)),
});

/** One field of the server's answer can cover several settings, so each setting is compared. */
const VIEWS: Record<string, FieldView[]> = {
  name: [{ label: 'Name', show: (stage) => text(stage.name) }],
  serviceId: [
    {
      label: 'Service',
      show: (stage, serviceNames) => serviceNameOf({ serviceNames }, stage.serviceId),
    },
  ],
  storagePolicy: [
    {
      label: 'Run kept',
      show: ({ storagePolicy: policy, ttlMs }) => {
        // Without a time, it is a last stage, which keeps no run.
        return policy === 'SERVER' && ttlMs === null
          ? 'Only that it happened, so that it counts exactly once'
          : policy
            ? textFor(STORAGE_LABELS, policy)
            : NOT_SET;
      },
    },
  ],
  ttlMs: [{ label: 'Run kept for', show: (stage) => duration(stage.ttlMs) }],
  contextWhitelist: [
    { label: 'Context kept', show: (stage) => whitelistLabel(stage.contextWhitelist) },
  ],
  identifier: [
    identifier('Request', 'requestMatcher'),
    {
      label: 'Find the run',
      show: ({ identifier: it }) =>
        it?.resolutionPolicy ? textFor(POLICY_LABELS, it.resolutionPolicy) : NOT_SET,
    },
    identifier('Lookup values', 'lookupParams'),
    identifier('Findable by', 'indexParams'),
  ],
  validator: [
    validator('Earliest', (it) =>
      it.delayMinMs === 0 ? 'At once' : formatDuration(it.delayMinMs),
    ),
    validator('Latest', (it) =>
      it.delayMaxMs === null ? 'While the run is kept' : duration(it.delayMaxMs),
    ),
    validator('Runs at least', (it) => String(it.repeatMin)),
    validator('Runs at most', (it) => (it.repeatMax === null ? 'No limit' : String(it.repeatMax))),
    { ...validator('Request check', (it) => text(it.requestValidator)), isCode: true },
    { ...validator('Response check', (it) => text(it.responseValidator)), isCode: true },
  ],
};

export function fieldChanges(change: StageChange, serviceNames: ServiceNames): FieldChange[] {
  return change.changedFields.flatMap((field) => {
    const views = VIEWS[field];
    if (!views) {
      // Never hide a change that this console does not know yet.
      return field === 'position' ? [] : [unknownChange(field)];
    }
    return views
      .map((view) => ({
        label: view.label,
        isCode: view.isCode ?? false,
        from: view.show(change.from, serviceNames),
        to: view.show(change.to, serviceNames),
      }))
      .filter((it) => it.from !== it.to);
  });
}

export function onlyMoved(change: StageChange): boolean {
  return change.changedFields.every((field) => field === 'position');
}

function unknownChange(field: string): FieldChange {
  return { label: fieldInWords(field), isCode: false, from: 'Changed', to: 'Changed' };
}
