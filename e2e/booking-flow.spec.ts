import { expect, test, type Page } from '@playwright/test';
import { flowFor, TestApi, unique } from './support/api';
import { Builder } from './support/builder';

/*
 * The whole life of a flow, in two parts. As one it was close to its limit, because a browser without
 * graphics hardware takes long to paint the canvas after each click.
 */

test(
  'builds a booking flow and publishes it up to Production',
  { tag: '@every-browser' },
  async ({ page }) => {
    // Five stages with all their settings, which takes the other browsers longer than Chrome.
    test.slow();
    const api = new TestApi(page);
    const bookings = await api.createService(unique('bookings'));
    const payments = await api.createService(unique('payments'));
    const flowName = unique('Booking checkout');
    const builder = new Builder(page);
    const { dialog, press, settingsIn, openFlow, finalize } = screens(page, flowName);

    await test.step('build five stages from an empty canvas', async () => {
      // The filter also chooses the project of the new flow.
      await page.goto(`/flows?project=${await api.mainProject()}`);
      await page.getByRole('button', { name: 'New flow' }).click();
      await page.getByRole('dialog').getByLabel('Name').fill(flowName);
      await page.getByRole('button', { name: 'Start building' }).click();

      await page
        .getByRole('complementary', { name: 'Services' })
        .getByRole('button', { name: bookings.name })
        .click();
      // Nobody has done anything wrong yet.
      await expect(page.getByRole('button', { name: /^\d still missing$/ })).toBeVisible();
      await builder.describeStage('Create booking', '/bookings');
      await builder.addStage(payments.name, 'Initiate payment', '/payments');
      await builder.addStage(payments.name, 'Process payment', '/payments/{id}/process');
      await builder.addStage(payments.name, 'Verify payment', '/payments/verify');
      await builder.addStage(bookings.name, 'Complete booking', '/bookings/complete');

      await builder.select('Create booking');
      await builder.keepRun('Client-side', '5', 'minutes');

      await builder.select('Initiate payment');
      await builder.keepRun('Server-side', '15', 'minutes');
      await builder.addGroup('indexParams', 'booking_user', [
        'context.bookingId',
        'context.userId',
      ]);

      await builder.select('Process payment');
      await builder.settings.getByRole('radio', { name: /^Found by lookup/ }).check();
      await builder.settings.getByRole('button', { name: 'Use “booking_user”' }).click();
      await expect(
        builder.settings.getByText('Finds the runs that Initiate payment made findable'),
      ).toBeVisible();
      await builder.setDuration(
        'Earliest after the previous stage',
        'Earliest unit',
        '20',
        'seconds',
      );
      await builder.keepRun('Server-side', '30', 'minutes');
      await builder.addGroup('indexParams', 'payment', ['context.paymentId']);

      await builder.select('Verify payment');
      await builder.settings.getByLabel('The status is from 200 to 299').check();
      await builder.keepRun('Client-side', '5', 'minutes');

      // The last stage would have only a client-side run before it. Server-side makes it count once.
      await builder.select('Complete booking');
      await expect(
        builder.settings.getByText(
          /Complete booking can be repeated by sending an older state again/,
        ),
      ).toBeVisible();
      await builder.select('Verify payment');
      // Client-side, the run would go to whoever sends the request, so a lookup moves it to server-side.
      await builder.settings.getByRole('radio', { name: /^Found by lookup/ }).check();
      await expect(builder.settings.getByRole('radio', { name: /^Server-side/ })).toBeChecked();
      await expect(builder.settings.getByRole('radio', { name: /^Client-side/ })).toBeDisabled();
      await builder.addGroup('lookupParams', 'payment', ['request.body.paymentId']);
      await builder.select('Complete booking');
      await expect(
        builder.settings.getByText(/Complete booking counts exactly once/),
      ).toBeVisible();

      // Only a stage between two others can repeat, so this comes after the others.
      await builder.select('Initiate payment');
      await builder.settings.getByRole('switch', { name: 'Can repeat' }).click();
      await expect(builder.canvas.getByText('1 to 3 times')).toBeVisible();
      await expect(builder.canvas.getByText('after 20 s, within 15 min')).toBeVisible();
      await builder.expectNoProblems();
    });

    await test.step('save a draft, finalize it, and publish it up to Production', async () => {
      await page.getByRole('button', { name: 'Save draft' }).click();
      await expect(page.getByRole('status').filter({ hasText: 'Draft saved' })).toBeVisible();
      await finalize(1);
      await page.getByRole('button', { name: 'Publish version 1' }).click();
      await expect(dialog.getByRole('combobox', { name: 'Environment' })).toHaveText('Development');
      await press('Publish to Development');
      await press('Continue with Staging');
      await press('Publish to Staging');
      // The next one can also be an environment that another test has for a moment.
      await press('Continue with');
      await dialog.getByRole('combobox', { name: 'Environment' }).click();
      await page.getByRole('option', { name: 'Production' }).click();
      await press('Review changes');
      await press('Publish to Production');
      await press('Done');
      await expect(dialog).toBeHidden();
      await openFlow();
      for (const environment of ['Development', 'Staging', 'Production']) {
        await expect(settingsIn(environment)).toHaveText(/Version 1.*Monitor/);
      }
    });
  },
);

test(
  'changes a booking flow, goes back to its first version and switches it off',
  { tag: '@every-browser' },
  async ({ page }) => {
    test.slow();
    const api = new TestApi(page);
    const service = await api.createService(unique('bookings'));
    const flowName = unique('Booking checkout');
    const builder = new Builder(page);
    const { dialog, press, settingsIn, openFlow, finalize, publishToProduction } = screens(
      page,
      flowName,
    );
    const version = await api.createFinalized(flowName, flowFor(service.id));
    for (const environment of ['Development', 'Staging', 'Production'] as const) {
      await api.publish(version, environment);
    }
    await page.goto(`/flows/${version.flowId}`);

    await test.step('change a time limit, and enforce that in Production', async () => {
      await page.getByRole('button', { name: 'New version' }).click();
      await builder.select('Process payment');
      await builder.setDuration(
        'Earliest after the previous stage',
        'Earliest unit',
        '45',
        'seconds',
      );
      await expect(builder.canvas.getByText('after 45 s, within 15 min')).toBeVisible();
      await builder.expectNoProblems();
      await finalize(2);
      await page.getByRole('button', { name: 'Actions for version 2' }).click();
      await page.getByRole('menuitem', { name: 'Compare' }).click();
      await expect(page.getByText('45 s').first()).toBeVisible();
      await openFlow();
      await publishToProduction('Version 2', /Enforce/, 'Ready');
      await expect(settingsIn('Production')).toHaveText(/Version 2.*Enforce/);
      await expect(settingsIn('Staging')).toHaveText(/Version 1.*Monitor/);
    });

    await test.step('go back to the first version, then switch it off', async () => {
      await page.getByRole('tab', { name: 'History' }).click();
      await page.getByRole('button', { name: /Go back to this: version 1 in Production/ }).click();
      await expect(dialog.getByRole('region', { name: 'What changes' })).toHaveText(
        /Version 2.*Version 1.*Enforce.*Monitor/,
      );
      // They still wait when the server has only just started.
      const elsewhere = /^Development \(Monitor(, waits)?\), Staging \(Monitor(, waits)?\)$/;
      await expect(dialog.getByText(elsewhere)).toBeVisible();
      await press('Publish to Production');
      await press('Done');
      await page.getByRole('tab', { name: 'Environments' }).click();
      await expect(settingsIn('Production')).toHaveText(/Version 1.*Monitor/);
      const toggle = page
        .getByRole('table', { name: 'Settings in Production' })
        .getByRole('switch', { name: 'On for Whole environment' });
      await toggle.click();
      await page.getByRole('alertdialog').getByRole('button', { name: 'Switch off' }).click();
      await expect(toggle).not.toBeChecked();
      await page.getByRole('tab', { name: 'History' }).click();
      await page.getByRole('combobox', { name: 'Environment' }).click();
      await page.getByRole('option', { name: 'Production' }).click();
      const history = page.getByRole('table', { name: 'History' });
      await expect(history.getByRole('row')).toHaveCount(5);
      await expect(history.getByRole('row').filter({ hasText: 'Ready' })).toHaveText(
        /Version 1.*Monitor.*Version 2.*Enforce/,
      );
    });
  },
);

/** What both parts do on the pages of the flow. */
function screens(page: Page, flowName: string) {
  const dialog = page.getByRole('dialog');
  function press(name: string): Promise<void> {
    return dialog.getByRole('button', { name }).click();
  }

  function settingsIn(environment: string) {
    return page
      .getByRole('table', { name: `Settings in ${environment}` })
      .getByRole('row')
      .filter({ hasText: 'Whole environment' });
  }

  async function openFlow(): Promise<void> {
    await page.getByRole('main').getByRole('link', { name: flowName }).first().click();
    await expect(page.getByRole('heading', { level: 1, name: flowName })).toBeVisible();
    await page.getByRole('tab', { name: 'Environments' }).click();
  }

  async function finalize(version: number): Promise<void> {
    await page.getByRole('button', { name: 'Finalize' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Finalize' }).click();
    await expect(
      page.getByRole('heading', { name: new RegExp(`Version ${version}`) }),
    ).toBeVisible();
  }

  async function publishToProduction(version: string, mode: RegExp, comment: string) {
    await page.getByRole('button', { name: 'Publish to Production' }).click();
    await dialog.getByRole('combobox', { name: 'Version' }).click();
    await page.getByRole('option', { name: version }).click();
    await dialog.getByRole('radio', { name: mode }).check();
    await dialog.getByRole('textbox', { name: /Comment/ }).fill(comment);
    await press('Review changes');
    await expect(dialog.getByText('Version 1', { exact: true })).toBeVisible();
    await expect(dialog.getByText('Version 2', { exact: true })).toBeVisible();
    await press('Publish to Production');
    await press('Done');
    await expect(dialog).toBeHidden();
  }

  return { dialog, press, settingsIn, openFlow, finalize, publishToProduction };
}
