import { expect, test } from '@playwright/test';
import { flowFor, TestApi, unique } from './support/api';
import { signInAs } from './support/sign-in';

test('publishing says when a flow of another team already checks the same request', async ({
  page,
  browser,
}) => {
  const api = new TestApi(page);
  const createProject = (name: string) => api.send<{ id: number }>('POST', '/projects', { name });
  const { id: ownId } = await createProject(unique('Own'));
  const foreign = unique('Foreign');
  const { id: foreignId } = await createProject(foreign);
  const service = await api.createService(unique('shared'), ownId);
  await api.send('PUT', `/projects/${foreignId}/services/${service.id}`);
  const manager = await api.createMember(unique('Asha'));
  await api.giveAccess(`/projects/${foreignId}`, manager.user, 'MANAGER');
  const foreignName = unique('Gift cards');
  const foreignFlow = await api.createFinalized(foreignName, flowFor(service.id), foreignId);
  await api.publish(foreignFlow, 'Development', { enforcementMode: 'ENFORCE' });
  const own = await api.createFinalized(unique('Bookings'), flowFor(service.id), ownId);

  const publisher = await api.createMember('Ben Publisher');
  await api.giveAccess(`/projects/${ownId}`, publisher.user, 'MANAGER');
  const guest = await signInAs(browser, publisher);
  await guest.goto(`/flows/${own.flowId}?tab=environments`);
  await guest.getByRole('button', { name: 'Publish to Development' }).click();
  const dialog = guest.getByRole('dialog');
  await expect(dialog).toContainText(`“${foreignName}” already checks`);
  await expect(dialog).toContainText('This flow blocks nobody yet');
  await expect(dialog.getByRole('alert')).toHaveCount(0);

  await dialog.getByRole('radio', { name: /^Enforce/ }).check();
  const alert = dialog.getByRole('alert');
  await expect(alert).toContainText('so users need a run of both');
  await expect(alert).toContainText(`It is in the project ${foreign} and runs in Enforce`);
  await expect(alert).toContainText(manager.user.displayName);
  // It can be meant, so it keeps nobody from publishing.
  await dialog.getByRole('button', { name: 'Publish to Development' }).click();
  await expect(dialog.getByRole('button', { name: 'Done' })).toBeVisible();
  await guest.context().close();

  await test.step('whoever may see the other flow gets a link', async () => {
    await page.goto(`/flows/${own.flowId}?tab=environments`);
    await page.getByRole('button', { name: 'Publish to Development' }).click();
    const link = page.getByRole('dialog').getByRole('link', { name: foreignName });
    await expect(link).toHaveAttribute('href', `/flows/${foreignFlow.flowId}`);
  });
});
