import type { AuditEvent } from '@/api/types';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { formatTimestamp } from '@/lib/format';
import { DeletedContext, useDeletedThings } from './deleted';
import { Details } from './details';
import { Sentence } from './sentence';

export function AuditTable({ events }: { events: AuditEvent[] }) {
  return (
    <DeletedContext value={useDeletedThings(events)}>
      <Table
        label="Audit log"
        head={
          <>
            <Th>When</Th>
            <Th className="w-full">What happened</Th>
            <Th>From address</Th>
          </>
        }
      >
        {events.map((event) => (
          <Tr key={event.id} className="align-top">
            <Td label="When" className="text-muted @2xl:whitespace-nowrap">
              <time dateTime={event.at}>{formatTimestamp(event.at)}</time>
            </Td>
            <Td className="break-words">
              <Sentence event={event} />
              <Details event={event} />
            </Td>
            {/* What Guardian does by itself comes from nowhere. */}
            <Td
              label="From address"
              className={event.address === null ? '@max-2xl:hidden' : undefined}
            >
              <span className="font-mono text-xs">{event.address}</span>
            </Td>
          </Tr>
        ))}
      </Table>
    </DeletedContext>
  );
}
