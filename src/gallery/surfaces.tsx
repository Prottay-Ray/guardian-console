import { useState } from 'react';
import { toast } from 'sonner';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { CopyField } from '@/components/ui/copy-field';
import { DateTime } from '@/components/ui/date-time';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input } from '@/components/ui/field';
import { Logo } from '@/components/ui/logo';
import { Notice } from '@/components/ui/notice';
import { OneTimeDialog } from '@/components/ui/one-time-dialog';
import { Panel, SettingsSection } from '@/components/ui/page';
import { EmptyState, ErrorState, LoadingRows } from '@/components/ui/states';
import { SortableTh, Table, Td, Th, Tr } from '@/components/ui/table';
import { Tabs } from '@/components/ui/tabs';
import { Toaster } from '@/components/ui/toaster';
import type { PartGroup } from './part';

function Badges() {
  return (
    <div className="flex flex-wrap gap-2">
      <Badge>Inactive</Badge>
      <Badge tone="success">Live</Badge>
      <Badge tone="warning">Retiring</Badge>
      <Badge tone="danger">Removed</Badge>
      <Badge tone="accent">Draft</Badge>
    </div>
  );
}

function Notices() {
  return (
    <>
      <Notice>This version is a draft.</Notice>
      <Notice tone="waiting">Version 2 waits for all instances.</Notice>
      <Notice tone="success">Version 2 started.</Notice>
      <Notice tone="warning" action={<Button size="sm">Clear storage settings</Button>}>
        This stage still has storage settings from before.
      </Notice>
      <Notice isLow action={<Button size="sm">Continue editing</Button>}>
        Booking has not been saved as a draft yet.
      </Notice>
      <Notice tone="danger">The draft could not be saved.</Notice>
    </>
  );
}

function MessageDemo() {
  return (
    <>
      <div className="flex gap-2">
        <Button onClick={() => toast.success('Version 1 is finalized')}>Show a message</Button>
        <Button onClick={() => toast.error('Fix the problems first')}>Show an error</Button>
      </div>
      <Toaster />
    </>
  );
}

function States() {
  return (
    <>
      <Panel>
        <LoadingRows rows={2} />
      </Panel>
      <Panel>
        <EmptyState title="No flows yet" action={<Button variant="primary">New flow</Button>}>
          Describe a sequence such as booking, payment and confirmation.
        </EmptyState>
      </Panel>
      <Panel>
        <ErrorState error={new Error('Example')} onRetry={() => undefined} />
      </Panel>
    </>
  );
}

function DialogDemo() {
  const [isOpen, setIsOpen] = useState(false);
  const close = () => setIsOpen(false);
  return (
    <>
      <Button className="self-start" onClick={() => setIsOpen(true)}>
        Open a dialog
      </Button>
      <Dialog
        open={isOpen}
        onOpenChange={setIsOpen}
        title="New flow"
        description="You can change the name later."
        footer={
          <>
            <Button onClick={close}>Cancel</Button>
            <Button variant="primary" onClick={close}>
              Create
            </Button>
          </>
        }
      >
        <Field label="Name">{(control) => <Input {...control} />}</Field>
      </Dialog>
    </>
  );
}

function ConfirmDemo() {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <Button className="self-start" onClick={() => setIsOpen(true)}>
        Open a confirmation
      </Button>
      <ConfirmDialog
        open={isOpen}
        onOpenChange={setIsOpen}
        title="Delete the draft?"
        confirmLabel="Delete"
        tone="danger"
        onConfirm={() => setIsOpen(false)}
      >
        This cannot be undone.
      </ConfirmDialog>
    </>
  );
}

function OneTimeDemo() {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <Button className="self-start" onClick={() => setIsOpen(true)}>
        Open a one-time dialog
      </Button>
      {isOpen && (
        <OneTimeDialog
          title="New secret"
          description="It is shown only now."
          confirmation="I have stored the secret"
          status="Waiting for the first use of the secret."
          onClose={() => setIsOpen(false)}
        >
          <CopyField label="Secret" value="example-only" hint="For the place of your secrets." />
        </OneTimeDialog>
      )}
    </>
  );
}

function PanelDemo() {
  return (
    <Panel>
      <p className="p-4">This whole page is a Page, and this box is a Panel.</p>
    </Panel>
  );
}

function SettingsDemo() {
  return (
    <SettingsSection title="Theme" hint="Applies to this browser only.">
      The settings
    </SettingsSection>
  );
}

function TableDemo() {
  const [direction, setDirection] = useState<'ASC' | 'DESC'>('ASC');
  return (
    <Panel>
      <Table
        label="Example services"
        head={
          <>
            <SortableTh
              direction={direction}
              onSort={() => setDirection(direction === 'ASC' ? 'DESC' : 'ASC')}
            >
              Name
            </SortableTh>
            <Th>Status</Th>
          </>
        }
      >
        <Tr>
          <Td>booking-service</Td>
          <Td label="Status">
            <Badge tone="success">Active</Badge>
          </Td>
        </Tr>
        <Tr>
          <Td>email-service</Td>
          <Td label="Status">
            <Badge>Inactive</Badge>
          </Td>
        </Tr>
      </Table>
    </Panel>
  );
}

function TabsDemo() {
  const [tab, setTab] = useState<'versions' | 'history'>('versions');
  return (
    <Tabs
      label="Example flow"
      value={tab}
      onChange={setTab}
      tabs={[
        { value: 'versions', label: 'Versions', content: 'The versions of the flow' },
        { value: 'history', label: 'Publish history', content: 'What was live, and when' },
      ]}
    />
  );
}

export const SURFACES: readonly PartGroup[] = [
  {
    title: 'Feedback',
    parts: [
      { name: 'Badge', file: 'badge', use: 'The state of one thing, in a word.', Demo: Badges },
      {
        name: 'Notice',
        file: 'notice',
        use: 'Something about the whole page or form. Problems with one field go below that field.',
        Demo: Notices,
      },
      {
        name: 'LoadingRows, EmptyState and ErrorState',
        file: 'states',
        use: 'Every list and page has all three. An empty state says what to do next.',
        Demo: States,
      },
      {
        name: 'Toaster',
        file: 'toaster',
        use: 'Short messages about what just happened. The app has it once.',
        Demo: MessageDemo,
      },
    ],
  },
  {
    title: 'Dialogs',
    parts: [
      {
        name: 'Dialog',
        file: 'dialog',
        use: 'A short form, or details beside a list with placement="right".',
        Demo: DialogDemo,
      },
      {
        name: 'ConfirmDialog',
        file: 'confirm-dialog',
        use: 'Before something that cannot be undone or that changes live traffic.',
        Demo: ConfirmDemo,
      },
      {
        name: 'OneTimeDialog',
        file: 'one-time-dialog',
        use: 'For something that is shown once. It only closes after a confirmation.',
        Demo: OneTimeDemo,
      },
    ],
  },
  {
    title: 'Structure',
    parts: [
      {
        name: 'Page, Panel and SettingsSection',
        file: 'page',
        use: 'Page gives a screen its title, actions and width. Panel is a box on it. SettingsSection is one with an explanation beside its fields.',
        Demo: () => (
          <>
            <PanelDemo />
            <SettingsDemo />
          </>
        ),
      },
      {
        name: 'DateTime',
        file: 'date-time',
        use: 'Every date and time. Its tooltip has the exact time zone and UTC. For a text that cannot hold it, such as a label, use formatDateTime.',
        Demo: () => (
          <p>
            Edited <DateTime at="2027-01-01T18:17:00Z" />
          </p>
        ),
      },
      { name: 'Table', file: 'table', use: 'Rows with the same columns.', Demo: TableDemo },
      { name: 'Tabs', file: 'tabs', use: 'Different views of the same thing.', Demo: TabsDemo },
      {
        name: 'Avatar',
        file: 'avatar',
        use: 'Beside the name of a person.',
        Demo: () => <Avatar name="Mira Sen" />,
      },
      { name: 'Logo', file: 'logo', use: 'The name of the product.', Demo: () => <Logo /> },
    ],
  },
];
