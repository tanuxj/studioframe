/** Capture only an isolated fictional demo. See README.md. No customer data. */
import fs from 'node:fs/promises';
import path from 'node:path';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const sharp=createRequire(require.resolve('next/package.json'))('sharp');
import {connect} from './browser.mjs';
const sessionFile=process.env.STUDIOFRAME_DEMO_SESSION;
if(!sessionFile)throw Error('Set STUDIOFRAME_DEMO_SESSION to the isolated demo session file.');
const s=JSON.parse(await fs.readFile(sessionFile,'utf8'));
if(!s.email?.startsWith('ui-review-')||!s.email.endsWith('@studioframe.test'))throw Error('Only isolated review accounts may be captured.');
const b=await connect(),base=process.env.STUDIOFRAME_ORIGIN??'http://localhost:3000',p=s.projects[0].id;
const out=path.resolve('public/images/product');await fs.mkdir(out,{recursive:true});
async function wait(expr){for(let i=0;i<400;i++){if(await b.evaluate(expr))return;await new Promise(r=>setTimeout(r,150));}throw Error('Screen failed to load: '+expr);}
try{
 await b.send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:2,mobile:false});
 for(const c of s.cookies)await b.send('Network.setCookie',c);
 for(const [name,route,ready]of [
 ['overview',`/projects/${p}`,'[data-testid=project-overview]'],
 ['screenplay',`/projects/${p}/screenplay/${s.script.id}`,'[contenteditable]'],
 ['breakdown',`/projects/${p}/breakdown/${s.script.id}`,'[data-testid=breakdown-workspace]'],
 ['storyboard',`/projects/${p}/storyboards/${s.board}`,'main'],
 ['shotlist',`/projects/${p}/shot-lists/${s.shotList}`,'main'],
 ['schedule',`/projects/${p}/stripboard/${s.overviewSeed.scheduleId}`,'main'],
 ['crew',`/projects/${p}/cast-crew`,'main'],
 ]){
  await b.navigate(base+route);await wait(`!!document.querySelector(${JSON.stringify(ready)})`);
  await b.evaluate('document.fonts.ready.then(()=>true)');await new Promise(r=>setTimeout(r,1800));
  if(name==='crew')await b.evaluate(`document.querySelectorAll('[role=tab]')[1].click();void 0`);
  const body=await b.evaluate('document.body.innerText');if(body.includes('This page could not be found'))throw Error('Missing route '+route);
  const shot=await b.send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  await sharp(Buffer.from(shot.data,'base64')).webp({quality:86}).toFile(path.join(out,name+'.webp'));
  console.log('Captured',name);
 }
 if(b.errors.length)throw Error(JSON.stringify(b.errors));
}finally{b.close();}
