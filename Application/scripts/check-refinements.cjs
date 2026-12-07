const {chromium,expect}=require('@playwright/test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true});
 const context=await browser.newContext({viewport:{width:1500,height:980},permissions:['clipboard-read','clipboard-write']});
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.goto('http://127.0.0.1:5173');
  await page.getByText('AI Projects',{exact:true}).click();
  await page.getByTitle('Toggle Markdown source').click();
  const doc=page.getByRole('textbox',{name:'Task Markdown document'});
  await doc.fill('Alpha beta');await doc.press('Control+End');await doc.press('Control+Shift+ArrowLeft');await doc.press('Control+b');
  await expect(doc).toHaveText('Alpha **beta**');await doc.press('Control+z');await expect(doc).toHaveText('Alpha beta');await doc.press('Control+y');await expect(doc).toHaveText('Alpha **beta**');
  // Opening a context menu preserves the selected word, even when the click is elsewhere.
  await doc.press('Control+End');await doc.press('ArrowLeft');await doc.press('ArrowLeft');for(let i=0;i<4;i++)await doc.press('Shift+ArrowLeft');
  await doc.click({button:'right'});
  await page.getByRole('menuitem',{name:'Style',exact:true}).hover();
  await page.getByRole('menuitem',{name:/Strikethrough/}).click();
  await expect(doc).toHaveText('Alpha **~~beta~~**');
  await doc.fill('Heading');await doc.press('Control+Alt+3');await expect(doc).toHaveText('### Heading');
  await doc.press('Control+Alt+0');await expect(doc).toHaveText('Heading');
  for(const [key,text] of [['Control+i','*Text*'],['Control+e','`Text`'],['Control+Shift+8','- Text'],['Control+Shift+7','1. Text'],['Control+Shift+q','> Text']]){
   await doc.fill('Text');await doc.press('Control+a');await doc.press(key);await expect(doc).toHaveText(text);
  }
  await doc.fill('');await doc.press('Control+Shift+c');await expect(doc).toContainText('```');await doc.fill('');await doc.press('Control+Shift+h');await expect(doc).toContainText('---');
  await doc.fill('Task');await doc.press('Control+Shift+9');await expect(doc).toHaveText('- [ ] Task');await doc.press('Control+Enter');await expect(doc).toHaveText('- [x] Task');
  await doc.press('Tab');await expect(doc).toHaveText('  - [x] Task');await doc.press('Shift+Tab');await expect(doc).toHaveText('- [x] Task');
  await doc.press('Control+End');await doc.press('Enter');await doc.press('T');await expect(doc).toContainText('- [ ] T');
  await doc.fill('');await doc.press('Control+Shift+t');await page.getByLabel('Table rows').fill('3');await page.getByLabel('Table columns').fill('2');await page.getByRole('button',{name:'Insert table',exact:true}).click();await expect(doc).toContainText('| Heading 1 | Heading 2 |');
  await doc.fill('Link');await doc.press('Control+a');await doc.press('Control+Shift+k');await page.getByLabel('Link address').fill('https://example.com');await page.getByRole('button',{name:'Save link',exact:true}).click();await expect(doc).toHaveText('[Link](https://example.com)');
  // The guide opens above a context menu and menus stay inside the viewport.
  await doc.click({button:'right'});await page.getByRole('menuitem',{name:'Paragraph',exact:true}).hover();
  const submenu=page.getByRole('menu',{name:'Paragraph',exact:true});
  assert.equal(await submenu.evaluate(el=>{const r=el.getBoundingClientRect();return r.left>=0&&r.top>=0&&r.right<=innerWidth&&r.bottom<=innerHeight;}),true);
  await page.screenshot({path:'../docs/verification/screenshots/v2-formatting-menu-dark.png'});await page.keyboard.press('F1');await expect(page.getByRole('menu')).toHaveCount(0);await expect(page.getByRole('dialog',{name:'Keyboard shortcuts'})).toBeVisible();await page.keyboard.press('Escape');
  await expect(page.getByLabel('Search tasks',{exact:true})).not.toBeFocused();
  await doc.press('Control+k');await expect(page.getByLabel('Search tasks',{exact:true})).toBeFocused();
  await page.getByRole('button',{name:'Shortcuts',exact:false}).click();await page.getByLabel('Find a shortcut').fill('bold');await expect(page.locator('.guide-row')).toHaveCount(1);await page.keyboard.press('Escape');await expect(page.getByRole('dialog')).toHaveCount(0);
  await doc.focus();await doc.press('F1');await page.getByLabel('Find a shortcut').fill('');await page.screenshot({path:'../docs/verification/screenshots/v2-shortcut-guide-dark.png'});await page.keyboard.press('Escape');await expect(doc).toBeFocused();
  // Live-preview formatting must also work on a rendered widget.
  await doc.fill('First paragraph\n\nSecond paragraph');await page.getByTitle('Toggle Markdown source').click();
  await page.locator('.cm-line').filter({hasText:'First paragraph'}).click({button:'right'});await page.getByRole('menuitem',{name:'Paragraph',exact:true}).hover();await page.getByRole('menuitem',{name:/Heading 2/}).click();
  await page.getByTitle('Toggle Markdown source').click();await expect(doc).toContainText('## First paragraph');
  await page.getByTitle('Close editor',{exact:true}).click();
  const card=()=>page.locator('.task-card').filter({hasText:'AI Projects'});
  await card().getByRole('button',{name:'Archive AI Projects',exact:true}).click();await expect(card()).toHaveCount(0);await page.getByRole('button',{name:'Undo',exact:true}).click();await expect(card()).toHaveCount(1);
  await card().click({button:'right'});await page.getByRole('menuitem',{name:'Archive task',exact:true}).click();await expect(card()).toHaveCount(0);await page.getByRole('button',{name:'Undo',exact:true}).click();await expect(card()).toHaveCount(1);
  // Simulate the browser drag events while asserting the tab becomes a drop target.
  const transfer=await page.evaluateHandle(()=>new DataTransfer());
  await card().dispatchEvent('dragstart',{dataTransfer:transfer});await page.getByRole('button',{name:'Drop to archive',exact:true}).dispatchEvent('dragover',{dataTransfer:transfer});await page.screenshot({path:'../docs/verification/screenshots/v2-archive-drop-dark.png'});await page.getByRole('button',{name:'Drop to archive',exact:true}).dispatchEvent('drop',{dataTransfer:transfer});await expect(card()).toHaveCount(0);
  await page.locator('nav').getByRole('button',{name:/Archive/}).click();await expect(page.locator('.result-title').filter({hasText:'AI Projects'})).toHaveCount(1);await page.getByRole('button',{name:'Restore',exact:true}).click();
  await page.locator('nav').getByRole('button',{name:/Board/}).click();await expect(card()).toHaveCount(1);
  await page.reload();await expect(card()).toHaveCount(1);
  // A real HTML drag gesture uses the expanding tab too (the earlier check inspected its highlight).
  await card().dragTo(page.locator('nav').getByRole('button',{name:/archive/i}));await expect(card()).toHaveCount(0);await page.getByRole('button',{name:'Undo',exact:true}).click();await expect(card()).toHaveCount(1);
  await page.getByTitle('Switch to light mode').click();await card().click({button:'right'});await page.screenshot({path:'../docs/verification/screenshots/v2-card-menu-light.png'});await page.keyboard.press('Escape');
  await card().getByRole('button',{name:/AI Projects/}).first().click();await page.getByTitle('Expand editor').click();await page.getByRole('button',{name:'Shortcuts',exact:false}).click();await page.screenshot({path:'../docs/verification/screenshots/v2-shortcut-guide-light.png'});await page.keyboard.press('Escape');
  await page.setViewportSize({width:390,height:844});await page.getByRole('button',{name:'Shortcuts',exact:false}).click();await page.screenshot({path:'../docs/verification/screenshots/v2-shortcut-guide-narrow.png'});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);await page.keyboard.press('Escape');
  assert.deepEqual(errors,[]);console.log('V2 UI passed: formatting, selection, undo/redo, headings, checklists, nesting, Enter, table/link dialogs, shortcut routing, guide focus, live-preview menu, all archive paths, Undo, reload and light/narrow layouts.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
