import type { ComponentProps } from 'react';
import { Input } from './field';
import { SuggestionList, useSuggestions } from './suggestions';

interface SuggestInputProps extends Omit<ComponentProps<'input'>, 'value' | 'onChange' | 'list'> {
  value: string;
  onChange: (value: string) => void;
  suggestions: readonly string[];
}

/** A text field that offers beginnings to pick from. Any other text is fine too. */
export function SuggestInput({ value, onChange, suggestions, ...props }: SuggestInputProps) {
  const { field, list, show, handleKey } = useSuggestions({
    text: value,
    suggestions,
    onChoose: onChange,
  });
  return (
    <SuggestionList list={list}>
      <Input
        {...props}
        {...field}
        value={value}
        onChange={(event) => {
          show(true);
          onChange(event.target.value);
        }}
        onBlur={() => show(false)}
        onKeyDown={handleKey}
      />
    </SuggestionList>
  );
}
