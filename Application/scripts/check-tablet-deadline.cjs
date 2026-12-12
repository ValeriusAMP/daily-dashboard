const {chromium, expect} = require('@playwright/test');

(async () => {
  const {createServer} = await import('vite');
  const serve = (mode, hmr) => createServer({mode, server: {host: '127.0.0.1', port: 0, hmr}});
  const address = server => `http://127.0.0.1:${server.httpServer.address().port}`;
  const server = await serve('tablet', false);
  try {
    await server.listen();
    const url = address(server);
    const browser = await chromium.launch({executablePath: process.env.CHROME_PATH || chromium.executablePath()});
    try {
      const page = await browser.newPage({viewport: {width: 1180, height: 820}, hasTouch: true, locale: 'en-US', timezoneId: 'America/Los_Angeles'});
      try {
        const task = page.locator('.card-open').filter({hasText: 'Shape the first version'});
        const deadline = page.getByRole('button', {name: /^Deadline:/});
        const picker = page.getByRole('dialog', {name: 'Choose deadline'});
        const storedDue = () => page.evaluate(() => JSON.parse(localStorage.getItem('vc-demo-tasks') || '[]').find(t => t.id === 'demo-0')?.due ?? '');
        await page.clock.setFixedTime(new Date('2028-03-01T01:30:00Z'));
        await page.goto(url);
        await task.tap();
        await expect(page.getByRole('complementary', {name: 'Task editor'}).locator('input[type="date"]')).toHaveCount(0, {timeout: 2000});
        await deadline.tap();
        await expect(picker.getByRole('heading', {name: 'November 2026'})).toBeVisible();
        await picker.getByRole('button', {name: 'Saturday, November 7, 2026'}).tap();
        await expect(picker).toBeHidden();
        await expect.poll(storedDue).toBe('2026-11-07');
        await page.reload();
        await task.tap();
        await expect(deadline).toHaveAccessibleName('Deadline: Saturday, November 7, 2026');
        console.log('Tablet touch selection persists as YYYY-MM-DD.');

        const day = name => picker.getByRole('button', {name, exact: true});
        await deadline.press('Enter');
        await expect(day('Saturday, November 7, 2026')).toBeFocused();
        await page.keyboard.press('PageDown');
        await expect(day('Monday, December 7, 2026')).toBeFocused();
        await page.keyboard.press('ArrowLeft');
        await page.keyboard.press('ArrowUp');
        await expect(day('Sunday, November 29, 2026')).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(day('Clear deadline')).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(day('Today')).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(day('Close Choose deadline')).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(picker).toBeHidden();
        await expect(deadline).toBeFocused();
        await expect(deadline).toHaveAccessibleName('Deadline: Saturday, November 7, 2026');

        await deadline.press('Enter');
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('Space');
        await expect(picker).toBeHidden();
        await expect(deadline).toHaveAccessibleName('Deadline: Sunday, November 8, 2026');
        console.log('Tablet calendar supports keyboard navigation, selection, and cancellation.');

        await expect.poll(storedDue).toBe('2026-11-08');
        await page.setViewportSize({width: 600, height: 960});
        await deadline.tap();
        await day('Next month').tap();
        await expect(picker.getByRole('heading', {name: 'December 2026'})).toBeVisible();
        await day('Previous month').tap();
        await expect(picker.getByRole('heading', {name: 'November 2026'})).toBeVisible();
        await day('Clear deadline').tap();
        await expect(deadline).toHaveAccessibleName('Deadline: No deadline');
        await expect.poll(storedDue).toBe('');
        await deadline.tap();
        await expect(day('Tuesday, February 29, 2028')).toHaveAttribute('aria-current', 'date');
        await day('Today').tap();
        await expect.poll(storedDue).toBe('2028-02-29');
        console.log('Portrait month controls, Clear, and local Today across a UTC date boundary passed.');
      } finally {
        await page.close();
      }

      const standard = await serve('production', false);
      try {
        await standard.listen();
        for (const platform of ['win32', 'android']) {
          const shell = await browser.newPage({viewport: {width: 1180, height: 820}});
          try {
            await shell.addInitScript(platform => {
              const tasks = [{id: 'shell-test', title: 'Shell deadline fixture', status: 'todo', priority: 'high', body: '', due: '2026-11-06', order: 0, archived: false, revision: '0'}];
              window.dashboard = {platform, call: async (action, deleted) => ({value: action === 'list' ? {tasks: deleted ? [] : tasks, groups: [], issues: [], folder: 'Shell fixture'} : action === 'listAlerts' ? [] : {}})};
            }, platform);
            await shell.goto(address(standard));
            await shell.locator('.card-open').filter({hasText: 'Shell deadline fixture'}).click();
            const native = shell.locator('input[type="date"][aria-label="Deadline"]');
            const custom = shell.getByRole('button', {name: /^Deadline:/});
            if (platform === 'win32') {
              await expect(native).toHaveValue('2026-11-06');
              await expect(custom).toHaveCount(0);
            } else {
              await expect(custom).toBeVisible();
              await expect(native).toHaveCount(0);
            }
          } finally {
            await shell.close();
          }
        }
        console.log('Standard mode retains the Windows native input and opts in with the Android platform flag (simulated bridges).');
      } finally {
        await standard.close();
      }
    } finally {
      await browser.close();
    }
  } finally {
    await server.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
