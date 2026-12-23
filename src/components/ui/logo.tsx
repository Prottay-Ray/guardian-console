import { cn } from '@/lib/cn';

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn('flex items-center gap-2 text-base font-medium', className)}>
      <img src="/favicon.svg" alt="" className="size-6" />
      Guardian
    </span>
  );
}
