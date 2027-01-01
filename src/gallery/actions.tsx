import { ArrowDown, ArrowRight, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Menu, MenuChoice, MenuItem, MenuSeparator } from '@/components/ui/menu';
import { TextButton } from '@/components/ui/text-link';
import { Tooltip } from '@/components/ui/tooltip';
import type { PartGroup } from './part';

function Buttons() {
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="primary">Save draft</Button>
        <Button>Cancel</Button>
        <Button variant="ghost">Skip</Button>
        <Button variant="danger">Delete</Button>
        <Button variant="warning">Publish to Production</Button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="lg">Allow</Button>
        <Button size="sm">
          <Plus aria-hidden /> Add a condition
        </Button>
        <Button size="icon" variant="ghost" aria-label="Edit">
          <Pencil aria-hidden />
        </Button>
        <Button pending>Saving</Button>
        <Button disabled>Not allowed</Button>
        <Button blockedBy="why-blocked">Not possible yet</Button>
        <span id="why-blocked" className="self-center text-muted">
          First choose something.
        </span>
      </div>
    </>
  );
}

function TextButtons() {
  return (
    <>
      <p>
        The list could not be loaded. <TextButton>Try again</TextButton>
      </p>
      <p>
        <TextButton variant="title">Booking checkout</TextButton>
      </p>
      <p>
        <TextButton variant="plain">Initiate payment</TextButton>
      </p>
      <p>
        <TextButton variant="muted">Flows</TextButton>
      </p>
    </>
  );
}

const DIRECTIONS = [
  { value: 'down', label: 'Downwards', Icon: ArrowDown },
  { value: 'right', label: 'Sideways', Icon: ArrowRight },
] as const;

function MenuDemo() {
  const [direction, setDirection] = useState<'down' | 'right'>('down');
  return (
    <Menu align="start" trigger={<Button className="self-start">Actions</Button>}>
      <MenuItem>
        <Pencil aria-hidden /> Rename
      </MenuItem>
      <MenuItem disabled>Publish</MenuItem>
      <MenuItem destructive>
        <Trash2 aria-hidden /> Delete
      </MenuItem>
      <MenuSeparator />
      <MenuChoice
        label="Direction"
        value={direction}
        options={DIRECTIONS}
        onChange={setDirection}
      />
    </Menu>
  );
}

function TooltipDemo() {
  return (
    <Tooltip label="Delete the stage">
      <Button size="icon" variant="ghost" aria-label="Delete the stage">
        <Trash2 aria-hidden />
      </Button>
    </Tooltip>
  );
}

export const ACTIONS: PartGroup = {
  title: 'Actions',
  parts: [
    {
      name: 'Button',
      file: 'button',
      use: 'An action. One primary button on a page or in a dialog, and danger only for what cannot be undone.',
      Demo: Buttons,
    },
    {
      name: 'TextButton and textLink',
      file: 'text-link',
      use: 'Text that opens something: inline within a sentence, title for a name, plain and muted for the rest. Use textLink for router links.',
      Demo: TextButtons,
    },
    {
      name: 'Menu',
      file: 'menu',
      use: 'Actions that are needed less often. MenuChoice adds a setting to it. To pick a value in a form, use Select.',
      Demo: MenuDemo,
    },
    {
      name: 'Tooltip',
      file: 'tooltip',
      use: 'Names a button that only has an icon. It never holds something people must know.',
      Demo: TooltipDemo,
    },
  ],
};
