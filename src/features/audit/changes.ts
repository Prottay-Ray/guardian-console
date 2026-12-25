import type { AuditEvent } from '@/api/types';

const NOTHING = { before: null, after: null };

/** What a field was and became. Both are `null` when the entry says nothing about it. */
export function valuesOf(
  event: AuditEvent,
  field: string,
): { before: string | null; after: string | null } {
  return event.changes.find((change) => change.field === field) ?? NOTHING;
}

/** The new value of a field, if nothing else changed. */
export function onlyChange(event: AuditEvent, field: string): string | null {
  return event.changes.length === 1 ? valuesOf(event, field).after : null;
}
