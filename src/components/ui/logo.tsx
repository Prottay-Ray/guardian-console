import { cn } from '@/lib/cn';

interface LogoProps {
  /** Shows the sign without the name. */
  isCompact?: boolean;
  className?: string;
}

export function Logo({ isCompact = false, className }: LogoProps) {
  return (
    <span className={cn('flex items-center gap-2 text-base font-medium', className)}>
      <img src="/favicon.svg" alt="" className="size-6" />
      <span className={cn(isCompact && 'sr-only')}>Guardian</span>
    </span>
  );
}
