const { test, before, after } = require('node:test');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { chromium, expect } = require('@playwright/test');

const servers=[];
let browser, url, scratch;
async function serve(mode) {
  const { createServer } = await import('vite');
  const server = await createServer({root:path.resolve(__dirname,'..'),mode,cacheDir:path.join(scratch,mode),
    server:{host:'127.0.0.1',port:0,strictPort:false,hmr:false,watch:null}});
  servers.push(server);
  await server.listen();
  return server.resolvedUrls.local[0];
}
before(async () => {
  scratch=await fs.mkdtemp(path.join(os.tmpdir(),'tablet-formatting-'));
  url=process.env.TABLET_FORMAT_TEST_URL||await serve('tablet');
  browser = await chromium.launch({executablePath:process.env.CHROME_PATH||chromium.executablePath()});
});
after(async () => {
  await browser?.close();
  await Promise.all(servers.map(server=>server.close()));
  if(scratch)await fs.rm(scratch,{recursive:true,force:true});
});

async function openEditor(t,target=url) {
  const page = await browser.newPage({viewport:{width:1180,height:820},hasTouch:true});
  t.after(() => page.close());
  await page.goto(target);
  await page.locator('.card-open').filter({hasText:'Shape the first version'}).click({timeout:5000});
  await page.getByTitle('Toggle Markdown source').click();
  const editor = page.getByRole('textbox',{name:'Task Markdown document'});
  await editor.fill('alpha beta');
  await editor.press('Home');
  await editor.press('Control+Shift+ArrowRight');
  await expect.poll(() => page.evaluate(() => getSelection().toString())).toBe('alpha');
  return {page,editor,trigger:page.getByRole('button',{name:'Format Markdown'})};
}

test('tap opens linear categories and Bold wraps only the selected text', async t => {
  const {page,editor,trigger} = await openEditor(t);
  await trigger.tap({timeout:2000});
  const menu = page.getByRole('group',{name:'Formatting list'});
  await menu.getByRole('button',{name:'Style',exact:true}).tap();
  await menu.getByRole('button',{name:'Bold',exact:true}).tap();
  await expect(editor).toHaveText('**alpha** beta');
  await expect(menu).toBeHidden();
  await expect.poll(() => page.evaluate(() => getSelection().toString())).toBe('alpha');
});

test('holding text, sliding through two rings, and releasing applies exactly one command', async t => {
  const {page,editor}=await openEditor(t);
  const cdp=await page.context().newCDPSession(page);
  const origin=await editor.evaluate(()=>{const r=getSelection().getRangeAt(0).getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};});
  const touch=(type,p)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:p?[{...p,id:1}]:[]});
  const wheel=page.locator('.inline-format-wheel');
  const center=async locator=>{const r=await locator.boundingBox();return {x:r.x+r.width/2,y:r.y+r.height/2};};
  await touch('touchStart',origin);
  await expect(wheel).toBeVisible({timeout:1800});
  await expect(wheel.locator('path[data-wheel-ring="category"]')).toHaveCount(5);
  await touch('touchMove',await center(wheel.getByText('Style',{exact:true})));
  const bold=wheel.getByText('Bold',{exact:true});
  await expect(bold).toBeVisible();
  await touch('touchMove',await center(bold));
  await expect(bold).toHaveAttribute('data-highlight','true');
  await expect(wheel.locator('path[data-wheel-ring="command"][data-highlight="true"]')).toHaveCount(1);
  await expect(editor).toHaveText('alpha beta');
  await touch('touchEnd');
  await expect(wheel).toBeHidden();
  await expect(editor).toHaveText('**alpha** beta');
  await touch('touchStart',origin);
  await expect(wheel).toBeVisible();
  await touch('touchMove',await center(wheel.getByText('Style',{exact:true})));
  const first=await center(wheel.getByText('Bold',{exact:true})),second=await center(wheel.getByText('Italic',{exact:true}));
  await touch('touchMove',first);
  await expect(wheel.getByText('Bold',{exact:true})).toHaveAttribute('data-highlight','true');
  const pivot=await wheel.boundingBox();
  const dx=(first.x+second.x)/2-pivot.x,dy=(first.y+second.y)/2-pivot.y;
  const outerRadius=Math.hypot(first.x-pivot.x,first.y-pivot.y),midRadius=Math.hypot(dx,dy);
  await touch('touchMove',{x:pivot.x+dx*outerRadius/midRadius,y:pivot.y+dy*outerRadius/midRadius});
  await expect(wheel.locator('path[data-wheel-ring="command"][data-highlight="true"]')).toHaveCount(0);
  await touch('touchEnd');
  await expect(wheel).toBeHidden();
  await expect(editor).toHaveText('**alpha** beta');
});

test('keyboard activation opens the list and Escape returns focus to the trigger', async t => {
  const {page,trigger}=await openEditor(t);
  await trigger.press('Enter');
  const menu=page.getByRole('group',{name:'Formatting list'});
  const style=menu.getByRole('button',{name:'Style',exact:true});
  await expect(style).toBeFocused();
  await style.press('Enter');
  await expect(menu.getByRole('button',{name:'Bold',exact:true})).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(trigger).toBeFocused();
});

test('tablet editor text leaves the native context menu untouched', async t => {
  const {page,editor,trigger}=await openEditor(t);
  const allowed=await editor.evaluate(el=>el.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true})));
  expect(allowed).toBe(true);
  await expect(trigger).toHaveAttribute('aria-expanded','false');
  await expect(page.getByRole('menu',{name:'Document formatting'})).toBeHidden();
});

test('normal web mode keeps the existing desktop context menu', async t => {
  const {page,editor,trigger}=await openEditor(t,await serve('development'));
  await expect(trigger).toHaveCount(0);
  await editor.click({button:'right'});
  await expect(page.getByRole('menu',{name:'Document formatting'})).toBeVisible();
});
