import {useEffect,useId,useRef} from 'react';
import {createPortal} from 'react-dom';
import {X} from 'lucide-react';

export default function Dialog({title,children,onClose,className=''}) {
  const root=useRef(),close=useRef(onClose),id=useId();close.current=onClose;
  useEffect(()=>{
    const previous=document.activeElement;
    (root.current.querySelector('[data-autofocus]')||root.current.querySelector('button'))?.focus();
    const key=e=>{
      if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close.current();}
      if(e.key==='Tab'){
        const all=[...root.current.querySelectorAll('button:not(:disabled),input,select,textarea,[tabindex="0"]')];
        const first=all[0],last=all.at(-1);
        if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}
        else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}
      }
    };
    document.addEventListener('keydown',key,true);
    return()=>{document.removeEventListener('keydown',key,true);if(previous?.isConnected)previous.focus();};
  },[]);
  return createPortal(<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}><section ref={root} className={`utility-dialog ${className}`} role="dialog" aria-modal="true" aria-labelledby={id}><div className="utility-dialog-header"><h2 id={id}>{title}</h2><button className="icon-button" aria-label={`Close ${title}`} onClick={onClose}><X size={18}/></button></div>{children}</section></div>,document.body);
}
