const {chromium,expect}=require('@playwright/test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');

async function editorInfo(page){return page.evaluate(async()=>{
  const url=performance.getEntriesByType('resource').find(r=>r.name.includes('/@codemirror_view.js')).name;
  const {EditorView}=await import(url),view=EditorView.findFromDOM(document.querySelector('.cm-content'));
  const head=view.state.selection.main.head,line=view.state.doc.lineAt(head),caret=view.coordsAtPos(head);
  const dom=view.domAtPos(head).node;const lineElement=(dom.nodeType===1?dom:dom.parentElement)?.closest('.cm-line');
  const rect=lineElement?.getBoundingClientRect();
  return {body:view.state.doc.toString(),head,line:line.number,text:line.text,caret,rect:rect?{top:rect.top,bottom:rect.bottom}:null};
});}
async function clickPosition(page,pos){
  const point=await page.evaluate(async pos=>{
    const url=performance.getEntriesByType('resource').find(r=>r.name.includes('/@codemirror_view.js')).name;
    const {EditorView}=await import(url),view=EditorView.findFromDOM(document.querySelector('.cm-content'));
    const rect=view.coordsAtPos(pos);return {x:rect.left,y:(rect.top+rect.bottom)/2};
  },pos);
  await page.mouse.click(point.x,point.y);
}
function assertCaret(info){assert.ok(info.caret&&info.rect,'Caret and editable line exist');assert.ok(info.caret.top>=info.rect.top-1&&info.caret.bottom<=info.rect.bottom+1,`Caret must be on document line ${info.line}: ${JSON.stringify(info)}`);}

(async()=>{
 const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{channel:'msedge',headless:true});
 const page=await browser.newPage({viewport:{width:1500,height:980}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.goto(process.env.PREVIEW_URL||'http://127.0.0.1:5173');await page.getByText('AI Projects',{exact:true}).click();
  const doc=page.getByRole('textbox',{name:'Task Markdown document'}),toggle=page.getByTitle('Toggle Markdown source');
  async function seed(text){if(await page.locator('.markdown-editor.source').count()===0)await toggle.click();await doc.fill(text);await toggle.click();}
  await seed('- [ ] First task\n- [ ] Second task\n\n## Heading\n\n**Bold** and *italic*');
  await expect(page.getByLabel('Toggle checklist item')).toHaveCount(2);
  await doc.press('Control+Home');await doc.press('End');
  const firstTop=(await page.locator('.cm-md-list').first().boundingBox()).y;
  await doc.press('Enter');let info=await editorInfo(page);assert.equal(info.line,2);assert.equal(info.text,'- [ ] ');assertCaret(info);
  const newLineTop=info.rect.top;
  await page.keyboard.insertText('New task');info=await editorInfo(page);assert.equal(info.line,2);assert.equal(info.text,'- [ ] New task');assertCaret(info);assert.ok(Math.abs(info.rect.top-newLineTop)<1);assert.equal((await page.locator('.cm-md-list').first().boundingBox()).y,firstTop);
  await expect(page.locator('.cm-content')).not.toContainText('- [ ]');await expect(page.getByLabel('Toggle checklist item')).toHaveCount(3);
  await doc.press('Enter');await doc.press('Enter');info=await editorInfo(page);assert.equal(info.text,'');assertCaret(info);await page.keyboard.insertText('A normal paragraph');info=await editorInfo(page);assert.equal(info.text,'A normal paragraph');assertCaret(info);
  // Clicking a visible word edits that word, without moving to the first list line.
  let body=(await editorInfo(page)).body;const second=body.indexOf('Second')+3;await clickPosition(page,second);await page.keyboard.insertText('!');info=await editorInfo(page);assert.ok(info.text.includes('Sec!ond task'));assertCaret(info);
  // A normal click preserves all formatting, and the caret remains editable.
  await page.locator('.cm-md-heading').click();await expect(page.locator('.cm-md-raw')).toHaveCount(0);await expect(page.locator('.cm-md-heading')).toHaveText('Heading');
  await page.locator('.cm-md-strong').click();await expect(page.locator('.cm-md-raw')).toHaveCount(0);await expect(doc).not.toContainText('**');
  await page.locator('.cm-md-heading').dblclick();await expect(page.locator('.cm-md-raw')).toHaveCount(0);await expect(page.locator('.cm-md-heading')).toHaveText('Heading');
  await seed('- [ ] Big update: Export archive');
  await doc.press('Control+Home');await doc.press('Control+Shift+ArrowRight');
  await doc.press('Control+Shift+ArrowRight');await doc.press('Shift+ArrowRight');await doc.press('Shift+ArrowRight');
  await doc.press('Control+b');await expect(page.locator('.cm-md-strong')).toHaveCount(1);await expect(doc).not.toContainText('**');
  await seed('- [ ] First task\n- [ ] Second task\n\n## Heading');
  // Checkbox clicks preserve text and use the same document operation as shortcuts.
  await page.getByLabel('Toggle checklist item').first().click();assert.ok((await editorInfo(page)).body.startsWith('- [x] First task'));await expect(page.getByLabel('Toggle checklist item').first()).toBeChecked();
  await seed('- [x] Parent\n  - [x] Child');await doc.press('Control+End');await doc.press('Enter');await page.keyboard.insertText('Next child');info=await editorInfo(page);assert.equal(info.text,'  - [ ] Next child');assertCaret(info);await expect(page.getByLabel('Toggle checklist item')).toHaveCount(3);
  // Markdown remains exact across modes and normal autosave.
  const roundtrip='## A heading\n\n**Bold** and *italic* and ~~removed~~ and `code`.\n\n> A quote\n\n[Example](https://example.com)\n\n| A | B |\n| --- | --- |\n| 1 | 2 |\n\n```js\nconst x = 1;\n```';
  await seed(roundtrip);await expect(page.locator('.cm-md-table-cell')).toHaveCount(4);await expect(page.locator('.cm-md-code-line')).toHaveCount(3);assert.equal((await editorInfo(page)).body,roundtrip);await page.getByText('Saved to Markdown',{exact:true}).waitFor();await toggle.click();assert.equal((await editorInfo(page)).body,roundtrip);await toggle.click();
  assert.equal(await page.locator('.cm-md-strong').evaluate(el=>getComputedStyle(el).fontWeight),'700');assert.equal(await page.locator('.cm-md-emphasis').evaluate(el=>getComputedStyle(el).fontStyle),'italic');assert.equal(await page.locator('.cm-md-heading span').first().evaluate(el=>getComputedStyle(el).textDecorationLine),'none');
  await page.getByTitle('Switch to light mode').click();
  // Wrapped checklist lines retain the caret on the new row in a narrow editor.
  await page.setViewportSize({width:980,height:760});await seed('- [ ] '+('A longer task with notes to wrap across the editor. '.repeat(3)));await doc.press('Control+End');await doc.press('Enter');await page.keyboard.insertText('Next task 中文');info=await editorInfo(page);assert.equal(info.text,'- [ ] Next task 中文');assertCaret(info);await page.getByText('Saved to Markdown',{exact:true}).waitFor();assert.equal((await editorInfo(page)).head,info.head);
  assert.deepEqual(errors,[]);console.log('Live editor passed: Enter/caret line geometry, blank-item exit, nested continuation, exact click placement, stable formatting, double-click without layout jump, checkboxes, Markdown roundtrip/autosave and wrapped/narrow text.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
