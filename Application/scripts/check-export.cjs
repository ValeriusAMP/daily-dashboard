const {chromium,expect}=require('@playwright/test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const fixture=[
 {id:'report-1',title:'Report design',status:'done',priority:'high',order:1000,archived:true,revision:'1',body:'## Delivered\n\n- [x] Design review\n  - [ ] Follow-up\n'},
 {id:'report-2',title:'Research notes',status:'doing',priority:'medium',order:2000,archived:true,revision:'2',body:'## Research\n\n完整的工作笔记。\n'},
 {id:'active-1',title:'Next month',status:'todo',priority:'low',order:3000,archived:false,revision:'3',body:'Keep this task on the board.'}
];
async function setup(page,theme){
 await page.addInitScript(({fixture,theme})=>{
  if(!localStorage.getItem('vc-demo-tasks'))localStorage.setItem('vc-demo-tasks',JSON.stringify(fixture));
  localStorage.setItem('vc-dashboard-theme',theme);
  window.exportMode='cancel';window.pickerCalls=0;
  window.showSaveFilePicker=async options=>{
   window.pickerCalls++;window.pickerOptions=options;
   if(window.exportMode==='cancel')throw new DOMException('Cancelled','AbortError');
   return {name:'monthly-report.json',createWritable:async()=>({
    write:async text=>{if(window.exportMode==='write-error')throw Error('Simulated disk full');window.savedJSON=text;},
    close:async()=>{
     if(window.exportMode==='change'){
      const apiURL=performance.getEntriesByType('resource').find(r=>new URL(r.name).pathname==='/src/api.js').name;
      const {call}=await import(apiURL);const task=(await call('list')).tasks.find(t=>t.id==='report-1');
      await call('update',task.id,{body:'External notes added during export'},task.revision);
     }
    },abort:async()=>{}
   }),getFile:async()=>({text:async()=>window.exportMode==='verify-error'?'corrupt':window.savedJSON})};
  };
 },{fixture,theme});
 await page.goto('http://127.0.0.1:5173');await page.getByText('Next month',{exact:true}).waitFor();
 await page.evaluate(()=>document.fonts.ready);
 await page.locator('nav').getByRole('button',{name:/Archive/}).click();
}
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try{
  await fs.mkdir('../docs/verification/screenshots',{recursive:true});
  for(const theme of ['dark','light']){
   const page=await browser.newPage({viewport:{width:1500,height:980}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
   await setup(page,theme);
   const button=page.getByRole('button',{name:'Export JSON',exact:true});
   await button.click();await expect(button).toBeEnabled();
   assert.equal(await page.locator('.result-row').count(),2);assert.equal(await page.locator('.export-receipt').count(),0);
   for(const mode of ['write-error','verify-error']){
    await page.evaluate(mode=>window.exportMode=mode,mode);await button.click();
    await page.getByRole('alert').filter({hasText:'Export could not finish'}).waitFor();
    assert.equal(await page.locator('.result-row').count(),2);
    await page.getByRole('button',{name:'Dismiss error',exact:true}).click();
   }
   await page.getByText('Report design',{exact:true}).click();
   for(const control of [page.locator('.properties select').nth(0),page.locator('.properties select').nth(1),page.getByLabel('Deadline',{exact:true})]){
    await control.focus();
    assert.equal(await control.evaluate(el=>getComputedStyle(el).outlineStyle),'none');
   }
   await page.getByLabel('Task title',{exact:true}).focus();
   const titleFocus=await page.getByLabel('Task title',{exact:true}).evaluate(el=>({outline:getComputedStyle(el).outlineStyle,background:getComputedStyle(el).backgroundImage}));
   assert.equal(titleFocus.outline,'none');assert.match(titleFocus.background,/gradient/);
   await page.screenshot({path:`../docs/verification/screenshots/${theme}-soft-title-focus.png`});
   await page.getByTitle('Toggle Markdown source',{exact:true}).click();
   await page.locator('.cm-content').fill('## Latest work\n\n- [x] Saved just before export\n');
   await page.evaluate(()=>window.exportMode='success');
   await button.click();await page.locator('.export-receipt').filter({hasText:'2 tasks exported'}).waitFor();
   const json=await page.evaluate(()=>JSON.parse(window.savedJSON));
   assert.equal(json.summary.task_count,2);assert.equal(json.summary.by_status.done,1);assert.equal(json.summary.by_status.doing,1);
   assert.equal(json.tasks.some(t=>t.id==='active-1'),false);
   assert.match(json.tasks.find(t=>t.id==='report-1').body,/Saved just before export/);
   assert.match(json.tasks.find(t=>t.id==='report-2').body,/完整的工作笔记/);
   await expect(button).toBeDisabled();assert.equal(await page.locator('.result-row').count(),0);
   await page.screenshot({path:`../docs/verification/screenshots/${theme}-archive-exported.png`});
   await page.reload();await page.locator('nav').getByRole('button',{name:/Archive/}).click();await expect(button).toBeDisabled();
   await page.getByLabel('Workspace menu').click();await page.getByRole('button',{name:'Deleted tasks',exact:true}).click();
   assert.equal(await page.locator('.result-row').count(),2);
   await page.locator('.result-row').filter({hasText:'Report design'}).getByRole('button',{name:'Recover',exact:true}).click();
   await page.locator('nav').getByRole('button',{name:/Archive/}).click();await page.getByText('Report design',{exact:true}).waitFor();
   await page.setViewportSize({width:390,height:844});await page.screenshot({path:`../docs/verification/screenshots/${theme}-archive-export-narrow.png`});
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   assert.deepEqual(errors,[]);await page.close();
  }
  const page=await browser.newPage({viewport:{width:1500,height:980}});await setup(page,'light');
  await page.getByLabel('Search tasks',{exact:true}).fill('Report design');
  await page.getByRole('button',{name:'Archive',exact:true}).click();
  assert.equal(await page.locator('.result-row').count(),1);
  await page.evaluate(()=>window.exportMode='change');await page.getByRole('button',{name:'Export JSON',exact:true}).click();
  await page.locator('.export-receipt').filter({hasText:'2 tasks exported'}).waitFor();
  assert.equal(await page.evaluate(()=>JSON.parse(window.savedJSON).summary.task_count),2);
  await expect(page.locator('.result-row')).toHaveCount(1);
  assert.match(await page.locator('.export-receipt').innerText(),/1 changed or unavailable/);
  await page.getByTitle('Clear search').click();await page.getByText('External notes added during export',{exact:true}).waitFor();
  await page.screenshot({path:'../docs/verification/screenshots/light-archive-retained.png'});await page.close();
  const storagePage=await browser.newPage();await setup(storagePage,'dark');
  await storagePage.evaluate(()=>{
   window.exportMode='success';const original=Storage.prototype.setItem;
   Storage.prototype.setItem=function(key,value){if(key==='vc-demo-tasks')throw Error('Storage full');return original.call(this,key,value);};
  });
  await storagePage.getByRole('button',{name:'Export JSON',exact:true}).click();
  await storagePage.locator('.export-receipt').filter({hasText:'Browser storage could not be updated'}).waitFor();
  assert.equal(await storagePage.locator('.result-row').count(),2);
  assert.equal(await storagePage.evaluate(()=>JSON.parse(window.savedJSON).summary.task_count),2);
  await storagePage.close();
  console.log('Export browser checks passed in both themes: cancel/write/verification failure, full JSON, pending-save flush, recovery, reload, empty state, search scope, changed-task retention, subtle title focus and narrow layout. File picker is simulated; repository tests verify real disk writes.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
