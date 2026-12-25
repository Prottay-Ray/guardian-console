import { Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/field';
import { SuggestInput } from '@/components/ui/suggest-input';
import { createNamedText, type NamedText } from './model/steps';

interface NamedTextsProps {
  label: string;
  entries: NamedText[];
  /** Names that the flow reads. */
  suggestions: readonly string[];
  onChange: (entries: NamedText[]) => void;
}

/** Values of the context. Nobody but the application knows them, so people write them. */
export function NamedTexts({ label, entries, suggestions, onChange }: NamedTextsProps) {
  const change = (id: string, changes: Partial<NamedText>) =>
    onChange(entries.map((entry) => (entry.id === id ? { ...entry, ...changes } : entry)));
  const free = suggestions.filter((name) => !entries.some((entry) => entry.name === name));
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-2">
      {entries.map(({ id, name, text }, index) => (
        <div key={id} className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <SuggestInput
              aria-label={`Name ${index + 1}`}
              className="w-full font-mono text-xs"
              value={name}
              suggestions={free}
              onChange={(next) => change(id, { name: next })}
            />
          </div>
          <div className="min-w-0 flex-1">
            <Input
              aria-label={`Value ${index + 1}`}
              className="w-full font-mono text-xs"
              value={text}
              onChange={(event) => change(id, { text: event.target.value })}
            />
          </div>
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Remove ${name || `value ${index + 1}`}`}
            onClick={() => onChange(entries.filter((entry) => entry.id !== id))}
          >
            <X aria-hidden />
          </Button>
        </div>
      ))}
      <Button
        size="sm"
        className="self-start"
        onClick={() => onChange([...entries, createNamedText(free[0])])}
      >
        <Plus aria-hidden /> Add a value
      </Button>
      <p className="text-xs text-muted">
        450 is a number and &quot;450&quot; is text. Lists and objects are written as JSON.
      </p>
    </div>
  );
}
