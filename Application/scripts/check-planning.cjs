const {chromium,expect}=require('@playwright/test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const title='Weekly stakeholder review';
const cards=(page,name)=>page.locator('.task-card').filter({has:page.locator('.card-title').filter({hasText:new RegExp('^'+name+'$')})});
async function readTasks(page){return page.evaluate(()=>JSON.parse(localStorage.getItem('vc-demo-tasks')));}
async function dragCard(page,source,target){
 // Begin the drag on the source before scrolling its destination into view.
 // Otherwise a one-step synthetic gesture can scroll a different card under
 // the initial pointer position before Chromium dispatches dragstart.
 await source.scrollIntoViewIfNeeded();let box=await source.boundingBox();const x=box.x+box.width/2,y=box.y+box.height/2;
 await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+10,y,{steps:3});
 await target.scrollIntoViewIfNeeded();box=await target.boundingBox();await page.mouse.move(box.x+box.width/2,box.y+box.height/2,{steps:8});await page.mouse.up();
}

(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true});
 const page=await browser.newPage({viewport:{width:1500,height:980},timezoneId:'Asia/Shanghai'}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.clock.setFixedTime(new Date('2026-11-09T10:00:00+08:00'));
 try{
  await page.goto('http://127.0.0.1:5173');await page.getByText('AI Projects',{exact:true}).waitFor();
  const filter=page.getByLabel('Filter by group'),groupName='Stakeholder Engagement';
  await page.getByRole('button',{name:'New group',exact:true}).click();await page.getByLabel('Group name').fill(groupName);await page.getByRole('button',{name:'Create group',exact:true}).click();await expect(page.locator('.task-card')).toHaveCount(0);
  const groupId=await filter.inputValue();assert.notEqual(groupId,'all');
  async function createTask(name,body){
   await page.getByRole('button',{name:'New task',exact:true}).click();await page.getByLabel('New task title').fill(name);await page.getByRole('button',{name:'Create task',exact:true}).click();await expect(page.getByLabel('Task title',{exact:true})).toHaveValue(name);await expect(page.getByLabel('Task group')).toHaveValue(groupId);
   if(body){await page.getByTitle('Toggle Markdown source').click();await page.getByRole('textbox',{name:'Task Markdown document'}).fill(body);}
  }
  await createTask('Market Surveillance Authority XX','- [ ] Prepare presentation\n- [ ] Prepare scripts\n- [ ] Prepare assessment');await page.getByTitle('Close editor',{exact:true}).click();
  await createTask('Industry Association YY','- [ ] Arrange meeting');await page.getByTitle('Close editor',{exact:true}).click();
  await dragCard(page,cards(page,'Market Surveillance Authority XX'),page.getByLabel('Low priority, Doing',{exact:true}));await expect(page.getByLabel('Low priority, Doing',{exact:true}).locator('.card-title')).toHaveText('Market Surveillance Authority XX');await expect(page.getByLabel('Medium priority, To do',{exact:true}).locator('.card-title')).toHaveText('Industry Association YY');
  await page.getByRole('button',{name:'Clear filter',exact:false}).click();await cards(page,'Industry Association YY').getByRole('button',{name:groupName,exact:true}).click();await expect(filter).toHaveValue(groupId);await expect(page.locator('.task-card')).toHaveCount(2);
  await cards(page,'Market Surveillance Authority XX').getByRole('button',{name:'Archive Market Surveillance Authority XX',exact:true}).click();await expect(page.locator('.task-card')).toHaveCount(1);await expect(filter.locator('option').filter({hasText:groupName})).toHaveCount(1);
  await createTask(title,'- [x] Review upcoming meetings\n- [x] Prepare materials\n\nThis week: discussed policy with authority XX.');
  await page.getByRole('button',{name:'Repeat settings',exact:true}).click();await expect(page.getByRole('button',{name:'Monday',exact:true})).toHaveAttribute('aria-pressed','true');
  await expect(page.getByLabel('Recurring task starting content')).not.toHaveValue(/This week/);
  await page.getByLabel('Current occurrence deadline').fill('2026-11-09');await page.getByLabel('Recurring task starting content').fill('## Weekly preparation\n\n- [x] Review upcoming meetings\n- [X] Prepare materials');await page.screenshot({path:'../docs/verification/screenshots/planning-repeat-dark.png'});await page.getByRole('button',{name:'Save repeat settings',exact:true}).click();await page.getByText('Saved to Markdown',{exact:true}).waitFor();
  await page.locator('.properties select').first().selectOption('done');await expect(cards(page,title)).toHaveCount(2);await page.getByRole('button',{name:'Open next occurrence',exact:false}).waitFor();
  let tasks=await readTasks(page),finished=tasks.find(t=>t.title===title&&t.status==='done'),next=tasks.find(t=>t.title===title&&t.status==='todo');
  assert.equal(finished.due,'2026-11-09');assert.ok(finished.body.includes('This week'));assert.ok(next.body.includes('- [ ] Prepare materials'));assert.ok(!next.body.includes('This week'));assert.equal(next.due,'2026-11-16');assert.equal(next.group_id,groupId);assert.equal(finished.recurrence_next_id,next.id);
  await page.getByRole('button',{name:'Open next occurrence',exact:false}).click();await expect(page.getByLabel('Deadline',{exact:true})).toHaveValue('2026-11-16');await page.getByTitle('Toggle Markdown source').click();await expect(page.getByRole('textbox',{name:'Task Markdown document'})).toContainText('- [ ] Prepare materials');await page.getByRole('textbox',{name:'Task Markdown document'}).fill(next.body+'\n\nNext occurrence notes');await page.getByTitle('Close editor',{exact:true}).click();
  await page.screenshot({path:'../docs/verification/screenshots/planning-board-dark.png'});
  const doneCell=page.getByLabel('Medium priority, Done',{exact:true}),doingCell=page.getByLabel('Medium priority, Doing',{exact:true});
  await dragCard(page,cards(page,title).filter({has:page.locator('.repeat-badge').filter({hasText:'Repeated'})}),doingCell);await expect(doingCell.locator('.card-title').filter({hasText:title})).toHaveCount(1);await dragCard(page,doingCell.locator('.task-card').filter({hasText:title}),doneCell);await expect(cards(page,title)).toHaveCount(2);
  tasks=await readTasks(page);assert.equal(tasks.filter(t=>t.title===title).length,2);assert.ok(tasks.find(t=>t.id===next.id).body.includes('Next occurrence notes'));
  await doneCell.getByRole('button',{name:`Archive ${title}`,exact:true}).click();await expect(cards(page,title)).toHaveCount(1);
  await page.reload();await filter.selectOption(groupId);await expect(cards(page,title)).toHaveCount(1);
  await page.locator('nav').getByRole('button',{name:/Archive/}).click();await expect(page.locator('.result-title').filter({hasText:title})).toHaveCount(1);
  // Export retains group names, series identities and occurrence-specific notes.
  await page.evaluate(()=>{window.showSaveFilePicker=async()=>({name:'planning.json',createWritable:async()=>({write:async text=>window.planningExport=text,close:async()=>{},abort:async()=>{}}),getFile:async()=>({text:async()=>window.planningExport})});});
  await page.getByRole('button',{name:'Export JSON',exact:true}).click();await page.locator('.export-receipt').waitFor();const exported=await page.evaluate(()=>JSON.parse(window.planningExport));const record=exported.tasks.find(t=>t.id===finished.id);assert.equal(record.group_name,groupName);assert.ok(record.body.includes('This week'));assert.equal(record.recurrence_next_id,next.id);
  await expect(page.locator('.result-row')).toHaveCount(0);await expect(filter.locator('option').filter({hasText:groupName})).toHaveCount(1);
  await page.locator('nav').getByRole('button',{name:/Board/}).click();await cards(page,title).locator('.card-open').click();await page.getByRole('button',{name:'Repeat settings',exact:true}).click();await page.getByRole('button',{name:'Stop repeating',exact:true}).click();await page.locator('.properties select').first().selectOption('done');await page.getByText('Saved to Markdown',{exact:true}).waitFor();assert.equal((await readTasks(page)).filter(t=>t.title===title).length,2);
  await page.getByTitle('Close editor',{exact:true}).click();await page.getByTitle('Switch to light mode').click();await page.screenshot({path:'../docs/verification/screenshots/planning-board-light.png'});
  await page.getByRole('button',{name:'New group',exact:true}).click();await page.getByLabel('Group name').fill('Empty group');await page.getByRole('button',{name:'Create group',exact:true}).click();await expect(page.locator('.task-card')).toHaveCount(0);await page.reload();await expect(filter.locator('option').filter({hasText:'Empty group'})).toHaveCount(1);
  await page.getByRole('button',{name:'New group',exact:true}).click();await page.getByLabel('Group name').fill('  stakeholder engagement  ');await page.getByRole('button',{name:'Create group',exact:true}).click();await expect(page.getByRole('alert')).toContainText('already exists');await page.keyboard.press('Escape');
  // Group creation from the editor and multi-weekday validation work without losing its draft.
  await filter.selectOption(groupId);await cards(page,'Industry Association YY').locator('.card-open').click();await page.getByLabel('Task group').selectOption('__new__');await page.getByLabel('Group name').fill('Associations');await page.getByRole('button',{name:'Create group',exact:true}).click();await expect(page.getByLabel('Task group').locator('option:checked')).toHaveText('Associations');await page.getByText('Saved to Markdown',{exact:true}).waitFor();await page.getByRole('button',{name:'Repeat settings',exact:true}).click();
  await page.getByRole('button',{name:'Monday',exact:true}).click();await page.getByRole('button',{name:'Save repeat settings',exact:true}).click();await expect(page.getByRole('alert')).toContainText('at least one weekday');await page.getByRole('button',{name:'Monday',exact:true}).click();await page.getByRole('button',{name:'Thursday',exact:true}).click();await page.getByRole('button',{name:'Save repeat settings',exact:true}).click();await page.getByText('Saved to Markdown',{exact:true}).waitFor();const association=(await readTasks(page)).find(t=>t.title==='Industry Association YY');assert.deepEqual(association.recurrence.weekdays,[1,4]);
  await page.getByRole('button',{name:'Repeat settings',exact:true}).click();await page.setViewportSize({width:390,height:844});await page.screenshot({path:'../docs/verification/screenshots/planning-repeat-narrow.png'});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);await page.keyboard.press('Escape');await page.getByTitle('Close editor',{exact:true}).click();
  await page.setViewportSize({width:390,height:844});await page.screenshot({path:'../docs/verification/screenshots/planning-narrow.png'});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(errors,[]);
  // A quota failure cannot save Done without also saving its successor.
  const failure=await browser.newPage({viewport:{width:1500,height:980}});
  await failure.addInitScript(()=>{
   if(!localStorage.getItem('vc-demo-tasks'))localStorage.setItem('vc-demo-tasks',JSON.stringify([{id:'failure',title:'Repeat safely',status:'todo',priority:'medium',body:'This week notes',order:1000,archived:false,revision:'start',due:'2026-11-09',recurrence:{frequency:'weekly',weekdays:[1],series_id:'safe',template:'- [x] Check'}}]));
   window.failTaskWrite=true;const set=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(window.failTaskWrite&&key==='vc-demo-tasks')throw Error('Simulated storage full');return set.call(this,key,value);};
  });
  await failure.goto('http://127.0.0.1:5173');await dragCard(failure,cards(failure,'Repeat safely'),failure.getByLabel('Medium priority, Done',{exact:true}));await expect(failure.getByRole('alert')).toContainText('Simulated storage full');assert.equal((await readTasks(failure))[0].status,'todo');assert.equal((await readTasks(failure)).length,1);await expect(failure.getByLabel('Medium priority, To do',{exact:true}).locator('.task-card')).toHaveCount(1);
  await failure.evaluate(()=>window.failTaskWrite=false);await dragCard(failure,cards(failure,'Repeat safely'),failure.getByLabel('Medium priority, Done',{exact:true}));await expect(cards(failure,'Repeat safely')).toHaveCount(2);assert.equal((await readTasks(failure)).length,2);await failure.close();
  console.log('Groups/recurrence UI passed: persistent/empty groups, inheritance, badges/filter, independent moves/archive, template-only next occurrence, fixed weekdays, no duplicates, history/export, stop repeat, storage-failure atomicity, reload and light/narrow layouts.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
