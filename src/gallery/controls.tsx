import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox, Radio, RadioGroup } from '@/components/ui/choice';
import { CopyField } from '@/components/ui/copy-field';
import { DurationInput } from '@/components/ui/duration-input';
import { Field, Input, Textarea } from '@/components/ui/field';
import { Menu, MenuItem } from '@/components/ui/menu';
import { SearchInput } from '@/components/ui/search-input';
import { Segmented } from '@/components/ui/segmented';
import { Select } from '@/components/ui/select';
import { SuggestInput } from '@/components/ui/suggest-input';
import { Switch } from '@/components/ui/switch';
import { TextButton } from '@/components/ui/text-link';
import { Tooltip } from '@/components/ui/tooltip';
import type { PartGroup } from './part';

const METHODS = ['GET', 'POST', 'PUT'].map((method) => ({ value: method, label: method }));
const SERVICES = [
  'booking',
  'catalog',
  'email',
  'inventory',
  'loyalty',
  'payment',
  'pricing',
  'refund',
  'search',
].map((name, id) => ({
  value: id,
  label: `${name}-service`,
  note: name === 'email' ? 'inactive' : undefined,
}));

function Buttons() {
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="primary">Save draft</Button>
        <Button>Cancel</Button>
        <Button variant="ghost">Skip</Button>
        <Button variant="danger">Delete</Button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm">
          <Plus aria-hidden /> Add a condition
        </Button>
        <Button size="icon" variant="ghost" aria-label="Edit">
          <Pencil aria-hidden />
        </Button>
        <Button pending>Saving</Button>
        <Button disabled>Not allowed</Button>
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

function MenuDemo() {
  return (
    <Menu align="start" trigger={<Button className="self-start">Actions</Button>}>
      <MenuItem>
        <Pencil aria-hidden /> Rename
      </MenuItem>
      <MenuItem disabled>Publish</MenuItem>
      <MenuItem destructive>
        <Trash2 aria-hidden /> Delete
      </MenuItem>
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

function Fields() {
  const [name, setName] = useState('booking checkout');
  return (
    <>
      <Field label="Name" hint="People see this in the list of flows.">
        {(control) => (
          <Input {...control} value={name} onChange={(event) => setName(event.target.value)} />
        )}
      </Field>
      <Field label="Path" error="Start with a slash">
        {(control) => <Input {...control} defaultValue="bookings" />}
      </Field>
      <Field label="Description">{(control) => <Textarea {...control} />}</Field>
      <Field label="Read only for viewers">
        {(control) => <Input {...control} defaultValue="payment-service" disabled />}
      </Field>
    </>
  );
}

function Selects() {
  const [method, setMethod] = useState('POST');
  const [service, setService] = useState<number | null>(null);
  return (
    <>
      <Field label="Method">
        {(control) => <Select {...control} value={method} options={METHODS} onChange={setMethod} />}
      </Field>
      <Field label="Service" hint="More than eight options bring a search box.">
        {(control) => (
          <Select<number | null>
            {...control}
            value={service}
            options={SERVICES}
            placeholder="Choose a service"
            onChange={setService}
          />
        )}
      </Field>
    </>
  );
}

function Suggestions() {
  const [value, setValue] = useState('');
  return (
    <Field label="Value">
      {(control) => (
        <SuggestInput
          {...control}
          value={value}
          onChange={setValue}
          suggestions={['request.body.', 'request.headers.', 'context.']}
          placeholder="request.body.amount"
          className="font-mono text-xs"
        />
      )}
    </Field>
  );
}

function Duration() {
  const [ms, setMs] = useState<number | null>(900_000);
  return (
    <Field label="Keep it for">
      {(control) => <DurationInput {...control} label="Keep it for" value={ms} onChange={setMs} />}
    </Field>
  );
}

function Choices() {
  const [role, setRole] = useState('viewer');
  return (
    <>
      <RadioGroup legend="Role">
        <Radio
          name="role"
          label="Viewer"
          hint="Sees flows, versions and services."
          checked={role === 'viewer'}
          onChange={() => setRole('viewer')}
        />
        <Radio
          name="role"
          label="Editor"
          hint="Also builds, finalizes and publishes flows."
          checked={role === 'editor'}
          onChange={() => setRole('editor')}
        />
      </RadioGroup>
      <Checkbox label="The status is 2xx" defaultChecked />
      <Checkbox label="Not allowed" disabled />
    </>
  );
}

function SegmentedDemo() {
  const [storage, setStorage] = useState<'cookie' | 'redis'>('cookie');
  return (
    <Segmented
      label="Keep context in"
      className="self-start"
      value={storage}
      onChange={setStorage}
      options={[
        { value: 'cookie', label: 'Browser cookie' },
        { value: 'redis', label: 'Redis' },
      ]}
    />
  );
}

function SwitchDemo() {
  const [isOn, setIsOn] = useState(true);
  return (
    <div className="flex items-center gap-3">
      <Switch aria-labelledby="gallery-switch" checked={isOn} onCheckedChange={setIsOn} />
      <span id="gallery-switch">Pass context between stages</span>
    </div>
  );
}

export const CONTROLS: readonly PartGroup[] = [
  {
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
        use: 'Actions that are needed less often. To pick a value, use Select.',
        Demo: MenuDemo,
      },
      {
        name: 'Tooltip',
        file: 'tooltip',
        use: 'Names a button that only has an icon. It never holds something people must know.',
        Demo: TooltipDemo,
      },
    ],
  },
  {
    title: 'Fields',
    parts: [
      {
        name: 'Field, Input and Textarea',
        file: 'field',
        use: 'Field connects the label, hint and error to any control.',
        Demo: Fields,
      },
      { name: 'Select', file: 'select', use: 'One of a list.', Demo: Selects },
      {
        name: 'SearchInput',
        file: 'search-input',
        use: 'Filters the list below it.',
        Demo: () => <SearchInput label="Filter by name" />,
      },
      {
        name: 'SuggestInput',
        file: 'suggest-input',
        use: 'Free text with a few beginnings to pick from.',
        Demo: Suggestions,
      },
      {
        name: 'DurationInput',
        file: 'duration-input',
        use: 'A length of time, stored in milliseconds.',
        Demo: Duration,
      },
      {
        name: 'CopyField',
        file: 'copy-field',
        use: 'A value to take elsewhere, such as a secret.',
        Demo: () => <CopyField label="Access key" value="gk_example_only" />,
      },
    ],
  },
  {
    title: 'Choices',
    parts: [
      {
        name: 'RadioGroup, Radio and Checkbox',
        file: 'choice',
        use: 'Radio buttons for choices that need an explanation. Checkboxes for conditions in a form.',
        Demo: Choices,
      },
      {
        name: 'Segmented',
        file: 'segmented',
        use: 'Two to four short choices, or a switch between views.',
        Demo: SegmentedDemo,
      },
      {
        name: 'Switch',
        file: 'switch',
        use: 'A setting that is on or off and applies at once.',
        Demo: SwitchDemo,
      },
    ],
  },
];
