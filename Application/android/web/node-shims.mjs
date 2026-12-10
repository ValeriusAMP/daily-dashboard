const native = window.DashboardNative;
export function unwrap(result) {
  const reply = JSON.parse(result);
  if (reply.error) throw Object.assign(Error(reply.error),{code:reply.code});
  return reply.value;
}
const invoke = (op,...args) => unwrap(native.storage(op,JSON.stringify(args)));
const asyncOp = op => async (...args) => invoke(op,...args);
export const filesystem = {
  readFile:asyncOp('read'),writeFile:asyncOp('write'),mkdir:asyncOp('mkdir'),rename:asyncOp('rename'),
  unlink:asyncOp('unlink'),link:asyncOp('link'),copyFile:asyncOp('copy'),
  async readdir(dir) {return invoke('list',dir).map(entry=>({...entry,isFile:()=>entry.file}));},
  async open(file,flag) {
    invoke('write',file,'',{flag});
    return {async writeFile(content){invoke('write',file,content);},async sync(){},async close(){}};
  }
};
const normalize = value => value.split('/').reduce((parts,part)=>{
  if(part==='..')parts.pop(); else if(part && part!=='.')parts.push(part);
  return parts;
},[]).join('/');
export const paths = {
  join:(...args)=>'/'+normalize(args.join('/')),
  resolve:(...args)=>'/'+normalize(args.join('/')),
  basename:value=>value.split('/').at(-1),
  extname:value=>value.match(/\.[^./]+$/)?.[0]||'',
  sep:'/',
  relative:(from,to)=>to.startsWith(from+'/')?to.slice(from.length+1):'../'+to.slice(1)
};
export const cryptoShim = {
  randomUUID:()=>window.crypto.randomUUID(),
  createHash:()=>({update:value=>({digest:()=>invoke('sha256',value)})})
};
export const fsConstants = {constants:{COPYFILE_EXCL:1}};
