import { Plus, X } from 'lucide-react';
import { MAX_NETWORKS, NAME_LENGTH } from '@/api/limits';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/field';

export interface Row {
  id: string;
  network: string;
  description: string;
  error?: string | undefined;
}

export const newRow = (network = '', description = ''): Row => ({
  id: crypto.randomUUID(),
  network,
  description,
});

export function NetworkRows({ rows, onChange }: { rows: Row[]; onChange: (rows: Row[]) => void }) {
  const edit = (id: string, changes: Partial<Row>) =>
    onChange(rows.map((row) => (row.id === id ? { ...row, error: undefined, ...changes } : row)));
  return (
    <div>
      <ul className="flex flex-col gap-3">
        {rows.map((row, index) => (
          <li key={row.id}>
            <div className="flex gap-2 max-sm:flex-wrap">
              <Input
                aria-label={`Network ${index + 1}`}
                aria-invalid={row.error ? true : undefined}
                aria-describedby={row.error ? `${row.id}-error` : undefined}
                className="font-mono text-xs"
                placeholder="10.0.0.0/8"
                canCopy={false}
                maxLength={NAME_LENGTH}
                value={row.network}
                onChange={(event) => edit(row.id, { network: event.target.value })}
              />
              <Input
                aria-label={`Description of network ${index + 1}`}
                placeholder="What it is, for example the office"
                canCopy={false}
                maxLength={NAME_LENGTH}
                value={row.description}
                onChange={(event) => edit(row.id, { description: event.target.value })}
              />
              <Button
                variant="ghost"
                size="icon"
                className="max-sm:ml-auto"
                aria-label={`Remove network ${index + 1}`}
                onClick={() => onChange(rows.filter((it) => it.id !== row.id))}
              >
                <X aria-hidden />
              </Button>
            </div>
            {row.error && (
              <p id={`${row.id}-error`} role="alert" className="mt-1 text-xs text-danger">
                {row.error}
              </p>
            )}
          </li>
        ))}
      </ul>
      <Button
        size="sm"
        className="mt-3"
        disabled={rows.length >= MAX_NETWORKS}
        onClick={() => onChange([...rows, newRow()])}
      >
        <Plus aria-hidden /> Add a network
      </Button>
      <p className="mt-2 text-xs text-muted">
        An address such as 10.1.2.3, or a range such as 10.1.0.0/16. IPv4 or IPv6.
      </p>
    </div>
  );
}
