const assert = require('node:assert/strict');
const {chromium} = require('@playwright/test');

(async () => {
  const {createServer} = await import('vite');
  const server = await createServer({server:{host:'127.0.0.1',port:0}, configFile:'vite.config.js'});
  let browser;
  try {
    await server.listen();
    browser = await chromium.launch(process.env.CHROMIUM_PATH ? {executablePath:process.env.CHROMIUM_PATH} : {});
    const page = await browser.newPage({viewport:{width:1180,height:900},timezoneId:'UTC'});
    page.setDefaultTimeout(4000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const date = day => new Date(`${day}T12:00:00Z`);
    await page.clock.install({time:date('2027-01-16')});
    await page.goto(server.resolvedUrls.local[0]);
    const alerts = page.getByRole('region', {name:'Alerts'});
    const toolbar = page.locator('.nav-toolbar');
    await toolbar.getByRole('region',{name:'Alerts'}).waitFor();
    const initialBoardY = (await page.locator('.board-pane').boundingBox()).y;
    await alerts.getByRole('button',{name:'New reminder'}).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Name').fill('Send document');
    await dialog.getByLabel('Date', {exact:true}).fill('2027-01-20');
    await dialog.getByLabel('Repeat monthly').check();
    await dialog.getByLabel('Days to show in advance').fill('3');
    await dialog.getByRole('button',{name:'Save reminder'}).click();
    await dialog.waitFor({state:'hidden'});
    assert.equal(await alerts.getByText('Send document').count(),0);
    await page.clock.setSystemTime(date('2027-01-17'));
    await page.clock.runFor(61_000);
    await alerts.getByText('Upcoming',{exact:true}).waitFor();
    await page.clock.setSystemTime(date('2027-01-20'));
    await page.clock.runFor(61_000);
    await alerts.getByText('Due today',{exact:true}).waitFor();
    assert.equal((await page.locator('.board-pane').boundingBox()).y,initialBoardY);
    await page.clock.setSystemTime(date('2027-01-22'));
    await page.reload();
    await alerts.getByText('Overdue',{exact:true}).waitFor();
    await alerts.getByRole('button',{name:'Mark Send document done'}).click();
    await alerts.getByText('Overdue',{exact:true}).waitFor({state:'hidden'});
    await alerts.getByRole('button',{name:'Manage reminders'}).click();
    await dialog.getByText('Send document').waitFor();
    assert.equal(await dialog.locator('time').getAttribute('datetime'),'2027-02-20');
    await dialog.getByRole('button',{name:'Edit Send document'}).click();
    await dialog.getByLabel('Name').fill('Send revised document');
    await dialog.getByRole('button',{name:'Save reminder'}).click();
    await dialog.getByText('Send revised document').waitFor();
    await dialog.getByRole('button',{name:'Delete Send revised document'}).click();
    await dialog.getByRole('button',{name:'Delete reminder',exact:true}).click();
    await dialog.getByText('No reminders scheduled.').waitFor();
    await dialog.getByRole('button',{name:'Close Manage reminders'}).click();
    await page.setViewportSize({width:900,height:650});
    await page.evaluate(() => localStorage.setItem('vc-demo-alerts',JSON.stringify(
      Array.from({length:9},(_,i) => ({id:`alert-${i}`,title:`Reminder ${i}`,date:'2027-01-20',monthly:false,leadDays:0,day:null}))
    )));
    await page.reload();
    const scrollArea = alerts.getByRole('region',{name:'Visible reminders'});
    await scrollArea.locator('li').first().waitFor();
    await page.locator('.alerts-scroll[data-more-right]').waitFor();
    await scrollArea.hover();
    await page.mouse.wheel(0,240);
    await page.waitForFunction(() => document.querySelector('.alerts-scroll').scrollLeft>0);
    assert.equal(await scrollArea.evaluate(el => el.contains(document.activeElement)),false,'Wheel scrolling should not require focus');
    await scrollArea.click({position:{x:1,y:1}});
    assert.equal(await scrollArea.evaluate(el => getComputedStyle(el).outlineStyle),'none');
    await scrollArea.evaluate(el => {el.scrollLeft=el.scrollWidth;});
    await page.locator('.alerts-scroll[data-more-right]').waitFor({state:'hidden'});
    const lastDone = scrollArea.getByRole('button',{name:'Mark Reminder 8 done'});
    await lastDone.scrollIntoViewIfNeeded();
    assert.ok(await lastDone.isVisible());
    assert.ok(await scrollArea.evaluate(el => el.scrollLeft>0), 'Reminders overflow horizontally');
    assert.ok(await scrollArea.locator('li').evaluateAll(cards => cards.every(card => card.offsetTop === cards[0].offsetTop)), 'Reminders must remain on one line');
    await lastDone.click();
    await lastDone.waitFor({state:'hidden'});
    for (const width of [390, 768, 820, 900, 1180]) {
      await page.setViewportSize({width,height:760});
      assert.ok(await toolbar.evaluate(el => el.scrollWidth <= el.clientWidth), `Toolbar overflows at ${width}px`);
      const add = await alerts.getByRole('button',{name:'New reminder'}).boundingBox();
      assert.ok(add && add.x+add.width<=width, `New reminder inaccessible at ${width}px`);
    }
    assert.deepEqual(errors,[]);
    console.log('Browser check passed: add, quiet state, lead window, due, overdue after reload, done, recurrence, edit, delete and scrolling through a long list.');
  } finally {
    await browser?.close();
    await server.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
