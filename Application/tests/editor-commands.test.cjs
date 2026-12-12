const {test}=require('node:test');
const assert=require('node:assert/strict');
async function fixture(text,from=0,to=from){
  const {EditorState}=await import('@codemirror/state');
  const {history}=await import('@codemirror/commands');
  const commands=await import('../src/editorCommands.mjs');
  const view={state:EditorState.create({doc:text,selection:{anchor:from,head:to},extensions:[history()]})};view.dispatch=spec=>{view.state=(spec.state?spec:view.state.update(spec)).state;};
  return {view,...commands};
}
test('formatting wraps a selection, preserves it, toggles off and supports undo / redo',async()=>{
  const {view,runFormat}=await fixture('Hello world',6,11);
  runFormat(view,'bold');assert.equal(view.state.doc.toString(),'Hello **world**');assert.equal(view.state.sliceDoc(view.state.selection.main.from,view.state.selection.main.to),'world');
  runFormat(view,'bold');assert.equal(view.state.doc.toString(),'Hello world');
  runFormat(view,'undo');assert.equal(view.state.doc.toString(),'Hello **world**');
  runFormat(view,'redo');assert.equal(view.state.doc.toString(),'Hello world');
});
test('empty inline formatting inserts markers and places the caret inside',async()=>{
  const {view,runFormat}=await fixture('A ',2);runFormat(view,'bold');assert.equal(view.state.doc.toString(),'A ****');assert.equal(view.state.selection.main.head,4);
});
test('bold keeps selected spaces outside Markdown delimiters',async()=>{
  const text='- [ ]  Big update:  Export archive';
  const {view,runFormat}=await fixture(text,6,text.indexOf('Export'));
  runFormat(view,'bold');
  assert.equal(view.state.doc.toString(),'- [ ]  **Big update:**  Export archive');
});
test('bold and italic can be combined and toggled independently',async()=>{
  const {view,runFormat}=await fixture('word',0,4);runFormat(view,'bold');runFormat(view,'italic');assert.equal(view.state.doc.toString(),'***word***');runFormat(view,'italic');assert.equal(view.state.doc.toString(),'**word**');runFormat(view,'bold');assert.equal(view.state.doc.toString(),'word');
});
test('line commands convert selected lines, preserve nesting, and do not consume the next line',async()=>{
  const {view,runFormat}=await fixture('First\n  - Child\nLast',0,16);
  runFormat(view,'checklist');assert.equal(view.state.doc.toString(),'- [ ] First\n  - [ ] Child\nLast');
  runFormat(view,'check');assert.equal(view.state.doc.toString(),'- [x] First\n  - [x] Child\nLast');
  runFormat(view,'check');assert.equal(view.state.doc.toString(),'- [ ] First\n  - [ ] Child\nLast');
  runFormat(view,'paragraph');assert.equal(view.state.doc.toString(),'First\n  Child\nLast');
});
test('list indentation preserves task check state and Tab can fall through for normal text',async()=>{
  const {view,runFormat}=await fixture('- [x] Task',6);runFormat(view,'indent');assert.equal(view.state.doc.toString(),'  - [x] Task');runFormat(view,'outdent');assert.equal(view.state.doc.toString(),'- [x] Task');
  const plain=await fixture('paragraph');assert.equal(runFormat(plain.view,'indent'),false);
});
test('all heading levels and quote are reversible without altering body text',async()=>{
  for(const type of ['h1','h2','h3','h4','h5','h6','quote']){
    const {view,runFormat}=await fixture('Read this',4);runFormat(view,type);assert.ok(view.state.doc.toString().endsWith('Read this'));runFormat(view,type);assert.equal(view.state.doc.toString(),'Read this');
  }
});
test('block inserts are separated from surrounding paragraphs; tables contain requested data rows',async()=>{
  const {view,insertBlock,tableMarkdown}=await fixture('BeforeAfter',6);
  const table=tableMarkdown(3,2);assert.equal(table.split('\n').length,5);insertBlock(view,table);
  assert.equal(view.state.doc.toString(),`Before\n\n${table}\n\nAfter`);
});
test('link editing replaces an existing link and escapes its label and URL',async()=>{
  const {view,linkAtSelection,insertLink}=await fixture('See [example](https://old.test) today',8);
  const target=linkAtSelection(view.state);assert.equal(target.label,'example');
  insertLink(view,target,'[new]','https://new.test/a(b)');assert.equal(view.state.doc.toString(),'See [\\[new\\]](https://new.test/a%28b%29) today');
});
test('code blocks safely contain existing backtick fences and leave an empty block ready to write',async()=>{
  const {view,runFormat}=await fixture('```js\nexample\n```',0,17);runFormat(view,'fence');assert.ok(view.state.doc.toString().startsWith('````\n```js'));
  const empty=await fixture('');empty.runFormat(empty.view,'fence');assert.equal(empty.view.state.selection.main.head,4);
});
