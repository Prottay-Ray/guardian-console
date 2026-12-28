import { Plus } from 'lucide-react';
import { memo, useRef, type ReactNode } from 'react';
import type { Service } from '@/api/types';
import { Button } from '@/components/ui/button';
import { Menu, MenuItem, MenuLabel } from '@/components/ui/menu';
import { useEditor } from './editor-context';
import { NO_SERVICE_HINT, useActiveServices } from './project-services';

interface ServiceMenuProps {
  trigger: ReactNode;
  services: readonly Service[];
  onPick: (serviceId: number) => void;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

function ServiceMenu({ services, onPick, ...menu }: ServiceMenuProps) {
  const hasPicked = useRef(false);
  return (
    <Menu
      align="start"
      {...menu}
      onCloseAutoFocus={(event) => {
        // The new stage puts the cursor into its name.
        if (hasPicked.current) {
          event.preventDefault();
        }
        hasPicked.current = false;
      }}
    >
      <MenuLabel>
        {services.length > 0 ? 'Which service receives the request?' : NO_SERVICE_HINT}
      </MenuLabel>
      {services.map((service) => (
        <MenuItem
          key={service.id}
          onSelect={() => {
            hasPicked.current = true;
            onPick(service.id);
          }}
        >
          {service.name}
        </MenuItem>
      ))}
    </Menu>
  );
}

/**
 * Adds a stage after the selected one. There is nothing to ask when there is only one service. With hundreds of
 * them, typing into a stage must not build the menu again.
 */
export const AddStageButton = memo(function AddStageButton({ isFirst }: { isFirst: boolean }) {
  const editor = useEditor();
  const services = useActiveServices();
  const [only] = services;
  const add = (serviceId: number) => editor.addForService(serviceId);
  const look = isFirst ? ({ variant: 'primary' } as const) : {};
  const content = (
    <>
      <Plus aria-hidden /> {isFirst ? 'Add the first stage' : 'Add stage'}
    </>
  );
  if (only && services.length === 1) {
    return (
      <Button {...look} onClick={() => add(only.id)}>
        {content}
      </Button>
    );
  }
  return (
    <ServiceMenu services={services} onPick={add} trigger={<Button {...look}>{content}</Button>} />
  );
});

interface AddStageHereProps {
  /** Within the board, in pixels. */
  at: { x: number; y: number };
  services: readonly Service[];
  onPick: (serviceId: number) => void;
  onClose: () => void;
}

/** Asks for the service right where the new stage goes. */
export function AddStageHere({ at, services, onPick, onClose }: AddStageHereProps) {
  return (
    <ServiceMenu
      open
      onOpenChange={onClose}
      services={services}
      onPick={onPick}
      trigger={
        // Only marks the place that the list opens at.
        <span className="absolute" style={{ left: at.x, top: at.y }} />
      }
    />
  );
}
