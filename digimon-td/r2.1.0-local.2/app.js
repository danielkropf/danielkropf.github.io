import {installControls} from '../controls-v3.js?v=2.1.0-local.2';
import {createState,HZ,SPEEDS,nextSpeed,SIZE,STARTERS,member,TARGETS} from './domain.js';
import {Game} from './game.js';
import {FORMS} from './catalog.js';
import {decode,encode,SLOT} from './store.js';
import {Persistence} from './persistence.js';
import {paths} from './progress.js';
import {menu,eggs} from './ui/entry.js';
import {base,partner,globalTree} from './ui/base.js';
import {field,updateField,disposeField} from './ui/field.js';
import {album} from './ui/album.js';
import {offer,result} from './ui/rewards.js';
import {dialog} from './ui/dialogs.js';

const main=document.getElementById('main');
const modal=document.getElementById('dialog');
const file=document.getElementById('import-file');
const toast=document.getElementById('toast');
const announce=document.getElementById('announcer');
const persistence=new Persistence(failure=>showFailure(failure));
const views={menu,eggs,base,partner,global:globalTree,album,battle:c=>field(c),
  offer:c=>field(c,offer(c)),result};
const v={page:'menu',pid:null,tab:'summary',albumId:null,
  sheet:false,filter:'all',node:null,gallery:false,speed:1,eggs:[],slot:0};
const prefs={text:false,contrast:false,reduced:false};
let game=null,popup=null,stopSky=null,toastTimer=null,dialogOrigin=null,returnPage=null,busy=false;
const ctx=()=>({game,s:game?.state,v,prefs,storage:persistence.vault?persistence:null});
const inField=()=>['battle','offer'].includes(v.page);
const randomSeed=()=>crypto.getRandomValues(new Uint32Array(1))[0];
const prefKey=SLOT+'/preferences',speedKey=SLOT+'/speed';
function preferences() {
  const html=document.documentElement;
  html.toggleAttribute('data-texto',prefs.text);
  html.toggleAttribute('data-contraste',prefs.contrast);
  html.toggleAttribute('data-menos-movimento',prefs.reduced);
}
function loadSettings() {
  try {
    const savedSpeed=Number(localStorage.getItem(speedKey));
    if(SPEEDS.includes(savedSpeed))v.speed=savedSpeed;
    const settings=JSON.parse(localStorage.getItem(prefKey));
    for(const key of Object.keys(prefs))prefs[key]=settings?.[key]===true;
  } catch { /* A sessão funciona sem armazenamento de preferências. */ }
  preferences();
}
function flash(text) {
  clearTimeout(toastTimer);
  toast.textContent=text;
  if(text)toastTimer=setTimeout(()=>{toast.textContent='';},2200);
}
function keyOf(el) {
  if(!el?.dataset.act)return null;
  const {act,a,b}=el.dataset;
  return {act,a,b};
}
function refocus(root,key) {
  const el=key&&Array.from(root.querySelectorAll('[data-act]:enabled')).find(n=>
    n.dataset.act===key.act&&(key.a===undefined||n.dataset.a===key.a)&&(key.b===undefined||n.dataset.b===key.b)
    &&n.getClientRects().length);
  if(el)el.focus({preventScroll:true});
  return !!el;
}
function save() { persistence.write(game.snapshot()); }
function apply(command,...args) {
  if(!game?.command(command,...args))return false;
  if(command!=='special')save();
  return true;
}

// O desenho é contínuo no combate. Trocar de tela e abrir um diálogo são
// as únicas operações que recriam uma região inteira da interface.
const stepMs=1000/HZ;
let raf=0,previousFrame=null,accumulator=0;
function clock() {
  if(raf)cancelAnimationFrame(raf);
  raf=0;previousFrame=null;
  if(!game)return;
  game.paused=v.page!=='battle'||!!popup||document.hidden;
  if(!game.paused)raf=requestAnimationFrame(frame);
}
function frame(now) {
  raf=0;
  if(game.paused||v.page!=='battle')return;
  if(previousFrame!==null)accumulator+=Math.max(0,Math.min(250,now-previousFrame))*v.speed;
  previousFrame=now;
  while(accumulator>=stepMs) {
    accumulator-=stepMs;
    if(game.tick()) {
      save();resumeState();
      return;
    }
  }
  updateField(ctx());
  raf=requestAnimationFrame(frame);
}
function draw(page=v.page,fresh=false,focus=keyOf(document.activeElement)) {
  const changed=page!==v.page||fresh;
  const scroll=changed?0:scrollY;
  if(changed){flash('');accumulator=0;}
  stopSky?.();disposeField();
  v.page=page;
  main.dataset.page=page;
  main.innerHTML=views[page](ctx());
  stopSky=DigiArt.desenhar(main);
  if(inField())updateField(ctx());
  if(!popup&&(changed||!refocus(main,focus)))main.focus({preventScroll:true});
  window.scrollTo({top:scroll,behavior:'instant'});
  const title=main.querySelector('h1')?.textContent;
  if(changed)announce.textContent=title||'DigiTD';
  clock();
}
function resumeState() {
  const s=game.state;
  if(s.phase==='rebirth')v.slot=0;
  draw(s.phase==='rebirth'?'eggs':s.phase,true);
  if(s.phase==='base'&&s.notice&&(s.notice.events.length||s.notice.unlocked.length))show('notice');
}
function setGame(snapshot) {
  game=snapshot?new Game(snapshot):null;
  Object.assign(v,{pid:snapshot?.profile.partners[0].id,tab:'summary',
    eggs:[],slot:0,sheet:false,albumId:null,filter:'all',node:null,gallery:false});
  returnPage=null;
}
function toMenu() {
  closeDialog();
  if(game)game=new Game(game.snapshot());
  draw('menu',true);
}
function paintPopup(keep=false) {
  const key=keep?keyOf(document.activeElement):null;
  const scroll=keep?modal.scrollTop:0;
  modal.dataset.kind=popup.kind;
  if(popup.kind==='erase')modal.setAttribute('aria-describedby','erase-warning');
  else modal.removeAttribute('aria-describedby');
  modal.innerHTML=dialog(ctx(),popup);
  if(!modal.open)modal.showModal();
  if(!refocus(modal,key))modal.querySelector('h2')?.focus({preventScroll:true});
  modal.scrollTop=scroll;
}
function show(kind,data={},parent=popup) {
  if(!popup)dialogOrigin=document.activeElement;
  if(parent){parent.focus=keyOf(document.activeElement);parent.scroll=modal.scrollTop;}
  popup={kind,...data,parent};
  flash('');
  paintPopup();clock();
}
function closeDialog() {
  popup=null;
  if(modal.open)modal.close();
  modal.replaceChildren();
  dialogOrigin?.focus({preventScroll:true});dialogOrigin=null;
  clock();
}
function dismiss() {
  if(!popup||['recover','conflict','write-error'].includes(popup.kind))return;
  if(popup.kind==='notice')apply('notice');
  if(popup.parent){
    popup=popup.parent;paintPopup();
    refocus(modal,popup.focus);modal.scrollTop=popup.scroll||0;
    return;
  }
  closeDialog();
}
async function showFailure(failure) {
  if(failure.type==='erased'){
    // Não liberar a fila enquanto restar uma cópia antiga aguardando escrita.
    busy=true;
    await persistence.idle;
    if(persistence.failure===failure)forgetProgress('Progresso apagado em outra janela.');
    busy=false;
    return;
  }
  busy=false;
  show(failure.type==='error'?'write-error':failure.type,failure,null);
}
// Notificação sem conteúdo da partida. A transação de IndexedDB decide
// se houve exclusão, mesmo sem BroadcastChannel ou ao sair do cache.
let resetChannel=null;
try {resetChannel=new BroadcastChannel(SLOT+'/erase');} catch { /* Opcional. */ }
function forgetProgress(message) {
  persistence.record=null;
  persistence.failure=null;
  setGame(null);
  closeDialog();
  file.value='';
  previousClick=null;
  v.speed=1;
  for(const k of Object.keys(prefs))prefs[k]=false;
  preferences();
  draw('menu',true);
  flash(message);
}
async function eraseProgress() {
  if(popup?.kind!=='erase'||!game||!persistence.vault)return;
  const screen=popup;
  busy=true;
  try {
    if(!await persistence.erase()){
      if(popup===screen)throw Error('Sem revisão.');
      return;
    }
  } catch {
    if(popup===screen){
      popup.message='Não foi possível apagar. O progresso foi mantido.';
      paintPopup();
    }
    busy=false;
    return;
  }
  // As opções pertencem a outro armazenamento. Uma falha aqui não
  // invalida o commit já concluído nem autoriza retomar a partida.
  let settings=true;
  for(const key of [prefKey,speedKey]){
    try{localStorage.removeItem(key);}catch{settings=false;}
  }
  forgetProgress(settings?'Progresso local apagado.':'Progresso apagado. Alguns ajustes podem permanecer.');
  busy=false;
  try{resetChannel?.postMessage('erased');}catch{ /* A revisão continua protegida. */ }
}
async function checkErased() {
  const {vault,record,failure}=persistence;
  if(busy||!vault||persistence.pending||(!record&&!failure))return;
  try {
    const current=await vault.load();
    if(!current&&!busy&&!persistence.pending&&vault===persistence.vault&&record===persistence.record&&failure===persistence.failure){
      forgetProgress('Progresso apagado em outra janela.');
    }
  } catch { /* Falha de leitura não comprova uma exclusão. */ }
}
if(resetChannel)resetChannel.onmessage=e=>{if(e.data==='erased')checkErased();};
window.addEventListener('pageshow',event=>{if(event.persisted)checkErased();});
async function continueGame() {
  if(!game)return;
  if(!persistence.vault)return resumeState();
  busy=true;
  try {
    await persistence.idle;
    if(persistence.failure)return;
    const latest=await persistence.vault.load();
    if(!latest)return forgetProgress('Progresso apagado em outra janela.');
    if(latest.head!==persistence.record?.head){
      persistence.record=latest;
      setGame(latest.state);
    }
    resumeState();
  } catch {
    show('error',{message:'Não foi possível verificar o perfil. Tente novamente.'});
  } finally {busy=false;}
}
function openAlbum() {
  if(!game)return;
  returnPage={page:v.page,paused:!!popup,scroll:scrollY};
  closeDialog();
  Object.assign(v,{sheet:false,filter:'all',gallery:false,node:null,albumId:game.state.profile.discovered[0]});
  draw('album',true);
}
function back() {
  if(popup){dismiss();return;}
  if(inField()){show('pause');return;}
  switch(v.page) {
    case 'eggs':
      if(game?.state.phase==='rebirth'){if(apply('rebirth-cancel'))resumeState();}
      else draw('menu');
      break;
    case 'base':toMenu();break;
    case 'global': case 'partner': {
      const origin=v.page==='partner'?{act:'partner',a:v.pid}:{act:v.page};
      draw('base');refocus(main,origin);break;
    }
    case 'album':
      if(v.gallery||v.node!==null){v.gallery=false;v.node=null;draw();return;}
      if(v.sheet){v.sheet=false;draw('album',true);refocus(main,{act:'sheet'});return;}
      draw(returnPage.page);window.scrollTo({top:returnPage.scroll,behavior:'instant'});
      if(returnPage.paused)show('pause');
      refocus(returnPage.paused?modal:main,{act:'album'});
      returnPage=null;
      break;
  }
}
function chooseEgg(egg) {
  if(v.page!=='eggs')return;
  const s=game?.state;
  if(s?.phase==='rebirth') {
    const i=v.slot;
    if(!apply('rebirth-egg',s.profile.partners[i].id,egg))return;
    v.slot=(i+1)%SIZE;
  } else if(!s&&STARTERS.includes(egg)) {
    v.eggs[v.slot]=egg;
    v.slot=v.eggs.length<SIZE?v.eggs.length:(v.slot+1)%SIZE;
  } else return;
  draw();
  announce.textContent=FORMS[egg].name+' · '+(s?SIZE:v.eggs.length)+' de '+SIZE;
}
function exportFile() {
  if(!game)return;
  try {
    const data=new Blob([encode(game.snapshot())],{type:'application/json'});
    const url=URL.createObjectURL(data),link=document.createElement('a');
    link.download='DigiTD-Classicos-'+new Date().toISOString().replaceAll(/[:.]/g,'-')+'.json';
    link.href=url;document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  } catch {popup.message='Não foi possível gerar a cópia.';paintPopup();}
}
async function importFile() {
  const source=file.files?.[0];
  file.value='';
  if(!source||popup?.kind!=='save'||busy)return;
  busy=true;
  const screen=popup;
  try {
    if(source.size>4*1024*1024)throw Error('O arquivo ultrapassa 4 MB.');
    const data=decode(await source.text());
    if(screen===popup)show('import',{data});
  } catch {
    if(screen===popup)show('error',{message:'Selecione uma cópia íntegra de Clássicos. O perfil atual foi mantido.'});
  } finally {busy=false;}
}
async function recover() {
  busy=true;
  try {
    const state=await persistence.useLatest();
    closeDialog();setGame(state);draw('menu',true);flash('Perfil carregado.');
  } catch {popup.message='Falha ao abrir a cópia. Reabra a prévia.';paintPopup();}
  finally {busy=false;}
}
async function retry() {
  if(!game)return;
  busy=true;
  try {
    if(await persistence.retry(game.snapshot())) {
      closeDialog();if(inField())show('pause');else flash('Perfil salvo.');
    }
  } finally {busy=false;}
}
function approve() {
  const {kind,a,b,data}=popup;
  if(kind==='erase')return eraseProgress();
  if(kind==='overwrite')return retry();
  closeDialog();
  switch(kind) {
    case 'exit':return toMenu();
    case 'import':setGame(data);save();draw('menu',true);return;
    case 'end-trip':
    case 'rebirth':
      if(apply(kind,a))resumeState();
      return;
    case 'evolve':
      if(apply('evolve',a,b)) {
        v.tab='summary';draw('partner',true);refocus(main,{act:'tab',a:'summary'});
        if(game.state.notice)show('notice');else announce.textContent=FORMS[b].name+' · Evolução concluída';
      }
      return;
    case 'refund': case 'global-refund':
      if(kind==='refund'?apply('refund',a):apply('global','refund')){draw();flash('Pontos devolvidos.');}
  }
}
function action(act,a,b) {
  const s=game?.state;
  switch(act) {
    case 'new':
      if(!s){v.slot=0;v.eggs=[];draw('eggs');}
      break;
    case 'continue':continueGame();break;
    case 'erase':
      if(popup?.kind==='options'&&s&&persistence.vault&&!persistence.failure)show('erase');
      break;
    case 'slot':
      if(v.page==='eggs'&&Number.isInteger(+a)&&+a>=0&&+a<SIZE&&(s||+a<=v.eggs.length)){
        v.slot=+a;draw();
      }
      break;
    case 'egg':chooseEgg(a);break;
    case 'hatch':
      if(!s&&v.eggs.length===SIZE){setGame(createState(v.eggs));save();resumeState();}
      break;
    case 'back':back();break;
    case 'menu':if(v.page==='battle')show('exit');else toMenu();break;
    case 'save': case 'options': case 'pause': case 'team': case 'cards':show(act);break;
    case 'compare':if(s?.phase==='offer')show(act);break;
    case 'end-trip':
      if(popup?.kind==='pause'&&inField()&&s.run)show('end-trip',{a:s.run.id});
      break;
    case 'dismiss':case 'resume':dismiss();break;
    case 'approve':if(popup)approve();break;
    case 'pref':
      if(Object.hasOwn(prefs,a)){
        prefs[a]=!prefs[a];preferences();
        try {localStorage.setItem(prefKey,JSON.stringify(prefs));} catch { /* Só nesta sessão. */ }
        paintPopup(true);if(inField())updateField(ctx());
      }
      break;
    case 'export':exportFile();break;
    case 'import':file.click();break;
    case 'use-latest':recover();break;
    case 'overwrite':show('overwrite');break;
    case 'offline':persistence.offline();closeDialog();show('memory');break;
    case 'retry':retry();break;
    case 'start':case 'endless':
      if(apply('start','forest',randomSeed(),act==='endless'))resumeState();
      break;
    case 'global':draw('global');break;
    case 'partner':
      if(member(s,a)){v.pid=a;v.tab=b||'summary';draw('partner');}
      break;
    case 'tab':v.tab=a;draw();break;
    case 'invest': case 'global-invest':
      if(act==='invest'?apply(act,a,b):apply('global',a)){
        draw();announce.textContent='Talento aprimorado.';
      }
      break;
    case 'refund': case 'global-refund': case 'rebirth':show(act,{a});break;
    case 'evolve':
      if(paths(s,a).some(p=>p.to===b&&p.eligible))show('evolve',{a,b});
      break;
    case 'rebirth-open':if(apply(act))resumeState();break;
    case 'album':openAlbum();break;
    case 'sheet':case 'focus-form':
      if(s.profile.discovered.includes(a)){
        v.albumId=a;v.node=null;v.gallery=false;v.sheet=act==='sheet';draw('album',v.sheet);
        if(!v.sheet)main.querySelector('.a-preview')?.scrollIntoView({block:'nearest'});
      }
      break;
    case 'filter':
      v.filter=a;
      v.albumId=s.profile.discovered.find(id=>a==='all'||FORMS[id].egg===a);
      draw();break;
    case 'node':case 'gallery': {
      const prior=v.gallery?'1':v.node;
      v.node=act==='node'&&a!==''?a:null;v.gallery=act==='gallery'&&!!a;
      draw(v.page,false,{act,a:a?'':prior});
      (main.querySelector('.a-layer')||document.activeElement)?.scrollIntoView({block:'nearest'});
      break;
    }
    case 'equip':
      if(apply('equip',a,+b)){
        draw();
        const p=member(s,a);
        announce.textContent=FORMS[p.form].specials[p.equipped].name+' equipado';
      }
      break;
    case 'auto': case 'target':
      if(apply(act,a)) {
        if(popup)paintPopup(true);
        if(inField()){
          updateField(ctx());
          if(!popup)flash((s.profile.partners.indexOf(member(s,a))+1)+' · '+TARGETS[member(s,a).target]);
        }else draw();
      }
      break;
    case 'special':if(apply(act,a))updateField(ctx());break;
    case 'speed':
      v.speed=nextSpeed(v.speed);
      try {localStorage.setItem(speedKey,String(v.speed));} catch { /* Só nesta sessão. */ }
      updateField(ctx());
      announce.textContent='Velocidade '+v.speed+'×';break;
    case 'select':
      if(apply('select',a,+b)){draw();announce.textContent=main.querySelector('.r-middle')?.ariaLabel;}
      break;
    case 'claim':case 'return':if(apply(act,a))resumeState();break;
  }
}

installControls();
let previousClick;
document.addEventListener('click',event=>{
  const button=event.target.closest('button[data-act]');
  if(!button||busy||button.disabled||!button.isConnected||!!popup!==modal.contains(button))return;
  const {act,a,b}=button.dataset;
  const last=previousClick;
  previousClick=event.detail?{x:event.clientX,y:event.clientY,at:event.timeStamp,act}:null;
  if(last&&previousClick&&Math.hypot(last.x-event.clientX,last.y-event.clientY)<18&&
    event.timeStamp-last.at<375&&(act==='approve'||act==='claim'||(act==='invest'&&last.act==='invest')||
    (act==='global-invest'&&last.act==='global-invest')))return;
  action(act,a,b);
});
document.addEventListener('keydown',event=>{
  if(event.defaultPrevented||event.ctrlKey||event.metaKey||event.altKey||event.repeat||busy)return;
  if(event.key==='Escape'){
    event.preventDefault();back();return;
  }
  if(popup)return;
  if(v.page==='battle'&&/^[1-5]$/.test(event.key)){
    action('special',game.state.profile.partners[+event.key-1].id);
  }
  if(v.page==='offer'&&['ArrowRight','ArrowLeft'].includes(event.key)){
    event.preventDefault();
    const direction=event.key==='ArrowRight'?'right':'left';
    main.querySelector('.r-'+direction)?.click();
    main.querySelector('.r-middle')?.focus({preventScroll:true});
  }
});
modal.addEventListener('cancel',event=>{event.preventDefault();if(!busy)dismiss();});
file.addEventListener('change',importFile);
document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&v.page==='battle'&&!popup)show('pause');
  if(!document.hidden)checkErased();
  clock();
});
window.addEventListener('beforeunload',event=>{
  if(persistence.pending||(game&&(!persistence.vault||persistence.failure))) {
    event.preventDefault();event.returnValue=true;
  }
});

async function boot(){
  loadSettings();
  setGame(await persistence.init());
  draw('menu',true);
  if(persistence.failure)showFailure(persistence.failure);
  else if(!persistence.vault)show('memory');
}
boot();
