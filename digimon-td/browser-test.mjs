import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import os from 'node:os'; const root=process.cwd(),temp=await fs.realpath(os.tmpdir()),profile=await fs.mkdtemp(path.join(temp,'digitd-legacy-'));
const types={'.html':'text/html','.css':'text/css','.js':'text/javascript','.png':'image/png','.webp':'image/webp'};
const server=createServer(async(req,res)=>{try{const pathname=new URL(req.url,'http://localhost').pathname;const f=path.resolve(root,'.'+(pathname==='/'?'/legacy.html':pathname));if(!f.startsWith(root+path.sep))throw Error();const body=await fs.readFile(f);res.writeHead(200,{'Content-Type':types[path.extname(f)]||'application/octet-stream'});res.end(body)}catch{res.writeHead(404);res.end()}});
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
 for(const [w,h,mobile] of [[320,568,true],[360,640,true],[375,667,true],[390,844,true],[640,450,false],[844,390,true],[768,910,false],[1280,900,false],[1920,1080,false]]){
  await cdp('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile});
  await cdp('Page.navigate',{url});await sleep(550);
  assert.equal(await js('document.querySelectorAll(".partner").length'),8);
  for(let retries=0;retries<50;retries++){if(await js('Array.from(document.querySelectorAll(".partner img")).every(i=>i.complete&&i.naturalWidth>0)'))break;await sleep(100)}
  assert.equal(await js('Array.from(document.querySelectorAll(".partner img")).every(i=>i.complete&&i.naturalWidth>0)'),true);
  assert.equal(await js('document.querySelectorAll(".partner .portrait").length'),8);
  {const shot=await cdp('Page.captureScreenshot',{format:'png'});await fs.writeFile(path.join(root,'.test-roster-'+w+'.png'),Buffer.from(shot.data,'base64'));}
  assert.equal(await js('document.documentElement.scrollWidth<=innerWidth'),true);
  assert.equal(await js('document.getElementById("start").disabled'),true);
  await js('document.querySelector(".partner").focus(); document.querySelector(".partner").click()'); assert.equal(await js('document.activeElement.dataset.line'),'0'); await js('document.querySelectorAll(".partner").forEach(b=>b.click())');
  assert.equal(await js('document.querySelectorAll(".partner.selected").length'),5);
  await js('document.getElementById("start").click()');
  assert.equal(await js('document.querySelectorAll("[data-starter]").length'),5);assert.equal(await js('document.getElementById("menu").inert'),true); await js('document.querySelector("#back").click()'); assert.equal(await js('document.getElementById("menu").inert'),false);await js('document.getElementById("start").click()');
  await js(w===390?'document.querySelectorAll("[data-starter]")[2].click()':'document.querySelector("[data-starter]").click()');
  assert.equal(await js('document.getElementById("battle").hidden'),false);
  assert.equal(await js('document.documentElement.scrollHeight<=innerHeight+1'),true);
  assert.equal(await js('document.querySelectorAll(".ally-card").length'),5);assert.equal(await js('scrollY'),0);
  assert.equal(await js('document.getElementById("pause").getBoundingClientRect().width>=44'),true);
  await js('document.querySelector(".ally-card.deployed").click()');assert.equal(await js('document.querySelector("#dialog-title")!==null'),true);if(w===360){const shot=await cdp('Page.captureScreenshot',{format:'png'});await fs.writeFile(path.join(root,'.test-inspect-360.png'),Buffer.from(shot.data,'base64'));}await js('document.getElementById("resume").click()');
  await js('document.querySelector(".ally-card.reserve").click()');assert.equal(await js('document.querySelector("#dialog-title")!==null'),true);await js('document.getElementById("resume").click()');
  assert.equal(await js('document.documentElement.scrollWidth<=innerWidth'),true);
  await js('document.getElementById("pause").click()');
  assert.equal(await js('document.getElementById("pause").textContent'),'▶');
  await js('document.getElementById("pause").click(); document.getElementById("speed").click()');
  assert.equal(await js('document.getElementById("speed").textContent'),'2×');
  await sleep(w===390?4200:150);
  const shot=await cdp('Page.captureScreenshot',{format:'png'});await fs.writeFile(path.join(root,'.test-'+w+'.png'),Buffer.from(shot.data,'base64'));
  if(w===390){
   await js('document.getElementById("arena").focus();document.getElementById("arena").dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true}))');assert.equal(await js('document.querySelector("#dialog-title")!==null'),true);await js('document.getElementById("resume").click()');
   for(let i=0;i<60;i++){if(await js('document.querySelector("[data-card]")!==null'))break;await sleep(500)}
   assert.equal(await js('document.querySelectorAll("[data-card]").length'),3);const rewardShot=await cdp('Page.captureScreenshot',{format:'png'});await fs.writeFile(path.join(root,'.test-reward-'+w+'.png'),Buffer.from(rewardShot.data,'base64'));await js('document.querySelector("[data-card]").click()');assert.equal(await js('document.getElementById("wave").textContent'),'01');assert.equal(await js('document.querySelector("[data-card]").getAttribute("aria-pressed")'),'true');await js('document.getElementById("confirm-reward").click()');assert.equal(await js('document.getElementById("wave").textContent'),'02');
  }
  await js('document.getElementById("quit").click();document.getElementById("restart").click()');assert.equal(await js('document.getElementById("menu").hidden'),false);
  console.log('PASS Chromium viewport',w,h);
 }
 assert.equal(exceptions.length,0,JSON.stringify(exceptions));console.log('PASS browser: selection, 5 slots, start, pause, speed, reward, next wave, exit, no JS exceptions');
}finally{ws?.close();chrome.kill();server.close();await sleep(1000);assert.equal(path.dirname(await fs.realpath(profile)),temp);assert(path.basename(profile).startsWith('digitd-legacy-'));try{await fs.rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:500})}catch(e){console.warn('Temporary browser profile cleanup needed:',profile,e.code)}}
