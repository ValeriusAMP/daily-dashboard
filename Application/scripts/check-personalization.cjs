const {chromium,expect}=require('@playwright/test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');

(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1500,height:980}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:5173');
  await page.getByText('AI Projects',{exact:true}).waitFor();
  await page.evaluate(()=>document.fonts.ready);
  await fs.mkdir('../docs/verification/screenshots',{recursive:true});
  const headline=page.getByTitle('Edit workspace headline',{exact:true});
  const input=page.getByLabel('Workspace headline',{exact:true});
  for(const theme of ['dark','light']){
   if(theme==='light')await page.getByRole('button',{name:'Switch to light mode',exact:true}).click();
   const original=await headline.innerText();
   await headline.focus();await page.keyboard.press('Enter');
   await input.fill('   ');
   assert.equal(await page.getByRole('button',{name:'Save',exact:true}).isDisabled(),true);
   await input.fill('Discard this edit');await input.press('Escape');
   assert.equal(await headline.innerText(),original);
   await expect(headline).toBeFocused();
   await headline.click();await input.fill('Cancel this edit');
   await page.getByRole('button',{name:'Cancel',exact:true}).click();
   assert.equal(await headline.innerText(),original);
   await headline.click();await input.fill(`  A little focus. ${theme==='dark'?'Every day.':'每天进步。'}  `);
   await page.screenshot({path:`../docs/verification/screenshots/${theme}-headline-edit.png`});
   await page.getByRole('button',{name:'Save',exact:true}).click();
   const saved=await headline.innerText();
   await page.reload();await headline.waitFor();
   await page.evaluate(()=>document.fonts.ready);
   assert.equal(await headline.innerText(),saved);
   assert.equal(await page.locator('html').getAttribute('data-theme'),theme);
   assert.equal(await page.locator('.priority-mark').first().evaluate(el=>getComputedStyle(el).color),theme==='light'?'rgb(200, 16, 46)':'rgb(206, 120, 135)');
   // Closing immediately must flush the 650 ms autosave, including body edits.
   const card=page.locator('.task-card').filter({hasText:'AI Projects'}).locator('.card-open');
   await card.click();await page.getByTitle('Toggle Markdown source',{exact:true}).click();
   await page.locator('.cm-content').fill(`## Saved before closing\n\n${theme} task notes\n`);
   await card.click();await page.locator('.editor-panel').waitFor({state:'hidden'});
   await card.click();assert.match(await page.locator('.cm-content').innerText(),new RegExp(`${theme} task notes`));
   await card.click();await page.reload();await card.click();
   assert.match(await page.locator('.cm-content').innerText(),new RegExp(`${theme} task notes`));
   // A stale revision must keep the editor and unsaved draft available.
   await page.getByLabel('Deadline',{exact:true}).fill(theme==='dark'?'2027-01-01':'2027-01-02');
   await page.getByText('Saved to Markdown',{exact:true}).waitFor();
   await page.getByLabel('Task title',{exact:true}).fill('My unsaved title');
   await page.evaluate(async()=>{
    const apiURL=performance.getEntriesByType('resource').find(r=>new URL(r.name).pathname==='/src/api.js').name;
    const {call}=await import(apiURL);const t=(await call('list')).tasks.find(t=>t.title==='AI Projects');
    await call('update',t.id,{body:'External task edit'},t.revision);
   });
   await card.click();await page.getByText('Review external change',{exact:true}).waitFor();
   assert.equal(await page.getByLabel('Task title',{exact:true}).inputValue(),'My unsaved title');
   await page.getByRole('button',{name:'Use file version',exact:true}).click();
   await card.click();await page.locator('.editor-panel').waitFor({state:'hidden'});
   await page.getByLabel('Search tasks',{exact:true}).fill('AI Projects');
   const result=page.locator('.result-open');
   await result.click();await page.locator('.editor-panel').waitFor();await result.click();
   await page.locator('.editor-panel').waitFor({state:'hidden'});
   await page.getByTitle('Clear search').click();
   await page.screenshot({path:`../docs/verification/screenshots/${theme}-personalized.png`});
  }
  // A failed preference write keeps the draft and offers a retry.
  await headline.click();await input.fill('Keep this draft');
  await page.evaluate(()=>{window.originalSetItem=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(key==='vc-dashboard-headline')throw Error('Storage full');return window.originalSetItem.call(this,key,value);};});
  await page.getByRole('button',{name:'Save',exact:true}).click();
  await page.getByRole('alert').filter({hasText:'Could not save your headline'}).waitFor();
  assert.equal(await input.inputValue(),'Keep this draft');
  await page.evaluate(()=>{Storage.prototype.setItem=window.originalSetItem;});
  await page.getByRole('button',{name:'Save',exact:true}).click();
  // Long phrases must wrap without creating page overflow on small screens.
  await page.setViewportSize({width:390,height:844});await headline.click();
  await input.fill('OneSmallStep'.repeat(12));
  await page.screenshot({path:'../docs/verification/screenshots/light-headline-narrow-edit.png'});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await page.getByRole('button',{name:'Save',exact:true}).click();
  await page.screenshot({path:'../docs/verification/screenshots/light-headline-narrow.png'});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(errors,[]);
  console.log('Personalization passed in both themes: headline save/reload, blank rejection, cancel/Escape/focus, save retry, card/result toggle, pending-save flush, conflict protection and narrow layout.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
