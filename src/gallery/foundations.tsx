import { Panel } from '@/components/ui/page';
import { cn } from '@/lib/cn';

/** Tailwind finds its classes by reading the source, so each one is written out. */
export const COLORS = [
  { name: 'canvas', swatch: 'bg-canvas', use: 'Behind everything' },
  { name: 'surface', swatch: 'bg-surface', use: 'Panels, fields and dialogs' },
  { name: 'hover', swatch: 'bg-hover', use: 'What the pointer or keyboard is on' },
  { name: 'line', swatch: 'bg-line', use: 'Borders that only separate' },
  { name: 'line-medium', swatch: 'bg-line-medium', use: 'Borders of buttons and cards' },
  { name: 'line-strong', swatch: 'bg-line-strong', use: 'Borders of fields' },
  { name: 'ink', swatch: 'bg-ink', use: 'Text and the main button' },
  { name: 'muted', swatch: 'bg-muted', use: 'Hints and secondary text' },
  { name: 'accent', swatch: 'bg-accent', use: 'Selection and focus' },
  { name: 'accent-soft', swatch: 'bg-accent-soft', use: 'Behind information' },
  { name: 'success', swatch: 'bg-success', use: 'Active, or added' },
  { name: 'success-soft', swatch: 'bg-success-soft', use: 'Behind success' },
  { name: 'warning', swatch: 'bg-warning', use: 'Needs attention' },
  { name: 'warning-soft', swatch: 'bg-warning-soft', use: 'Behind a warning' },
  { name: 'danger', swatch: 'bg-danger', use: 'Errors, and actions that destroy' },
  { name: 'danger-soft', swatch: 'bg-danger-soft', use: 'Behind an error' },
  { name: 'client-side', swatch: 'bg-client-side', use: 'Only for runs kept client-side' },
  { name: 'server-side', swatch: 'bg-server-side', use: 'Only for runs kept server-side' },
  { name: 'overlay', swatch: 'bg-overlay', use: 'Over the page behind a dialog' },
] as const;

const TEXT_SIZES = [
  { name: 'text-xl', use: 'Title of a page' },
  { name: 'text-lg', use: 'Title of a dialog' },
  { name: 'text-base', use: 'Heading of a section' },
  { name: 'text-sm', use: 'Everything else. It is the default, so it needs no class' },
  { name: 'text-xs', use: 'Hints, badges and expressions' },
] as const;

export function Colors() {
  return (
    <ul className="grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
      {COLORS.map(({ name, swatch, use }) => (
        <li key={name} className="flex items-center gap-3">
          <span
            className={cn('size-10 shrink-0 rounded-md border border-line-strong', swatch)}
            aria-hidden
          />
          <span className="min-w-0">
            <code className="font-mono text-xs">{name}</code>
            <span className="block text-xs text-muted">{use}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

export function TextSizes() {
  return (
    <Panel>
      <ul className="divide-y divide-line">
        {TEXT_SIZES.map(({ name, use }) => (
          <li key={name} className="flex flex-wrap items-baseline gap-x-6 gap-y-1 px-4 py-3">
            <code className="w-20 shrink-0 font-mono text-xs text-muted">{name}</code>
            <span className={name}>{use}</span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
