import {useEffect,useRef,useState} from 'react';
import {ArrowUpRight} from 'lucide-react';
import Dialog from './Dialog';
import {call,isDesktop} from './api';
import './updates.css';

const demo=!isDesktop&&new URLSearchParams(location.search).get('demo-updates')==='1';
const demoOffer={version:'1.4.0',mode:'demo'};

export function useDashboardUpdates(){
 const [offer,setOffer]=useState(demo?demoOffer:null),[open,setOpen]=useState(false),[status,setStatus]=useState(''),[dismissed,setDismissed]=useState(null);
 const checking=useRef(false);
 const check=async(manual=false)=>{
  if(manual){setOpen(true);setDismissed(null);}
  if(checking.current)return;
  checking.current=true;
  setStatus('Checking for updates…');
  try{
   const found=demo?demoOffer:await call('checkUpdates');
   setOffer(found||null);setStatus(found?'':'You’re up to date.');
  }catch{setStatus('Could not check for updates. Try again when you’re online.');}
  finally{checking.current=false;}
 };
 useEffect(()=>{if(isDesktop&&window.dashboard.platform!=='android')check();},[]);
 return {offer,open,setOpen,status,check,supported:isDesktop||demo,visible:offer&&dismissed!==offer.version,dismiss(){setOpen(false);setDismissed(offer?.version);}};
}

export default function UpdatePrompt({updates,flush}){
 const {offer,open,setOpen,status,dismiss,visible}=updates;
 const [progress,setProgress]=useState(null),[error,setError]=useState('');
 const timer=useRef();
 const close=()=>{clearInterval(timer.current);setProgress(null);setError('');dismiss();};
 useEffect(()=>()=>clearInterval(timer.current),[]);
 const start=async()=>{
  if(offer?.mode==='demo'){
   if(progress!==null)return;
   setProgress(0);let value=0;
   timer.current=setInterval(()=>{value=Math.min(100,value+20);setProgress(value);if(value===100)clearInterval(timer.current);},160);
   return;
  }
  try{
   if(!await flush()){setError('Finish saving your open draft before updating.');return;}
   await call('openUpdatePage',offer?.version);close();
  }catch{setError('Could not open the official release page.');}
 };
 return <>{visible&&<div className="update-notice"><span role="status">v{offer.version} available{offer.mode==='demo'?' · preview':''}</span><button className="primary-button" onClick={()=>setOpen(true)}>Update</button><button className="text-button" onClick={dismiss}>Later</button></div>}
 {open&&<Dialog title={offer?.version?`Update to v${offer.version}`:'Software updates'} onClose={close}>
  <p className="dialog-intro">{offer?.mode==='demo'?'Demonstration only. This preview won’t download or install software.':offer?.mode==='manual'?'Open the official GitHub release to review the notes and download the installer manually.':offer?.mode==='offline'?'The tablet app stays offline. You can check for a signed APK in your browser.':offer?.mode==='source'?'For source-launcher copies, update your existing checkout instead of installing another copy.':status}</p>
  {progress!==null&&<p className="update-progress" role="status">{progress===100?'Simulation complete. No software was downloaded or installed.':<>Simulated download: <progress value={progress} max="100" aria-label="Simulated download progress"/> {progress}%</>}</p>}
  {error&&<p role="alert" className="planning-error">{error}</p>}
  <div className="insert-actions"><button type="button" className="text-button" data-autofocus onClick={close}>{progress===100?'Done':'Later'}</button>{offer?.mode==='demo'?<button className="primary-button" disabled={progress!==null} onClick={start}>Simulate download</button>:offer&&<button className="primary-button" onClick={start}><ArrowUpRight size={14}/>Open releases</button>}</div>
 </Dialog>}</>;
}
