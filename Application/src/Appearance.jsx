import {useState} from 'react';
import Dialog from './Dialog';
import './appearance.css';

const key='vc-dashboard-appearance';
const accents={crimson:['Crimson','#c8102e'],ocean:['Ocean','#0967c2'],forest:['Forest','#147249'],plum:['Plum','#8246a8'],copper:['Copper','#a04716']};
const isLogo=value=>typeof value==='string'&&value.length<400000&&/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(value);
export function readAppearance(){
  try{const saved=JSON.parse(localStorage.getItem(key));return {accent:Object.hasOwn(accents,saved?.accent)?saved.accent:'crimson',logo:isLogo(saved?.logo)?saved.logo:null};}
  catch{return {accent:'crimson',logo:null};}
}
export function saveAppearance(value){localStorage.setItem(key,JSON.stringify(value));}
async function prepareLogo(file){
  if(!['image/png','image/jpeg','image/webp','image/gif'].includes(file.type)||file.size>8*1024*1024)throw Error('Choose a PNG, JPEG, WebP or GIF smaller than 8 MB.');
  const source=await createImageBitmap(file);
  try{
    const scale=Math.min(1,192/Math.max(source.width,source.height)),canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(source.width*scale));canvas.height=Math.max(1,Math.round(source.height*scale));
    canvas.getContext('2d').drawImage(source,0,0,canvas.width,canvas.height);
    return canvas.toDataURL('image/png');
  }finally{source.close();}
}
export default function Appearance({mode,value,onSave,onClose}){
  const [error,setError]=useState(''),[busy,setBusy]=useState(false);
  function save(change){try{onSave({...value,...change});setError('');}catch{setError('Could not save personalization on this device.');}}
  async function upload(event){
    const file=event.currentTarget.files[0];event.currentTarget.value='';if(!file)return;
    setBusy(true);setError('');
    try{save({logo:await prepareLogo(file)});}catch(e){setError(e.message||'Could not open that image.');}finally{setBusy(false);}
  }
  return <Dialog title={mode==='logo'?'Dashboard logo':'Personalization'} onClose={onClose} className="appearance-dialog">
    {mode!=='logo'&&<fieldset><legend>Accent color</legend><div className="accent-options">{Object.entries(accents).map(([id,[label,color]])=><button key={id} className="accent-option" type="button" aria-pressed={value.accent===id} onClick={()=>save({accent:id})}><i style={{background:color}} aria-hidden="true"/>{label}</button>)}</div></fieldset>}
    <fieldset><legend>Header logo</legend><label className="logo-input">Upload logo<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" disabled={busy} onChange={upload}/></label>
    <p className="planning-help">Images are fitted without cropping and stay on this device.</p>
    <button type="button" className="text-button" disabled={!value.logo||busy} onClick={()=>save({logo:null})}>Use original logo</button></fieldset>
    {error&&<p role="alert" className="planning-error">{error}</p>}
  </Dialog>;
}
