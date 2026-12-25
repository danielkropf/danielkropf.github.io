import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
const root=process.cwd(),profile=path.join(root,'.headless-test-profile');
const types={'.html':'text/html','.css':'text/css','.js':'text/javascript','.png':'image/png','.webp':'image/webp'};
const server=createServer(async(req,res)=>{try{const pathname=new URL(req.url,'http://localhost').pathname;const f=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));if(!f.startsWith(root+path.sep))throw Error();const body=await fs.readFile(f);res.writeHead(200,{'Content-Type':types[path.extname(f)]||'application/octet-stream'});res.end(body)}catch{res.writeHead(404);res.end()}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url='http://127.0.0.1:'+server.address().port;
const chrome=spawn('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore',windowsHide:true});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));let ws;
try{
 let port;for(let i=0;i<100;i++){try{port=(await fs.readFile(path.join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0];break}catch{await sleep(100)}}
 assert(port,'Chrome debug port missing');
 const page=(await (await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(t=>t.type==='page');
 ws=new WebSocket(page.webSocketDebuggerUrl);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});
 let seq=0;const pending=new Map(),exceptions=[];
 ws.onmessage=ev=>{const m=JSON.parse(ev.data);if(m.id){const p=pending.get(m.id);if(p){pending.delete(m.id);m.error?p.reject(m.error):p.resolve(m.result)}}if(m.method==='Runtime.exceptionThrown')exceptions.push(m.params.exceptionDetails)};
 const cdp=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}))});
 const js=async expression=>(await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true})).result.value;
 await cdp('Runtime.enable');await cdp('Page.enable');
 for(const [w,h,mobile] of [[360,640,true],[390,844,true],[1280,900,false]]){
  await cdp('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile});
  await cdp('Page.navigate',{url});await sleep(550);
  assert.equal(await js('document.querySelectorAll(".partner").length'),8);
  assert.equal(await js('Array.from(document.querySelectorAll(".partner img")).every(i=>i.complete&&i.naturalWidth>0)'),true);
  assert.equal(await js('document.querySelectorAll(".partner .placeholder-label").length'),2);
  if(w===390){const shot=await cdp('Page.captureScreenshot',{format:'png'});await fs.writeFile(path.join(root,'.test-roster.png'),Buffer.from(shot.data,'base64'));}
  assert.equal(await js('document.documentElement.scrollWidth<=innerWidth'),true);
  assert.equal(await js('document.getElementById("start").disabled'),true);
  await js('document.querySelectorAll(".partner").forEach(b=>b.click())');
  assert.equal(await js('document.querySelectorAll(".partner.selected").length'),5);
  await js('document.getElementById("start").click()');
  assert.equal(await js('document.querySelectorAll("[data-starter]").length'),5);
  await js(w===390?'document.querySelectorAll("[data-starter]")[2].click()':'document.querySelector("[data-starter]").click()');
  assert.equal(await js('document.getElementById("battle").hidden'),false);
  assert.equal(await js('document.documentElement.scrollWidth<=innerWidth'),true);
  await js('document.getElementById("pause").click()');
  assert.equal(await js('document.getElementById("pause").textContent'),'▶');
  await js('document.getElementById("pause").click(); document.getElementById("speed").click()');
  assert.equal(await js('document.getElementById("speed").textContent'),'2×');
  await sleep(w===390?4200:150);
  const shot=await cdp('Page.captureScreenshot',{format:'png'});await fs.writeFile(path.join(root,'.test-'+w+'.png'),Buffer.from(shot.data,'base64'));
  if(w===390){
   for(let i=0;i<60;i++){if(await js('document.querySelector("[data-card]")!==null'))break;await sleep(500)}
   assert.equal(await js('document.querySelectorAll("[data-card]").length'),3);await js('document.querySelector("[data-card]").click()');assert.equal(await js('document.getElementById("wave").textContent'),'02');
  }
  await js('document.getElementById("quit").click();document.getElementById("restart").click()');assert.equal(await js('document.getElementById("menu").hidden'),false);
  console.log('PASS Chromium viewport',w,h);
 }
 assert.equal(exceptions.length,0,JSON.stringify(exceptions));console.log('PASS browser: selection, 5 slots, start, pause, speed, reward, next wave, exit, no JS exceptions');
}finally{ws?.close();chrome.kill();server.close();await sleep(1000);assert.equal(path.dirname(profile),root);try{await fs.rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:500})}catch(e){console.warn('Temporary browser profile cleanup needed:',profile,e.code)}}
