const {test}=require('node:test');
const assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const install=require('../electron/close-guard.cjs');
function fixture(t,response=0){
 const win=new EventEmitter(),ipc=new EventEmitter();let requests=0,destroyed=false,id;
 win.webContents={mainFrame:{},send:(channel,token)=>{assert.equal(channel,'dashboard:before-close');id=token;requests++;}};
 win.isDestroyed=()=>destroyed;
 win.close=()=>{let blocked=false;win.emit('close',{preventDefault:()=>blocked=true});if(!blocked){destroyed=true;win.emit('closed');}};
 const guard=install(win,ipc,{showMessageBox:async()=>({response})});
 t.after(()=>win.emit('closed'));
 return {win,ipc,guard,reply:(ready,token=id,sender=win.webContents)=>ipc.emit('dashboard:close-result',{sender,senderFrame:win.webContents.mainFrame},token,ready),get requests(){return requests;},get closed(){return destroyed;}};
}
test('close waits for a successful renderer flush and ignores repeated close clicks',t=>{
 const f=fixture(t);f.win.close();f.win.close();assert.equal(f.requests,1);assert.equal(f.closed,false);f.reply(true);assert.equal(f.closed,true);assert.equal(f.ipc.listenerCount('dashboard:close-result'),0);
});
test('a failed save keeps the window open and permits a later successful retry',async t=>{
 const f=fixture(t);f.win.close();f.reply(false);await new Promise(setImmediate);assert.equal(f.closed,false);f.win.close();assert.equal(f.requests,2);f.reply(true);assert.equal(f.closed,true);
});
test('discard requires an explicit choice after a failed save',async t=>{
 const f=fixture(t,1);f.win.close();assert.equal(f.guard.shouldDiscard(),false);f.reply(false);await new Promise(setImmediate);assert.equal(f.closed,true);assert.equal(f.guard.shouldDiscard(),true);
});
test('a foreign sender or stale token cannot authorize closing',t=>{
 const f=fixture(t);f.win.close();f.reply(true,'old-request');f.reply(true,undefined,{});assert.equal(f.closed,false);f.reply(true);assert.equal(f.closed,true);
});
