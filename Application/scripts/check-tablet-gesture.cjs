const {chromium,expect}=require('@playwright/test');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||chromium.executablePath()});
 try{
  const page=await browser.newPage({viewport:{width:1180,height:820},hasTouch:true});
  const cdp=await page.context().newCDPSession(page);
  await page.goto(process.env.TABLET_PREVIEW_URL||'http://127.0.0.1:44921');
  const task=page.locator('.card-open').filter({hasText:'Shape the first version'});
  await task.click({timeout:5000});
  const zone=page.getByLabel('Swipe area for closing the task panel');
  await expect(zone).toBeVisible({timeout:2000});
  const {x,y,width,height}=await zone.boundingBox();
  const touch=(type,count,dx=0,dy=0)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:Array.from({length:count},(_,i)=>({x:x+width/3+i*24+dx,y:y+height/2+dy,id:i+1}))});
  const swipe=async(count,dx,dy)=>{await touch('touchStart',count);await touch('touchMove',count,dx,dy);await touch('touchEnd',0);};
  const panel=page.getByRole('complementary',{name:'Task editor'});
  await swipe(1,90,0);await expect(panel).toBeVisible();
  await swipe(2,10,70);await expect(panel).toBeVisible();
  await page.getByLabel('Task title').fill('Draft saved by swipe');
  await swipe(2,100,0);await expect(panel).toBeHidden();
  await expect(page.locator('.card-open').filter({hasText:'Draft saved by swipe'})).toBeVisible();
  const native=await browser.newPage({viewport:{width:1180,height:820},hasTouch:true});
  await native.addInitScript(()=>{const task={id:'native-task',title:'Android back test',status:'todo',priority:'high',body:'body',revision:'1',order:0};window.dashboard={platform:'android',onBeforeClose:()=>()=>{},onBack(fn){window.pressAndroidBack=fn;return ()=>{};},async call(action){return {value:action==='list'?{folder:'Tablet',tasks:[task],groups:[],issues:[]}:action==='listAlerts'?[]:{}};}};});
  await native.goto(process.env.TABLET_PREVIEW_URL||'http://127.0.0.1:44921');
  await native.locator('.card-open').filter({hasText:'Android back test'}).click();
  await native.getByRole('button',{name:'New group',exact:true}).click();
  await expect(native.getByRole('dialog')).toBeVisible();
  await expect(native.evaluate(()=>window.pressAndroidBack())).resolves.toBe(false);
  await expect(native.getByRole('dialog')).toBeHidden();
  await expect(native.getByRole('complementary',{name:'Task editor'})).toBeVisible();
  await expect(native.evaluate(()=>window.pressAndroidBack())).resolves.toBe(false);
  await expect(native.getByRole('complementary',{name:'Task editor'})).toBeHidden();
  await expect(native.evaluate(()=>window.pressAndroidBack())).resolves.toBe(true);
  console.log('Two-finger swipe and Android Back save and close in the intended order.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
