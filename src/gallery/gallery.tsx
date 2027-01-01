import type { ReactNode } from 'react';
import { Page } from '@/components/ui/page';
import { Segmented } from '@/components/ui/segmented';
import { textLink } from '@/components/ui/text-link';
import { useTheme, type ThemeChoice } from '@/lib/theme';
import { ACTIONS } from './actions';
import { CHOICES } from './choices';
import { FIELDS } from './fields';
import { Colors, TextSizes } from './foundations';
import type { Part } from './part';
import { SURFACES } from './surfaces';

export const PART_GROUPS = [ACTIONS, FIELDS, CHOICES, ...SURFACES];

const THEMES: readonly { value: ThemeChoice; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

export function Gallery() {
  const { choice, choose } = useTheme();
  const titles = ['Colors', 'Text', ...PART_GROUPS.map((group) => group.title)];
  return (
    <main>
      <Page
        title="Shared parts"
        description="Every screen of the console is built from these. This page is only here during development."
        actions={<Segmented label="Theme" value={choice} options={THEMES} onChange={choose} />}
      >
        <nav aria-label="Sections">
          <ul className="flex flex-wrap gap-x-4 gap-y-1">
            {titles.map((title) => (
              <li key={title}>
                <a href={`#${title}`} className={textLink({ variant: 'muted' })}>
                  {title}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <Group title="Colors">
          <Colors />
        </Group>
        <Group title="Text">
          <TextSizes />
        </Group>
        {PART_GROUPS.map(({ title, parts }) => (
          <Group key={title} title={title}>
            {parts.map((part) => (
              <PartRow key={part.file} {...part} />
            ))}
          </Group>
        ))}
      </Page>
    </main>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section id={title} className="flex flex-col gap-4 pt-4">
      <h2 className="border-b border-line pb-2 text-lg">{title}</h2>
      {children}
    </section>
  );
}

function PartRow({ name, file, use, Demo }: Part) {
  return (
    <section
      aria-label={name}
      className="grid gap-x-8 gap-y-3 border-b border-line pb-6 last:border-0 md:grid-cols-2"
    >
      <div>
        <h3 className="text-base">{name}</h3>
        <p className="mt-1 max-w-md text-muted">{use}</p>
        <code className="mt-1 block font-mono text-xs text-muted">components/ui/{file}.tsx</code>
      </div>
      <div className="flex min-w-0 flex-col gap-3">
        <Demo />
      </div>
    </section>
  );
}
