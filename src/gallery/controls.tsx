import { useState } from 'react';
import { ChipsInput } from '@/components/ui/chips-input';
import { Checkbox, Radio, RadioGroup } from '@/components/ui/choice';
import { CopyButton } from '@/components/ui/copy-button';
import { CodeBlock } from '@/components/ui/code-block';
import { CopyField } from '@/components/ui/copy-field';
import { DurationInput } from '@/components/ui/duration-input';
import { Field, Input, Textarea } from '@/components/ui/field';
import { FileInput } from '@/components/ui/file-input';
import { NumberInput } from '@/components/ui/number-input';
import { SearchInput } from '@/components/ui/search-input';
import { Segmented } from '@/components/ui/segmented';
import { Select } from '@/components/ui/select';
import { SuggestInput } from '@/components/ui/suggest-input';
import { Switch } from '@/components/ui/switch';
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

function Files() {
  const [file, setFile] = useState<File | null>(null);
  return (
    <Field label="File" hint="Nothing is saved yet.">
      {(control) => (
        <FileInput {...control} file={file} placeholder="a flow file" onChange={setFile} />
      )}
    </Field>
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

function Teams() {
  const [values, setValues] = useState(['team-a']);
  return (
    <Field label="Teams">
      {(control) => (
        <ChipsInput
          {...control}
          values={values}
          onChange={setValues}
          itemName="team"
          suggestions={['team-a', 'team-b', 'team-c']}
        />
      )}
    </Field>
  );
}

function Chips() {
  const [values, setValues] = useState(['bookingId', 'userId']);
  return (
    <Field label="Fields to carry" hint="Press Enter or type a comma after each field.">
      {(control) => (
        <ChipsInput
          {...control}
          values={values}
          onChange={setValues}
          itemName="field"
          placeholder="bookingId"
        />
      )}
    </Field>
  );
}

function NumberDemo() {
  const [count, setCount] = useState('3');
  return (
    <Field label="At most">
      {(control) => <NumberInput {...control} min={1} value={count} onChange={setCount} />}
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
      <Checkbox label="The status is from 200 to 299" defaultChecked />
      <Checkbox label="Not allowed" disabled />
    </>
  );
}

function SegmentedDemo() {
  const [storage, setStorage] = useState<'client' | 'server'>('client');
  return (
    <Segmented
      label="Keep context in"
      className="self-start"
      value={storage}
      onChange={setStorage}
      options={[
        { value: 'client', label: 'Client-side' },
        { value: 'server', label: 'Server-side' },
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
        name: 'FileInput',
        file: 'file-input',
        use: 'One file, chosen or dropped.',
        Demo: Files,
      },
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
        name: 'NumberInput',
        file: 'number-input',
        use: 'A number. The buttons and the arrow keys count up and down.',
        Demo: NumberDemo,
      },
      {
        name: 'DurationInput',
        file: 'duration-input',
        use: 'A length of time, stored in milliseconds.',
        Demo: Duration,
      },
      {
        name: 'ChipsInput',
        file: 'chips-input',
        use: 'A list of short texts, such as the names of fields.',
        Demo: Chips,
      },
      {
        name: 'SuggestionList',
        file: 'suggestions',
        use: 'The list below a text field. SuggestInput has it, and ChipsInput when it gets suggestions.',
        Demo: Teams,
      },
      {
        name: 'CopyButton',
        file: 'copy-button',
        use: 'Copies the text of the box it sits in. Input and Textarea bring their own.',
        Demo: () => <CopyButton aria-label="Copy the example" getText={() => 'example'} />,
      },
      {
        name: 'CopyField',
        file: 'copy-field',
        use: 'A value to take elsewhere, such as a secret.',
        Demo: () => <CopyField label="Access key" value="gk_example_only" />,
      },
      {
        name: 'CodeBlock',
        file: 'code-block',
        use: 'Lines to paste into a file or a terminal.',
        Demo: () => <CodeBlock label="Command" code="openssl rand -base64 32" />,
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
