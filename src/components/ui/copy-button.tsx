import { Check, Copy } from 'lucide-react';
import { useEffect, useState, type ComponentProps } from 'react';
import { toast } from 'sonner';
import { cn } from '@/lib/cn';

const CONFIRMED_MS = 1500;

interface CopyButtonProps extends Omit<ComponentProps<'button'>, 'type' | 'onClick'> {
  /** Called when the button is pressed, so that the text is never out of date. */
  getText: () => string;
}

/** A small icon in the corner of a text field. It shows for a moment that the text was copied. */
export function CopyButton({ getText, className, ...props }: CopyButtonProps) {
  const [copies, setCopies] = useState(0);
  useEffect(() => {
    const timer = setTimeout(() => setCopies(0), CONFIRMED_MS);
    return () => clearTimeout(timer);
  }, [copies]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(getText());
      setCopies((count) => count + 1);
    } catch {
      toast.error('Copying is blocked by the browser. Select the text and copy it.');
    }
  };
  const Icon = copies > 0 ? Check : Copy;
  return (
    <button
      type="button"
      title={copies > 0 ? 'Copied' : 'Copy'}
      onClick={() => void copy()}
      // Keeps the cursor in the field.
      onPointerDown={(event) => event.preventDefault()}
      onMouseDown={(event) => event.preventDefault()}
      className={cn(
        'flex size-6 items-center justify-center rounded text-muted transition-colors hover:bg-hover hover:text-ink',
        copies > 0 && 'text-success hover:text-success',
        className,
      )}
      {...props}
    >
      <Icon className="size-3.5" aria-hidden />
    </button>
  );
}
