import { useState } from 'react';
import { CheckList } from '@/components/ui/check-list';
import { Checkbox, Radio, RadioGroup } from '@/components/ui/choice';
import { Segmented } from '@/components/ui/segmented';
import { SwitchField } from '@/components/ui/switch';
import type { PartGroup } from './part';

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

function CheckListDemo() {
  const [chosen, setChosen] = useState([2]);
  return (
    <CheckList
      label="Services"
      searchLabel="Search services"
      items={['booking', 'catalog', 'email', 'inventory'].map((name, id) => ({
        id,
        name: `${name}-service`,
        hint: id === 1 && 'Inactive',
      }))}
      chosen={chosen}
      onChange={setChosen}
    />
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
    <SwitchField
      label="Pass context between stages"
      hint="A click on the words switches it, too."
      checked={isOn}
      onCheckedChange={setIsOn}
    />
  );
}

export const CHOICES: PartGroup = {
  title: 'Choices',
  parts: [
    {
      name: 'RadioGroup, Radio and Checkbox',
      file: 'choice',
      use: 'Radio buttons for choices that need an explanation. Checkboxes for conditions in a form.',
      Demo: Choices,
    },
    {
      name: 'CheckList',
      file: 'check-list',
      use: 'To choose several things of a list. A long one gets a search box, and what is chosen never hides.',
      Demo: CheckListDemo,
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
};
