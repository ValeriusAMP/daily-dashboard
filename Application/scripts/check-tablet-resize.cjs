const {chromium,expect}=require('@playwright/test');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||chromium.executablePath()});
 try{
  const page=await browser.newPage({viewport:{width:1180,height:820},hasTouch:true});
  const cdp=await page.context().newCDPSession(page);
  const url=process.env.TABLET_PREVIEW_URL||'http://127.0.0.1:44921';
  await page.goto(url);
  if(process.argv.includes('--scroll-isolation')){
   await page.getByRole('button',{name:'New group',exact:true}).click();
   await page.getByLabel('Group name').fill('Normal preview group');
   await page.getByRole('button',{name:'Create group',exact:true}).click();
   await expect(page.locator('option',{hasText:'Normal preview group'})).toHaveCount(1);
   const probe=new URL(url);probe.searchParams.set('scroll-test','normal');
   await page.goto(probe.href);
   await expect(page.locator('.task-card')).toHaveCount(216);
   await expect(page.locator('option',{hasText:'Normal preview group'})).toHaveCount(0);
   console.log('Scroll fixture does not share the normal preview group registry.');return;
  }
  const task=page.locator('.card-open').filter({hasText:'Shape the first version'});
  await task.click({timeout:5000});
  const grip=page.getByRole('separator',{name:'Resize editor'}),panel=page.locator('.editor-panel');
  await expect(grip).toBeVisible({timeout:2000});
  const before=(await panel.boundingBox()).width,{x,y,width,height}=await grip.boundingBox();
  const touch=(type,offset=0)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'||type==='touchCancel'?[]:[{x:x+width/2+offset,y:y+height/2,id:1}]});
  await touch('touchStart');await touch('touchMove',-85);await touch('touchEnd');
  await expect.poll(async()=>(await panel.boundingBox()).width).toBeGreaterThan(before+60);
  const saved=(await panel.boundingBox()).width;
  await page.reload();await task.click();
  await expect.poll(async()=>Math.abs((await panel.boundingBox()).width-saved)).toBeLessThan(2);
  await page.setViewportSize({width:960,height:720});
  await expect.poll(async()=>(await panel.boundingBox()).width).toBeLessThan(saved);
  await grip.tap();
  await grip.press('ArrowLeft');
  await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('vc-demo-settings')).panelWidth)).toBe(saved);
  await page.setViewportSize({width:1180,height:820});
  await page.reload();await task.click();
  await expect.poll(async()=>Math.abs((await panel.boundingBox()).width-saved)).toBeLessThan(2);
  await page.setViewportSize({width:820,height:1180});
  await expect(grip).toBeHidden();await expect.poll(async()=>(await panel.boundingBox()).width).toBeGreaterThan(800);
  if(process.env.DESKTOP_PREVIEW_URL){
   await page.addInitScript(()=>{window.dashboard={platform:'windows',call:async action=>({value:action==='list'?{folder:'Test',tasks:[{id:'desk',title:'Desktop test',body:'test',status:'todo',priority:'high',order:0,revision:'1'}],groups:[],issues:[]}:action==='listAlerts'?[]:{panelWidth:700}})};});
   await page.setViewportSize({width:1000,height:720});await page.goto(process.env.DESKTOP_PREVIEW_URL);
   await page.locator('.card-open').filter({hasText:'Desktop test'}).click();
   await expect(panel).toBeVisible();await expect(grip).toBeHidden();
  }
  console.log('Tablet touch resizing, saved width, and portrait layout passed.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
