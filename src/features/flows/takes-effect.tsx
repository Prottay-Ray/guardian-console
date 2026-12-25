import { cn } from '@/lib/cn';
import { useSecondsUntil } from '@/lib/use-seconds-until';

interface TakesEffectProps {
  /** From when new runs use the version. `null` when nothing is on. */
  at: string | null;
  className?: string;
}

/**
 * All services change to a new version at the same moment, up to a minute after it was published.
 * Until then this says so, or people would think that publishing had failed.
 */
export function TakesEffect({ at, className }: TakesEffectProps) {
  // The countdown begins anew with another time.
  return at && <Countdown key={at} at={at} className={className} />;
}

function Countdown({ at, className }: { at: string; className: string | undefined }) {
  const seconds = useSecondsUntil(at);
  return (
    seconds > 0 && (
      <span
        className={cn(
          'text-xs font-normal tracking-normal whitespace-nowrap text-warning',
          className,
        )}
      >
        Takes effect in {seconds} s
      </span>
    )
  );
}
