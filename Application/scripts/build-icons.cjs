const fs=require('node:fs/promises');
const {chromium}=require('@playwright/test');

(async()=>{
 const logo=await fs.readFile('public/logo.svg','utf8');
 const inner=logo.slice(logo.indexOf('>')+1,logo.lastIndexOf('</svg>'));
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><rect width="256" height="256" rx="46" fill="#0a0a0c"/><svg x="28" y="48" width="200" height="160" viewBox="110 122 185 148">${inner}</svg></svg>`;
 await fs.mkdir('build',{recursive:true});await fs.writeFile('build/icon.svg',svg);
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try{
  const frames=[];
  for(const size of [16,24,32,48,64,128,256,512]){
   const page=await browser.newPage({viewport:{width:size,height:size},deviceScaleFactor:1});
   await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block;width:100vw;height:100vh}</style>${svg}`);
   const png=await page.screenshot({omitBackground:true});await page.close();
   if(size===512)await fs.writeFile('electron/icon.png',png);else frames.push({size,png});
  }
  const header=Buffer.alloc(6+16*frames.length);header.writeUInt16LE(1,2);header.writeUInt16LE(frames.length,4);
  let offset=header.length;
  frames.forEach(({size,png},i)=>{const entry=6+16*i;header[entry]=size===256?0:size;header[entry+1]=size===256?0:size;header.writeUInt16LE(1,entry+4);header.writeUInt16LE(32,entry+6);header.writeUInt32LE(png.length,entry+8);header.writeUInt32LE(offset,entry+12);offset+=png.length;});
  await fs.writeFile('build/icon.ico',Buffer.concat([header,...frames.map(f=>f.png)]));
  console.log('Original monogram rendered to a 512px PNG and seven-size Windows ICO.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
