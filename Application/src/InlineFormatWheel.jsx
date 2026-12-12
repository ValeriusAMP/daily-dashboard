import {useEffect,useId,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {AlignLeft,List,PenLine,Plus,Type} from 'lucide-react';
import {formatGroups} from './editorCommands.mjs';
import './inlineFormatWheel.css';

const hold=420,slop=12,extent=250,step=2*Math.PI/formatGroups.length;
const familyIcons=[Type,AlignLeft,List,Plus,PenLine];
const position=(a,r)=>({x:Math.sin(a)*r,y:-Math.cos(a)*r});
function segment(id,label,a,inner,outer,span){
 const start=a-span/2,end=a+span/2;
 const xy=(angle,r)=>{const {x,y}=position(angle,r);return `${x} ${y}`;};
 const path=`M ${xy(start,outer)} A ${outer} ${outer} 0 0 1 ${xy(end,outer)} L ${xy(end,inner)} A ${inner} ${inner} 0 0 0 ${xy(start,inner)} Z`;
 return {id,label,a,inner,outer,span,path,...position(a,(inner+outer)/2)};
}
const categories=formatGroups.map((group,i)=>segment(i,group.label,i*step,43,138,step-.11));
const commandRings=formatGroups.map((group,i)=>group.items.map(([id,label],j,items)=>segment(id,label,i*step+(j-(items.length-1)/2)*.53,155,236,.455)));
const commands=i=>commandRings[i]||[];
const hit=(segments,x,y)=>{
 const r=Math.hypot(x,y),a=Math.atan2(x,-y);
 return segments.find(p=>r>=p.inner&&r<=p.outer&&Math.abs(Math.atan2(Math.sin(a-p.a),Math.cos(a-p.a)))<=p.span/2);
};
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));

export default function InlineFormatWheel({host,editor,onAction}){
 const id=useId();
 const action=useRef(onAction);action.current=onAction;
 const [wheel,setWheel]=useState(null);
 useEffect(()=>{
  const node=host.current;if(!node)return;
  let gesture=null,timer;
  const stop=()=>{clearTimeout(timer);gesture=null;setWheel(null);};
  const start=e=>{
   if(gesture||e.touches.length!==1){stop();return;}
   if(!e.target.closest('.cm-content')||e.target.closest('button,input,a'))return;
   const view=editor.current,t=e.changedTouches[0];if(!view||!t)return;
   const x=t.clientX,y=t.clientY,at=view.posAtCoords({x,y});if(at==null)return;
   const selection=view.state.selection.main;
   gesture={id:t.identifier,x,y,view,doc:view.state.doc,selection:!selection.empty&&at>=selection.from&&at<=selection.to?selection:{anchor:at}};
   timer=setTimeout(()=>{
    if(!gesture||!gesture.doc.eq(view.state.doc)){stop();return;}
    const vv=window.visualViewport,left=vv?.offsetLeft||0,top=vv?.offsetTop||0,w=vv?.width||innerWidth,h=vv?.height||innerHeight;
    const scale=Math.min(1,(w-8)/(2*extent),(h-8)/(2*extent));
    if(scale<.52){stop();return;}
    const margin=extent*scale;
    gesture.wheel={x:clamp(x,left+margin,left+w-margin),y:clamp(y,top+margin,top+h-margin),scale,group:null,command:null};
    setWheel(gesture.wheel);
   },hold);
  };
  const move=e=>{
   if(!gesture)return;
   if(e.touches.length!==1){stop();return;}
   const t=Array.from(e.touches).find(p=>p.identifier===gesture.id);if(!t)return;
   const current=gesture.wheel;
   if(!current){if(Math.hypot(t.clientX-gesture.x,t.clientY-gesture.y)>slop)stop();return;}
   if(e.cancelable)e.preventDefault();else{stop();return;}
   const x=(t.clientX-current.x)/current.scale,y=(t.clientY-current.y)/current.scale;
   const group=hit(categories,x,y)?.id??current.group;
   const command=hit(commands(group),x,y)?.id??null;
   if(group!==current.group||command!==current.command){gesture.wheel={...current,group,command};setWheel(gesture.wheel);}
  };
  const end=e=>{
   if(!gesture||!Array.from(e.changedTouches).some(t=>t.identifier===gesture.id))return;
   const {wheel,view,doc,selection}=gesture;stop();
   if(!wheel)return;
   if(e.cancelable)e.preventDefault();
   if(wheel.command&&doc.eq(view.state.doc)){
    view.dispatch({selection:{anchor:selection.anchor,head:selection.head??selection.anchor}});
    action.current(wheel.command);
   }
  };
  const context=e=>{if(gesture||e.sourceCapabilities?.firesTouchEvents)e.preventDefault();};
  const key=e=>{if(e.key==='Escape'&&gesture?.wheel){e.stopImmediatePropagation();stop();}};
  const extraTouch=e=>{if(e.touches.length>1)stop();};
  node.addEventListener('touchstart',start,{passive:true});
  node.addEventListener('touchmove',move,{passive:false});
  node.addEventListener('touchend',end,{passive:false});
  node.addEventListener('touchcancel',stop);
  node.addEventListener('contextmenu',context);
  document.addEventListener('touchstart',extraTouch,true);
  document.addEventListener('keydown',key,true);
  window.visualViewport?.addEventListener('resize',stop);
  return()=>{
   clearTimeout(timer);
   node.removeEventListener('touchstart',start);node.removeEventListener('touchmove',move);node.removeEventListener('touchend',end);node.removeEventListener('touchcancel',stop);node.removeEventListener('contextmenu',context);
   document.removeEventListener('touchstart',extraTouch,true);document.removeEventListener('keydown',key,true);window.visualViewport?.removeEventListener('resize',stop);
  };
 },[host,editor]);
 if(!wheel)return null;
 const outer=commands(wheel.group), clip=`${id}-format-glass`, sheen=`${id}-format-sheen`, accent=`${id}-format-red`;
 const item=(p,active,kind,Icon)=> <span key={p.id} className={`inline-format-item inline-format-${kind}`} data-highlight={active} style={{'--x':`${p.x}px`,'--y':`${p.y}px`}}>{Icon&&<Icon size={18}/>}{p.label}</span>;
 const glass=(p,ring,active)=><path key={p.id} d={p.path} data-wheel-ring={ring} data-highlight={active} style={{fill:`url(#${active?accent:sheen})`}}/>;
 return createPortal(<div className="inline-format-wheel" aria-hidden="true" style={{left:wheel.x,top:wheel.y,'--wheel-scale':wheel.scale,'--wheel-extent':`${extent}px`}}>
  <div className="inline-format-blur" style={{clipPath:`url(#${clip})`}}/>
  <svg className="inline-format-wheel-face" viewBox={`${-extent} ${-extent} ${extent*2} ${extent*2}`}>
    <defs>
      <clipPath id={clip}><g transform={`translate(${extent} ${extent})`}><circle r="35"/>{[...categories,...outer].map(p=><path key={p.id} d={p.path}/>)}</g></clipPath>
      <linearGradient id={sheen} x2="70%" y2="100%"><stop className="inline-glass-top"/><stop offset="100%" className="inline-glass-bottom"/></linearGradient>
      <radialGradient id={accent}><stop className="inline-red-core"/><stop offset="100%" className="inline-red-edge"/></radialGradient>
    </defs>
    <circle className="inline-format-hub" r="35" fill={`url(#${sheen})`}/>
    {categories.map(p=>glass(p,'category',wheel.group===p.id))}
    {outer.map(p=>glass(p,'command',wheel.command===p.id))}
  </svg>
  <span className="inline-format-center"><Type size={22}/></span>
  {categories.map(p=>item(p,wheel.group===p.id,'category',familyIcons[p.id]))}
  {outer.map(p=>item(p,wheel.command===p.id,'command'))}
 </div>,document.body);
}
