import { SwitchField } from '@/components/ui/switch';

interface ProtectionSwitchProps {
  checked: boolean;
  pending?: boolean;
  onChange: (isProtected: boolean) => void;
}

/** Gives a staging environment the rules of Production. */
export function ProtectionSwitch({ checked, pending = false, onChange }: ProtectionSwitchProps) {
  return (
    <SwitchField
      label="Protect it like Production"
      hint="Only managers and administrators change what runs here, never an agent. Every flow has one setting for all requests, and none for audiences."
      checked={checked}
      pending={pending}
      onCheckedChange={onChange}
    />
  );
}
