const test=require('node:test');
const assert=require('node:assert/strict');
const {findWindowsUpdate}=require('../electron/update-check.cjs');
const release=version=>({tag_name:`v${version}`,draft:false,prerelease:false,assets:[{name:`VC-Daily-Dashboard-Setup-${version}-x64.exe`,state:'uploaded'}]});

test('offers the newest stable Windows installer even when Android has a newer tag',async()=>{
 const result=await findWindowsUpdate('1.3.0',async()=>({ok:true,json:async()=>[release('1.9.0'),release('1.10.0'),release('9.0.0-android.2'),{...release('10.0.0'),prerelease:true}]}));
 assert.deepEqual(result,{mode:'manual',version:'1.10.0'});
});
test('does not offer the installed or an older version',async()=>{
 assert.equal(await findWindowsUpdate('1.3.0',async()=>({ok:true,json:async()=>[release('1.3.0'),release('1.2.9')]})),null);
});
test('reports feed failure rather than saying an offline app is current',async()=>{
 await assert.rejects(findWindowsUpdate('1.3.0',async()=>({ok:false,status:503})),/503/);
});
