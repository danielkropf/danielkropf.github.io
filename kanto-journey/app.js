(async function(){
'use strict';
// A stylesheet's integrity error can arrive after the last parser-blocking script.
if(document.readyState!=='complete')await new Promise(resolve=>window.addEventListener('load',resolve,{once:true}));
if(document.documentElement.hasAttribute('data-load-error'))return;
// The previous worker can deliver an older document alongside a newer script.
if(!document.documentElement.dataset.pjVersion||
   document.documentElement.dataset.pjVersion!==window.PokeJourneyShell?.BUILD_VERSION){
 document.getElementById('app').innerHTML='<main role="alert">Atualização incompleta. Seu progresso foi preservado. <a href="./">Tentar novamente</a></main>';
 return;
}
const {Game,cap,root,stats,cooldown,moveCD,known,moveName,journey}=Kanto;
const SAVE_KEY='kanto-journey-v1',RUN_KEY=SAVE_KEY+'-active',runId=Math.random().toString(36).slice(2);
const validSave=KantoState.validate;
const native=window.KantoNative;
if(native?.native)document.documentElement.classList.add('native');

let saveWarning=false,ownsSession=true,localReadable=true,temporary=false;
let initial=null,corruptSave=false,sources=[];
let lastLocal=null,writeFailed=false;
function claimLocal(){
 // A previous owner can still publish a newer checkpoint before this claim.
 localStorage.setItem(RUN_KEY,runId);
 const current=localStorage.getItem(SAVE_KEY);
 if(localStorage.getItem(RUN_KEY)!==runId)throw Error('Sessão transferida');
 return current;
}
if(native?.native){
 let timer;
 try{
  const saved=await Promise.race([
   Promise.resolve(native.ready).then(()=>native.readSave()),
   new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Tempo de leitura excedido')),4000)})
  ]);
  if(saved!=null)sources.push(saved);
 }catch{
  // An older local mirror cannot be written over unread native preferences.
  temporary=true;
 }finally{clearTimeout(timer)}
}
try{
 // Do not displace another tab if storage cannot even be read.
 lastLocal=localStorage.getItem(SAVE_KEY);
 if(!native?.native&&!temporary){
  try{lastLocal=claimLocal()}catch{temporary=true}
 }
 if(lastLocal!=null)sources.push(lastLocal);
}catch{localReadable=false}
for(const raw of sources){try{initial=validSave(JSON.parse(raw));break}catch{corruptSave=true}}
// An exception differs from the absence of a save. Never claim a session or
// write to an unread storage area, even if it becomes writable on pagehide.
if(!localReadable&&!initial)temporary=true;
if(temporary){
 const app=document.getElementById('app');
 app.innerHTML=`<main class="storage-recovery paper-panel" role="alert">
  <h1>Não foi possível acessar o progresso</h1>
  <p>Seus dados foram preservados. Tente novamente para abrir a partida salva.</p>
  <button type="button" class="primary" id="storage-retry">Tentar novamente</button>
  <p>${initial?'Você pode usar uma cópia disponível, que pode estar desatualizada.':'Você pode iniciar uma partida temporária.'} As mudanças serão perdidas ao sair. Para guardá-las, exporte um backup em Opções.</p>
  <button type="button" id="storage-temporary">Jogar sem salvar</button>
 </main>`;
 document.getElementById('storage-retry').onclick=()=>location.reload();
 await new Promise(resolve=>{document.getElementById('storage-temporary').onclick=resolve});
 app.replaceChildren();
}
// A readable but malformed save is exportable before explicit recovery.
let protectedSave=!initial&&corruptSave?sources[0]:null;
saveWarning=corruptSave;
let game=new Game(initial);game.s.auto=false;window.game=game;
const oldNext=Game.prototype.next;
Game.prototype.next=function(){if(PokeJourneyShell.activateNext(this))return true;return oldNext.apply(this,arguments)};
const oldStartJourney=Game.prototype.startJourney;
Game.prototype.startJourney=function(){const started=oldStartJourney.apply(this,arguments);if(started)PokeJourneyShell.setupJourney(this);return started};let tab='journey',starter=1,modal=null,mapGuide=false,dexSearch='',dexFilter='all',captureTime=0,needle=0,lastFrame=performance.now(),lastPaint=0,lastSave=0,autoElapsed=0,soundOn=false,audioCtx=null,manualPaused=initial?.phase==='battle',offlineReady=!!native?.native,offlineStatus=native?.native?'ready':(!window.isSecureContext||!('serviceWorker'in navigator)?'unsupported':'preparing');
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sprite=(id,side='front',cls='')=>`<img class="${cls}" src="assets/${id}-${side}.png" alt="${esc(cap(DEX[id].name))}" draggable="false">`;
const types=id=>DEX[id].types.map(t=>`<span class="type ${t}">${TYPE_NAMES[t]}</span>`).join(' ');
const number=n=>n.toLocaleString('pt-BR');const owned=()=>[...game.s.party,...game.s.pc];
const btn=(text,action,cls='',disabled=false)=>`<button type="button" class="${cls}" data-action="${action}" ${disabled?'disabled':''}>${text}</button>`;
function toast(t){$('#toast').textContent=t;$('#toast').style.display='block';clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('#toast').style.display='none',3200)}
function showWriteStatus(){
 const icon=$('[data-action="settings"]');
 if(icon){
  icon.textContent=writeFailed?'⚠':'⚙';
  icon.setAttribute('aria-label',writeFailed?'Configurações, progresso não salvo':'Configurações');
 }
 const note=$('#write-warning');
 if(note)note.hidden=!writeFailed;
}
function pauseSession(changed=false){
 if(!ownsSession)return;
 ownsSession=false;
 manualPaused=true;
 window.pendingImport=null;
 const title=changed?'O save mudou neste dispositivo':'Jogo aberto em outra aba';
 const note=writeFailed?'Esta partida não foi salva. Exporte uma cópia antes de carregar o save mais recente.':
  'Esta sessão foi pausada para proteger seu progresso. Você pode exportar esta partida antes de carregar o save mais recente.';
 const backup=game.s.started||protectedSave!==null?btn('Exportar esta partida','export','small'):'';
 showModal(title,`<p>${note}</p><div class="row">${backup}${btn('Continuar nesta aba','takeover','primary')}</div>`,'other-tab');
}
function currentSession(){
 if(localStorage.getItem(RUN_KEY)!==runId)pauseSession();
 else if(localStorage.getItem(SAVE_KEY)!==lastLocal)pauseSession(true);
 return ownsSession;
}
function resumeSession(){
 try{
  const raw=claimLocal();
  const next=raw===null?null:validSave(JSON.parse(raw));
  returnedWild=null;
  game=new Game(next);
  lastLocal=raw;
  ownsSession=true;
  protectedSave=null;
  writeFailed=false;
  window.game=game;
  game.changed=()=>{game.dirty=true};
  game.event=animateAttack;
  game.s.auto=false;
  phaseBefore=game.s.phase;
  manualPaused=game.s.phase==='battle';
  autoElapsed=0;
  tab='journey';
  closeModal();
  render();
 }catch{toast('Não foi possível recuperar o save. Exporte esta partida antes de reabrir.')}
}
function save(){
 if(!ownsSession||temporary||protectedSave!==null)return;
 if(!native?.native&&!game.s.started&&lastLocal===null)return;
 const value=JSON.stringify(game.s);
 let localOK=false;
 try{
  if(!native?.native&&!currentSession())return;
  if(localReadable){
   localStorage.setItem(SAVE_KEY,value);
   lastLocal=value;
   localOK=true;
  }
 }catch{}
 if(native?.native)native.writeSave(value).catch(()=>toast('Não foi possível gravar o save nativo. Exporte um backup.'));
 else {
  const failed=!localOK;
  if(writeFailed!==failed){
   writeFailed=failed;
   showWriteStatus();
   if(failed)toast('Salvamento local indisponível. Exporte seu progresso em Opções.');
   else toast('Progresso salvo neste dispositivo.');
  }
 }
 lastSave=performance.now();
}
function beep(freq=520,duration=.08){if(!soundOn)return;try{audioCtx=audioCtx||new(window.AudioContext||window.webkitAudioContext)();let o=audioCtx.createOscillator(),g=audioCtx.createGain();o.type='square';o.frequency.value=freq;g.gain.value=.025;o.connect(g);g.connect(audioCtx.destination);o.start();g.gain.exponentialRampToValueAtTime(.001,audioCtx.currentTime+duration);o.stop(audioCtx.currentTime+duration)}catch{}}
function hpbar(p){let r=p.hp/stats(p)[0]*100;return `<div class="hp-track"><div class="hp-fill ${r<25?'low':r<50?'mid':''}" style="width:${Math.max(0,Math.min(100,r))}%"></div></div>`}
function teamHint(p){
 if(!['city','boss'].includes(game.s.phase))return '';
 const count=game.s.candies[root(p.id)]||0;
 const hints=[];
 if(count)hints.push(count+(count===1?' Candy':' Candies'));
 if(Kanto.autoMoves(p).some(n=>!p.moves.includes(n)))hints.push('Novos golpes');
 return hints.length?`<span class="pj-team-hint">${hints.join(' · ')}</span>`:'';
}
function partyCard(p,i){let s=game.s,b=s.battle,active=s.phase==='battle'&&b.active===i;return `<div class="party-card ${active?'selected':''}" data-party-index="${i}"><div class="party-main">${sprite(p.id)}<div class="party-info"><div class="meta"><b>${esc(cap(DEX[p.id].name))}</b><span>Lv.${p.level}</span></div>${hpbar(p)}<div class="meta"><span>${Math.ceil(p.hp)} / ${stats(p)[0]} HP</span><span>${active?'EM CAMPO':''}</span></div></div></div>${teamHint(p)}<div class="party-actions">${s.phase==='battle'?btn(active?'Em campo':p.hp?'Trocar':'Sem forças','swap:'+i,'',active||!p.hp||b.swapLock||b.lock>b.clock):`${btn('Ficha','profile:'+p.uid)}${btn('↑','order:'+i+':'+(i-1),'',i===0||s.phase==='capture')}${btn('↓','order:'+i+':'+(i+1),'',i===s.party.length-1||s.phase==='capture')}`}</div></div>`}
const navItems=[['journey','⌁','Jornada'],['team','◒','Equipe'],['map','◇','Mapa de Kanto'],['dex','▣','Pokédex'],['bag','▤','Mochila']];
function navigation(mobile=false){return navItems.map(([id,icon,title])=>`<button type="button" data-action="tab:${id}" class="${tab===id?'active':''}" aria-label="${title}" ${tab===id?'aria-current="page"':''}><span aria-hidden="true">${icon}</span>${mobile?(id==='map'?'Mapa':title):title}</button>`).join('')}
function header(){return PokeJourneyShell.header(game,tab,number)}
function sidebar(){return PokeJourneyShell.sidebar(game,sprite,hpbar,stats)}
function rightbar(){return ''}
function top(eye,title,extra=''){return `<div class="page-top"><div><span class="eyebrow">${eye}</span><h2>${title}</h2></div>${extra}</div>`}
function townSVG(city){let gym=city>0;let trees='';for(let i=0;i<13;i++){let x=i*48-10;trees+=`<g transform="translate(${x},5)"><rect x="13" y="31" width="7" height="20" fill="#73945c"/><path d="M0 34 L17 0 L34 34Z" fill="#628857"/><path d="M0 25 L17 -3 L34 25Z" fill="#7ca165"/><path d="M6 17 L17 0 L28 17Z" fill="#90b172"/></g>`}let flowers='';for(let i=0;i<25;i++){let x=(i*79+22)%590,y=68+(i*47)%186;flowers+=`<rect x="${x}" y="${y}" width="3" height="3" fill="${i%3?'#aec786':'#e2d586'}"/>`}return `<svg viewBox="0 0 600 280" preserveAspectRatio="xMidYMid slice" shape-rendering="crispEdges" aria-label="Cidade pixel art"><defs><pattern id="grass" width="24" height="24" patternUnits="userSpaceOnUse"><rect width="24" height="24" fill="#bfd39e"/><path d="M4 17l2-2 2 2m10-10l2-2 2 2" fill="none" stroke="#adc68f"/></pattern><g id="tree"><rect x="14" y="28" width="8" height="22" fill="#8d9360"/><path d="M0 34L18 1l18 33z" fill="#5e8755"/><path d="M2 24L18-3l16 27z" fill="#7fa267"/><path d="M8 15L18-3l10 18z" fill="#92b474"/></g></defs><rect width="600" height="280" fill="url(#grass)"/>${flowers}<path d="M0 198H600V233H0zM280 90H322V280H280z" fill="#e8d7a0"/><path d="M0 198H600M280 90V198M322 90V198M0 233H280M322 233H600" stroke="#bfb880" stroke-width="3"/><path d="M0 204H600M286 112V198M316 112V198" stroke="#efdfb3" stroke-width="3"/>${trees}<g transform="translate(70,79)"><rect x="0" y="45" width="145" height="66" fill="#b6a482"/><rect x="4" y="42" width="137" height="62" fill="#f3e5bd"/><path d="M-8 42L15 0H132L153 42Z" fill="#bc6652"/><path d="M0 31H145M7 20H138M13 9H132" stroke="#d28669" stroke-width="3"/><rect x="57" y="68" width="30" height="36" fill="#5c7e75"/><rect x="61" y="72" width="22" height="32" fill="#88ad9c"/><rect x="14" y="59" width="28" height="25" fill="#a18c6b"/><rect x="17" y="62" width="22" height="18" fill="#8db6a5"/><path d="M28 62V80M17 71H39" stroke="#e9dbb2" stroke-width="3"/><rect x="101" y="59" width="28" height="25" fill="#a18c6b"/><rect x="104" y="62" width="22" height="18" fill="#8db6a5"/><path d="M115 62V80M104 71H126" stroke="#e9dbb2" stroke-width="3"/><rect x="39" y="41" width="69" height="18" fill="#fff0ce"/><text x="74" y="54" text-anchor="middle" font-family="monospace" font-size="10" font-weight="bold" fill="#a34e47">${city===0?'OAK LAB':'POKé CENTER'}</text></g><g transform="translate(375,95)"><rect x="0" y="36" width="111" height="54" fill="#a9987d"/><rect x="4" y="35" width="103" height="49" fill="#ebe5c5"/><path d="M-9 35L12 0H101L120 35Z" fill="#718e98"/><path d="M-3 25H113M4 14H106" stroke="#92a9a7" stroke-width="4"/><rect x="43" y="55" width="25" height="29" fill="#6e8d7c"/><rect x="13" y="46" width="19" height="17" fill="#91b6aa"/><rect x="79" y="46" width="19" height="17" fill="#91b6aa"/><rect x="37" y="31" width="39" height="16" fill="#fbf0d0"/><text x="56" y="43" font-family="monospace" font-size="10" text-anchor="middle" fill="#536e72">${gym?'MART':'HOME'}</text></g><g transform="translate(289,175)"><ellipse cx="11" cy="25" rx="13" ry="4" fill="#9cae7b"/><rect x="5" y="18" width="5" height="8" fill="#3c5658"/><rect x="14" y="18" width="5" height="8" fill="#3c5658"/><rect x="3" y="9" width="18" height="12" fill="#c85b4b"/><rect x="7" y="2" width="12" height="10" fill="#e2bc88"/><path d="M4 2H21V6H2V2Z" fill="#b84e42"/><rect x="6" y="-2" width="14" height="5" fill="#d26f53"/><rect x="0" y="11" width="5" height="10" fill="#e2bc88"/></g><image href="assets/${game.s.party[0].id}-front.png" x="321" y="157" width="52" height="52"/><use href="#tree" x="15" y="220"/><use href="#tree" x="48" y="239"/><use href="#tree" x="520" y="224"/><use href="#tree" x="558" y="238"/><g transform="translate(235,128)"><rect width="5" height="47" x="12" y="5" fill="#9f956c"/><rect width="36" height="24" fill="#e5d9ad" stroke="#aaa27b" stroke-width="3"/><path d="M9 8h19M9 15h13" stroke="#a79870" stroke-width="2"/></g><rect y="272" width="600" height="8" fill="#9bb780"/></svg>`}
function cityView(){let s=game.s,c=CAMPAIGN[s.unlocked],name=c?.city||'Hall da Fama';return `${top('Kanto · '+(s.unlocked>=15?'Pós-jogo':'Capítulo '+String(s.unlocked+1).padStart(2,'0')),esc(name),'<span class="chip"><span class="dot"></span> Área segura</span>')}<div class="paper-panel"><div class="scene">${townSVG(s.unlocked)}<div class="scene-label">${esc(name.toUpperCase())}</div><span class="scene-weather">☀ CÉU LIMPO · KANTO</span></div><div class="dialogue"><span class="avatar">${s.unlocked===0?'◉':'✚'}</span><div><h3>${s.unlocked===0?'O primeiro passo de uma grande jornada.':s.unlocked>=20?'Kanto tem um novo campeão.':'Uma pausa antes da próxima aventura.'}</h3><p>${s.unlocked===0?'Escolha sua equipe, prepare a mochila e siga em direção a Pewter.':s.unlocked>=20?'Todas as jornadas foram vencidas. A Pokédex e as rotas continuam esperando por você.':'Recupere sua equipe, use seus Candies e prepare-se para seguir viagem.'}</p></div></div><div class="action-area"><div><span class="tiny muted">Próxima jornada</span><h3 style="margin:4px 0">${c?esc(c.next):'Explore as rotas de Kanto'}</h3><p class="muted">${c?`${journey(s.unlocked).length} encontros · ${esc(c.boss)} · Nv. ${c.level}`:'151 Pokémon para registrar na Pokédex'}</p></div>${c?btn('Iniciar jornada →','start','primary',game.healthy()<0):btn('Escolher rota →','tab:map','primary')}</div></div><div class="city-services"><button class="service" data-action="heal"><span class="icon" style="color:var(--red)">✚</span><b>Centro Pokémon</b><p>Recupere sua equipe</p></button><button class="service" data-action="pc"><span class="icon" style="color:#7b9b9d">▣</span><b>PC de Pokémon</b><p>${s.pc.length} Pokémon guardados</p></button><button class="service" data-action="shop"><span class="icon" style="color:#bba05b">▤</span><b>Poké Mart</b><p>Itens para a jornada</p></button></div><div class="subheading"><h3>O caminho pela frente</h3><span class="tiny muted">${c?'Até o próximo chefe':'Jornada completa'}</span></div>${c?roadView(s.unlocked,0):'<div class="road">★ Campeão de Kanto · Todas as expedições lendárias concluídas.</div>'}<div class="mobile-team"><div class="subheading"><h3>Sua equipe</h3>${btn('Gerenciar →','tab:team','small ghost')}</div><div class="mobile-party-grid">${s.party.map(partyCard).join('')}</div></div>`}
function roadView(index,pos){let c=CAMPAIGN[index],all=journey(index),total=all.length,labels=[...new Set(c.segments.map(x=>x.name))];return `<div class="road"><div class="row" style="justify-content:space-between"><b style="font-size:11px">${esc(c.city)} → ${esc(c.next)}</b><span class="tiny muted">${Math.min(pos,total)} / ${total}</span></div><div class="road-nodes">${Array.from({length:Math.min(12,total+1)},(_,i)=>{let n=Math.round(i*total/Math.max(1,Math.min(11,total)));return `<span class="road-node ${pos>n?'done':pos===n?'current':''}"></span>${i<Math.min(11,total)?'<span class="road-line"></span>':''}`}).join('')}</div><div class="road-foot"><span>${esc(labels[0]||'Desafio da Liga')}</span><span>◆ ${esc(c.boss)}</span></div></div>`}
function controls(){let s=game.s;return `<div class="journey-controls">${btn(manualPaused?'▶ Retomar':'Ⅱ Pausar','pause','small '+(manualPaused?'active':''))}<div class="speed-group">${[1,2,4,8].map(v=>btn(v+'×','speed:'+v,v===s.speed?'active':'')).join('')}</div>${btn('Avanço auto: '+(s.auto?'ON':'OFF'),'auto',s.auto?'small active':'small')}${btn('↩ Retornar','return','small ghost',s.phase!=='ready')}</div>`}
function battleCard(p,side){let b=game.s.battle,next=b['next'+(side==='ally'?'A':'E')],progress=Math.max(0,Math.min(100,100-(next-b.clock)/cooldown(p)*100));return `<div class="battle-card ${side}"><div class="name-line"><span>${esc(cap(DEX[p.id].name))}</span><span>Lv.${p.level}</span></div><div style="margin-top:3px">${types(p.id)}</div>${hpbar(p)}<div class="details"><span>HP</span><span>${Math.ceil(p.hp)} / ${stats(p)[0]}</span></div><div class="cd-track"><div class="cd-fill" style="width:${progress}%"></div></div></div>`}
function battleView(){let s=game.s,b=s.battle,a=game.active(),e=b.enemies[b.foe];return `${top(b.boss?'Desafio de chefe':b.trainer?'Batalha de treinador':'Encontro selvagem',esc(b.name),`<span class="chip">${b.foe+1} / ${b.enemies.length}</span>`)}${controls()}<div class="paper-panel"><div class="battle-stage">${battleCard(e,'foe')}<div class="platform foe"></div>${sprite(e.id,'front','combat-sprite foe')}<div class="platform ally"></div>${sprite(a.id,'back','combat-sprite ally')}${battleCard(a,'ally')}</div><div class="battle-dialog"><p>${esc(s.log[0]||'Preparando o combate…')}</p>${btn(b.returning?'Retorno em andamento':'↩ Voltar ao Centro','retreat','small ghost',b.lock>b.clock||b.returning)}</div><div class="moves-row">${['basic',...a.moves].map(n=>{let m=n==='basic'?{type:'normal',power:35}:MOVES[n],remaining=Math.max(0,(b.cdA[n]||0)-b.clock),progress=n==='basic'?100:Math.max(0,100-remaining/moveCD(n)*100);return `<div class="move-pill"><b>${esc(n==='basic'?'Investida':moveName(n))}</b><div style="margin-top:4px">${TYPE_NAMES[m.type]} · ${m.power||'Efeito'} <span class="muted">${remaining?remaining.toFixed(1)+'s':'Pronto'}</span></div><div class="progress"><div style="width:${progress}%"></div></div></div>`}).join('')}</div></div><div class="subheading"><h3>Troca de Pokémon</h3><span class="tiny muted">${b.swapLock?'Aguarde o primeiro ataque':b.lock>b.clock?'Ataque em andamento':'Troca disponível'}</span></div><div class="mobile-party-grid">${s.party.map(partyCard).join('')}</div><div class="subheading"><h3>Registro do combate</h3></div><div class="road">${s.log.slice(0,4).map(t=>`<p style="font-size:10px;margin:5px 0">${esc(t)}</p>`).join('')}</div>`}
function captureView(){let s=game.s,p=s.pending;return `${top('Teste de captura','Sua chance de capturar!',`<span class="chip">${p.attempts} tentativas</span>`)}<div class="paper-panel"><div class="capture-view">${btn(manualPaused?'▶ Retomar captura':'Ⅱ Pausar captura','pause','small ghost')}<br><span class="eyebrow">Pokémon selvagem</span><h2 style="margin-top:5px">${esc(cap(DEX[p.id].name))} <small style="font-size:12px">Lv.${p.level}</small></h2>${sprite(p.id)}<div>${types(p.id)}</div><div class="capture-meter" aria-label="Barra de precisão de captura"><div class="capture-zone"></div><div class="capture-needle" style="left:${needle*100}%"></div></div><p style="font-size:11px">Lance quando o marcador estiver na área verde.</p><p style="font-size:10px;color:#64805c;margin-top:7px">A precisão aumenta a chance. Cada tentativa também ajuda.</p><div class="capture-actions">${['ball','great','ultra'].map(k=>btn(`${ITEMS[k].name}<br><span style="font-size:10px;font-weight:400">× ${s.bag[k]||0}</span>`,'catch:'+k,k==='ball'?'primary':'',!s.bag[k])).join('')}</div>${btn('Deixar ir e continuar →','skip','small ghost')}</div><div class="dialogue"><span class="avatar">◒</span><div><h3>${owned().some(x=>root(x.id)===root(p.id))?'Fortaleça seus companheiros.':'Um novo companheiro espera por você.'}</h3><p>Capturas repetidas viram Candy. Use na cidade para melhorar stats, ataques e liberar um golpe especial.</p></div></div></div>${!s.bag.ball&&!s.bag.great&&!s.bag.ultra?'<div class="section-note" style="margin-top:15px">Sem Poké Balls. Deixe o Pokémon ir e reabasteça no Poké Mart.</div>':''}`}
function routeSVG(name){let forest=/Floresta|Jardins|Safari|Rota [12]$/.test(name),water=/Mar|Maré|Rota (19|20|21)|Ilhas|gelado|Espuma/.test(name),cave=/Caverna|Lua|Pedra|Road|Mansão|Usina|Silph|Esconderijo|Torre|vulc/.test(name);let bg=water?'#a7c6b5':cave?'#b6b6a0':'#b8ce94',objects='';for(let i=0;i<32;i++){let x=(i*83)%640-12,y=(i*67)%260;if(x>240&&x<350)continue;objects+=cave?`<g transform="translate(${x},${y})"><path d="M0 24L6 4L22 0L35 20L28 31H5Z" fill="#8f9e85" stroke="#7b8d76" stroke-width="3"/><path d="M7 7L20 4L29 19H12Z" fill="#a3ad94"/></g>`:water?`<path d="M${x} ${y}h25m-18 4h10" stroke="#8fb3a4" fill="none" stroke-width="3"/>`:`<g transform="translate(${x},${y})"><rect x="13" y="26" width="8" height="21" fill="#8d9160"/><path d="M-1 32L17 0L35 32Z" fill="#5c8351"/><path d="M2 22L17-5L32 22Z" fill="#7b9f61"/><path d="M8 12L17-5L26 12Z" fill="#94b571"/></g>`}return `<svg viewBox="0 0 600 280" preserveAspectRatio="xMidYMid slice" shape-rendering="crispEdges" aria-label="Cenário de ${esc(name)}"><rect width="600" height="280" fill="${bg}"/>${water?'':`<path d="M245 0H333V280H245Z" fill="${cave?'#c6c4a5':'#e3d5a2'}"/><path d="M254 0V280M325 0V280" stroke="${cave?'#d2cfb3':'#ecdfb4'}" stroke-width="4"/>`}${objects}<ellipse cx="291" cy="203" rx="22" ry="6" fill="#667c5c33"/><g transform="translate(277,166)"><rect x="3" y="19" width="7" height="13" fill="#3e5352"/><rect x="15" y="19" width="7" height="13" fill="#3e5352"/><rect x="2" y="8" width="22" height="15" fill="#c9614e"/><rect x="6" y="0" width="15" height="12" fill="#dfb685"/><path d="M3 0H24V5H0V0Z" fill="#b54b3d"/><rect x="6" y="-4" width="16" height="6" fill="#d37155"/></g><image href="assets/${game.s.party[0].id}-front.png" x="315" y="159" width="54" height="54"/><path d="M278 43L290 31L302 43M290 31V65" stroke="${cave?'#828d75':'#92ab7a'}" stroke-width="5" fill="none"/></svg>`}
function travelView(){let s=game.s,j=s.journey,c=CAMPAIGN[j.index],all=journey(j.index),boss=s.phase==='boss',e=all[j.pos];return `${top(j.training?'Treino livre':'Jornada em andamento',esc(boss?c.next:e?.name||c.next))}${controls()}<div class="paper-panel"><div class="scene">${boss?townSVG(j.index+1):routeSVG(e?.name||c.next)}<span class="scene-label">${boss?'CHEFE À FRENTE':esc((e?.name||c.next).toUpperCase())}</span></div><div class="dialogue"><span class="avatar">${boss?'◆':'⌁'}</span><div><h3>${boss?esc(c.boss)+' está esperando.':'Seu próximo encontro está logo à frente.'}</h3><p>${boss?'O avanço automático para aqui. Você chegou à cidade: recupere e prepare a equipe antes do desafio.':esc(e?.name||'Fim do caminho')+' · Nível '+(e?.level||c.level)+'. Você pode voltar ao Centro Pokémon.'}</p></div></div><div class="action-area"><div><h3>${boss?'Desafio de chefe':'Encontro '+(j.pos+1)+' de '+all.length}</h3><p class="muted">${boss?'Equipe adversária: '+c.team.length+' Pokémon':'Apenas a ordem da equipe pode ser alterada durante a jornada.'}</p></div>${btn(boss?'Desafiar '+esc(c.boss)+' →':'Próximo encontro →',boss?'boss':'next','primary',game.healthy()<0)}</div></div>${boss?`<div class="city-services"><button class="service" data-action="heal"><span class="icon" style="color:var(--red)">✚</span><b>Centro Pokémon</b><p>Recupere sua equipe</p></button><button class="service" data-action="pc"><span class="icon">▣</span><b>PC de Pokémon</b><p>Prepare seu time</p></button><button class="service" data-action="shop"><span class="icon">▤</span><b>Poké Mart</b><p>Reabasteça</p></button></div>`:''}<div style="margin-top:20px">${roadView(j.index,j.pos)}</div><div class="subheading"><h3>Prepare a ordem da equipe</h3><span class="tiny muted">Primeiro saudável inicia</span></div><div class="mobile-party-grid">${s.party.map(partyCard).join('')}</div>`}
// This hint belongs to a voluntary return in this tab, never to the save.
let returnedWild=null;
function currentTip(){
 const s=game.s;
 return returnedWild&&s.phase==='city'&&s.unlocked===returnedWild.index?
  PokeJourneyShell.familyAdvice(s,returnedWild.id):null;
}
function familyTip(){
 const tip=currentTip();
 if(!tip)return;
 const {basic,encounter,first,training}=tip, name=id=>esc(cap(DEX[id].name));
 const place=training??first;
 const source=PokeJourneyShell.sources(basic).routes.find(r=>r.index===place);
 const area=source?esc(source.areas.join(' ou ')):'';
 const action=training!==undefined?
  `<p><b>Jornada ${training+1} · ${area}</b><br>Você pode repetir o treino.</p>`:
  place===game.s.unlocked?`<p><b>${area}</b><br>Procure ${name(basic)} nesta jornada. Os encontros variam.</p>`:
  `<p>${name(basic)} aparece a partir da jornada ${first+1}. Aqui você pode tentar outro encontro.</p>`;
 showModal('Dica de treino',`<div class="help-text family-tip">
  <h3>Capture ${name(basic)} primeiro</h3>
  <p>Assim você pode treinar as duas formas. Se capturar ${name(encounter)} antes, ${name(basic)} contará na Pokédex e dará Candy, sem entrar na equipe ou no PC.</p>
  ${action}
  <div class="row">${training!==undefined?btn('Treinar agora','train:'+training,'pj-main-action'):''}${btn('Ver '+name(basic),'dex:'+basic,'small')}</div>
 </div>`,'familyTip');
}
function journeyView(){
 const s=game.s;
 let content=PokeJourneyShell.mapView(game,btn,!!currentTip())+PokeJourneyShell.battleScene(game,btn,sprite,battleCard,types,moveName,manualPaused);
 if(s.phase==='capture'&&!s.captureNotice)game.resolveCapture();
 if(s.captureNotice){const n=s.captureNotice;content+=`<div class="pj-capture-overlay" role="dialog" aria-modal="true" aria-label="Captura"><div class="pj-capture-result"><b>${n.success?'Pokémon capturado!':'Pokémon escapou!'}</b>${sprite(n.id,'front','pj-captured-sprite')}<h2>${esc(cap(DEX[n.id].name))}</h2><p>Nv. ${n.level} · ${n.success?(n.duplicate?'Registro na Pokédex e +1 Candy. Nenhum novo exemplar.':s.party.some(p=>p.id===n.id)?'Entrou na equipe!':'Enviado ao PC.'):'Probabilidade: 50%.'}</p>${btn('Continuar','captureDismiss','pj-main-action')}</div></div>`;}


 return content;
}
function teamView(){return `${top('Seu time','Companheiros de jornada',`<span class="chip">${owned().length} Pokémon</span>`)}<div class="section-note">${['city','boss'].includes(game.s.phase)?'Abra a ficha para equipar golpes ou gastar Candies. Use o PC para trocar os integrantes.':'Durante a jornada, somente a ordem da equipe pode mudar. Durante a batalha, toque em Trocar.'}</div><div class="mobile-party-grid">${game.s.party.map(partyCard).join('')}</div><div class="subheading"><h3>PC de Pokémon</h3>${btn('Abrir PC','pc','small',!['city','boss'].includes(game.s.phase))}</div><div class="cards-grid">${game.s.pc.length?game.s.pc.map(p=>`<button class="pokemon-tile" data-action="profile:${p.uid}">${sprite(p.id)}<b>${esc(cap(DEX[p.id].name))}</b><p class="muted">Nv.${p.level} · PC</p>${types(p.id)}</button>`).join(''):'<p class="muted">O PC ainda está vazio.</p>'}</div>`}
function trainingGuide(s,available){
 const routes=PokeJourneyShell.collectionRoutes(s);
 const finished=s.caught.length===151;
 const hint=finished?'Pokédex completa! Você registrou as 151 espécies.':
  !s.unlocked?'Vença Brock para liberar o primeiro treino.':
  !available?'Volte ao checkpoint para iniciar um treino.':
  !routes.length?'Confira as evoluções da equipe e do PC ou avance para liberar novas rotas.':
  '';
 const speciesLink=(id,label)=>`<button class="guide-species" data-action="dex:${id}" type="button">${sprite(id)}<span>${label||esc(cap(DEX[id].name))}</span></button>`;
 const cards=routes.map(({index,steps,ids,gift,repeatEevee})=>{
  const c=CAMPAIGN[index];
  return `<article class="guide-route" data-journey="${index}">
   <header><div><span class="eyebrow">Jornada ${String(index+1).padStart(2,'0')} · ${steps} pontos</span>
   <h3>${esc(c.city)} → ${esc(c.next)}</h3></div>
   ${btn('Treinar','train:'+index,'small',!available)}</header>
   ${gift?'<p>Presente no Monte Lua</p>'+speciesLink(gift):''}
   ${ids.length?'<p>Encontros possíveis</p><div class="guide-choices">'+ids.map(id=>speciesLink(id,repeatEevee&&id===133?'Outro Eevee':'')).join('')+'</div>':''}
  </article>`;
 });
 return `${hint?'<div class="section-note guide-note">'+hint+'</div>':''}
  <div class="route-list guide-list">${cards.join('')}</div>`;
}
function mapView(){
 const s=game.s, available=['city','boss'].includes(s.phase);
 const heading=`${top('De Pallet à Liga','Mapa de Kanto',`<span class="chip">${s.unlocked} / ${CAMPAIGN.length} jornadas</span>`)}
 <div class="map-toolbar"><div class="map-mode" role="group" aria-label="Exibir no mapa">
 <button type="button" aria-pressed="${!mapGuide}" data-action="mapMode:story">Jornadas</button>
 <button type="button" aria-pressed="${mapGuide}" data-action="mapMode:guide">Onde treinar</button></div>
 ${mapGuide?`<div class="guide-links">${btn('Evoluções','guideDex:evolve','small')}${s.caught.length===151?'':btn('Faltantes','guideDex:missing','small')}${btn('Dicas','guideHelp','small')}</div>`:''}</div>`;
 if(mapGuide)return heading+trainingGuide(s,available);
 const rows=CAMPAIGN.map((c,i)=>{
  const done=i<s.unlocked, current=i===s.unlocked, hasRoute=c.segments.length>0;
  const checkpoint=current&&s.phase==='boss';
  const action=done?(hasRoute?btn('Treinar','train:'+i,'small',!available):'✓'):
   current?btn(checkpoint?'Chefe':'Partir',checkpoint?'tab:journey':'route:'+i,'small',!available):'';
  return `<div class="route-entry ${i>s.unlocked?'locked':''}">
   <span class="route-num">${String(i+1).padStart(2,'0')}</span>
   <div class="route-info"><b>${esc(c.city)} → ${esc(c.next)}</b><p>${esc(c.boss)} · Nv. ${c.level} ${c.badge?'· Insígnia '+c.badge:''}</p>
   <span class="tiny muted">${done?'✓ CONCLUÍDA':current?'◆ PRÓXIMO DESTINO':'BLOQUEADA'}</span></div>${action}</div>`;
 }).join('');
 return heading+` <div class="section-note">${available?'Treine nas rotas concluídas para encontrar novas espécies e ganhar experiência. Ao terminar, você volta ao seu checkpoint.':'Volte ao checkpoint para treinar ou mudar de rota.'}</div><div class="route-list">${rows}</div>`;
}
function dexView(){
 const s=game.s, query=dexSearch.trim().toLowerCase();
 const team=owned(), present=new Set(team.map(p=>p.id)), targets=new Set();
 for(const p of team){
  const evo=EVOLUTIONS[p.id];
  if(evo)for(const id of [].concat(evo[1]))if(!present.has(id))targets.add(id);
 }
 const filters=[
  ['all','Todos',()=>true],['caught','Registrados',id=>s.caught.includes(id)],
  ['missing','Faltantes',id=>!s.caught.includes(id)],['evolve','Evoluções',id=>targets.has(id)]
 ];
 const selected=filters.find(([key])=>key===dexFilter);
 const ids=Object.keys(DEX).map(Number).filter(id=>selected[2](id)&&(
  !query||cap(DEX[id].name).toLowerCase().includes(query)||String(id)===query.replace(/^#?0*/,'')
 ));
 const complete=s.caught.length===151&&dexFilter==='missing';
 const empty=complete?'Pokédex completa! Todas as 151 espécies foram registradas.':
  dexFilter==='evolve'&&!query?'Sua equipe e o PC não têm novas evoluções disponíveis.':'Nenhuma espécie encontrada.';
 const cards=ids.map(id=>`<button class="pokemon-tile ${s.seen.includes(id)||s.caught.includes(id)?'':'locked'}" data-action="dex:${id}">
  <span class="tiny muted">#${String(id).padStart(3,'0')} ${s.caught.includes(id)?'●':''}</span>
  ${sprite(id)}<b>${esc(cap(DEX[id].name))}</b><div style="margin-top:5px">${types(id)}</div></button>`);
 return `${top('Enciclopédia de Kanto','Pokédex',`<span class="chip">${s.caught.length} / 151</span>`)}
  <div class="dex-controls"><input aria-label="Buscar Pokémon" id="dex-search" placeholder="Nome ou número…" value="${esc(dexSearch)}">
  ${filters.map(([key,label])=>`<button type="button" aria-pressed="${dexFilter===key}" class="small ${dexFilter===key?'active':''}" data-action="filter:${key}">${label}</button>`).join('')}</div>
  ${dexFilter==='evolve'?'<p class="section-note">Veja quem pode evoluir a partir da equipe ou do PC. Uma espécie já registrada por Candy também pode aparecer aqui.</p>':''}
  <div class="cards-grid">${cards.join('')||'<p>'+empty+'</p>'}</div>`;
}
function bagView(){let s=game.s;return `${top('Suprimentos','Mochila',btn('Visitar Poké Mart','shop','small',!['city','boss'].includes(s.phase)))}<div class="shop-grid">${Object.entries(ITEMS).map(([k,v])=>`<div class="shop-item"><span class="eyebrow">${['ball','great','ultra'].includes(k)?'Captura':k==='potion'?'Recuperação':'Evolução'}</span><h3 style="margin-top:7px">${v.name}</h3><p>Na mochila: <b>${s.bag[k]||0}</b></p></div>`).join('')}</div><div class="subheading"><h3>Candies por linha evolutiva</h3></div><div class="cards-grid">${Object.entries(s.candies).filter(([id,n])=>n>0).map(([id,n])=>`<div class="pokemon-tile">${sprite(id)}<b>${esc(cap(DEX[id].name))}</b><span class="muted">${n} Candies</span></div>`).join('')||'<p class="muted">Capture repetidos para ganhar Candies.</p>'}</div>`}
function starterView(){return `<div class="starter-screen"><header><div class="brand"><span class="pokeball"></span>POKEJOURNEY</div><span class="tiny muted">AUTO BATTLER · v${PokeJourneyShell.BUILD_VERSION}</span></header><section class="starter-content"><span class="eyebrow">Professor Oak tem um presente para você</span><h1>Toda grande jornada<br>começa com uma escolha.</h1><p>Escolha seu primeiro parceiro, vença a Liga de Kanto e complete a Pokédex.</p><div class="starter-choices">${[1,4,7].map((id,i)=>`<button class="starter-choice ${starter===id?'chosen':''}" aria-pressed="${starter===id}" data-action="starter:${id}"><span class="number">Nº ${String(id).padStart(3,'0')}</span>${sprite(id)}<h3>${cap(DEX[id].name)}</h3>${types(id)}<p>${['Equilibrado e resistente.','Ataque e evolução explosivos.','Defesa para seguir em frente.'][i]}</p></button>`).join('')}</div>${btn(protectedSave!==null?'Recuperar progresso':'Escolher '+cap(DEX[starter].name)+' →','confirmStarter','primary')}<div class="starter-foot"><span>◒ Captura automática</span><span>◆ 8 insígnias e a Liga</span><span>▣ 151 Pokémon</span></div><p class="footer-note" style="margin-top:25px">Fan game gratuito · Sprites e dados da PokéAPI · Salvamento automático local</p><div class="starter-links">${btn('Como jogar','help','small ghost')}${btn('Opções e backup','settings','small ghost')}</div></section></div>`}
// A command may already have rendered the new phase while the game was paused.
// Acknowledge it now so the next animation frame keeps the buttons under the pointer.
function phaseChanged(){
 if(phaseBefore===game.s.phase)return false;
 phaseBefore=game.s.phase;
 autoElapsed=0;
 captureTime=0;
 return true;
}
function render(){
 phaseChanged();
 let rootEl=$('#app');
 if(!game.s.started){
  // A escolha atualiza somente as opções: não desmontar botões sob o cursor.
  if(rootEl.querySelector('.starter-choices')){
   rootEl.querySelectorAll('.starter-choice').forEach(button=>{const chosen=button.dataset.action==='starter:'+starter;button.classList.toggle('chosen',chosen);button.setAttribute('aria-pressed',String(chosen))});
   const confirm=rootEl.querySelector('[data-action="confirmStarter"]');
   if(confirm)confirm.textContent=protectedSave!==null?'Recuperar progresso':'Escolher '+cap(DEX[starter].name)+' →';
  }else rootEl.innerHTML=starterView();
  game.dirty=false;
  return;
 }
 let views={journey:journeyView,team:teamView,map:mapView,dex:dexView,bag:bagView};
 rootEl.innerHTML=header()+`<div class="pj-layout ${tab==='journey'?'pj-journey-layout pj-phase-'+game.s.phase:'pj-other-layout'}">${sidebar()}<main class="pj-main">${views[tab]()}</main></div><nav class="pj-mobile-nav" aria-label="Navegação principal">${PokeJourneyShell.navHtml(tab)}</nav>`;
 if(writeFailed)showWriteStatus();
 if(game.s.captureNotice&&tab==='journey'){
  rootEl.querySelectorAll('.pj-header,.pj-left,.pj-route,.pj-arena,.pj-mobile-nav').forEach(el=>{el.inert=true});
  if(!modal)rootEl.querySelector('[data-action="captureDismiss"]')?.focus({preventScroll:true});
 }
 game.dirty=false;
}
// O motor avança a cada frame. Reconstruir #app a cada 180 ms removia os
// botões em hover/pressionados e descartava o clique antes do pointerup.
// Durante uma batalha, apenas dados visuais mudam: preservamos os controles.
function refreshBattleUI(){
 const s=game.s,b=s.battle,ally=game.active(),foe=b.enemies[b.foe];
 if(!ally||!foe)return false;
 function updateCard(side,p){
  const card=$('.battle-card.'+side),img=$('.combat-sprite.'+side);
  if(!card||!img)return false;
  const expected='assets/'+p.id+'-'+(side==='ally'?'back':'front')+'.png';
  if(img.getAttribute('src')!==expected){img.setAttribute('src',expected);img.alt=cap(DEX[p.id].name)}
  const name=card.querySelectorAll('.name-line span');
  name[0].textContent=cap(DEX[p.id].name);name[1].textContent='Lv.'+p.level;
  const typed=card.querySelector('.name-line + div');
  if(typed.dataset.pokemonId!==String(p.id)){typed.innerHTML=types(p.id);typed.dataset.pokemonId=String(p.id)}
  const maxHP=stats(p)[0],percent=Math.max(0,Math.min(100,p.hp/maxHP*100));
  const bar=card.querySelector('.hp-fill');
  bar.style.width=percent+'%';bar.classList.toggle('low',percent<25);bar.classList.toggle('mid',percent>=25&&percent<50);
  card.querySelector('.details span:last-child').textContent=Math.ceil(p.hp)+' / '+maxHP;
  const next=b['next'+(side==='ally'?'A':'E')];
  card.querySelector('.cd-fill').style.width=Math.max(0,Math.min(100,100-(next-b.clock)/cooldown(p)*100))+'%';
  return true;
 }
 if(!updateCard('ally',ally)||!updateCard('foe',foe))return false;
 const count=$('.pj-arena .pj-live');
 if(count)count.textContent=manualPaused?'Ⅱ PAUSA':b.enemies.length>1?(b.foe+1)+' / '+b.enemies.length:'● EM COMBATE';
 const dialogue=$('.battle-dialog > p');if(dialogue)dialogue.textContent=s.log[0]||'Preparando o combate…';
 const retreat=$('.battle-dialog [data-action="retreat"]');
 if(retreat){retreat.disabled=b.lock>b.clock||!!b.returning;retreat.textContent=b.returning?'Retorno em andamento':'↩ Voltar ao Centro'}
 const moves=$('.moves-row');
 if(moves){
  ['basic',...ally.moves].forEach((n,i)=>{
   const pill=moves.children[i];if(!pill)return;
   const m=n==='basic'?{type:'normal',power:35}:MOVES[n];
   const remaining=Math.max(0,(b.cdA[n]||0)-b.clock);
   const progress=n==='basic'?100:Math.max(0,100-remaining/moveCD(n)*100);
   pill.querySelector('b').textContent=n==='basic'?'Investida':moveName(n);
   pill.querySelector('div:nth-child(2)').firstChild.textContent=TYPE_NAMES[m.type]+' · '+(m.power||'Efeito')+' ';
   pill.querySelector('.muted').textContent=remaining?remaining.toFixed(1)+'s':'Pronto';
   pill.querySelector('.progress > div').style.width=progress+'%';
  });
 }
 const swapHint=$('.subheading .tiny.muted');
 if(swapHint)swapHint.textContent=b.swapLock?'Aguarde o primeiro ataque':b.lock>b.clock?'Ataque em andamento':'Troca disponível';
 $$('.party-card[data-party-index]').forEach(card=>{
  const i=+card.dataset.partyIndex,p=s.party[i];if(!p)return;
  const active=b.active===i,maxHP=stats(p)[0],percent=Math.max(0,Math.min(100,p.hp/maxHP*100));
  card.classList.toggle('selected',active);
  const fill=card.querySelector('.hp-fill');
  fill.style.width=percent+'%';fill.classList.toggle('low',percent<25);fill.classList.toggle('mid',percent>=25&&percent<50);
  const meta=card.querySelectorAll('.party-info .meta');
  meta[0].querySelector('span').textContent='Lv.'+p.level;
  meta[1].children[0].textContent=Math.ceil(p.hp)+' / '+maxHP+' HP';
  meta[1].children[1].textContent=active?'EM CAMPO':'';
  const swap=card.querySelector('[data-action^="swap:"]');
  if(swap){swap.textContent=active?'Em campo':p.hp?'Trocar':'Sem forças';swap.disabled=active||!p.hp||b.swapLock||b.lock>b.clock}
 });
 $$('.pj-party-member').forEach((card,i)=>{
  const p=s.party[i];if(!p)return;
  const percent=Math.max(0,Math.min(100,p.hp/stats(p)[0]*100));
  const bar=card.querySelector('.pj-party-life i');if(bar)bar.style.width=percent+'%';
  const hp=card.querySelector('.pj-party-hp');if(hp)hp.textContent='HP '+Math.ceil(p.hp)+'/'+stats(p)[0];
  card.classList.toggle('active',b.active===i);
 });
 $$('.pj-quick-swap button').forEach((button,i)=>{
  const p=s.party[i],active=b.active===i;
  button.disabled=active||!p.hp||b.swapLock||b.lock>b.clock;
  button.classList.toggle('active',active);
  button.querySelector('span').textContent=Math.ceil(p.hp)+' HP';
  button.setAttribute('aria-label',(active?'Em campo':'Trocar para')+' '+cap(DEX[p.id].name)+', '+p.hp+' HP');
  const img=button.querySelector('img'),src='assets/'+p.id+'-front.png';
  if(img.getAttribute('src')!==src){img.src=src;img.alt=cap(DEX[p.id].name)}
 });
 const log=s.log.slice(0,4);
 function updateLog(parent){
  if(!parent)return;
  const entries=parent.querySelectorAll('p');
  entries.forEach((p,i)=>{if(log[i]!==undefined)p.textContent=log[i]});
  for(let i=entries.length;i<log.length;i++){
   const row=document.createElement('p');row.textContent=log[i];
   if(parent.classList.contains('road')){row.style.fontSize='10px';row.style.margin='5px 0'}
   parent.appendChild(row);
  }
  for(let i=log.length;i<entries.length;i++)entries[i].remove();
 }
 updateLog($('.rightbar .journal'));
 updateLog($('main .road'));
 game.dirty=false;
 return true;
}
function refreshBattleControls(){
 const pause=$('.journey-controls [data-action="pause"]');
 if(pause){pause.textContent=manualPaused?'▶ Retomar':'Ⅱ Pausar';pause.classList.toggle('active',manualPaused)}
 $$('.journey-controls [data-action^="speed:"]').forEach(button=>button.classList.toggle('active',button.dataset.action==='speed:'+game.s.speed));
 const auto=$('.journey-controls [data-action="auto"]');
 if(auto){auto.textContent='Auto: '+(game.s.auto?'ON':'OFF');auto.classList.toggle('active',game.s.auto)}
 const returning=$('.journey-controls [data-action="return"]');
 if(returning)returning.disabled=game.s.phase!=='ready';
}
function showModal(title,body,key){modal=key;$('#app').inert=true;$('#modal-root').innerHTML=`<div class="modal-backdrop"><section class="modal" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="modal-head"><h3>${title}</h3>${key==='other-tab'?'':btn('✕','close','small ghost')}</div><div class="modal-body">${body}</div></section></div>`;$('#modal-root button')?.focus()}
function closeModal(){if(!ownsSession)return;window.pendingImport=null;modal=null;$('#modal-root').innerHTML='';$('#app').inert=false}
function profile(uid){let p=owned().find(x=>x.uid===uid);if(!p)return;let s=game.s,city=['city','boss'].includes(s.phase),r=root(p.id),candy=s.candies[r]||0,evo=EVOLUTIONS[p.id];const suggested=Kanto.autoMoves(p);let costs=t=>t==='special'?3:1+Math.floor(p.up[t]/3);showModal(cap(DEX[p.id].name),`<div class="profile-head">${sprite(p.id)}<div><span class="eyebrow">#${String(p.id).padStart(3,'0')} · Nível ${p.level}</span><h2>${cap(DEX[p.id].name)}</h2><div style="margin:7px 0">${types(p.id)}</div><span class="muted">EXP ${p.xp} / ${game.xpNeed(p)}</span></div></div><div class="stat-grid">${stats(p).map((n,i)=>`<div class="stat-box">${['HP','Ataque','Defesa','Atq. Esp.','Def. Esp.','Velocidade'][i]}<strong>${n}</strong></div>`).join('')}</div><div class="section-note">${candy} Candy de ${cap(DEX[r].name)} disponível. ${r===133?'As melhorias valem apenas para este ramo.':'Melhorias acompanham este Pokémon ao evoluir.'}</div>${['stats','power','special'].map((t,i)=>`<div class="upgrade-row"><div><b>${['Vitalidade e stats','Domínio de ataques','Técnica especial'][i]} · ${p.up[t]}${t==='special'?'/1':'/12'}</b><p>${['+4,5% de stats base por melhoria.','+7% de dano de todos os ataques.','Libera '+moveName(SPECIAL[DEX[p.id].types[0]])+' no leque de golpes.'][i]}</p></div>${btn(costs(t)+' Candy','upgrade:'+uid+':'+t,'small',!city||candy<costs(t)||p.up[t]>=(t==='special'?1:12))}</div>`).join('')}<h3 style="margin-top:20px">Movimentos equipados</h3><p class="muted" style="font-size:10px">Investida é permanente. Rosnar e Endurecer preenchem vagas iniciais. Escolha outros dois golpes. Cada um tem seu próprio tempo de recarga.</p>${suggested.some(n=>!p.moves.includes(n))?`<p class="pj-move-guide">★ Sugestões por potência, tipo e precisão<br><b>${suggested.map(n=>esc(moveName(n))).join(' · ')}</b></p>`:''}${[0,1].map(slot=>`<div class="move-select"><span>${slot+1}.</span><select aria-label="Movimento ${slot+1}" data-uid="${uid}" data-slot="${slot}" ${city?'':'disabled'}><option value="">Escolher golpe</option>${known(p).map(n=>`<option value="${n}" ${p.moves[slot]===n?'selected':''} ${p.moves[1-slot]===n?'disabled':''}>${suggested.includes(n)?'★ ':''}${esc(moveName(n))} · ${TYPE_NAMES[MOVES[n].type]} · ${MOVES[n].power||'Efeito'} · ${moveCD(n).toFixed(1)}s</option>`).join('')}</select></div>`).join('')}${evo&&typeof evo[0]!=='number'?`<h3 style="margin-top:20px">Evolução</h3><div class="row" style="margin-top:10px">${(evo[0]==='branch'?evo[1]:[evo[1]]).map(id=>{let item=evo[0]==='branch'?{134:'water',135:'thunder',136:'fire'}[id]:evo[0];return btn(cap(DEX[id].name)+' · '+ITEMS[item].name,'evolve:'+uid+':'+id,'small',!city||!s.bag[item]||(r===133&&owned().some(x=>x.id===id)))}).join('')}</div>`:evo?`<p class="muted" style="font-size:10px;margin-top:15px">Evolui para ${cap(DEX[evo[1]].name)} no nível ${evo[0]}.</p>`:''}<div class="row" style="margin-top:20px">${btn('Usar poção (60 HP)','potion:'+uid,'small',!city||!s.bag.potion||p.hp>=stats(p)[0])}${s.party.includes(p)?btn('Guardar no PC','deposit:'+uid,'small',!city||s.party.length<=1):btn('Colocar na equipe','pcpick:'+uid,'small',!city)}</div>${!city?'<p class="muted" style="font-size:10px;margin-top:12px">Alterações disponíveis somente na cidade.</p>':''}`,'profile:'+uid)}
function pc(){if(!['city','boss'].includes(game.s.phase)){toast('O PC só está disponível nas cidades.');return}showModal('PC de Pokémon',`<div class="section-note">Equipe: ${game.s.party.length}/6. Escolha um Pokémon guardado para adicioná-lo ou trocar uma vaga.</div><div class="cards-grid">${game.s.pc.map(p=>`<button class="pokemon-tile" data-action="pcpick:${p.uid}">${sprite(p.id)}<b>${cap(DEX[p.id].name)}</b><p class="muted">Nv.${p.level}</p></button>`).join('')||'<p class="muted">Nenhum Pokémon guardado. Novas capturas vão ao PC quando sua equipe estiver completa.</p>'}</div>`,'pc')}
function pcPick(uid){if(!['city','boss'].includes(game.s.phase))return;let p=game.s.pc.find(x=>x.uid===uid);if(!p)return;if(game.s.party.length<6){game.pcSwap(uid,game.s.party.length);closeModal();render();save();return}showModal('Escolher uma vaga',`<p>Quem vai dar lugar a ${cap(DEX[p.id].name)}?</p><div class="cards-grid">${game.s.party.map((x,i)=>`<button class="pokemon-tile" data-action="pcswap:${uid}:${i}">${sprite(x.id)}<b>${cap(DEX[x.id].name)}</b><p class="muted">Nv.${x.level}</p></button>`).join('')}</div>`,'pcpick:'+uid)}
function shop(){if(!['city','boss'].includes(game.s.phase)){toast('O Poké Mart só está disponível nas cidades.');return}showModal('Poké Mart · ₽ '+number(game.s.money),`<p class="muted" style="font-size:11px">Itens de evolução funcionam em qualquer nível. Use o Cabo de Troca para evoluir sem outro jogador. A captura automática não gasta bolas.</p><div class="shop-grid">${Object.entries(ITEMS).map(([k,v])=>`<div class="shop-item"><h3>${v.name}</h3><p>₽ ${number(v.cost)} · Você tem ${game.s.bag[k]||0}</p><div class="row">${btn('Comprar','buy:'+k+':1','small',game.s.money<v.cost)}${['ball','great','ultra','potion'].includes(k)?btn('×5','buy:'+k+':5','small',game.s.money<v.cost*5):''}</div></div>`).join('')}</div>`,'shop')}
function dexInfo(id){
 const s=game.s, all=owned(), member=all.find(p=>p.id===id);
 const {routes,evolution,gift,starter,legend}=PokeJourneyShell.sources(id);
 const ready=['city','boss'].includes(s.phase), registered=s.caught.includes(id);
 const name=n=>esc(cap(DEX[n].name)), lines=[];
 const place=member?(s.party.includes(member)?'Na equipe':'No PC')+' · Nv. '+member.level:
  registered?'Registrado · sem exemplar atual':s.seen.includes(id)?'Visto · falta registrar':'Falta descobrir';
 function source(title,detail,action=''){
  lines.push(`<div class="dex-source"><div><b>${title}</b><p>${detail}</p></div>${action}</div>`);
 }
 function training(index){
  return index<s.unlocked&&ready?btn('Treinar','train:'+index,'small'):'';
 }
 if(starter)source('Pallet',s.starter===id?'Seu parceiro inicial.':'Uma das três escolhas iniciais. Também aparece nas rotas abaixo.');
 if(evolution){
  const {from,method}=evolution, parent=all.find(p=>p.id===from);
  const how=typeof method==='number'?
   (parent&&s.pc.includes(parent)?'Leve '+name(from)+' do PC para a equipe. ':'')+'Na equipe, evolui ao subir para o Nv. '+method+' ou mais.':
   'Use '+esc(ITEMS[method].name)+' na ficha. '+(s.bag[method]?'Você já tem o item.':'Custa ₽ '+number(ITEMS[method].cost)+' na loja.');
  source('Evolução de '+name(from),how,parent?btn('Ver ficha','profile:'+parent.uid,'small'):btn('Ver '+name(from),'dex:'+from,'small'));
  if(from===133)source('Três evoluções','Depois de evoluir seu Eevee, capture outro para usar uma pedra diferente.');
 }
 if(gift!==undefined){
  const detail=id===131?'Vença Giovanni na Silph Co. para receber Lapras.':
   id===138?'Chegue ao ponto dos fósseis no Monte Lua pela primeira vez.':
   'Depois de registrar Omanyte, volte ao ponto dos fósseis no Monte Lua.';
  source('Presente · Jornada '+(gift+1),detail,id===131||registered?'':training(gift));
 }
 if(legend>=0)source('Lendário · Jornada '+(legend+1),'Desafie o chefe em '+esc(CAMPAIGN[legend].next)+'. Se escapar, procure nos treinos desta jornada.');
 for(const {index,areas} of routes){
  const state=index<s.unlocked?'Treino liberado':index===s.unlocked?'Jornada atual':'Ainda bloqueada';
  source('Jornada '+(index+1)+' · '+state,areas.map(esc).join(' · '),training(index));
 }
 const family=all.find(p=>root(p.id)===root(id));
 if(!family&&evolution&&routes.length&&!s.caught.includes(evolution.from))
  source('Para treinar as duas formas','Capture '+name(evolution.from)+' primeiro. Se começar por '+name(id)+', uma captura posterior de '+name(evolution.from)+' registra a espécie e rende Candy, sem outro exemplar.',btn('Ver '+name(evolution.from),'dex:'+evolution.from,'small'));
 if(!member&&family&&root(id)!==133&&routes.length)
  source('Família na coleção · '+name(family.id),'Uma nova captura registra a espécie e rende Candy. Não entra outro exemplar na equipe ou no PC. A evolução não pode ser desfeita.');
 showModal('#'+String(id).padStart(3,'0')+' '+name(id),`
  <div class="profile-head">${sprite(id)}<div><h2>${name(id)}</h2>${types(id)}
   <p class="muted">${place}</p>${member?btn('Ver ficha','profile:'+member.uid,'small'):''}</div></div>
  <h3>Como obter</h3><div class="dex-sources">${lines.join('')}</div>
  <div class="stat-grid">${DEX[id].stats.map((v,i)=>`<div class="stat-box">${['HP base','Ataque','Defesa','Atq. Esp.','Def. Esp.','Velocidade'][i]}<strong>${v}</strong></div>`).join('')}</div>`,'dex:'+id);
}
function help(){
 showModal('Manual do treinador',`<div class="help-text">
 <h3>De Pallet ao Hall da Fama</h3>
 <p>Escolha seu inicial, inicie a jornada e avance pelos encontros. Conquiste oito insígnias, vença a Liga e explore cinco expedições lendárias. O mapa mostra seu progresso nas 20 jornadas. Em Onde treinar, veja quais formas básicas faltam nas rotas concluídas. Toque na espécie para conferir o local e o método.</p>
 <h3>Combate e trocas</h3>
 <p>Seu Pokémon ataca sozinho. Velocidade e recargas determinam quando cada golpe fica pronto. Ele prioriza o dano esperado, levando em conta tipos, precisão, ataque e defesa. Investida está sempre equipada. Na ficha você escolhe outros dois golpes, incluindo Rosnar e Endurecer.</p>
 <p>Toque em um colega da equipe para trocar. Espere terminar o ataque em andamento. O novo parceiro espera metade do intervalo e precisa atacar antes da próxima troca. Toda a equipe recebe experiência, com uma parcela menor para quem ficou sem forças.</p>
 <h3>Captura automática</h3>
 <p>Após vencer um selvagem, você tem uma única chance de 50%, sem gastar bolas. Toque em Continuar para fechar o resultado. Com Auto ligado, a jornada prossegue até o próximo aviso ou chefe.</p>
 <h3>Equipe, PC e Candy</h3>
 <p>Até seis Pokémon viajam com você. Os demais vão para o PC. Na mesma família, a recaptura registra a espécie e rende Candy, sem outro exemplar. Para treinar todas as formas, comece pela primeira. A evolução é permanente. Eevee pode voltar a entrar enquanto faltar um dos três ramos. Na ficha, use Candies para aumentar atributos e dano ou liberar um golpe especial para equipar.</p>
 <p>As evoluções por nível são automáticas. Compre pedras e o Cabo de Troca na loja. Após evoluir Eevee, capture outro para obter um ramo diferente.</p>
 <p>Quando vir uma indicação de novos golpes, abra a ficha. A estrela marca sugestões gerais por potência, afinidade com o tipo do Pokémon e precisão. Leve em conta as resistências do adversário antes de escolher.</p>
 <h3>Retorno e treino</h3>
 <p>Voltar ao checkpoint recupera a equipe sem custo. Ao sair de um combate você abre mão da vitória. Uma derrota custa 10% do dinheiro. PC, loja e melhorias ficam disponíveis na cidade e antes do chefe.</p>
 <p>Use o mapa ou a Pokédex para treinar em rotas concluídas. Os encontros variam e o chefe não se repete. No Monte Lua, volte depois de obter Omanyte para receber Kabuto. O filtro Faltantes mostra quais espécies procurar. Em Evoluções, veja o que ainda pode obter com seus parceiros da equipe e do PC.</p>
 <h3>Salvar e jogar no celular</h3>
 <p>O progresso fica neste navegador e dispositivo. Faça um backup em Opções antes de mudar de aparelho ou limpar dados do navegador. Ao voltar ao combate, toque em Retomar. Consultar outra aba do jogo também pausa o combate.</p>
 </div>`,'help');
}
let installOffer=null, installed=window.matchMedia('(display-mode: standalone)').matches||!!navigator.standalone;
function installOptions(){
 if(native?.native||installed)return '';
 return `<div class="settings-row" id="install-options"><div>
  <b>Adicionar à tela inicial</b>
  <p>Exporte o progresso antes de alternar entre o navegador e o app.</p>
  <p>No Safari do iPhone, use Compartilhar e Adicionar à Tela de Início. Ative Abrir como App da Web se aparecer.</p>
  <p>No Chrome para Android, abra o menu, procure Instalar e criar atalho e toque em Instalar.</p>
 </div>${installOffer?btn('Instalar','install','small'):''}</div>`;
}
window.addEventListener('beforeinstallprompt',event=>{
 installOffer=event;
 const row=$('#install-options');
 if(row)row.outerHTML=installOptions();
});
window.addEventListener('appinstalled',()=>{
 installed=true;
 installOffer=null;
 $('#install-options')?.remove();
});
async function installWebApp(){
 const offer=installOffer;
 if(!offer)return;
 installOffer=null;
 save();
 try{await offer.prompt()}catch{toast('Use a opção de instalação no menu do navegador.')}
 const row=$('#install-options');
 if(row)row.outerHTML=installOptions();
}
function offlineInfo(){
 if(offlineStatus==='waiting')return ['Atualização pronta','Feche todas as abas e janelas do jogo, depois abra de novo para atualizar.'];
 if(offlineStatus==='checking')return ['Verificando','Conferindo os arquivos salvos neste dispositivo.'];
 if(offlineStatus==='pending-error')return ['Atualização incompleta','Exporte o save e reabra o jogo com internet antes de jogar offline.'];
 if(offlineStatus==='transition')return ['Atualizando','O cache anterior ainda está ativo. Aguarde a atualização e reabra o jogo com internet.'];
 if(offlineStatus==='failed')return ['Incompleto','Verifique a conexão e o espaço disponível. Reabra o jogo para preparar o modo offline.'];
 if(offlineStatus==='unsupported')return ['Online','O modo offline requer um navegador compatível e acesso por HTTPS.'];
 if(offlineReady)return ['Pronto','Arquivos do jogo disponíveis neste dispositivo.'];
 return ['Preparando','Aguarde o carregamento completo dos arquivos.'];
}
function updateOfflineStatus(status){
 offlineStatus=status;
 const [label,detail]=offlineInfo();
 const note=$('#offline-status');
 if(note){note.querySelector('p').textContent=detail;note.querySelector('.chip').textContent=label}
}
let checkOffline;
function settings(){
 // A paused session does not run the periodic save. Retry before showing its status.
 if(writeFailed){
  save();
  if(!ownsSession)return;
 }
 checkOffline?.();
 const [label,detail]=offlineInfo();
 showModal('Opções',`
  ${temporary?'<div class="section-note" role="alert"><b>Sessão temporária</b><p>O progresso deste dispositivo não será alterado. Exporte um backup antes de sair.</p></div>':''}
  ${protectedSave!==null?'<div class="section-note" role="alert">O save local não pôde ser lido. A gravação automática está suspensa para proteger seus dados. Exporte o arquivo original antes de importar um backup ou recomeçar.</div>':''}
  <div id="write-warning" role="alert" ${writeFailed?'':'hidden'}><b>Progresso não salvo</b><p>Exporte uma cópia antes de sair ou trocar de aba.</p></div>
  <div class="settings-row" id="offline-status"><div><b>Jogar sem internet</b><p>${detail}</p></div><span class="chip">${label}</span></div>
  ${installOptions()}
  <div class="settings-row"><div><b>Áudio de combate</b><p>Efeitos sintetizados.</p></div>${btn(soundOn?'Ligado':'Desligado','sound','small')}</div>
  <div class="settings-row"><div><b>Backup do progresso</b><p>Transfira seu save entre dispositivos.</p></div>${btn(protectedSave!==null?'Exportar original':'Exportar save','export','small',protectedSave===null&&!game.s.started)}</div>
  <div class="settings-row"><div><b>Importar progresso</b><p>${temporary?'Importa somente nesta sessão.':'Substitui o progresso atual após confirmação.'}</p></div><label class="chip import-label">Escolher arquivo<input id="import-save" type="file" accept=".json,application/json"></label></div>
  <div class="settings-row"><div><b>Guia de jogo</b><p>Regras de combate, capturas e evolução.</p></div>${btn('Como jogar','help','small')}</div>
  <div class="settings-row"><div><b>Nova aventura</b><p>${temporary?'Recomeça apenas nesta sessão.':'Apaga o save atual neste dispositivo.'}</p></div>${btn('Recomeçar','reset','small',protectedSave===null&&!game.s.started)}</div>
  <p class="footer-note">PokeJourney v${PokeJourneyShell.BUILD_VERSION} · Fan game gratuito. Pokémon e personagens pertencem aos seus respectivos titulares. Dados e sprites da PokéAPI. Interface e cenários originais inspirados nos RPGs de GBA.</p>`,'settings');
}
function refreshModal(){if(modal?.startsWith('profile:'))profile(modal.slice(8));else if(modal==='shop')shop();else if(modal==='pc')pc()}
async function exportSave(){
 const value=protectedSave??JSON.stringify(game.s,null,2);
 try{
  if(native?.native){await native.exportSave(value);toast('Backup disponibilizado para salvar ou compartilhar.');return}
  let a=document.createElement('a'),url=URL.createObjectURL(new Blob([value],{type:'application/json'}));a.href=url;a.download='kanto-journey-save.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('Backup exportado.');
 }catch{toast('Exportação cancelada ou indisponível. Tente novamente antes de sair.')}
}
function handle(action){let [cmd,a,b]=action.split(':');let s=game.s;if(!ownsSession&&cmd!=='takeover'&&cmd!=='export')return;switch(cmd){case 'captureDismiss':{autoElapsed=0;const advance=s.auto&&!manualPaused&&s.phase==='ready';if(advance)game.next();delete s.captureNotice;game.touch();break;}case 'mode':break;
case 'theme':PokeJourneyShell.setTheme(a);break;
case 'path':if(s.phase==='ready'){const j=PokeJourneyShell.ensureJourney(game);if(PokeJourneyShell.options(game,j.pos).some(o=>o.index===+a)){j.routeChoices[j.pos]=+a;game.touch()}}break;
case 'trainerCard':showModal('Seu treinador',`<p>Você conquistou ${s.badges.length} insígnias e registrou ${s.caught.length} Pokémon.</p><p>Kanto · ${s.unlocked} de ${CAMPAIGN.length} jornadas concluídas.</p>${btn('Fechar','close','primary')}`,'trainer');return;
case 'starter':starter=+a;beep();break;case 'confirmStarter':if(protectedSave!==null){settings();return}game.start(starter);beep(750);break;case 'tab':tab=a;break;
case 'mapMode':mapGuide=a==='guide';break;
case 'guideHelp':showModal('Dicas de treino',`<div class="help-text">
 <h3>Por onde começar</h3><p>O mapa prioriza o fóssil que falta no Monte Lua. Depois vêm as rotas com mais chances de registrar formas básicas por ponto. Toque numa espécie para ver a área onde ela aparece.</p>
 <h3>Quem levar</h3><p>Mantenha dois parceiros experientes e traga os outros do PC para a equipe. Todos ganham experiência em combate. Confira em Evoluções quais deles precisam de um item.</p>
 <h3>Para treinar todas as formas</h3><p>Com Auto desligado, toque em Pausar antes de Avançar para ver o adversário antes do primeiro ataque. Se aparecer uma evolução antes da forma básica, use Voltar ao Centro. A Dica de treino mostra onde procurar a forma básica.</p>
 <p>Para completar os registros da Pokédex, você pode seguir sem recuar. Uma captura da mesma família dá Candy e registra a espécie sem adicionar um novo exemplar. Eevee pode voltar à equipe enquanto faltar uma das três evoluções.</p></div>`,'guideHelp');return;
case 'guideDex':tab='dex';dexFilter=a;dexSearch='';break;case 'start':returnedWild=null;manualPaused=false;game.startJourney();tab='journey';break;case 'route':returnedWild=null;manualPaused=false;game.startJourney(+a);tab='journey';break;case 'train':if(game.startJourney(+a,true)){manualPaused=false;closeModal();tab='journey'}break;case 'next':if(!s.captureNotice)game.next();break;case 'boss':game.boss();break;case 'continuePlaying':manualPaused=false;closeModal();break;case 'pause':manualPaused=!manualPaused;lastFrame=performance.now();break;case 'exitNative':save();native?.exit();return;case 'auto':s.auto=!s.auto;autoElapsed=0;break;case 'speed':s.speed=+a;break;case 'swap':if(!game.swap(+a))toast('Aguarde o ataque terminar para trocar.');break;case 'order':game.reorder(+a,+b);break;case 'return':game.returnHome();break;case 'retreat':{
 const {battle,journey}=s;
 if(game.retreat()&&journey&&!journey.training){
  returnedWild=battle&&!battle.trainer&&!battle.boss?{id:battle.enemies[0].id,index:journey.index}:null;
 }
 break;
}
case 'familyTip':familyTip();return;
case 'catch':{if(manualPaused){toast('Retome a captura antes de lançar.');return}let quality=Math.max(0,1-Math.abs(needle-.5)*2),r=game.capture(a,quality);if(r){beep(r.success?850:200,.2);toast(r.success?'Captura bem-sucedida!':`Escapou! Precisão ${Math.round(quality*100)}%. Tente outra vez.`)}break}case 'skip':game.skipCapture();break;case 'heal':game.heal();break;case 'pc':pc();return;case 'pcpick':pcPick(a);return;case 'pcswap':game.pcSwap(a,+b);closeModal();break;case 'deposit':game.deposit(a);closeModal();break;case 'profile':profile(a);return;case 'upgrade':if(!game.upgrade(a,b))toast('Candies insuficientes ou limite atingido.');refreshModal();break;case 'evolve':if(!game.stone(a,+b))toast('Item indisponível ou evolução já registrada.');refreshModal();break;case 'potion':game.potion(a);refreshModal();break;case 'shop':shop();return;case 'buy':game.buy(a,+b);shop();break;case 'dex':dexInfo(+a);return;case 'filter':dexFilter=a;break;case 'settings':settings();return;case 'install':installWebApp();return;case 'sound':soundOn=!soundOn;beep();settings();return;case 'help':help();return;case 'export':exportSave();return;case 'reset':showModal('Começar uma nova aventura?',`<p>${temporary?'Somente a sessão temporária será reiniciada.':'Exporte seu save antes de continuar. O progresso atual será apagado.'}</p><div class="row">${btn('Cancelar','close')}${btn('Apagar e recomeçar','resetConfirm','primary')}</div>`,'reset');return;case 'resetConfirm':returnedWild=null;protectedSave=null;game=new Game();window.game=game;game.changed=()=>{game.dirty=true};game.event=animateAttack;starter=1;tab='journey';manualPaused=false;closeModal();break;case 'takeover':resumeSession();return;case 'close':if(!ownsSession)return;closeModal();return;case 'importConfirm':if(window.pendingImport){returnedWild=null;game=new Game(window.pendingImport);protectedSave=null;window.game=game;game.s.auto=false;game.changed=()=>{game.dirty=true};game.event=animateAttack;window.pendingImport=null;tab='journey';manualPaused=game.s.phase==='battle';closeModal();toast('Progresso importado.')}break;}if(s.phase==='battle'&&tab==='journey'&&$('.battle-stage')&&['pause','speed','auto','swap','retreat'].includes(cmd)){refreshBattleControls();if(!refreshBattleUI())render()}else render();save()}
document.addEventListener('click',e=>{let action=e.target.closest('[data-action]');if(action&&!action.disabled)handle(action.dataset.action);else if(e.target.classList.contains('modal-backdrop'))closeModal()});
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeModal();if(modal&&e.key==='Tab'){let els=$$('#modal-root button:not(:disabled),#modal-root select:not(:disabled),#modal-root input');let first=els[0],last=els.at(-1);if(e.shiftKey&&document.activeElement===first){last?.focus();e.preventDefault()}else if(!e.shiftKey&&document.activeElement===last){first?.focus();e.preventDefault()}}});
document.addEventListener('input',e=>{if(e.target.id==='dex-search'){let pos=e.target.selectionStart;dexSearch=e.target.value;render();$('#dex-search').focus();$('#dex-search').setSelectionRange(pos,pos)}});
document.addEventListener('change',async e=>{if(e.target.matches('select[data-uid]')){game.equip(e.target.dataset.uid,+e.target.dataset.slot,e.target.value);refreshModal();render();save()}if(ownsSession&&e.target.id==='import-save'&&e.target.files[0]){try{if(e.target.files[0].size>2000000)throw Error('Arquivo muito grande');let data=validSave(JSON.parse(await e.target.files[0].text()));if(!ownsSession||modal!=='settings')return;window.pendingImport=data;showModal('Importar este progresso?',`<p>${data.party.length} Pokémon na equipe · ${data.badges.length} insígnias · ${data.caught.length}/151 na Pokédex.</p><p>${temporary?'A importação vale somente para esta sessão temporária.':'O save atual será substituído. Exporte-o antes se quiser preservá-lo.'}</p><div class="row">${btn('Cancelar','close')}${btn('Importar','importConfirm','primary')}</div>`,'import')}catch{toast('Save inválido ou incompatível. Seu progresso foi preservado.')}}});
game.changed=()=>{game.dirty=true};game.event=animateAttack;
let phaseBefore=game.s.phase;
function animateAttack(e){let actor=$('.combat-sprite.'+(e.side==='A'?'ally':'foe')),target=$('.combat-sprite.'+(e.side==='A'?'foe':'ally'));actor?.classList.add('lunge');if(e.hit)target?.classList.add('hit');beep(e.side==='A'?500:280,.04)}
function frame(now){if(ownsSession&&game.s.phase==='capture'){game.resolveCapture();render();save()}let real=Math.min(.15,(now-lastFrame)/1000);lastFrame=now;if(!document.hidden&&!modal&&ownsSession&&!manualPaused&&native?.isActive!==false&&tab==='journey'){if(game.s.phase==='capture'){captureTime+=real;needle=(Math.sin(captureTime*2.7)+1)/2;let n=$('.capture-needle');if(n)n.style.left=Math.min(98,needle*98)+'%'}else if(game.s.phase==='battle'&&!game.s.captureNotice){game.tick(real*game.s.speed)}else if(game.s.phase==='ready'&&game.s.auto&&!game.s.captureNotice){autoElapsed+=real;if(autoElapsed>.7){autoElapsed=0;game.next()}}if(phaseChanged()){game.dirty=true;save()}if(game.dirty&&now-lastPaint>180){if(!(game.s.phase==='battle'&&tab==='journey'&&$('.battle-stage')&&refreshBattleUI())){let focus=document.activeElement?.dataset?.action;render();if(focus){let el=$$('[data-action]').find(x=>x.dataset.action===focus);el?.focus({preventScroll:true})}}lastPaint=now}if(now-lastSave>3000&&game.s.started)save()}requestAnimationFrame(frame)}
window.addEventListener('storage',e=>{
 if(!ownsSession||temporary||native?.native||![RUN_KEY,SAVE_KEY,null].includes(e.key))return;
 // A delayed event might refer to an older claim. Recheck the current owner.
 try{currentSession()}catch{pauseSession(true)}
});
function suspend(){lastFrame=performance.now();if(game.s.phase==='battle'||(game.s.phase==='ready'&&game.s.auto))manualPaused=true;save();game.dirty=true;render()}
document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend();else{lastFrame=performance.now();render()}});
window.addEventListener('pagehide',save);
window.addEventListener('kanto:appstate',e=>{if(!e.detail.isActive)suspend();else{lastFrame=performance.now();render()}});
window.addEventListener('kanto:back',()=>{
 if(!ownsSession)return;
 if(modal){closeModal();return}
 if(tab!=='journey'){tab='journey';render();return}
 manualPaused=true;save();
 showModal('Fechar o jogo?',`<p>${temporary?'Ao sair, você perderá o progresso temporário. Exporte um backup em Opções para guardá-lo.':'Seu progresso está salvo. A aventura continuará quando você voltar.'}</p><div class="row">${btn('Continuar jogando','continuePlaying')}${btn(temporary?'Sair sem salvar':'Salvar e sair','exitNative','primary')}</div>`,'exit-native');
});
render();requestAnimationFrame(frame);if(temporary)toast('Sessão temporária. Exporte um backup antes de sair.');else if(saveWarning)toast(initial?'Seu progresso foi recuperado. Exporte um backup para preservar esta cópia.':'Não foi possível ler o save. Importe um backup em Opções.');
if(!native?.native&&'serviceWorker'in navigator&&location.protocol.startsWith('http')){
 // The first offline launch after a legacy update can fail registration
 // while this exact build is already active and serving the page.
 async function registerOffline(){
  const workers=navigator.serviceWorker;
  try{return await workers.register('sw.js',{updateViaCache:'none'})}
  catch(error){
   const reg=await workers.getRegistration();
   if(!reg?.active||reg.active!==workers.controller||
      reg.scope!==new URL('./',location.href).href||
      reg.active.scriptURL!==new URL('sw.js',location.href).href)throw error;
   return reg; // The normal status check still verifies the release and cache.
  }
 }
 registerOffline().then(reg=>{
  let check=0;
  const release=document.documentElement.dataset.pjRelease;
  function status(verifyCore=false){
   const ticket=++check;
   if(!reg.active){
    if(!reg.installing&&!reg.waiting)updateOfflineStatus('failed');
    return;
   }
   if(reg.active.state!=='activated')return;
   const pending=reg.waiting;
   const worker=pending||reg.active;
   if(pending||verifyCore===true)updateOfflineStatus('checking');
   const {port1,port2}=new MessageChannel();
   function finish(result){
    port1.close();
    if(check!==ticket)return;
    if(worker!==(reg.waiting||reg.active))return status(true);
    if(pending){
     updateOfflineStatus(result?.complete&&result.release?'waiting':'pending-error');
     return;
    }
    offlineReady=!!release&&result?.release===release&&result.complete&&navigator.serviceWorker.controller===reg.active;
    updateOfflineStatus(offlineReady?'ready':result&&!result.complete?'failed':'transition');
   }
   const timeout=setTimeout(()=>finish(null),4000);
   port1.onmessage=event=>{clearTimeout(timeout);finish(event.data)};
   try{
    worker.postMessage({type:'offline-status',release,
     claim:!pending&&!navigator.serviceWorker.controller,verifyCore:!!pending||verifyCore===true},[port2]);
   }catch{clearTimeout(timeout);finish(null)}
  }
  function observe(){
   reg.installing?.addEventListener('statechange',status);
   status();
  }
  navigator.serviceWorker.addEventListener('controllerchange',status);
  window.addEventListener('pageshow',status);
  window.addEventListener('focus',status);
  checkOffline=()=>status(true);
  reg.addEventListener('updatefound',observe);
  observe();
  navigator.serviceWorker.ready.then(status);
 }).catch(()=>updateOfflineStatus('failed'));
}

})();