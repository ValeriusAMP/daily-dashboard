const {chromium,expect}=require('@playwright/test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const http=require('node:http');
const {Repository}=require('../electron/repository.cjs');

(async()=>{
 const folder=await fs.mkdtemp(path.join(os.tmpdir(),'dashboard-general-'));
 const repo=await new Repository(folder).init();
 const group=await repo.createGroup('Review group');
 const task=await repo.create({title:'Autosave sample',body:'Original',group_id:group.id});
 const root=path.resolve('dist');
 const server=http.createServer(async(req,res)=>{
  try{const file=path.resolve(root,'.'+(new URL(req.url,'http://localhost').pathname.replace(/^\/$/,'/index.html')));if(!file.startsWith(root+path.sep))throw Error();const data=await fs.readFile(file);res.setHeader('Content-Type',({'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.woff2':'font/woff2'}[path.extname(file)]||'application/octet-stream'));res.end(data);}catch{res.writeHead(404);res.end();}
 });
 let browser;
 try{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH||chromium.executablePath()});
  const page=await browser.newPage({viewport:{width:1300,height:900}});
  let interceptPoll,releasePoll,pollWaiting;
  await page.exposeFunction('repositoryBridge',async(action,...args)=>{try{
   if(action==='list'&&interceptPoll){interceptPoll=false;pollWaiting=true;await new Promise(resolve=>{releasePoll=resolve;});const read=fs.readFile;fs.readFile=async(file,...rest)=>{if(path.basename(String(file))===task.filename)throw Object.assign(Error('File briefly unavailable'),{code:'EBUSY'});return read(file,...rest);};try{return {value:await repo.list()};}finally{fs.readFile=read;}}
   if(action==='listAlerts')return {value:[]};
   if(action==='checkUpdates')return {value:null};
   if(!['list','settings','update','deleteGroup'].includes(action))throw Error('Unsupported action: '+action);
   return {value:await repo[action](...args)};
  }catch(e){return {error:e.message,code:e.code};}});
  await page.addInitScript(()=>{window.dashboard={call:(...args)=>window.repositoryBridge(...args)};window.saveAlerts=[];new MutationObserver(()=>{const alert=document.querySelector('.save-alert');if(alert)window.saveAlerts.push(alert.textContent);}).observe(document,{subtree:true,childList:true});});
  await page.goto('http://127.0.0.1:'+server.address().port);
  if(process.argv[2]==='group'){
   await page.getByLabel('Filter by group').selectOption(group.id);
   await page.getByRole('button',{name:'Delete group…',exact:true}).click({timeout:3500});
   await expect(page.getByRole('dialog')).toContainText('No group');
   await page.getByRole('button',{name:'Cancel',exact:true}).click();
   assert.equal((await repo.list()).groups.length,1);
   await page.getByRole('button',{name:'Delete group…',exact:true}).click();
   await page.getByRole('button',{name:'Delete group',exact:true}).click();
   await expect(page.getByLabel('Filter by group')).toHaveValue('all');
   await expect(page.getByRole('button',{name:'Autosave sample',exact:true})).toBeVisible();
   const list=await repo.list();assert.equal(list.groups.length,0);assert.equal(list.tasks[0].group_id,undefined);
  }else if(process.argv[2]==='updates'){
   const demo=await browser.newPage({viewport:{width:1300,height:900}});
   await demo.goto('http://127.0.0.1:'+server.address().port+'/?demo-updates=1');
   await demo.getByRole('button',{name:'Update',exact:true}).click({timeout:3500});
   await expect(demo.getByRole('dialog')).toContainText('Demonstration');
   await demo.getByRole('button',{name:'Simulate download',exact:true}).click();
   await expect(demo.getByRole('dialog')).toContainText('No software was downloaded');
  }else{
   await page.getByRole('button',{name:'Autosave sample',exact:true}).click();
   await page.getByTitle('Toggle Markdown source').click();
   interceptPoll=true;await expect.poll(()=>pollWaiting).toBe(true);
   await page.getByRole('textbox',{name:'Task Markdown document'}).fill('Newest edit');
   releasePoll();
   await expect.poll(async()=>(await repo.list()).tasks[0].body).toBe('Newest edit');
   await expect(page.getByText('Saved to Markdown',{exact:true})).toBeVisible();
   assert.deepEqual(await page.evaluate(()=>window.saveAlerts),[]);
  }
  console.log('General changes browser check passed:',process.argv[2]||'autosave');
 }finally{await browser?.close();await new Promise(resolve=>server.close(resolve));await fs.rm(folder,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
