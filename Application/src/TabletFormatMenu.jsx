import {useEffect,useId,useLayoutEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {ArrowLeft,Type,X} from 'lucide-react';
import {formatGroups} from './editorCommands.mjs';
import './tabletFormatMenu.css';


const viewport=()=>{
  const visual=window.visualViewport;
  return {left:visual?.offsetLeft??0,top:visual?.offsetTop??0,
    width:visual?.width??window.innerWidth,height:visual?.height??window.innerHeight};
};

export default function TabletFormatMenu({onAction}) {
  const id=useId(),trigger=useRef(null),panel=useRef(null);
  const [open,setOpen]=useState(null),[group,setGroup]=useState(null);
  const close=(restoreFocus=false)=>{
    setOpen(null);setGroup(null);
    if(restoreFocus)trigger.current?.focus({preventScroll:true});
  };
  useLayoutEffect(()=>{
    if(!open)return;
    const element=panel.current;
    const position=()=>{
      const rect=trigger.current.getBoundingClientRect(),{left,top,width,height}=viewport();

      element.style.maxWidth=`${Math.max(0,width-16)}px`;
      element.style.maxHeight=`${Math.max(0,height-16)}px`;
      const {offsetWidth:w,offsetHeight:h}=element;
      const wantedX=rect.left;
      const below=rect.bottom+6,above=rect.top-h-6;
      const wantedY=below+h<=top+height-8?below:above;
      const x=Math.max(left+8,Math.min(wantedX,left+width-w-8));
      const y=Math.max(top+8,Math.min(wantedY,top+height-h-8));
      Object.assign(element.style,{left:`${x}px`,top:`${y}px`});
    };
    position();
    element.scrollTop=0;
    if(open.keyboard)element.querySelector('[data-format-choice]')?.focus({preventScroll:true});
    const visual=window.visualViewport;
    window.addEventListener('resize',position);
    visual?.addEventListener('resize',position);
    visual?.addEventListener('scroll',position);
    return()=>{
      window.removeEventListener('resize',position);
      visual?.removeEventListener('resize',position);
      visual?.removeEventListener('scroll',position);
    };
  },[open,group]);
  useEffect(()=>{
    if(!open)return;
    const outside=e=>{
      if(!panel.current?.contains(e.target)&&!trigger.current?.contains(e.target))close();
    };

    const scrolled=e=>{if(!panel.current?.contains(e.target))close();};
    const key=e=>{
      if(e.key!=='Escape')return;
      e.preventDefault();e.stopPropagation();
      close(panel.current?.contains(document.activeElement));
    };
    document.addEventListener('pointerdown',outside,true);
    document.addEventListener('focusin',outside);
    document.addEventListener('scroll',scrolled,true);
    document.addEventListener('keydown',key,true);

    return()=>{
      document.removeEventListener('pointerdown',outside,true);
      document.removeEventListener('focusin',outside);
      document.removeEventListener('scroll',scrolled,true);
      document.removeEventListener('keydown',key,true);
    };
  },[open]);
  const activate=e=>{
    if(open)close();else setOpen({keyboard:e.detail===0});
  };
  const choices=group?group.items.map(([command,label])=>({key:command,label,act:()=>{close();onAction(command);}})):
    formatGroups.map(category=>({key:category.label,label:category.label,act:()=>setGroup(category)}));
  // A pointer pressing format controls must not take focus from the editor selection.
  const keepSelection=e=>e.preventDefault();
  return <>
    <div className="tablet-format-trigger-row">
      <button ref={trigger} type="button" className="tablet-format-trigger" aria-controls={open?id:undefined}
        aria-expanded={!!open} aria-describedby={`${id}-hint`} onMouseDown={keepSelection} onClick={activate}>
        <Type size={17} aria-hidden="true"/><span>Format Markdown</span>
      </button>
      <small id={`${id}-hint`}>Hold in text for the wheel</small>
    </div>
    {open&&createPortal(<div id={id} ref={panel} className="tablet-format-panel" role="group" aria-label="Formatting list" onMouseDown={keepSelection}>
      <div className="tablet-format-header">
        {group&&<button type="button" aria-label="Back to formatting categories" onClick={()=>setGroup(null)}><ArrowLeft size={18} aria-hidden="true"/></button>}
        <strong>{group?.label||'Formatting'}</strong>
        <button type="button" aria-label="Close formatting" onClick={()=>close(panel.current?.contains(document.activeElement))}><X size={18} aria-hidden="true"/></button>
      </div>
      <div className="tablet-format-choices">
        {choices.map(({key,label,act})=><button type="button" data-format-choice key={key} onClick={act}>{label}</button>)}
      </div>
    </div>,document.body)}
  </>;
}
