const assert=require('node:assert/strict');
const {chromium,expect}=require('@playwright/test');
(async()=>{
 const {createServer}=await import('vite'); const server=await createServer({server:{host:'127.0.0.1',port:0,strictPort:false}}); let browser;
 try{
 await server.listen();browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
 const page=await browser.newPage({viewport:{width:1180,height:820}});page.setDefaultTimeout(2500);
 await page.goto(process.env.PREVIEW_URL||server.resolvedUrls.local[0],{timeout:20000,waitUntil:'domcontentloaded'});
 const brand=page.getByRole('button',{name:'Change dashboard logo'});
 await page.getByRole('button',{name:'Workspace menu'}).click();
 await page.getByRole('button',{name:'Personalization',exact:true}).click();
 await page.getByRole('button',{name:'Ocean',exact:true}).click();
 await expect(page.locator('html')).toHaveAttribute('data-accent','ocean');
 await page.getByRole('button',{name:'Close Personalization'}).click();
 await page.getByRole('button',{name:'New task',exact:true}).click();
 await expect.poll(()=>page.locator('.new-task-dialog input').evaluate(el=>getComputedStyle(el).borderBottomColor)).toMatch(/rgba?\(85, 166, 245[,)]/);
 await page.keyboard.press('Escape');
 await brand.click();
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGMAAQAABQABDQottAAAAABJRU5ErkJggg==','base64');
 await page.getByLabel('Upload logo').setInputFiles({name:'logo.png',mimeType:'image/png',buffer:png});
 await expect(brand.locator('img')).toHaveAttribute('src',/^data:image\/png/);
 await expect.poll(()=>brand.locator('img').evaluate(el=>[el.naturalWidth,el.naturalHeight])).toEqual([192,192]);
 await page.reload();
 await expect(page.locator('html')).toHaveAttribute('data-accent','ocean');
 await expect(brand.locator('img')).toHaveAttribute('src',/^data:image\/png/);
 await brand.click();await page.getByRole('button',{name:'Use original logo'}).click();
 await expect(brand.locator('img')).not.toHaveAttribute('src',/^data:/);
 assert.ok(await page.locator('.brand-logo img').evaluate(el=>el.complete&&el.naturalWidth>0));
 console.log('Appearance passed: accent and custom logo persist, original logo restores.');
 }finally{await browser?.close();await server.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
