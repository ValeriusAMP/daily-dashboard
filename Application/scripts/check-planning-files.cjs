const {chromium,expect}=require('@playwright/test');
const fs=require('node:fs/promises');
const path=require('node:path');
const http=require('node:http');
const assert=require('node:assert/strict');
const {Repository}=require('../electron/repository.cjs');
(async()=>{
 const folder=await fs.mkdtemp(path.resolve('.runtime/planning-files-'));let repo=await new Repository(folder).init();
 const server=http.createServer(async(req,res)=>{
  try{const root=path.resolve('dist'),file=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]==='/'?'/index.html':req.url.split('?')[0]));if(!file.startsWith(root+path.sep))throw Error('Invalid path');const data=await fs.readFile(file);res.setHeader('Content-Type',({'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.woff2':'font/woff2'}[path.extname(file)]||'application/octet-stream'));res.end(data);}catch{res.writeHead(404);res.end();}
 });await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({channel:'msedge',headless:true}),page=await browser.newPage({viewport:{width:1500,height:980}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.exposeFunction('repositoryBridge',async(action,...args)=>{try{
  const functions={list:()=>repo.list(...args),settings:()=>repo.settings(...args),create:()=>repo.create(...args),update:()=>repo.update(...args),createGroup:()=>repo.createGroup(...args),remove:()=>repo.remove(...args),restore:()=>repo.restore(...args),exportArchive:()=>repo.exportArchive(path.join(folder,'archive.json'))};
  if(!functions[action])throw Error('Unsupported bridge action');return {value:await functions[action]()};
 }catch(e){return {error:e.message,code:e.code};}});
 await page.addInitScript(()=>{window.dashboard={call:(...args)=>window.repositoryBridge(...args)};});
 try{
  await page.goto('http://127.0.0.1:'+server.address().port);await expect(page.locator('.preview-banner')).toHaveCount(0);
  await page.getByRole('button',{name:'New group',exact:true}).click();await page.getByLabel('Group name').fill('Stakeholder Engagement');await page.getByRole('button',{name:'Create group',exact:true}).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);await expect(page.getByLabel('Filter by group')).not.toHaveValue('all');const groupId=await page.getByLabel('Filter by group').inputValue();assert.ok((await repo.list()).groups.some(g=>g.id===groupId));
  await page.getByRole('button',{name:'New task',exact:true}).click();await page.getByLabel('New task title').fill('Desktop weekly review');await page.getByRole('button',{name:'Create task',exact:true}).click();await page.getByTitle('Toggle Markdown source').click();
  await page.getByRole('textbox',{name:'Task Markdown document'}).fill('- [x] Prepare materials\n\nNotes from authority XX.');
  await page.getByRole('button',{name:'Repeat settings',exact:true}).click();await page.getByLabel('Recurring task starting content').fill('## Review\n\n- [x] Prepare materials');await page.getByRole('button',{name:'Save repeat settings',exact:true}).click();await page.getByText('Saved to Markdown',{exact:true}).waitFor();
  const original=(await repo.list()).tasks[0];assert.equal(original.group_id,groupId);assert.ok(original.recurrence.series_id);assert.match(await fs.readFile(path.join(folder,'tasks',original.filename),'utf8'),/group_name: Stakeholder Engagement/);
  await page.locator('.properties select').first().selectOption('done');await expect(page.locator('.task-card')).toHaveCount(2);
  const tasks=(await repo.list()).tasks,finished=tasks.find(t=>t.id===original.id),next=tasks.find(t=>t.id!==original.id);assert.equal(finished.status,'done');assert.ok(finished.body.includes('authority XX'));assert.equal(next.body,'## Review\n\n- [ ] Prepare materials');assert.equal(next.group_id,groupId);assert.equal(finished.recurrence_next_id,next.id);assert.equal(next.recurrence_previous_id,finished.id);
  await page.getByRole('button',{name:'Open next occurrence',exact:false}).click();await expect(page.getByLabel('Deadline',{exact:true})).toHaveValue(next.due);await page.getByTitle('Close editor',{exact:true}).click();
  repo=await new Repository(folder).init();await page.reload();await expect(page.locator('.task-card')).toHaveCount(2);await page.getByLabel('Filter by group').selectOption(groupId);
  await page.getByLabel('Medium priority, Done',{exact:true}).locator('.card-archive').click();await page.locator('nav').getByRole('button',{name:/Archive/}).click();await page.getByRole('button',{name:'Export JSON',exact:true}).click();await page.locator('.export-receipt').waitFor();
  const exported=JSON.parse(await fs.readFile(path.join(folder,'archive.json'),'utf8'));assert.equal(exported.tasks[0].group_name,'Stakeholder Engagement');assert.equal(exported.tasks[0].recurrence_next_id,next.id);assert.ok(exported.tasks[0].markdown.includes('Notes from authority XX.'));assert.equal((await repo.list()).tasks.length,1);assert.equal((await repo.list(true)).tasks.length,1);
  await page.locator('nav').getByRole('button',{name:/Board/}).click();await page.locator('.card-archive').click();await expect(page.locator('.task-card')).toHaveCount(0);await expect(page.getByLabel('Filter by group').locator('option').filter({hasText:'Stakeholder Engagement'})).toHaveCount(1);
  assert.deepEqual(errors,[]);await page.screenshot({path:'../docs/verification/screenshots/v1.2-file-backed.png'});console.log('Production renderer + real Markdown passed: native group creation/assignment, recurrence settings, completion pair, fresh template, history, restart, export/Recovery and empty group persistence. Fixture: '+folder);
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(e=>{console.error(e);process.exit(1);});
