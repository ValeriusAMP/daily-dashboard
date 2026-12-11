const releases='https://github.com/ValeriusAMP/daily-dashboard/releases';
const feed='https://api.github.com/repos/ValeriusAMP/daily-dashboard/releases?per_page=30';
const tag=/^v(\d{1,8}\.\d{1,8}\.\d{1,8})$/;
const parts=v=>v.split('.').map(Number);
function compare(a,b){const p=parts(a),q=parts(b);return p[0]-q[0]||p[1]-q[1]||p[2]-q[2];}
function windowsReleasePage(version){
 if(version===undefined)return releases;
 if(typeof version!=='string'||!tag.test('v'+version))throw Error('Invalid Windows release version.');
 return `${releases}/tag/v${version}`;
}
async function findWindowsUpdate(installed,request=fetch){
 if(!tag.test('v'+installed))throw Error('Unsupported Windows version.');
 const response=await request(feed,{headers:{Accept:'application/vnd.github+json','User-Agent':'VC-Daily-Dashboard'},signal:AbortSignal.timeout(8000),redirect:'error'});
 if(!response.ok)throw Error(`Update check failed (${response.status}).`);
 const entries=await response.json();
 if(!Array.isArray(entries))throw Error('Unexpected releases response.');
 const candidates=entries.flatMap(r=>{
  const version=r?.tag_name?.match(tag)?.[1];
  return version&&r.draft===false&&r.prerelease===false&&r.assets?.some(a=>a.state==='uploaded'&&a.name===`VC-Daily-Dashboard-Setup-${version}-x64.exe`)&&compare(version,installed)>0?[version]:[];
 }).sort(compare);
 return candidates.length?{mode:'manual',version:candidates.at(-1)}:null;
}
module.exports={findWindowsUpdate,windowsReleasePage};
