import {rolldown} from 'rolldown';
import {readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const manifest=JSON.parse(await readFile('package.json','utf8'));
const shims=fileURLToPath(new URL('../android/web/node-shims.mjs',import.meta.url));
const modules={'node:fs/promises':'filesystem','node:fs':'fsConstants','node:path':'paths','node:crypto':'cryptoShim'};
const bundle=await rolldown({input:'android/web/bridge.mjs',platform:'browser',plugins:[{
  name:'android-node-ports',
  resolveId(id){return Object.hasOwn(modules,id)?'\0android-'+id:null;},
  load(id){if(id.startsWith('\0android-')){
    const name=modules[id.slice(9)];
    const methods={filesystem:'readFile writeFile mkdir rename unlink link copyFile readdir open',paths:'join resolve basename extname sep relative',cryptoShim:'randomUUID createHash',fsConstants:'constants'}[name].split(' ');
    return `import {${name} as value} from ${JSON.stringify(shims)};${methods.map(key=>`export const ${key}=value.${key};`).join('')}`;
  }
  }
}]});
await bundle.write({file:'dist/android-bridge.js',format:'iife',codeSplitting:false});
await bundle.close();
const path='dist/index.html',html=await readFile(path,'utf8');
if(!html.includes('</title>')||html.includes('android-bridge.js'))throw Error('Build the renderer before adding the Android bridge');
await writeFile(path,html.replace('</title>','</title><script src="./android-bridge.js"></script>'));
const xml=await readFile('android/Manifest.xml','utf8');
const version=xml.match(/android:versionName="([^"]+)"/)?.[1];
if(version!==manifest.version && !version?.startsWith(`${manifest.version}-android.`))throw Error('Android and dashboard versions differ');
