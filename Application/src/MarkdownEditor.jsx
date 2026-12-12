import { useEffect, useRef, useState } from 'react';
import { EditorState, Compartment, Prec } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import { minimalSetup } from 'codemirror';
import { markdown,insertNewlineContinueMarkupCommand } from '@codemirror/lang-markdown';
import { GFM } from '@lezer/markdown';
import { syntaxHighlighting, defaultHighlightStyle } from '@codemirror/language';
import {call,isDesktop} from './api';
import ContextMenu from './ContextMenu';
import {createLiveMarkdown} from './liveMarkdown.mjs';
import './liveMarkdown.css';
import Dialog from './Dialog';
import TabletFormatMenu from './TabletFormatMenu';
import InlineFormatWheel from './InlineFormatWheel';
import {formatGroups,runFormat,insertBlock,tableMarkdown,linkAtSelection,insertLink} from './editorCommands.mjs';

const tabletFormatting=import.meta.env.MODE==='tablet'||window.dashboard?.platform==='android';

export default function MarkdownEditor({value,onChange,source,taskId}) {
  const host=useRef(),editor=useRef(),callback=useRef(onChange),applying=useRef(false),mode=useRef(new Compartment()),formatted=useRef(createLiveMarkdown(url=>call('openLink',url)));callback.current=onChange;
  const [menu,setMenu]=useState(null),[picker,setPicker]=useState(null),[notice,setNotice]=useState('');
  const action=useRef();
  const focusEditor=()=>editor.current?.focus();
  action.current=async id=>{
    const view=editor.current;if(!view)return;
    setMenu(null);setNotice('');
    if(id==='table'||id==='link'){
      setPicker({kind:id,doc:view.state.doc,rows:2,columns:2,...(id==='link'?linkAtSelection(view.state):{})});return;
    }
    focusEditor();
    if(['cut','copy','paste'].includes(id)){
      const selection=view.state.selection.main,doc=view.state.doc;
      try{
        if(id==='paste'){
          const text=isDesktop?await call('clipboardRead'):await navigator.clipboard.readText();
          if(!view.state.doc.eq(doc))throw Error('The document changed. Select where to paste and try again.');
          view.dispatch({changes:{from:selection.from,to:selection.to,insert:text},selection:{anchor:selection.from+text.length},userEvent:'input.paste'});
        }else if(!selection.empty){
          const text=view.state.sliceDoc(selection.from,selection.to);
          if(isDesktop)await call('clipboardWrite',text);else await navigator.clipboard.writeText(text);
          if(id==='cut'){
            if(!view.state.doc.eq(doc))throw Error('Text was copied, but the document changed before it could be cut.');
            view.dispatch({changes:{from:selection.from,to:selection.to,insert:''},selection:{anchor:selection.from},userEvent:'delete.cut'});
          }
        }
      }catch(e){setNotice(e.message||'Clipboard unavailable. Use the keyboard shortcut instead.');}
      return;
    }
    const changed=runFormat(view,id);
    if(!changed&&['check','indent','outdent'].includes(id))setNotice(id==='check'?'Place the cursor on a checklist item first.':'Place the cursor in a list to change indentation.');
  };
  useEffect(()=>{
    const bindings=formatGroups.flatMap(g=>g.items).filter(([id])=>!['cut','copy','paste'].includes(id)).map(([id,,shortcut])=>({
      key:shortcut.replace('Ctrl','Mod').split('+').map(part=>part.length===1?part.toLowerCase():part).join('-'),
      run:view=>{
        if(id==='indent'||id==='outdent')return runFormat(view,id);
        action.current(id);return true;
      },preventDefault:!['indent','outdent'].includes(id)
    }));
    bindings.push({key:'Enter',run:insertNewlineContinueMarkupCommand({nonTightLists:false})});
    const view=new EditorView({parent:host.current,state:EditorState.create({doc:value,selection:{anchor:value.length},extensions:[Prec.highest(keymap.of(bindings)),minimalSetup,markdown({extensions:[GFM]}),syntaxHighlighting(defaultHighlightStyle),EditorView.lineWrapping,EditorView.contentAttributes.of({'aria-label':'Task Markdown document',spellcheck:'true'}),EditorView.updateListener.of(u=>{if(u.docChanged&&!applying.current)callback.current(u.state.doc.toString());}),mode.current.of(source?[]:formatted.current)]})});editor.current=view;
    return()=>view.destroy();
  },[taskId]);
  useEffect(()=>{editor.current?.dispatch({effects:mode.current.reconfigure(source?[]:formatted.current)});},[source]);
  useEffect(()=>{const v=editor.current;if(v&&v.state.doc.toString()!==value){applying.current=true;try{v.dispatch({changes:{from:0,to:v.state.doc.length,insert:value}});}finally{applying.current=false;}}},[value]);
  const context=e=>{
    const view=editor.current;if(!view)return;e.preventDefault();
    if(view.state.selection.main.empty){
      const widget=e.target.closest('[data-markdown-from]');
      const at=widget?Number(widget.dataset.markdownFrom):view.posAtCoords({x:e.clientX,y:e.clientY});
      if(at!==null)view.dispatch({selection:{anchor:at}});
    }
    const coords=view.coordsAtPos(view.state.selection.main.head);
    setMenu({x:e.clientX||coords?.left||8,y:e.clientY||coords?.bottom||8});
  };
  const dismissPicker=()=>{setPicker(null);focusEditor();};
  const submit=e=>{
    e.preventDefault();const view=editor.current;
    if(!view.state.doc.eq(picker.doc)){setNotice('The document changed while this dialog was open. Open the command again to use the latest text.');dismissPicker();return;}
    if(picker.kind==='table')insertBlock(view,tableMarkdown(Number(picker.rows),Number(picker.columns)));
    else insertLink(view,picker,picker.label,picker.url);
    dismissPicker();
  };
  return <>{tabletFormatting&&<><TabletFormatMenu key={taskId} onAction={id=>action.current(id)}/><InlineFormatWheel key={`wheel-${taskId}`} host={host} editor={editor} onAction={id=>action.current(id)}/></>}<div className={`markdown-editor ${source?'source':'live'}`} ref={host} onContextMenu={tabletFormatting?undefined:context}/>{notice&&<p className="editor-command-notice" role="alert">{notice}<button onClick={()=>setNotice('')} aria-label="Dismiss editor notice">Dismiss</button></p>}
    {menu&&<ContextMenu {...menu} items={formatGroups} label="Document formatting" onAction={id=>action.current(id)} onClose={()=>{setMenu(null);focusEditor();}}/>}
    {picker&&<Dialog title={picker.kind==='table'?'Insert table':'Insert / edit link'} onClose={dismissPicker}><form className="insert-form" onSubmit={submit}>{picker.kind==='table'?<><p className="dialog-intro">A header row is included. Choose the number of data rows and columns.</p><div className="insert-dimensions"><label>Rows<input data-autofocus aria-label="Table rows" type="number" min="1" max="20" required value={picker.rows} onChange={e=>setPicker({...picker,rows:e.target.value})}/></label><label>Columns<input aria-label="Table columns" type="number" min="1" max="10" required value={picker.columns} onChange={e=>setPicker({...picker,columns:e.target.value})}/></label></div></>:<><label>Text<input data-autofocus aria-label="Link text" value={picker.label} onChange={e=>setPicker({...picker,label:e.target.value})}/></label><label>Address<input aria-label="Link address" required value={picker.url} pattern="[^\s]+" onChange={e=>setPicker({...picker,url:e.target.value})}/></label></>}<div className="insert-actions"><button type="button" className="text-button" onClick={dismissPicker}>Cancel</button><button className="primary-button" type="submit">{picker.kind==='table'?'Insert table':'Save link'}</button></div></form></Dialog>}
  </>;
}
