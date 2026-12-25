import { Tabs as Primitive } from 'radix-ui';
import type { ReactNode } from 'react';
import { useSlidingMark } from '@/lib/motion';

interface TabsProps<T extends string> {
  label: string;
  value: T;
  onChange: (value: T) => void;
  tabs: readonly { value: T; label: string; content: ReactNode }[];
}

export function Tabs<T extends string>({ label, value, onChange, tabs }: TabsProps<T>) {
  const mark = useSlidingMark(value);
  return (
    <Primitive.Root value={value} onValueChange={(next) => onChange(next as T)}>
      <Primitive.List
        aria-label={label}
        className="relative mb-4 flex flex-wrap gap-x-5 gap-y-2 border-b border-line"
      >
        {tabs.map((tab) => (
          <Primitive.Trigger
            key={tab.value}
            value={tab.value}
            className="relative pb-2.5 font-medium text-muted transition-colors hover:text-ink data-[state=active]:text-ink"
          >
            {tab.label}
            {tab.value === value && (
              <span ref={mark} className="absolute -bottom-px left-0 h-0.5 w-full bg-ink" />
            )}
          </Primitive.Trigger>
        ))}
      </Primitive.List>
      {tabs.map((tab) => (
        <Primitive.Content
          key={tab.value}
          value={tab.value}
          className="rounded-sm outline-offset-4"
        >
          {tab.content}
        </Primitive.Content>
      ))}
    </Primitive.Root>
  );
}
