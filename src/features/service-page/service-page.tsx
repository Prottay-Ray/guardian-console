import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useParams, useSearch } from '@tanstack/react-router';
import { QueryPanel } from '@/components/query-panel';
import { StatusBadge } from '@/components/status-badge';
import { Page } from '@/components/ui/page';
import { Tabs, type TabItem } from '@/components/ui/tabs';
import { textLink } from '@/components/ui/text-link';
import { useIsAdmin } from '@/features/auth';
import { ConnectionPanel, serviceQuery } from '@/features/services';
import { FlowsMark } from './flows-mark';
import type { ServiceTab } from './service-search';
import { ServiceSettings } from './service-settings';
import { UsagePanel } from './usage-panel';

export function ServicePage() {
  const { serviceId } = useParams({ from: '/signed-in/layout/services/$serviceId' });
  const { tab } = useSearch({ from: '/signed-in/layout/services/$serviceId' });
  const navigate = useNavigate({ from: '/services/$serviceId' });
  const isAdmin = useIsAdmin();
  const service = useQuery(serviceQuery(serviceId));
  const back = (
    <Link to="/services" className={textLink({ variant: 'muted' })}>
      Services
    </Link>
  );
  if (!service.data) {
    return (
      <Page title="Service" back={back}>
        <QueryPanel query={service} what="service">
          {() => null}
        </QueryPanel>
      </Page>
    );
  }
  const tabs: TabItem<ServiceTab>[] = [
    {
      value: 'connection',
      label: 'Connection',
      content: (
        <ConnectionPanel
          service={service.data}
          settingsLink={
            <Link
              to="/services/$serviceId"
              params={{ serviceId }}
              search={{ tab: 'settings' }}
              className={textLink()}
            >
              Settings
            </Link>
          }
        />
      ),
    },
    {
      value: 'flows',
      label: 'Flows',
      mark: <FlowsMark serviceId={serviceId} />,
      content: <UsagePanel service={service.data} />,
    },
  ];
  if (isAdmin) {
    tabs.push({
      value: 'settings',
      label: 'Settings',
      content: <ServiceSettings key={serviceId} service={service.data} />,
    });
  }
  return (
    <Page
      title={service.data.name}
      back={back}
      actions={
        isAdmin && (
          <Link to="/audit" search={{ service: serviceId }} className={textLink()}>
            Audit log
          </Link>
        )
      }
      description={
        <span className="flex flex-wrap items-center gap-2">
          {service.data.status !== 'ACTIVE' && <StatusBadge status={service.data.status} />}
          {service.data.description}
        </span>
      }
    >
      <Tabs
        label="Service"
        value={tabs.find((it) => it.value === tab)?.value ?? 'connection'}
        onChange={(next) => void navigate({ search: { tab: next }, replace: true })}
        tabs={tabs}
      />
    </Page>
  );
}
