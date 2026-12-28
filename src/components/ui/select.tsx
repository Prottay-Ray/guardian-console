import { Command } from 'cmdk';
import { Check, ChevronDown } from 'lucide-react';
import { Popover, Select as Primitive } from 'radix-ui';
import { useState, type ComponentProps } from 'react';
import { cn } from '@/lib/cn';
import { controlStyles } from './field';
import { popupItemStyles, popupStyles } from './popup';
import { useKeysInOrder } from './use-keys-in-order';

/** Longer lists get a search box. */
const FITS_AT_A_GLANCE = 8;

export interface SelectOption<T> {
  value: T;
  label: string;
  /** Says more about the option, such as "inactive". */
  note?: string | undefined;
}

interface SelectProps<T> {
  id?: string;
  value: T;
  options: readonly SelectOption<T>[];
  onChange: (value: T) => void;
  /** Shown while the value is not one of the options. */
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  /** `text` looks like the text around it until the pointer is over it. */
  look?: 'field' | 'text';
  'aria-label'?: string;
  'aria-describedby'?: string | undefined;
  'aria-invalid'?: true | undefined;
}

interface OpenState {
  isOpen: boolean;
  setIsOpen: (isOpen: boolean) => void;
}

export function Select<T>(props: SelectProps<T>) {
  // Options that arrive while the list is open can bring the search box. The list then stays open.
  const [isOpen, setIsOpen] = useState(false);
  const List = props.options.length > FITS_AT_A_GLANCE ? SearchSelect : ListSelect;
  return <List {...props} isOpen={isOpen} setIsOpen={setIsOpen} />;
}

/** Radix wants text as values, so an option is known by its position. */
function ListSelect<T>({
  value,
  options,
  onChange,
  placeholder,
  disabled = false,
  isOpen,
  setIsOpen,
  ...trigger
}: SelectProps<T> & OpenState) {
  const keepKeysInOrder = useKeysInOrder();
  const current = options.findIndex((option) => option.value === value);
  const choose = (position: string) => {
    const option = options[Number.parseInt(position)];
    if (option) {
      onChange(option.value);
    }
  };
  return (
    <Primitive.Root
      value={current === -1 ? '' : String(current)}
      onValueChange={choose}
      open={isOpen}
      onOpenChange={setIsOpen}
      disabled={disabled}
    >
      <Primitive.Trigger asChild>
        <TriggerButton {...trigger} option={options[current]} placeholder={placeholder} />
      </Primitive.Trigger>
      <Primitive.Portal>
        <Primitive.Content
          position="popper"
          onKeyDownCapture={keepKeysInOrder}
          sideOffset={4}
          collisionPadding={8}
          className={cn(
            popupStyles,
            'max-h-(--radix-select-content-available-height) min-w-(--radix-select-trigger-width)',
          )}
        >
          <Primitive.Viewport className="p-1">
            {options.map((option, position) => (
              <Primitive.Item key={position} value={String(position)} className={popupItemStyles}>
                <Primitive.ItemText>{option.label}</Primitive.ItemText>
                <Trailing note={option.note} isCurrent={position === current} />
              </Primitive.Item>
            ))}
          </Primitive.Viewport>
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
}

function SearchSelect<T>({
  value,
  options,
  onChange,
  placeholder,
  disabled = false,
  isOpen,
  setIsOpen,
  ...trigger
}: SelectProps<T> & OpenState) {
  const current = options.findIndex((option) => option.value === value);
  return (
    <Popover.Root open={isOpen} onOpenChange={setIsOpen}>
      <Popover.Trigger asChild>
        <TriggerButton
          {...trigger}
          role="combobox"
          disabled={disabled}
          option={options[current]}
          placeholder={placeholder}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault();
              setIsOpen(true);
            }
          }}
        />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          aria-label="Choose from the list"
          align="start"
          sideOffset={4}
          collisionPadding={8}
          className={cn(popupStyles, 'w-(--radix-popover-trigger-width) min-w-56 overflow-hidden')}
        >
          <SearchList
            options={options}
            current={current}
            onChoose={(value) => {
              setIsOpen(false);
              onChange(value);
            }}
          />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

interface SearchListProps<T> {
  options: readonly SelectOption<T>[];
  /** Its position, or -1. */
  current: number;
  onChoose: (value: T) => void;
}

/** On its own, so that hundreds of options are only built while the list is open. */
function SearchList<T>({ options, current, onChoose }: SearchListProps<T>) {
  const matches = (position: string, search: string) =>
    options[Number(position)]?.label.toLowerCase().includes(search.trim().toLowerCase()) ? 1 : 0;
  return (
    <Command label="Search" filter={matches} defaultValue={String(Math.max(current, 0))} loop>
      <Command.Input
        placeholder="Search"
        className="h-9 w-full border-b border-line bg-transparent px-3 text-sm outline-none placeholder:text-muted"
      />
      <Command.List className="max-h-64 overflow-y-auto p-1">
        <Command.Empty className="px-2 py-4 text-center text-muted">
          <span role="status">Nothing found</span>
        </Command.Empty>
        {options.map((option, position) => (
          <Command.Item
            key={position}
            value={String(position)}
            className={popupItemStyles}
            onSelect={() => onChoose(option.value)}
          >
            <span className="min-w-0 break-words">{option.label}</span>
            <Trailing note={option.note} isCurrent={position === current} />
          </Command.Item>
        ))}
      </Command.List>
    </Command>
  );
}

interface TriggerButtonProps extends ComponentProps<'button'> {
  option: SelectOption<unknown> | undefined;
  placeholder: string | undefined;
  look?: 'field' | 'text';
}

const TRIGGER_LOOKS = {
  field: cn(
    controlStyles,
    'flex h-8 items-center gap-1.5 pr-2 hover:enabled:bg-hover data-[state=open]:border-accent',
  ),
  text: 'flex h-6 max-w-full min-w-0 items-center gap-0.5 rounded px-1 transition-colors enabled:hover:bg-hover enabled:hover:text-ink data-[state=open]:bg-hover data-[state=open]:text-ink',
};

function TriggerButton({
  option,
  placeholder,
  look = 'field',
  className,
  ...props
}: TriggerButtonProps) {
  return (
    <button type="button" {...props} className={cn(TRIGGER_LOOKS[look], 'text-left', className)}>
      <span className={cn('min-w-0 flex-1 truncate', !option && 'text-muted')}>
        {option?.label ?? placeholder}
        {option?.note && <span className="text-muted"> {option.note}</span>}
      </span>
      <ChevronDown
        className={cn('shrink-0 text-muted', look === 'text' ? 'size-3' : 'size-4')}
        aria-hidden
      />
    </button>
  );
}

function Trailing({ note, isCurrent }: { note: string | undefined; isCurrent: boolean }) {
  return (
    <>
      {note && <span className="text-xs text-muted">{note}</span>}
      <Check className={cn('ml-auto text-accent', !isCurrent && 'invisible')} aria-hidden />
    </>
  );
}
