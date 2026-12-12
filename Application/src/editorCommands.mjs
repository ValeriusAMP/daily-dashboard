import { EditorSelection, Transaction } from '@codemirror/state';
import { undo, redo, selectAll, isolateHistory } from '@codemirror/commands';

// The menu, keymap and guide share these definitions so the advertised keys stay accurate.
export const formatGroups = [
  { label: 'Style', items: [
    ['bold', 'Bold', 'Ctrl+B', '**text**'], ['italic', 'Italic', 'Ctrl+I', '*text*'],
    ['strike', 'Strikethrough', 'Ctrl+Shift+X', '~~text~~'], ['code', 'Inline code', 'Ctrl+E', '`code`']
  ] },
  { label: 'Paragraph', items: [
    ['paragraph', 'Normal paragraph', 'Ctrl+Alt+0', 'Plain text'],
    ...Array.from({length:6}, (_, i) => [`h${i+1}`, `Heading ${i+1}`, `Ctrl+Alt+${i+1}`, `${'#'.repeat(i+1)} Heading`]),
    ['quote', 'Quote', 'Ctrl+Shift+Q', '> A quotation']
  ] },
  { label: 'Lists', items: [
    ['bullet', 'Bullet list', 'Ctrl+Shift+8', '- Item'], ['number', 'Numbered list', 'Ctrl+Shift+7', '1. Item'],
    ['checklist', 'Checklist', 'Ctrl+Shift+9', '- [ ] Task'], ['check', 'Toggle checkbox', 'Ctrl+Enter', '- [x] Task'],
    ['indent', 'Indent list item', 'Tab', '  - Nested item'], ['outdent', 'Outdent list item', 'Shift+Tab', '- Item']
  ] },
  { label: 'Insert', items: [
    ['link', 'Insert / edit link', 'Ctrl+Shift+K', '[Label](https://example.com)'],
    ['table', 'Table', 'Ctrl+Shift+T', '| Heading | Heading |'],
    ['fence', 'Code block', 'Ctrl+Shift+C', '```\ncode\n```'],
    ['rule', 'Horizontal divider', 'Ctrl+Shift+H', '---']
  ] },
  { label: 'Editing', items: [
    ['undo', 'Undo', 'Ctrl+Z', 'Undo the last edit'], ['redo', 'Redo', 'Ctrl+Y', 'Redo the last undone edit'],
    ['cut', 'Cut', 'Ctrl+X', 'Cut selected text'], ['copy', 'Copy', 'Ctrl+C', 'Copy selected text'],
    ['paste', 'Paste', 'Ctrl+V', 'Paste text'], ['selectAll', 'Select all', 'Ctrl+A', 'Select the document body']
  ] }
];
export const workspaceShortcuts = [
  ['Save now', 'Ctrl+S', 'Changes also autosave as you write'],
  ['Search dashboard', 'Ctrl+K', 'Search titles and notes'],
  ['Open shortcut guide', 'F1', 'Available throughout the workspace'],
  ['Close menu / dialog', 'Escape', 'Return to your work']
];

function commit(view, changes, selection) {
  view.dispatch({changes, selection, scrollIntoView:true, annotations:[Transaction.userEvent.of('input.format'), isolateHistory.of('full')]});
  return true;
}

export function inlineStyle(view, marker) {
  let {from, to, empty} = view.state.selection.main;
  const doc = view.state.doc;
  if (!empty && marker!=='`') {
    const text=doc.sliceString(from,to), trimmed=text.trim();
    if(!trimmed)return true;
    from+=text.length-text.trimStart().length;
    to=from+trimmed.length;
  }
  const selected = doc.sliceString(from, to), size = marker.length;
  const hasStyle = count => marker==='*' ? count%2===1 : count>=size;
  const selectedRun=marker.startsWith('*')?(selected.match(/^\*+/)?.[0].length||0):size;
  if (!empty && hasStyle(selectedRun) && selected.startsWith(marker) && selected.endsWith(marker) && selected.length >= size * 2) {
    return commit(view, {from,to,insert:selected.slice(size,-size)}, EditorSelection.range(from,to-size*2));
  }
  const beforeRun=marker.startsWith('*')?(doc.sliceString(0,from).match(/\*+$/)?.[0].length||0):size;
  const afterRun=marker.startsWith('*')?(doc.sliceString(to).match(/^\*+/)?.[0].length||0):size;
  if (hasStyle(beforeRun)&&hasStyle(afterRun)&&from >= size && doc.sliceString(from-size,from) === marker && doc.sliceString(to,to+size) === marker) {
    return commit(view, [{from:from-size,to:from,insert:''},{from:to,to:to+size,insert:''}], EditorSelection.range(from-size,to-size));
  }
  return commit(view, {from,to,insert:marker+selected+marker}, empty ? EditorSelection.cursor(from+size) : EditorSelection.range(from+size,to+size));
}

function selectedLines(state) {
  const {from,to} = state.selection.main;
  const first = state.doc.lineAt(from);
  const last = state.doc.lineAt(to > from && state.doc.lineAt(to).from === to ? to-1 : to);
  return {first,last,lines:Array.from({length:last.number-first.number+1},(_,i)=>state.doc.line(first.number+i))};
}
const listPattern = /^(\s*)(?:[-+*]|\d+[.)])\s+(?:\[[ xX]\]\s*)?/;
const prefixPattern = /^(\s*)(?:#{1,6}\s+|>\s?|(?:[-+*]|\d+[.)])\s+(?:\[[ xX]\]\s*)?)?/;
export function lineStyle(view, type) {
  const {first,last,lines} = selectedLines(view.state), sel = view.state.selection.main;
  if (type === 'indent' || type === 'outdent') {
    if (!lines.every(line=>listPattern.test(line.text))) return false;
    const changes = lines.map(line=>type==='indent'?{from:line.from,insert:'  '}:{from:line.from,to:line.from+(line.text.startsWith('\t')?1:Math.min(2,line.text.match(/^ */)[0].length)),insert:''});
    const changeSet = view.state.changes(changes);
    return commit(view,changes,view.state.selection.map(changeSet));
  }
  if (type === 'check') {
    const candidates = lines.filter(line=>/^\s*(?:[-+*]|\d+[.)])\s+\[[ xX]\]/.test(line.text));
    if (!candidates.length) return false;
    const checked = candidates.every(line=>/\[[xX]\]/.test(line.text.match(listPattern)[0]));
    return commit(view,candidates.map(line=>{const at=line.from+line.text.indexOf('[')+1;return {from:at,to:at+1,insert:checked?' ':'x'};}));
  }
  const matchType = text => type.startsWith('h') ? new RegExp(`^\\s*#{${type.slice(1)}} `).test(text) : ({bullet:/^\s*[-+*] (?!\[[ xX]\])/,number:/^\s*\d+[.)] /,checklist:/^\s*[-+*] \[[ xX]\] /,quote:/^\s*>/}[type]?.test(text));
  const clear = type==='paragraph' || lines.every(line=>matchType(line.text));
  const replacements = lines.map((line,i)=>{
    const oldPrefix=line.text.match(prefixPattern)[0], indent=line.text.match(/^\s*/)[0];
    const token=clear?'':type.startsWith('h')?'#'.repeat(Number(type.slice(1)))+' ':({bullet:'- ',number:`${i+1}. `,checklist:'- [ ] ',quote:'> '}[type]||'');
    return {oldPrefix, prefix:indent+token, text:indent+token+line.text.slice(oldPrefix.length)};
  });
  const insert=replacements.map(r=>r.text).join('\n');
  const selection=sel.empty?EditorSelection.cursor(first.from+replacements[0].prefix.length+Math.max(0,sel.from-first.from-replacements[0].oldPrefix.length)):EditorSelection.range(first.from,first.from+insert.length);
  return commit(view,{from:first.from,to:last.to,insert},selection);
}

export function insertBlock(view, content) {
  const {from,to}=view.state.selection.main, doc=view.state.doc;
  const before=doc.sliceString(0,from), after=doc.sliceString(to);
  const prefix=before ? before.endsWith('\n\n')?'':before.endsWith('\n')?'\n':'\n\n' : '';
  const suffix=after.startsWith('\n\n')?'':after.startsWith('\n')?'\n':'\n\n';
  return commit(view,{from,to,insert:prefix+content+suffix},EditorSelection.cursor(from+prefix.length+content.length));
}
export function codeBlock(view) {
  const {from,to}=view.state.selection.main, selected=view.state.sliceDoc(from,to);
  const fence='`'.repeat(Math.max(3,...[...selected.matchAll(/`+/g)].map(m=>m[0].length+1)));
  if (!selected) {
    insertBlock(view,`${fence}\n\n${fence}`);
    const head=view.state.selection.main.head;
    view.dispatch({selection:{anchor:head-fence.length-1}});
    return true;
  }
  return insertBlock(view,`${fence}\n${selected}\n${fence}`);
}
export function tableMarkdown(rows, columns) {
  const row=cells=>'| '+cells.join(' | ')+' |';
  return [row(Array.from({length:columns},(_,i)=>`Heading ${i+1}`)),row(Array(columns).fill('---')),...Array.from({length:rows},()=>row(Array(columns).fill(' ')))].join('\n');
}
export function linkAtSelection(state) {
  const sel=state.selection.main;
  for (const m of state.doc.toString().matchAll(/\[([^\]\n]*)\]\(([^\s\n]*(?:\([^\n]*?\)[^\s\n]*)*)\)/g)) {
    if (sel.from>=m.index && sel.to<=m.index+m[0].length) return {from:m.index,to:m.index+m[0].length,label:m[1],url:m[2]};
  }
  return {from:sel.from,to:sel.to,label:state.sliceDoc(sel.from,sel.to),url:'https://'};
}
export function insertLink(view, target, label, url) {
  const safeLabel=(label||url).replace(/([\\\[\]])/g,'\\$1');
  const safeUrl=url.trim().replace(/ /g,'%20').replace(/\(/g,'%28').replace(/\)/g,'%29');
  const insert=`[${safeLabel}](${safeUrl})`;
  return commit(view,{from:target.from,to:target.to,insert},EditorSelection.cursor(target.from+insert.length));
}

export function runFormat(view,id) {
  const markers={bold:'**',italic:'*',strike:'~~',code:'`'};
  if(markers[id])return inlineStyle(view,markers[id]);
  if(id==='undo')return undo(view);
  if(id==='redo')return redo(view);
  if(id==='selectAll')return selectAll(view);
  if(id==='fence')return codeBlock(view);
  if(id==='rule')return insertBlock(view,'---');
  return lineStyle(view,id);
}
