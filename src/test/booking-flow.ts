import type { FlowGraph, Stage } from '@/api/types';

export const KEYS = {
  create: '00000000-0000-0000-0000-000000000001',
  initiate: '00000000-0000-0000-0000-000000000002',
  process: '00000000-0000-0000-0000-000000000003',
  verify: '00000000-0000-0000-0000-000000000004',
  complete: '00000000-0000-0000-0000-000000000005',
} as const;

const MINUTE = 60_000;

function stage(stageKey: string, name: string, path: string, changes: Partial<Stage>): Stage {
  const { identifier, ...rest } = changes;
  return {
    stageKey,
    serviceId: 1,
    name,
    type: 'API',
    contextStoragePolicy: null,
    ttlMs: null,
    contextWhitelist: null,
    positionX: 0,
    positionY: 0,
    validator: null,
    identifier: {
      requestMatcher: `request.method == "POST" && request.path == "${path}"`,
      resolutionPolicy: 'COOKIE_ONLY',
      lookupParams: null,
      indexParams: null,
      ...identifier,
    },
    ...rest,
  };
}

/** The example flow from the specification, as in the server's own tests. */
export function bookingFlow(): FlowGraph {
  const { create, initiate, process, verify, complete } = KEYS;
  const link = (fromStageKey: string, toStageKey: string) => ({ fromStageKey, toStageKey });
  const identify = (changes: Partial<NonNullable<Stage['identifier']>>) =>
    changes as NonNullable<Stage['identifier']>;
  return {
    contextPropagationEnabled: true,
    enforcementMode: 'ENFORCE',
    stages: [
      stage(create, 'Create booking', '/bookings', {
        contextStoragePolicy: 'CLIENT',
        ttlMs: 5 * MINUTE,
        identifier: identify({ resolutionPolicy: 'INITIALIZE' }),
      }),
      stage(initiate, 'Initiate payment', '/payments', {
        contextStoragePolicy: 'SERVER',
        ttlMs: 15 * MINUTE,
        identifier: identify({
          indexParams: '{"booking_user": [context.bookingId, context.userId]}',
        }),
      }),
      stage(process, 'Process payment', '/payments/process', {
        contextStoragePolicy: 'SERVER',
        ttlMs: 30 * MINUTE,
        identifier: identify({
          resolutionPolicy: 'IDENTIFIER_ONLY',
          lookupParams: '{"booking_user": [request.body.bookingId, request.body.userId]}',
          indexParams: '{"payment": [context.paymentId]}',
        }),
      }),
      stage(verify, 'Verify payment', '/payments/verify', {
        contextStoragePolicy: 'CLIENT',
        ttlMs: 5 * MINUTE,
        identifier: identify({
          resolutionPolicy: 'IDENTIFIER_ONLY',
          lookupParams: '{"payment": [request.body.paymentId]}',
        }),
      }),
      stage(complete, 'Complete booking', '/bookings/complete', {}),
    ],
    connectors: [
      link(create, initiate),
      link(initiate, process),
      link(process, verify),
      link(verify, complete),
    ],
  };
}
