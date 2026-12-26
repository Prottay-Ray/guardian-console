import { useId } from 'react';
import { Switch } from '@/components/ui/switch';

interface ProtectionSwitchProps {
  checked: boolean;
  pending?: boolean;
  onChange: (isProtected: boolean) => void;
}

/** Gives a staging environment the rules of Production. */
export function ProtectionSwitch({ checked, pending, onChange }: ProtectionSwitchProps) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4">
      <div>
        <label htmlFor={id} className="font-medium">
          Protect it like Production
        </label>
        <p id={`${id}-hint`} className="text-muted">
          Only managers and administrators change what runs here, never an agent. Every flow has one
          setting for all requests, and none for audiences.
        </p>
      </div>
      <Switch
        id={id}
        aria-describedby={`${id}-hint`}
        checked={checked}
        pending={pending}
        onCheckedChange={onChange}
      />
    </div>
  );
}
