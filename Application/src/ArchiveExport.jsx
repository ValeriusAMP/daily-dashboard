import {Download,CheckCircle2,X} from 'lucide-react';

export default function ArchiveExport({count,exporting,receipt,onExport,onDismiss}){
 return <>
  <div className="archive-export-bar">
   <p><span className="numeric-accent">{count}</span> archived tasks · full notes included<br/>After saving, exported tasks move to Recovery.</p>
   <button className="export-button" onClick={onExport} disabled={exporting||!count} aria-busy={exporting} title="Export all archived tasks, including those outside search results"><Download size={14}/>{exporting?'Exporting…':'Export JSON'}</button>
  </div>
  {receipt&&<div className="export-receipt" role="status">
   <CheckCircle2 size={15}/>
   <div>
    <p>{receipt.exportedCount?`JSON saved · ${receipt.exportedCount} tasks exported. ${receipt.clearedCount} cleared from the archive.`:'The archive is empty. No file was created.'}</p>
    {receipt.path&&<p className="export-path">{receipt.path}</p>}
    {receipt.clearedCount>0&&<p>Original documents are available in Recovery.</p>}
    {(receipt.warning||receipt.retainedCount>0)&&<p>{receipt.warning||`${receipt.retainedCount} changed or unavailable tasks could not be cleared. Review the archive before exporting again.`}</p>}
   </div>
   <button className="icon-button" aria-label="Dismiss export details" onClick={onDismiss}><X size={13}/></button>
  </div>}
 </>;
}
