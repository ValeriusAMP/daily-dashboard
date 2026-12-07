const {chromium,expect}=require('@playwright/test');
const assert=require('node:assert/strict');
const longName='Stakeholder Engagement — Authorities and Associations — Regional Coordination';
const unbroken='StakeholderEngagement'.repeat(4).slice(0,80);
async function layoutProblems(page){return page.evaluate(()=>{
 const problems=[],rect=el=>el.getBoundingClientRect();
 const visible=el=>{const r=rect(el);return r.width>0&&r.height>0;};
 const within=(a,b)=>a.left>=b.left-1&&a.right<=b.right+1&&a.top>=b.top-1&&a.bottom<=b.bottom+1;
 const overlap=(a,b)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1;
 for(const bar of document.querySelectorAll('.group-filter-bar')){
  if(!visible(bar))continue;const items=[...bar.children].filter(visible);
  for(const item of items)if(!within(rect(item),rect(bar)))problems.push('Filter item exceeds toolbar: '+item.innerText);
  for(let i=0;i<items.length;i++)for(let j=i+1;j<items.length;j++)if(overlap(rect(items[i]),rect(items[j])))problems.push('Filter controls overlap');
  const heading=document.querySelector('.page-heading'),board=document.querySelector('.board-scroll,.list-view');
  if(heading&&overlap(rect(bar),rect(heading)))problems.push('Filter overlaps headline');
  if(board&&overlap(rect(bar),rect(board)))problems.push('Filter overlaps board/list');
 }
 for(const card of document.querySelectorAll('.task-card,.result-row')){
  const title=card.querySelector('.card-title');if(title&&title.textContent.length>10&&rect(title).width<50)problems.push('Task title squeezed into a narrow strip');
  for(const badge of card.querySelectorAll('.group-badge,.repeat-badge')){
   if(!within(rect(badge),rect(card)))problems.push('Badge exceeds card: '+badge.innerText);
   for(const control of card.querySelectorAll('.card-open,.card-archive,.result-open,.row-archive'))if(overlap(rect(badge),rect(control)))problems.push('Badge overlaps card action: '+badge.innerText);
   const text=document.createTreeWalker(badge,NodeFilter.SHOW_TEXT);for(let node=text.nextNode();node;node=text.nextNode()){const range=document.createRange();range.selectNode(node);for(const textRect of range.getClientRects())if(!within(textRect,rect(badge)))problems.push('Group text exceeds its badge: '+badge.innerText);}
  }
 }
 for(const row of document.querySelectorAll('.planning-properties>label,.repeat-property')){
  if(!visible(row))continue;for(const child of row.children)if(!within(rect(child),rect(row)))problems.push('Editor group/repeat control exceeds row');
 }
 if(document.documentElement.scrollWidth>innerWidth)problems.push('Document overflows viewport');
 return problems;
});}
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true});const page=await browser.newPage({viewport:{width:1500,height:980}}),errors=[];page.on('pageerror',error=>errors.push(error.message));
 await page.addInitScript(({longName,unbroken})=>{
  if(!localStorage.getItem('vc-demo-tasks')){
   const groups=[{id:'long',name:longName},{id:'word',name:unbroken}];localStorage.setItem('vc-demo-settings',JSON.stringify({groups}));
   localStorage.setItem('vc-demo-tasks',JSON.stringify(groups.map((g,i)=>({id:g.id,title:i?'Task in another group':'A task with a long title that wraps over several lines',status:'todo',priority:'medium',due:'2027-01-04',order:i,archived:false,body:'- [ ] Review\n',group_id:g.id,revision:'initial',recurrence:{frequency:'weekly',weekdays:[0,1,2,3,4,5,6],series_id:g.id,template:'- [ ] Review'}}))));
  }
 },{longName,unbroken});
 try{
  await page.goto('http://127.0.0.1:5173');await page.getByLabel('Filter by group').waitFor();
  const created=[];
  for(const name of ['A new group','Authorities and Associations — International Stakeholder Engagement Coordination','政府协会及市场监管机构'.repeat(5)]){
   await page.getByRole('button',{name:'New group',exact:true}).click();await page.getByLabel('Group name').fill(name);await page.getByRole('button',{name:'Create group',exact:true}).click();await expect(page.getByRole('dialog')).toHaveCount(0);created.push(await page.getByLabel('Filter by group').inputValue());
   const problems=await layoutProblems(page);assert.deepEqual(problems,[],`After creating ${name}`);
  }
  for(const width of [1500,1100,980,900,820,801,800,640,520,430,421,420,390,320]){
   await page.setViewportSize({width,height:980});
   for(const id of ['all','long','word',...created,'ungrouped','all']){
    await page.getByLabel('Filter by group').selectOption(id);
    const problems=await layoutProblems(page);if(problems.length){await page.screenshot({path:'../docs/verification/screenshots/group-layout-failure.png'});throw Error(`Width ${width}, filter ${id}: ${problems.join('; ')}`);}
   }
   if(width>800){
    await page.locator('.card-open').first().click();
    const divider=page.getByRole('separator',{name:'Resize editor'});await divider.focus();for(let i=0;i<35;i++)await divider.press('ArrowLeft');
    await page.getByLabel('Task group').selectOption('word');await page.getByText('Saved to Markdown',{exact:true}).waitFor();
    const problems=await layoutProblems(page);if(problems.length){await page.screenshot({path:'../docs/verification/screenshots/group-layout-failure.png'});throw Error(`Width ${width}, expanded side panel: ${problems.join('; ')}`);}
    if(width===900)await page.screenshot({path:'../docs/verification/screenshots/group-layout-wide-editor.png'});
    await page.getByTitle('Close editor',{exact:true}).click();
   }
  }
  // Creating a group from inside the editor must not stack or duplicate its controls.
  await page.setViewportSize({width:980,height:980});await page.locator('.card-open').first().click();await page.getByLabel('Task group').selectOption('__new__');await page.getByLabel('Group name').fill('New editor group with a deliberately long name for checking layout');await page.getByRole('button',{name:'Create group',exact:true}).click();await page.getByText('Saved to Markdown',{exact:true}).waitFor();assert.deepEqual(await layoutProblems(page),[]);await page.getByTitle('Close editor',{exact:true}).click();
  // Search results and archived cards use the same badges, with their own actions.
  await page.getByLabel('Search tasks',{exact:true}).fill('Task');await expect(page.locator('.result-row')).toHaveCount(2);assert.deepEqual(await layoutProblems(page),[]);await page.getByTitle('Clear search').click();
  await page.locator('.task-card').first().locator('.card-archive').click();await page.locator('nav').getByRole('button',{name:/Archive/}).click();await expect(page.locator('.result-row')).toHaveCount(1);assert.deepEqual(await layoutProblems(page),[]);
  await page.locator('nav').getByRole('button',{name:/Board/}).click();await page.getByTitle('Switch to light mode').click();
  for(const width of [1500,900,420,320]){await page.setViewportSize({width,height:980});for(const id of ['all','word',created[1],created[2],'all']){await page.getByLabel('Filter by group').selectOption(id);assert.deepEqual(await layoutProblems(page),[],`Light mode ${width}, ${id}`);}}
  await page.locator('.toast').waitFor({state:'hidden'});await page.setViewportSize({width:1500,height:980});await page.screenshot({path:'../docs/verification/screenshots/group-layout-light.png'});await page.setViewportSize({width:390,height:844});await page.screenshot({path:'../docs/verification/screenshots/group-layout-narrow.png'});
  assert.deepEqual(errors,[]);console.log('Group layout passed: long/unbroken names, badges, all/empty/group filters and wide side panels from 320 to 1500px.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exit(1);});
