import { Popover } from 'radix-ui';
import { useId, useRef, useState, type ComponentProps, type KeyboardEvent } from 'react';
import { cn } from '@/lib/cn';
import { Input } from './field';
import { popupItemStyles, popupStyles } from './popup';

interface SuggestInputProps extends Omit<ComponentProps<'input'>, 'value' | 'onChange' | 'list'> {
  value: string;
  onChange: (value: string) => void;
  suggestions: readonly string[];
}

/** A text field that offers beginnings to pick from. Any other text is fine too. */
export function SuggestInput({ value, onChange, suggestions, ...props }: SuggestInputProps) {
  const listId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [isWanted, setIsWanted] = useState(false);
  const [active, setActive] = useState(-1);
  const typed = value.trim().toLowerCase();
  const matches = suggestions.filter(
    (suggestion) => suggestion !== value && suggestion.toLowerCase().includes(typed),
  );
  const isOpen = isWanted && matches.length > 0;
  const optionId = (position: number) => `${listId}-${position}`;

  const show = (wanted: boolean) => {
    setIsWanted(wanted);
    setActive(-1);
  };
  const choose = (suggestion: string) => {
    show(false);
    onChange(suggestion);
  };
  const move = (step: 1 | -1) => {
    setIsWanted(true);
    const from = isOpen ? active : -1;
    setActive(from === -1 && step === -1 ? matches.length - 1 : (from + step) % matches.length);
  };
  const handleKey = (event: KeyboardEvent) => {
    const chosen = isOpen ? matches[active] : undefined;
    if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && matches.length > 0) {
      event.preventDefault();
      move(event.key === 'ArrowDown' ? 1 : -1);
    } else if (event.key === 'Enter' && chosen !== undefined) {
      event.preventDefault();
      choose(chosen);
    }
  };

  return (
    <Popover.Root open={isOpen} onOpenChange={show}>
      <Popover.Anchor asChild>
        <Input
          {...props}
          ref={input}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={isOpen}
          aria-controls={isOpen ? listId : undefined}
          aria-activedescendant={isOpen && active !== -1 ? optionId(active) : undefined}
          autoComplete="off"
          value={value}
          onChange={(event) => {
            show(true);
            onChange(event.target.value);
          }}
          onClick={() => show(true)}
          onBlur={() => show(false)}
          onKeyDown={handleKey}
        />
      </Popover.Anchor>
      <Popover.Portal>
        <Popover.Content
          id={listId}
          role="listbox"
          aria-label="Suggestions"
          align="start"
          sideOffset={4}
          collisionPadding={8}
          className={cn(popupStyles, 'min-w-(--radix-popover-trigger-width) p-1')}
          // The cursor stays in the field, so that typing can go on.
          onOpenAutoFocus={(event) => event.preventDefault()}
          onCloseAutoFocus={(event) => event.preventDefault()}
          onPointerDown={(event) => event.preventDefault()}
          onMouseDown={(event) => event.preventDefault()}
          onInteractOutside={(event) => {
            if (event.target === input.current) {
              event.preventDefault();
            }
          }}
        >
          {matches.map((suggestion, position) => (
            <button
              key={suggestion}
              type="button"
              id={optionId(position)}
              role="option"
              tabIndex={-1}
              aria-selected={position === active}
              data-highlighted={position === active ? '' : undefined}
              className={cn(popupItemStyles, 'w-full font-mono text-xs')}
              onPointerMove={() => setActive(position)}
              onClick={() => choose(suggestion)}
            >
              {suggestion}
            </button>
          ))}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
