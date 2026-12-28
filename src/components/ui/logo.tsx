import { cn } from '@/lib/cn';

interface LogoProps {
  /** Shows the sign without the name. */
  isCompact?: boolean;
  className?: string;
}

export function Logo({ isCompact = false, className }: LogoProps) {
  return (
    <span className={cn('flex items-center gap-2 text-base font-medium', className)}>
      {/* Its dark tile has nearly the colour of the page in the dark theme. The line follows the corners of the tile. */}
      <img
        src="/favicon.svg"
        alt=""
        className="size-6 rounded-[5.25px] dark:ring-1 dark:ring-line-medium"
      />
      <span className={cn(isCompact && 'sr-only')}>Guardian</span>
    </span>
  );
}
