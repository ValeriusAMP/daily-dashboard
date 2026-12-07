const {_electron}=require('@playwright/test');
const fs=require('node:fs/promises');const path=require('node:path');const assert=require('node:assert/strict');
const {Repository}=require('../electron/repository.cjs');
(async()=>{
 const root=path.resolve('.runtime/desktop-check');await fs.mkdir(root,{recursive:true});const vault=path.join(root,'vault-'+Date.now());const repo=await new Repository(vault).init();
 let task=await repo.create({title:'Desktop persistence check',priority:'high',body:'## Native Markdown\n\n- [ ] Parent\n  - [ ] Child\n\nNotes on disk.\n'});
 const data=path.join(root,'app-data-'+Date.now());await fs.mkdir(data,{recursive:true});await fs.writeFile(path.join(data,'workspace.json'),JSON.stringify({folder:vault}));
 let app=await _electron.launch({args:['.'],env:{...process.env,DASHBOARD_DATA:data,DASHBOARD_DEV:'0'}});let page=await app.firstWindow();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.getByText(task.title,{exact:true}).click();await page.getByLabel('Task title',{exact:true}).fill('Saved from Windows');await page.getByText('Saved to Markdown').waitFor();
 assert.equal((await repo.list()).tasks[0].title,'Saved from Windows');
 await page.getByLabel('Toggle checklist item').first().check();await page.getByText('Saved to Markdown').waitFor();assert.match((await repo.list()).tasks[0].body,/- \[x\] Parent/);
 await fs.appendFile(path.join(vault,'tasks',task.filename),'\nExternal change arrived.\n');await page.getByText('External change arrived.',{exact:false}).waitFor();
 await page.getByLabel('Task title',{exact:true}).fill('Unsaved local draft');await fs.appendFile(path.join(vault,'tasks',task.filename),'\nSecond external change.\n');await page.getByText('Review external change',{exact:true}).waitFor();assert.equal((await repo.list()).tasks[0].title,'Saved from Windows');await page.screenshot({path:'../docs/verification/screenshots/native-conflict.png'});
 await page.getByRole('button',{name:'Save draft as new task',exact:true}).click();await page.waitForTimeout(300);assert.equal((await repo.list()).tasks.length,2);
 await page.screenshot({path:'../docs/verification/screenshots/native-desktop.png'});assert.deepEqual(errors,[]);await app.close();
 app=await _electron.launch({args:['.'],env:{...process.env,DASHBOARD_DATA:data,DASHBOARD_DEV:'0'}});page=await app.firstWindow();await page.getByText('Saved from Windows',{exact:true}).waitFor();await page.getByText('Unsaved local draft (recovered)',{exact:true}).waitFor();await app.close();
 console.log('Native desktop passed: real file saves, nested checkbox, external reload, conflict preservation, recovery as new task, restart.');
})().catch(e=>{console.error(e);process.exit(1);});
