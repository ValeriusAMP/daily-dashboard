import {StateEffect,StateField} from '@codemirror/state';
import {Decoration,EditorView,WidgetType,keymap} from '@codemirror/view';
import {syntaxTree} from '@codemirror/language';

// Keep CodeMirror's actual lines and editable text in the DOM. Only Markdown
// punctuation is replaced: a cursor movement must never replace a whole block.
const revealSyntax=StateEffect.define();

class ListMarker extends WidgetType {
  constructor(text){super();this.text=text;}
  eq(other){return this.text===other.text;}
  toDOM(){const el=document.createElement('span');el.className='cm-md-list-marker';el.textContent=this.text;el.setAttribute('aria-hidden','true');return el;}
  ignoreEvent(){return false;}
}
class Checkbox extends WidgetType {
  constructor(from,checked){super();this.from=from;this.checked=checked;}
  eq(other){return this.from===other.from&&this.checked===other.checked;}
  toDOM(view){
    const el=document.createElement('input');el.type='checkbox';el.checked=this.checked;el.tabIndex=-1;el.className='cm-md-checkbox';el.setAttribute('aria-label','Toggle checklist item');
    el.addEventListener('mousedown',event=>{event.preventDefault();event.stopPropagation();});
    el.addEventListener('click',event=>{
      event.preventDefault();event.stopPropagation();
      view.dispatch({changes:{from:this.from+1,to:this.from+2,insert:this.checked?' ':'x'},userEvent:'input.check'});
      view.focus();
    });
    return el;
  }
  ignoreEvent(){return true;}
}
class Rule extends WidgetType {
  toDOM(){const el=document.createElement('span');el.className='cm-md-rule';el.setAttribute('aria-hidden','true');return el;}
}

function blockAt(state,pos){
  let node=syntaxTree(state).resolveInner(pos,-1),candidate=null;
  for(;node&&node.name!=='Document';node=node.parent){
    if(node.name==='ListItem')return {from:state.doc.lineAt(pos).from,to:state.doc.lineAt(pos).to};
    if(['Table','FencedCode','CodeBlock','Blockquote','Paragraph'].includes(node.name)||/^ATXHeading/.test(node.name))candidate=node;
  }
  return candidate?{from:state.doc.lineAt(candidate.from).from,to:state.doc.lineAt(candidate.to).to}:{from:state.doc.lineAt(pos).from,to:state.doc.lineAt(pos).to};
}

function decorate(state,raw){
  const ranges=[],hidden=[],lineClasses=new Map();
  const inRaw=(from,to)=>raw&&from<=raw.to&&to>=raw.from;
  const replace=(from,to,widget)=>{
    if(to<=from||inRaw(from,to))return;
    const range=Decoration.replace(widget?{widget}:{}).range(from,to);ranges.push(range);hidden.push(range);
  };
  const mark=(from,to,className,attributes)=>{if(to>from&&!inRaw(from,to))ranges.push(Decoration.mark({class:className,attributes}).range(from,to));};
  const lineClass=(pos,name)=>{
    const line=state.doc.lineAt(pos);if(inRaw(line.from,line.to))return;
    const classes=lineClasses.get(line.from)||new Set();classes.add(name);lineClasses.set(line.from,classes);
  };
  const blockLines=(node,name)=>{
    for(let number=state.doc.lineAt(node.from).number,last=state.doc.lineAt(node.to).number;number<=last;number++)lineClass(state.doc.line(number).from,name);
  };
  syntaxTree(state).iterate({enter(ref){
    const {name,from,to,node}=ref;
    if(raw&&from>=raw.from&&to<=raw.to)return false;
    if(/^ATXHeading[1-6]$/.test(name)){
      lineClass(from,`cm-md-heading cm-md-h${name.slice(-1)}`);
      const prefix=node.getChild('HeaderMark');if(prefix)replace(prefix.from,Math.min(to,prefix.to+1));
    }else if(name==='StrongEmphasis')mark(from,to,'cm-md-strong');
    else if(name==='Emphasis')mark(from,to,'cm-md-emphasis');
    else if(name==='Strikethrough')mark(from,to,'cm-md-strike');
    else if(name==='InlineCode')mark(from,to,'cm-md-inline-code');
    else if(name==='EmphasisMark'||name==='StrikethroughMark')replace(from,to);
    else if(name==='CodeMark'&&node.parent?.name==='InlineCode')replace(from,to);
    else if(name==='Escape')replace(from,from+1);
    else if(name==='ListItem'){
      const prefix=node.getChild('ListMark'),task=node.getChild('Task')?.getChild('TaskMarker');
      if(!prefix)return;
      lineClass(from,'cm-md-list');
      if(task)replace(prefix.from,Math.min(state.doc.lineAt(task.to).to,task.to+1),new Checkbox(task.from,state.sliceDoc(task.from+1,task.from+2).toLowerCase()==='x'));
      else{
        const text=state.sliceDoc(prefix.from,prefix.to);
        replace(prefix.from,Math.min(state.doc.lineAt(prefix.to).to,prefix.to+1),new ListMarker(/^\d/.test(text)?text:'•'));
      }
    }else if(name==='Blockquote')blockLines(node,'cm-md-quote');
    else if(name==='QuoteMark')replace(from,Math.min(state.doc.lineAt(to).to,to+1));
    else if(name==='Link'){
      const children=[];for(let child=node.firstChild;child;child=child.nextSibling)children.push(child);
      const opening=children.find(n=>n.name==='LinkMark');
      const closing=children.find(n=>n.name==='LinkMark'&&n.from>from&&state.sliceDoc(n.from,n.to)===']');
      const url=children.find(n=>n.name==='URL');
      if(opening&&closing){replace(opening.from,opening.to);replace(closing.from,to);mark(opening.to,closing.from,'cm-md-link',{'data-href':url?state.sliceDoc(url.from,url.to):'',title:'Ctrl-click to open link'});}
    }else if(name==='FencedCode'||name==='CodeBlock'){
      blockLines(node,'cm-md-code-line');
      if(name==='FencedCode'){
        for(let child=node.firstChild;child;child=child.nextSibling){
          if(child.name==='CodeMark'){lineClass(child.from,'cm-md-fence-line');replace(state.doc.lineAt(child.from).from,state.doc.lineAt(child.from).to);}
        }
      }
      return false;
    }else if(name==='Table')blockLines(node,'cm-md-table-line');
    else if(name==='TableHeader'||name==='TableRow'){
      if(name==='TableHeader')lineClass(from,'cm-md-table-header');
      // Include whitespace-only cells, which the parser omits as TableCell nodes.
      let start=from;
      for(let child=node.firstChild;child;child=child.nextSibling){
        if(child.name==='TableDelimiter'){mark(start,child.from,'cm-md-table-cell');start=child.to;}
      }
      mark(start,to,'cm-md-table-cell');
    }
    else if(name==='TableDelimiter'){
      if(state.sliceDoc(from,to).length>1){lineClass(from,'cm-md-table-divider');replace(from,to,new Rule());}
      else replace(from,to);
    }else if(name==='HorizontalRule'){lineClass(from,'cm-md-horizontal-rule');replace(from,to,new Rule());}
  }});
  for(const [from,classes] of lineClasses)ranges.push(Decoration.line({class:[...classes].join(' ')}).range(from));
  if(raw){for(let n=state.doc.lineAt(raw.from).number,last=state.doc.lineAt(raw.to).number;n<=last;n++)ranges.push(Decoration.line({class:'cm-md-raw'}).range(state.doc.line(n).from));}
  return {raw,decorations:Decoration.set(ranges,true),hidden:Decoration.set(hidden,true)};
}

const liveState=StateField.define({
  create:state=>decorate(state,null),
  update(value,tr){
    let raw=value.raw;
    if(raw&&tr.docChanged)raw={from:tr.changes.mapPos(raw.from,-1),to:tr.changes.mapPos(raw.to,1)};
    for(const effect of tr.effects)if(effect.is(revealSyntax))raw=effect.value;
    if(raw&&tr.selection&&!tr.effects.some(e=>e.is(revealSyntax))){const sel=tr.state.selection.main;if(sel.from<raw.from||sel.to>raw.to)raw=null;}
    return tr.docChanged||tr.selection||tr.effects.length||syntaxTree(tr.startState)!==syntaxTree(tr.state)?decorate(tr.state,raw):value;
  },
  provide:field=>[EditorView.decorations.from(field,value=>value.decorations),EditorView.atomicRanges.of(view=>view.state.field(field).hidden)]
});

export function createLiveMarkdown(openLink){return [liveState,keymap.of([{key:'Escape',run:view=>{
  if(!view.state.field(liveState).raw)return false;
  view.dispatch({effects:revealSyntax.of(null)});return true;
}}]),EditorView.domEventHandlers({
  dblclick(event,view){
    if(event.target.closest('input'))return false;
    const pos=view.posAtCoords({x:event.clientX,y:event.clientY});if(pos===null)return false;
    view.dispatch({effects:revealSyntax.of(blockAt(view.state,pos)),selection:{anchor:pos}});view.focus();return true;
  },
  mousedown(event){
    const link=event.target.closest('.cm-md-link');
    if(link&&(event.ctrlKey||event.metaKey)&&/^https?:\/\//i.test(link.dataset.href)){event.preventDefault();openLink(link.dataset.href);return true;}
    return false;
  }
})];}
