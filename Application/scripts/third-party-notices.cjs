const fs=require('node:fs/promises');
const path=require('node:path');
const roots=['@codemirror/lang-markdown','@codemirror/language','@codemirror/state','@codemirror/view','@lezer/markdown','codemirror','dompurify','lucide-react','marked','react','react-dom','yaml'];

(async()=>{
 const visited=new Set(),sections=[];
 async function visit(name,from=process.cwd()){
  let dir;
  try{dir=path.dirname(require.resolve(`${name}/package.json`,{paths:[from]}));}
  catch{
   dir=path.dirname(require.resolve(name,{paths:[from]}));
   while(true){try{if(JSON.parse(await fs.readFile(path.join(dir,'package.json'),'utf8')).name===name)break;}catch{}const parent=path.dirname(dir);if(parent===dir)throw Error(`Package metadata missing: ${name}`);dir=parent;}
  }
  const pkg=JSON.parse(await fs.readFile(path.join(dir,'package.json'),'utf8')),key=`${name}@${pkg.version}`;
  if(visited.has(key))return;visited.add(key);
  const licenses=(await fs.readdir(dir)).filter(f=>/^(licen[sc]e|copying|notice)(\.|$)/i.test(f));
  if(!licenses.length)throw Error(`License text missing: ${key}`);
  sections.push(`${key}\n${'='.repeat(key.length)}\n${(await Promise.all(licenses.map(f=>fs.readFile(path.join(dir,f),'utf8')))).join('\n\n')}`);
  for(const dependency of Object.keys(pkg.dependencies||{}))await visit(dependency,dir);
 }
 for(const name of roots)await visit(name);
 for(const font of ['Inter','PlayfairDisplay','SourceSerif4'])sections.push(`${font} font\n${await fs.readFile(`build/licenses/${font}-OFL.txt`,'utf8')}`);
 await fs.writeFile('THIRD-PARTY-NOTICES.txt',`VC Daily Dashboard — third-party software and fonts\n\nElectron and Chromium notices are included alongside the application executable in LICENSE.electron.txt and LICENSES.chromium.html. The V·C monogram is the application owner's original branding.\n\n${sections.join('\n\n'+'-'.repeat(72)+'\n\n')}`);
 console.log(`Third-party notices prepared for ${visited.size} bundled packages and three font families.`);
})().catch(e=>{console.error(e);process.exit(1);});
