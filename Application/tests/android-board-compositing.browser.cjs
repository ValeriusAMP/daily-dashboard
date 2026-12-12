const {test}=require('node:test');
const {chromium,expect}=require('@playwright/test');
const path=require('node:path');

test('Android board cards avoid backdrop surfaces but keep their glass gradients in both themes',async t=>{
 const {createServer}=await import('vite');
 const vite=await createServer({root:path.resolve(__dirname,'..'),server:{host:'127.0.0.1',port:0,strictPort:false,hmr:false,watch:null}});
 t.after(()=>vite.close());await vite.listen();
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||chromium.executablePath()});
 t.after(()=>browser.close());
 for(const platform of ['android','windows']){
  const page=await browser.newPage({viewport:{width:1180,height:820},hasTouch:platform==='android'});
  await page.addInitScript(platform=>{
   window.dashboard={platform,call:async action=>({value:action==='list'?{folder:'Fixture',tasks:[{id:'smoke',title:'Scroll card',status:'todo',priority:'low',body:'Demo',order:1,revision:'1'}],groups:[],issues:[]}:action==='listAlerts'?[]:action==='settings'?{}:null})};
  },platform);
  await page.goto(vite.resolvedUrls.local[0]);
  const card=page.locator('.board-scroll .task-card');
  await expect(card).toBeVisible();
  const filter=platform==='android'?'none':/blur/;
  for(const theme of ['dark','light']){
   if(theme==='light')await page.getByRole('button',{name:'Switch to light mode'}).click();
   await expect(card).toHaveCSS('backdrop-filter',filter);
   await expect(card).toHaveCSS('background-image',/linear-gradient/);
  }
  await card.getByRole('button',{name:'Scroll card',exact:true}).click();
  await expect(card).toHaveClass(/selected/);
  await expect(card).toHaveCSS('background-image',/200, 16, 46/);
  await expect(card).toHaveCSS('backdrop-filter',filter);
  await page.close();
 }
});
