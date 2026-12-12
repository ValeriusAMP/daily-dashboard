import {useRef} from 'react';
import {ChevronsRight} from 'lucide-react';
import './tabletSwipe.css';

export default function TabletSwipe({onClose}){
 const start=useRef(null);
 const begin=e=>{
  if(e.touches.length!==2){start.current=null;return;}
  start.current={at:performance.now(),points:Array.from(e.touches,t=>({id:t.identifier,x:t.clientX,y:t.clientY}))};
 };
 const move=e=>{
  const swipe=start.current;
  if(!swipe||e.touches.length!==2)return;
  if(performance.now()-swipe.at>750){start.current=null;return;}
  const points=swipe.points.map(p=>{const t=Array.from(e.touches).find(x=>x.identifier===p.id);return t?{dx:t.clientX-p.x,dy:t.clientY-p.y}:null;});
  if(points.some(p=>!p||p.dx<-24||Math.abs(p.dy)>28)||Math.abs(points[0].dx-points[1].dx)>32){start.current=null;return;}
  if(points.every(p=>p.dx>=72)){start.current=null;onClose();}
 };
 return <div className="tablet-swipe-zone" aria-label="Swipe area for closing the task panel" role="group" onTouchStart={begin} onTouchMove={move} onTouchCancel={()=>{start.current=null;}} onTouchEnd={()=>{start.current=null;}}><ChevronsRight aria-hidden="true" size={16}/><span>Two-finger swipe to close</span></div>;
}
