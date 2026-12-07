import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {ChevronRight} from 'lucide-react';

export default function ContextMenu({x,y,items,onAction,onClose,label}) {
  const root=useRef(),origin=useRef(document.activeElement),close=useRef(onClose),[group,setGroup]=useState(null),[position,setPosition]=useState({left:x,top:y}),[submenuPosition,setSubmenuPosition]=useState({});close.current=onClose;
  useLayoutEffect(()=>{
    const rect=root.current.getBoundingClientRect();
    setPosition({left:Math.max(8,Math.min(x,innerWidth-rect.width-8)),top:Math.max(8,Math.min(y,innerHeight-rect.height-8))});
    root.current.querySelector('[role="menuitem"]')?.focus();
  },[x,y]);
  useLayoutEffect(()=>{
    const submenu=root.current.querySelector('.context-submenu');if(!submenu)return;
    const rect=submenu.getBoundingClientRect(),parent=root.current.getBoundingClientRect();
    const trigger=root.current.querySelector(`[data-group="${group}"]`).getBoundingClientRect();
    setSubmenuPosition({left:parent.right+rect.width>innerWidth-8?Math.max(8,parent.left-rect.width):parent.right,top:Math.max(8,Math.min(trigger.top,innerHeight-rect.height-8))});
  },[group,position]);
  useEffect(()=>{
    const previous=origin.current,element=root.current;
    const outside=e=>{if(!root.current?.contains(e.target))close.current();};
    const scroll=e=>{if(!root.current?.contains(e.target))close.current();};
    document.addEventListener('pointerdown',outside,true);window.addEventListener('resize',outside);document.addEventListener('scroll',scroll,true);
    return()=>{document.removeEventListener('pointerdown',outside,true);window.removeEventListener('resize',outside);document.removeEventListener('scroll',scroll,true);if(previous?.isConnected&&(element.contains(document.activeElement)||document.activeElement===document.body))previous.focus();};
  },[]);
  const key=e=>{
    const buttons=[...e.target.closest('[role="menu"]').children].filter(el=>el.matches('[role="menuitem"]')||el.classList.contains('context-group')).map(el=>el.matches('button')?el:el.querySelector('button'));
    const index=buttons.indexOf(document.activeElement);
    if(['ArrowDown','ArrowUp','Home','End'].includes(e.key)){
      e.preventDefault();const next=e.key==='Home'?0:e.key==='End'?buttons.length-1:(index+(e.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length;buttons[next]?.focus();
    } else if(e.key==='ArrowRight'&&e.target.dataset.group){e.preventDefault();setGroup(e.target.dataset.group);requestAnimationFrame(()=>root.current?.querySelector('.context-submenu button')?.focus());}
    else if(e.key==='ArrowLeft'&&e.target.closest('.context-submenu')){e.preventDefault();root.current.querySelector(`[data-group="${group}"]`)?.focus();setGroup(null);}
    else if(e.key==='Escape'||e.key==='Tab'){e.preventDefault();e.stopPropagation();onClose();}
    else if(e.key==='F1'){onClose();}
  };
  return createPortal(<div ref={root} role="menu" aria-label={label} className="context-menu" style={position} onKeyDown={key} onContextMenu={e=>e.preventDefault()}>{items.map(item=>item.items?<div className="context-group" key={item.label} onMouseEnter={()=>setGroup(item.label)}><button role="menuitem" aria-haspopup="menu" aria-expanded={group===item.label} data-group={item.label} onClick={()=>setGroup(group===item.label?null:item.label)}>{item.label}<ChevronRight size={14}/></button>{group===item.label&&<div role="menu" aria-label={item.label} className="context-menu context-submenu" style={{...submenuPosition,maxHeight:'calc(100dvh - 16px)'}}>{item.items.map(([id,text,shortcut])=><button role="menuitem" key={id} onClick={()=>onAction(id)}><span>{text}</span>{shortcut&&<kbd>{shortcut}</kbd>}</button>)}</div>}</div>:<button role="menuitem" key={item.id} onMouseEnter={()=>setGroup(null)} onClick={()=>onAction(item.id)}>{item.label}</button>)}</div>,document.body);
}
