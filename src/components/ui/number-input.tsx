import { Minus, Plus } from 'lucide-react';
import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type ComponentProps,
  type PointerEvent,
} from 'react';
import { cn } from '@/lib/cn';
import { play } from '@/lib/motion';
import { controlGroupStyles } from './field';

type Direction = 1 | -1;

const HOLD_DELAY = 400;
const HOLD_INTERVAL = 80;

interface NumberInputProps extends Omit<
  ComponentProps<'input'>,
  'type' | 'value' | 'onChange' | 'min' | 'max'
> {
  /** What is typed, which can be empty or not finished yet. */
  value: string;
  onChange: (text: string) => void;
  min?: number;
  /** Where the buttons stop. More can still be typed, so that nothing changes while someone types. */
  max?: number;
}

/** The next number, or null when there is none in this direction. */
function nextNumber(text: string, by: Direction, min: number, max: number): number | null {
  if (text.trim() === '') {
    return by === 1 ? Math.max(min, 1) : null;
  }
  const current = Number(text);
  // Adding 1 to 0.7 must not show 1.7000000000000002.
  const next = Math.max(min, Number((current + by).toPrecision(12)));
  const isTooLarge = by === 1 && next > max;
  return Number.isNaN(next) || next === current || isTooLarge ? null : next;
}

/** A number with buttons that count up and down, for as long as they are held. */
export function NumberInput({
  value,
  onChange,
  min = 0,
  max = Infinity,
  disabled,
  className,
  onBlur,
  ...props
}: NumberInputProps) {
  const input = useRef<HTMLInputElement>(null);
  const oldNumber = useRef<HTMLSpanElement>(null);
  const [held, setHeld] = useState<Direction | null>(null);

  const step = (by: Direction) => {
    const next = nextNumber(value, by, min, max);
    if (next === null) {
      return;
    }
    // Larger numbers come from below and smaller ones from above, like on a counter.
    const offset = by * 70;
    if (oldNumber.current) {
      oldNumber.current.textContent = value;
    }
    play(
      oldNumber.current,
      [
        { opacity: 1, transform: 'none' },
        { opacity: 0, transform: `translateY(${-offset}%)` },
      ],
      160,
    );
    play(
      input.current,
      [
        { opacity: 0, transform: `translateY(${offset}%)` },
        { opacity: 1, transform: 'none' },
      ],
      160,
    );
    onChange(String(next));
  };

  const repeat = useEffectEvent(step);
  useEffect(() => {
    if (held === null) {
      return;
    }
    const again = () => {
      repeat(held);
      timer = setTimeout(again, HOLD_INTERVAL);
    };
    let timer = setTimeout(again, HOLD_DELAY);
    return () => clearTimeout(timer);
  }, [held]);

  const stepper = (by: Direction) => ({
    canStep: nextNumber(value, by, min, max) !== null,
    disabled,
    onPointerDown: (event: PointerEvent) => {
      if (event.button === 0) {
        // Keeps the focus where it is, and the text from being selected.
        event.preventDefault();
        step(by);
        setHeld(by);
      }
    },
    onRelease: () => setHeld(null),
  });

  return (
    <div className={cn(controlGroupStyles, 'relative flex h-8 overflow-hidden', className)}>
      <input
        ref={input}
        type="number"
        min={min}
        step="any"
        inputMode="decimal"
        value={value}
        disabled={disabled}
        onChange={(event) => {
          // The browser calls "30-" empty, which would look like 30 and mean no number.
          if (!event.target.validity.badInput) {
            onChange(event.target.value);
          }
        }}
        onBlur={(event) => {
          if (event.target.validity.badInput) {
            event.target.value = value;
          }
          onBlur?.(event);
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
            event.preventDefault();
            step(event.key === 'ArrowUp' ? 1 : -1);
          }
        }}
        className="min-w-0 flex-1 [appearance:textfield] bg-transparent pl-2.5 text-sm outline-none placeholder:text-muted disabled:cursor-not-allowed [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        {...props}
      />
      <span
        ref={oldNumber}
        aria-hidden
        className="pointer-events-none absolute inset-y-0 left-2.5 flex items-center opacity-0"
      />
      {/* The arrow keys do the same, so these are only for the pointer. */}
      <span aria-hidden className="flex shrink-0 items-center gap-px pr-0.5 pl-1">
        <StepButton {...stepper(-1)}>
          <Minus />
        </StepButton>
        <StepButton {...stepper(1)}>
          <Plus />
        </StepButton>
      </span>
    </div>
  );
}

interface StepButtonProps extends ComponentProps<'button'> {
  canStep: boolean;
  onRelease: () => void;
}

/** Stays enabled at the limit, because a disabled button would miss that it was released. */
function StepButton({ canStep, onRelease, ...props }: StepButtonProps) {
  return (
    <button
      type="button"
      tabIndex={-1}
      onPointerUp={onRelease}
      onPointerLeave={onRelease}
      onPointerCancel={onRelease}
      className={cn(
        'flex size-6 touch-manipulation items-center justify-center rounded text-muted transition select-none disabled:cursor-not-allowed [&_svg]:size-3.5',
        canStep
          ? 'enabled:hover:bg-hover enabled:hover:text-ink enabled:active:scale-90'
          : 'opacity-40',
      )}
      {...props}
    />
  );
}
