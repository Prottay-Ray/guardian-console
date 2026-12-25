import { useQuery } from '@tanstack/react-query';
import { createContext, use, useCallback, useMemo } from 'react';
import type { AuditEvent } from '@/api/types';
import { projectsQuery } from '@/features/projects';

/** Whether the thing of an entry is gone. An entry keeps its last name, but does not say so. */
export const DeletedContext = createContext<(event: AuditEvent) => boolean>(() => false);

export function useIsDeleted(event: AuditEvent): boolean {
  return use(DeletedContext)(event);
}

const keyOf = ({ objectType, objectId }: AuditEvent) => `${objectType} ${objectId}`;

/**
 * Finds out what is gone from the entries on the page and the list of projects. A flow whose deletion
 * is not on the page keeps its link, and its page then says that it does not exist.
 */
export function useDeletedThings(events: readonly AuditEvent[]): (event: AuditEvent) => boolean {
  const projects = useQuery(projectsQuery).data;
  const deleted = useMemo(
    () => new Set(events.filter((it) => it.action.endsWith('_DELETED')).map(keyOf)),
    [events],
  );
  return useCallback(
    (event) =>
      event.objectName === null ||
      deleted.has(keyOf(event)) ||
      (event.objectType === 'PROJECT' &&
        projects?.every(({ id }) => id !== event.objectId) === true),
    [deleted, projects],
  );
}
