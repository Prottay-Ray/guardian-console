import { Tabs as Primitive } from 'radix-ui';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { useSlidingMark } from '@/lib/motion';

export interface TabItem<T extends string> {
  value: T;
  label: string;
  /** What people should know without opening it, such as a badge. */
  mark?: ReactNode;
  /** Gives the content the height that is left on a wide page. */
  fills?: boolean;
  content: ReactNode;
}

interface TabsProps<T extends string> {
  label: string;
  value: T;
  onChange: (value: T) => void;
  tabs: readonly TabItem<T>[];
}

export function Tabs<T extends string>({ label, value, onChange, tabs }: TabsProps<T>) {
  const mark = useSlidingMark(value);
  return (
    <Primitive.Root
      value={value}
      onValueChange={(next) => onChange(next as T)}
      className="flex grow flex-col"
    >
      <Primitive.List
        aria-label={label}
        className="relative mb-4 flex flex-wrap gap-x-5 gap-y-2 border-b border-line"
      >
        {tabs.map((tab) => (
          <Primitive.Trigger
            key={tab.value}
            value={tab.value}
            className="relative flex items-center gap-1.5 pb-2.5 font-medium text-muted transition-colors hover:text-ink data-[state=active]:text-ink"
          >
            {tab.label}
            {tab.mark && <> {tab.mark}</>}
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
          className={cn('rounded-sm outline-offset-4', tab.fills && 'flex grow flex-col')}
        >
          {tab.content}
        </Primitive.Content>
      ))}
    </Primitive.Root>
  );
}
