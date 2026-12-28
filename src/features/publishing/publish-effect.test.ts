import { expect, it } from 'vitest';
import type { PublicationState, SettingStart } from '@/api/types';
import { FIRST_REQUEST_DELAY, FIRST_REQUEST_LATER } from '@/features/flows';
import { stageActivity } from '@/test/health-records';
import { ENVIRONMENTS, flow, publicationState, setting } from '@/test/records';
import { isExtended, versionStart, waits } from '@/test/start-records';
import { requestsFact } from './publish-facts';
import { appliesNow, effectOnRequests } from './publish-plan';

const state = (changes: Partial<PublicationState>) =>
  publicationState({ enabled: true, ...changes });
const enforced = state({ enforcementMode: 'ENFORCE' });

it('says whose run has to start again when Monitor becomes Enforce', () => {
  const text = effectOnRequests(state({ enforcementMode: 'MONITOR' }), enforced);
  expect(text).toMatch(/^Guardian will block requests that break this flow/);
  expect(text).toMatch(/Users whose run has already broken the flow have to start it again/);
});

it('recommends Monitor first after a time without checks', () => {
  const text = effectOnRequests(state({ enforcementMode: 'CONTEXT_ONLY' }), enforced);
  expect(text).toMatch(/everyone in the middle of the flow has to start it again/);
  expect(text).toMatch(/Choose Monitor first/);
});

it.each([
  ['nothing ran before', null],
  ['the flow was switched off', state({ enabled: false })],
])('says who is blocked at once when %s', (_, before) => {
  expect(effectOnRequests(before, enforced)).toBe(
    'Guardian will block requests that break this flow. Nothing runs for these users yet, so whoever is in the middle of the process has no run and is blocked at the next step. Choose Monitor first: runs begin there, and Enforce finds them later.',
  );
});

it('knows that audiences without a setting of their own share the one for everybody', () => {
  const environment = ENVIRONMENTS[0];
  const everybody = setting({ environmentId: environment?.id ?? 0 });
  const plan = { environment, replaced: undefined };
  expect(appliesNow(flow({ settings: [everybody] }), plan, enforced)).toMatchObject({
    versionId: everybody.versionId,
    enforcementMode: 'MONITOR',
  });
  expect(appliesNow(flow({ settings: [] }), plan, enforced)).toBeNull();
});

it('thinks of those who have no version yet while a setting is extended to everybody', () => {
  const blocked = { versionId: 7, version: 1, enforcementMode: 'ENFORCE' } as const;
  const replaced = setting({ versionId: 8, version: 2, start: isExtended(blocked) });
  const plan = { environment: ENVIRONMENTS[0], replaced };
  // Blocking is new for everybody else, and the end of it for the audiences.
  expect(appliesNow(flow(), plan, enforced)).toBeNull();
  expect(appliesNow(flow(), plan, state({ enforcementMode: 'MONITOR' }))).toMatchObject(blocked);
});

it('never promises to block while something is known to not work', () => {
  const text = effectOnRequests(null, enforced, true);
  expect(text).toMatch(/^Enforce would not protect the whole flow/);
  expect(text).not.toMatch(/will block/);
  expect(effectOnRequests(state({ enforcementMode: 'MONITOR' }), enforced, true)).toBe(
    'Enforce would not protect the whole flow, for the reasons above. Until now, requests that break the flow got through. Users whose run has already broken the flow have to start it again. Nobody else notices the change.',
  );
});

it('says where no request has come, and that nothing is known without a place', () => {
  const [development, , production] = ENVIRONMENTS as [never, never, never];
  const health = {
    problems: [],
    monitoring: [],
    missing: [],
    silent: [],
    late: [],
    connected: [],
    isWorking: true,
    stages: [stageActivity(), stageActivity({ stageName: 'Confirm', lastRequestAt: null })],
  };
  const at = (start: SettingStart) =>
    requestsFact(production, [{ setting: setting({ start }), environment: development, health }]);
  expect(at(versionStart())).toEqual({
    text: `No request yet at the stage Confirm in Development. ${FIRST_REQUEST_DELAY}`,
    isWarning: true,
  });
  expect(at(waits()).text).toContain(FIRST_REQUEST_LATER);
  expect(requestsFact(production, [])).toEqual({ text: 'Not known', isWarning: true });
});
