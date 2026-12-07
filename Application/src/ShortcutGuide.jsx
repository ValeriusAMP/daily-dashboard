import {useState} from 'react';
import {Search} from 'lucide-react';
import Dialog from './Dialog';
import {formatGroups,workspaceShortcuts} from './editorCommands.mjs';

export default function ShortcutGuide({onClose}) {
  const [query,setQuery]=useState('');
  const groups=[...formatGroups.map(g=>({label:g.label,items:g.items.map(([,text,key,example])=>[text,key,example])})),{label:'Workspace',items:workspaceShortcuts}];
  const filtered=groups.map(g=>({...g,items:g.items.filter(row=>(g.label+' '+row.join(' ')).toLowerCase().includes(query.toLowerCase()))})).filter(g=>g.items.length);
  return <Dialog title="Keyboard shortcuts" onClose={onClose} className="shortcut-guide"><p className="dialog-intro">Right-click in a document for formatting. Select text to format it, or use a command on the current line. Formatting keys work in both Live preview and Source.</p><label className="guide-search"><Search size={15}/><input data-autofocus aria-label="Find a shortcut" placeholder="Find an action or shortcut…" value={query} onChange={e=>setQuery(e.target.value)}/></label><div className="guide-results">{filtered.map(g=><section key={g.label}><h3>{g.label}</h3>{g.items.map(([text,key,example])=><div className="guide-row" key={text}><div><span>{text}</span><code>{example}</code></div><kbd>{key}</kbd></div>)}</section>)}{!filtered.length&&<p className="dialog-intro">No matching shortcuts.</p>}</div><p className="guide-note">Tab indents list items; elsewhere it moves focus. Enter continues lists and checklists. Your notes remain ordinary Markdown.</p></Dialog>;
}
