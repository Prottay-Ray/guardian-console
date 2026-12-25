import { request } from '../client';
import type { AuditEvent, AuditListRequest, Page } from '../types';
import type { PageRequest } from './paging';

export const auditApi = {
  /** Newest first. Only administrators may read it. */
  list: (page: PageRequest & AuditListRequest) =>
    request<Page<AuditEvent>>('GET', '/api/v1/audit-events', { query: { ...page } }),
};
