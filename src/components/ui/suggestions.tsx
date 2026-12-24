import { Popover } from 'radix-ui';
import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { popupItemStyles, popupStyles } from './popup';

const MAX_SHOWN = 50;

interface SuggestionsOptions {
  /** What was typed so far. */
  text: string;
  suggestions: readonly string[];
  onChoose: (suggestion: string) => void;
}

/** What a text field needs to offer suggestions. Render its field inside `SuggestionList`. */
export function useSuggestions({ text, suggestions, onChoose }: SuggestionsOptions) {
  const listId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [isWanted, setIsWanted] = useState(false);
  const [active, setActive] = useState(-1);
  const typed = text.trim().toLowerCase();
  const matches = suggestions
    .filter((suggestion) => suggestion !== text && suggestion.toLowerCase().includes(typed))
    .slice(0, MAX_SHOWN);
  const isOpen = isWanted && matches.length > 0;
  const optionId = (position: number) => `${listId}-${position}`;

  const show = (wanted: boolean) => {
    setIsWanted(wanted);
    setActive(-1);
  };
  const choose = (suggestion: string) => {
    show(false);
    onChoose(suggestion);
  };
  const move = (step: 1 | -1) => {
    setIsWanted(true);
    const from = isOpen ? active : -1;
    setActive(from === -1 && step === -1 ? matches.length - 1 : (from + step) % matches.length);
  };
  /** Returns true when the key belonged to the list. */
  const handleKey = (event: KeyboardEvent): boolean => {
    const chosen = isOpen ? matches[active] : undefined;
    if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && matches.length > 0) {
      event.preventDefault();
      move(event.key === 'ArrowDown' ? 1 : -1);
      return true;
    }
    if (event.key === 'Enter' && chosen !== undefined) {
      event.preventDefault();
      choose(chosen);
      return true;
    }
    return false;
  };

  return {
    show,
    handleKey,
    field: {
      ref: input,
      role: 'combobox',
      'aria-autocomplete': 'list',
      'aria-expanded': isOpen,
      'aria-controls': isOpen ? listId : undefined,
      'aria-activedescendant': isOpen && active !== -1 ? optionId(active) : undefined,
      autoComplete: 'off',
      onClick: () => show(true),
    } as const,
    list: { listId, input, isOpen, matches, active, optionId, show, choose, setActive },
  };
}

interface SuggestionListProps {
  list: ReturnType<typeof useSuggestions>['list'];
  /** The field that the list opens below. */
  children: ReactNode;
}

export function SuggestionList({ list, children }: SuggestionListProps) {
  const { listId, input, isOpen, matches, active, optionId, show, choose, setActive } = list;
  return (
    <Popover.Root open={isOpen} onOpenChange={show}>
      <Popover.Anchor asChild>{children}</Popover.Anchor>
      <Popover.Portal>
        <Popover.Content
          id={listId}
          role="listbox"
          aria-label="Suggestions"
          align="start"
          sideOffset={4}
          collisionPadding={8}
          className={cn(
            popupStyles,
            'max-h-64 min-w-(--radix-popover-trigger-width) overflow-y-auto p-1',
          )}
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
