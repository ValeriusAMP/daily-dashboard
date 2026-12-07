// Real file repository + production renderer protocol, in an isolated browser fixture.
// This complements native QA; it does not claim to run the Electron binary.
const {chromium,expect}=require('@playwright/test');
const fs=require('node:fs/promises');
const path=require('node:path');
const assert=require('node:assert/strict');
const {Repository}=require('../electron/repository.cjs');
(async()=>{
 const folder=await fs.mkdtemp(path.resolve('.runtime/refinements-files-')),repo=await new Repository(folder).init();
 const task=await repo.create({title:'File-backed task',body:'Original notes'});
 const filename=path.join(folder,'tasks',task.filename);
 let failUpdate=false;
 const browser=await chromium.launch({channel:'msedge',headless:true});
 const page=await browser.newPage({viewport:{width:1500,height:980}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.exposeFunction('fileFixture',async(action,...args)=>{
  try{
   let value;
   if(action==='list')value=await repo.list(!!args[0]);
   else if(action==='settings')value=await repo.settings(args[0]);
   else if(action==='update'){if(failUpdate)throw Error('Simulated write failure');value=await repo.update(...args);}
   else if(action==='create')value=await repo.create(args[0]);
   else throw Error('Unsupported fixture action');
   return {value};
  }catch(e){return {error:e.message,code:e.code};}
 });
 await page.addInitScript(()=>{window.dashboard={call:(...args)=>window.fileFixture(...args)};});
 try{
  await page.goto('http://127.0.0.1:5173');await page.getByText(task.title,{exact:true}).click();await page.getByTitle('Toggle Markdown source').click();
  const doc=page.getByRole('textbox',{name:'Task Markdown document'});
  await doc.fill('Bold notes');await doc.press('Control+a');await doc.press('Control+b');
  // Archive immediately, without waiting for the debounced autosave.
  await page.getByRole('button',{name:'Archive',exact:true}).click();
  await expect(page.locator('.task-card')).toHaveCount(0);
  let stored=(await repo.list()).tasks[0];assert.equal(stored.archived,true);assert.equal(stored.body,'**Bold notes**');assert.match(await fs.readFile(filename,'utf8'),/archived: true/);
  await page.getByRole('button',{name:'Undo',exact:true}).click();await expect(page.locator('.task-card')).toHaveCount(1);stored=(await repo.list()).tasks[0];assert.equal(stored.archived,false);assert.equal(stored.body,'**Bold notes**');
  // A failed archive write must not remove the card or present a success toast.
  failUpdate=true;await page.getByRole('button',{name:`Archive ${task.title}`,exact:true}).click();await expect(page.getByRole('alert')).toContainText('Simulated write failure');await expect(page.locator('.task-card')).toHaveCount(1);assert.equal((await repo.list()).tasks[0].archived,false);failUpdate=false;
  await page.getByLabel('Dismiss error').click();
  // Undo must not overwrite an external edit made after archiving.
  await page.getByRole('button',{name:`Archive ${task.title}`,exact:true}).click();await expect(page.locator('.task-card')).toHaveCount(0);await fs.appendFile(filename,'\nExternal notes');await page.getByRole('button',{name:'Undo',exact:true}).click();await expect(page.getByRole('alert')).toContainText('changed after archiving');assert.equal((await repo.list()).tasks[0].archived,true);assert.match(await fs.readFile(filename,'utf8'),/External notes/);
  await page.reload();await page.locator('nav').getByRole('button',{name:/Archive/}).click();await expect(page.locator('.result-title')).toHaveText(task.title);
  assert.deepEqual(errors,[]);console.log('File-backed V2 passed: formatting persisted as Markdown, immediate archive flush, Undo, failed-write retention, external-edit protection and restart. Fixture: '+folder);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
