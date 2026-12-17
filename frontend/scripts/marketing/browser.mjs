import fs from 'node:fs/promises';
export async function connect(url = 'about:blank', width = 1440, height = 1000) {
  const target = await fetch('http://127.0.0.1:9361/json/new?about:blank', {method:'PUT'}).then(r=>r.json());
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise(r=>ws.addEventListener('open',r,{once:true}));
  let id=0; const pending=new Map(); const errors=[];
  const send=(method,params={})=>new Promise((resolve,reject)=>{const n=++id;pending.set(n,{resolve,reject});ws.send(JSON.stringify({id:n,method,params}));});
  ws.addEventListener('message', e=>{const m=JSON.parse(e.data); if(m.id){const p=pending.get(m.id);pending.delete(m.id);if(m.error) p?.reject(m.error); else p?.resolve(m.result);} if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);});
  await send('Runtime.enable'); await send('Page.enable');
  await send('Page.bringToFront');
  await send('Emulation.setFocusEmulationEnabled',{enabled:true});
  await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
  const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw new Error((r.exceptionDetails.exception?.description??r.exceptionDetails.text)+'\n'+expression);return r.result.value;};
  const navigate=async url=>{await send('Page.navigate',{url});};
  const shot=async name=>{const r=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});await fs.writeFile(new URL(name,import.meta.url),Buffer.from(r.data,'base64'));};
  await navigate(url);
  return {send,evaluate,navigate,shot,errors,close:()=>ws.close()};
}
