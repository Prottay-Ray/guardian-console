import { expect, test } from '@playwright/test';
import { flowFor, TestApi, unique } from './support/api';
import { SdkInstance } from './support/sdk';
import { signInAs } from './support/sign-in';

const shows = { timeout: 15_000 };
/** A version takes effect within a minute after publishing. */
const tookEffect = { timeout: 75_000 };

test('the team of a service sees which flows of others can block it, and whom to ask', async ({
  page,
  browser,
}) => {
  const api = new TestApi(page);
  const [own, foreign] = [unique('Own'), unique('Foreign')];
  const createProject = (name: string) => api.send<{ id: number }>('POST', '/projects', { name });
  const { id: ownId } = await createProject(own);
  const { id: foreignId } = await createProject(foreign);
  const service = await api.createService(unique('shared'), ownId);
  await api.send('PUT', `/projects/${foreignId}/services/${service.id}`);
  const ownFlow = await api.createFinalized(unique('Watched'), flowFor(service.id), ownId);
  await api.publish(ownFlow, 'Development');
  const foreignName = unique('Blocking');
  const foreignFlow = await api.createFinalized(foreignName, flowFor(service.id), foreignId);
  await api.publish(foreignFlow, 'Production', { enforcementMode: 'ENFORCE' });

  const viewer = await api.createMember('Vera Viewer');
  await api.giveAccess(`/projects/${ownId}`, viewer.user, 'VIEWER');
  const guest = await signInAs(browser, viewer);
  await guest.goto(`/services/${service.id}`);
  const rows = guest.getByRole('table', { name: 'Flows that use this service' }).getByRole('row');
  await expect(guest.getByText('1 of 2 flows')).toBeVisible();
  // The one that can block real users is above the other one.
  await expect(rows.nth(1)).toContainText(foreignName);
  await expect(rows.nth(1)).toContainText(foreign);
  await expect(rows.nth(1)).toContainText(`ID ${foreignFlow.flowId}`);
  await expect(rows.nth(1)).toContainText(/Production\s*Enforce/);
  await expect(rows.nth(1).getByRole('link')).toHaveCount(0);
  await expect(rows.nth(2).getByRole('link')).toHaveCount(2);

  await test.step('names every manager of the project, also a new one', async () => {
    // Whoever created the project is the first one.
    await expect(rows.nth(1)).toContainText(/Ask \S/);
    const name = unique('Asha');
    await expect(rows.nth(1)).not.toContainText(name);
    const manager = await api.createMember(name);
    await api.giveAccess(`/projects/${foreignId}`, manager.user, 'MANAGER');
    await guest.reload();
    await expect(rows.nth(1)).toContainText(name);
  });

  await test.step('does not count it any more once the service only monitors it', async () => {
    const instance = new SdkInstance(await api.connect(service, 'Production'));
    await instance.pull();
    await instance.pull();
    await instance.report({ monitoredByService: true });
    await guest.reload();
    const row = guest.getByRole('row', { name: foreignName });
    await expect(row).toContainText('This service only monitors it');
    await expect(guest.getByText('No flow blocks requests to this service.')).toBeVisible();
  });
  await guest.context().close();
});

test('an enforced flow never looks protected where a service only monitors it, or cannot use it', async ({
  page,
}) => {
  // The page is never loaded again on the way, because it asks the server by itself.
  test.setTimeout(150_000);
  const api = new TestApi(page);
  const service = await api.createService(unique('monitoring'));
  const name = unique('Monitored');
  const version = await api.createFinalized(name, flowFor(service.id));
  await api.publish(version, 'Development', { enforcementMode: 'ENFORCE' });
  const instance = new SdkInstance(await api.connect(service, 'Development'));
  await instance.pull();
  await instance.pull();
  await instance.report({ monitoredByService: true });
  const runs = page.getByRole('region', { name: 'Where it runs' });
  const monitors = `${service.name} only monitors this flow`;

  await test.step('it is a decision and no fault, on every page', async () => {
    await page.goto(`/flows/${version.flowId}`);
    await expect(runs).toContainText(monitors);
    await expect(runs.getByRole('alert')).toHaveCount(0);
    await expect(page.getByRole('main').getByText('Only monitored', { exact: true })).toHaveCount(
      5,
    );
    await page.goto(`/flows?q=${name}`);
    await expect(page.getByRole('row', { name })).toContainText(`${service.name} only monitors it`);
    await page.goto(`/services/${service.id}`);
    await expect(page.getByRole('row', { name })).toContainText('This service only monitors it');
  });

  await test.step('the dialog says it for Enforce, and not for Monitor', async () => {
    await page.goto(`/flows/${version.flowId}?tab=environments`);
    await page.getByRole('button', { name: 'Change for Whole environment' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText(`${monitors} in Development`);
    await dialog.getByRole('radio', { name: /^Monitor/ }).check();
    await expect(dialog).not.toContainText(monitors);
    await dialog.getByRole('button', { name: 'Cancel' }).click();
  });

  const row = page.getByRole('row', { name });
  await test.step('an older version goes on, or users are blocked now', async () => {
    await page.goto(`/flows/${version.flowId}`);
    const unusable = { problem: 'RULE_UNKNOWN', usesOlderVersion: true };
    await instance.report({ unusable });
    await expect(runs).toContainText('Version 1 is not used by every service yet', shows);
    await expect(runs.getByRole('alert')).toHaveCount(0);
    await instance.report({ unusable: { ...unusable, problem: 'SETTING_UNREADABLE' } });
    await expect(runs).toContainText('Changes of the setting do not reach every service', shows);
    await instance.report({ unusable: { ...unusable, usesOlderVersion: false } });
    // The version still waits for services that ask late, so nobody is blocked by it before that.
    await expect(runs.getByRole('alert')).toContainText(/Users (will be blocked from|are)/, shows);
    await expect(runs.getByRole('alert')).toContainText('Users are blocked now', tookEffect);
    await expect(runs).toContainText('Set the flow to Monitor now');
  });

  await test.step('the list tells the same apart', async () => {
    await page.goto(`/flows?q=${name}`);
    await expect(row).toContainText(`Users are blocked now: ${service.name}`);
    const unusable = { problem: 'RULE_UNKNOWN', usesOlderVersion: true };
    await instance.report({ unusable });
    await page.reload();
    await expect(row).toContainText(`${service.name} is not up to date`);
  });
});
