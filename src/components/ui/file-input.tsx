import { FileUp } from 'lucide-react';
import { useEffect, useId, useState, type ComponentProps, type DragEvent } from 'react';
import { cn } from '@/lib/cn';

interface FileInputProps extends Omit<
  ComponentProps<'input'>,
  'type' | 'value' | 'onChange' | 'className' | 'multiple'
> {
  file: File | null;
  /** What to choose, such as "a flow file". */
  placeholder: string;
  onChange: (file: File) => void;
}

/** One file, chosen with a click or the keyboard, or dropped here. */
export function FileInput({ file, placeholder, onChange, ...props }: FileInputProps) {
  const [isOver, setOver] = useState(false);
  const id = useId();
  useKeepPageOnDrop();
  const drop = (event: DragEvent<HTMLInputElement>) => {
    event.preventDefault();
    setOver(false);
    const [dropped] = event.dataTransfer.files;
    if (dropped) {
      onChange(dropped);
    }
  };
  return (
    <div
      className={cn(
        'relative flex min-h-20 items-center gap-3 rounded-md border border-dashed border-line-strong px-4 py-3',
        'has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-accent has-[input:hover]:bg-hover',
        'has-[input[aria-invalid=true]]:border-danger',
        isOver && 'border-accent bg-accent-soft',
      )}
    >
      <FileUp className="size-5 shrink-0 text-muted" aria-hidden />
      <p id={id} aria-live="polite" className="min-w-0 flex-1">
        {file ? (
          <>
            <span className="font-medium wrap-anywhere">{file.name}</span>
            <span className="block text-xs text-muted">Click to choose another file</span>
          </>
        ) : (
          <>
            <span className="font-medium">Choose {placeholder}</span>
            <span className="block text-xs text-muted">or drop it here</span>
          </>
        )}
      </p>
      {/* Lies invisibly on top of everything, so it gets every click and every file that is dropped. */}
      <input
        {...props}
        type="file"
        aria-describedby={cn(id, props['aria-describedby'])}
        className="absolute inset-0 cursor-pointer opacity-0"
        onDragOver={(event) => {
          event.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={drop}
        onChange={(event) => {
          const [chosen] = event.target.files ?? [];
          if (chosen) {
            onChange(chosen);
          }
          // The same file can be chosen again after somebody has corrected it.
          event.target.value = '';
        }}
      />
    </div>
  );
}

/** A file that lands beside the field would open in the browser, and everything on the page would be lost. */
function useKeepPageOnDrop() {
  useEffect(() => {
    const keep = (event: Event) => event.preventDefault();
    window.addEventListener('dragover', keep);
    window.addEventListener('drop', keep);
    return () => {
      window.removeEventListener('dragover', keep);
      window.removeEventListener('drop', keep);
    };
  }, []);
}
