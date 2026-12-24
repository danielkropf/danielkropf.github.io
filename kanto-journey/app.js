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
const pjIcon=PokeJourneyShell.pjIcon;
// WebKit can keep a first visit on the network font loader after a worker claims it.
// Warm both local faces while online. A failed font must never delay save recovery.
for(const face of ['16px "Nunito Sans"','28px "Jersey 10"']){
 document.fonts?.load(face).catch(()=>{});
}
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
  ${pjIcon('save')}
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
  icon.innerHTML=pjIcon('settings');
  icon.toggleAttribute('data-unsaved',writeFailed);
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
// Each local sheet contains four original icons. Labels and prices stay live text.
function sheetIcon(category,index){
 const col=index%2,row=Math.floor(index/2)%2;
 return `<span class="pj-token" aria-hidden="true" style="background-image:url('art/${category}-${index<4?1:2}.webp');background-position:${100*col}% ${100*row}%"></span>`;
}
function itemIcon(key){
 const index=['potion','water','fire','thunder','leaf','moon','link','candy'].indexOf(key);
 return index<0?pjIcon('ball'):sheetIcon('items',index);
}
function teamHint(p){
 if(!['city','boss'].includes(game.s.phase))return '';
 const candy=game.s.candies[root(p.id)]||0;
 const moves=Kanto.autoMoves(p).some(n=>!p.moves.includes(n));
 return candy||moves?`<span class="pj-team-hint tm-hints">${candy?`<span>${itemIcon('candy')}${number(candy)} ${candy===1?'Candy':'Candies'}</span>`:''}${moves?`<span>${pjIcon('star')}Sugestão de golpe</span>`:''}</span>`:'';
}
function teamName(p){return esc(cap(DEX[p.id].name))}
function teamMeter(p){
 const limit=stats(p)[0],percent=Math.max(0,Math.min(100,p.hp/limit*100));
 return `<span class="hp-track tm-life" aria-hidden="true"><span class="hp-fill ${percent<25?'low':percent<50?'mid':''}" style="width:${percent}%"></span></span>`;
}
function partyCard(p,i){
 const s=game.s,b=s.battle,battle=s.phase==='battle',active=battle&&b.active===i;
 const name=teamName(p),hint=teamHint(p),hp=Math.ceil(p.hp)+' / '+stats(p)[0]+' HP';
 const face=`<span class="tm-portrait">${sprite(p.id)}<span class="tm-number">${String(i+1).padStart(2,'0')}</span></span>
 <span class="party-info">
  <span class="meta"><b>${name}</b><span>Nv. ${p.level}</span></span>
  <span class="tm-types">${types(p.id)}</span>
  ${teamMeter(p)}
  <span class="meta"><span>${hp}</span><span>${!battle&&!p.hp?'Sem forças':''}</span></span>
  ${hint?`<span id="tm-hint-${i}">${hint}</span>`:''}
 </span>`;
 const reorder=(up,dest)=>`<button type="button" class="tm-key tm-sort ${up?'tm-up':'tm-down'}" aria-label="${up?'Subir':'Descer'} ${name} na equipe" data-action="order:${i}:${dest}" ${dest<0||dest>=s.party.length||s.phase==='capture'?'disabled':''}>${pjIcon('next')}</button>`;
 return `<div class="party-card tm-card ${active?'selected':''}" data-party-index="${i}" data-element="${DEX[p.id].types[0]}">
  ${battle?`<div class="party-main">${face}</div>`:`<button type="button" data-action="profile:${p.uid}" class="party-main" aria-label="Ficha de ${name}, vaga ${i+1}, nível ${p.level}, ${DEX[p.id].types.map(t=>TYPE_NAMES[t]).join(', ')}, ${hp}" ${hint?`aria-describedby="tm-hint-${i}"`:''}>${face}</button>`}
  <div class="party-actions">${battle?btn(active?'Em campo':p.hp?'Trocar':'Sem forças','swap:'+i,'tm-key',active||!p.hp||b.swapLock||b.lock>b.clock):reorder(true,i-1)+reorder(false,i+1)}</div>
 </div>`;
}

function header(){return PokeJourneyShell.header(game,tab,number)}
function sidebar(){return PokeJourneyShell.sidebar(game,sprite,hpbar,stats)}
function top(eye,title,extra=''){return `<div class="page-top"><div><span class="eyebrow">${eye}</span><h2>${title}</h2></div>${extra}</div>`}
function battleCard(p,side){let b=game.s.battle,next=b['next'+(side==='ally'?'A':'E')],progress=Math.max(0,Math.min(100,100-(next-b.clock)/cooldown(p)*100));return `<div class="battle-card ${side}"><div class="name-line"><span>${esc(cap(DEX[p.id].name))}</span><span>Nv. ${p.level}</span></div><div style="margin-top:3px">${types(p.id)}</div>${hpbar(p)}<div class="details"><span>HP</span><span>${Math.ceil(p.hp)} / ${stats(p)[0]}</span></div><div class="cd-track"><div class="cd-fill" style="width:${progress}%"></div></div></div>`}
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
  `<p><b>Jornada ${training+1} · ${area}</b><br>Você pode repetir este treino.</p>`:
  place===game.s.unlocked?`<p><b>${area}</b><br>Procure ${name(basic)} nesta jornada. Os encontros variam.</p>`:
  `<p>${name(basic)} aparece a partir da jornada ${first+1}. Aqui você pode tentar outro encontro.</p>`;
 showModal('Dica de treino',`<div class="help-text family-tip">
  <div class="pj-tip-partner">${sprite(basic)}<h3>Capture ${name(basic)} primeiro</h3></div>
  ${action}
  <div class="row">${training!==undefined?btn('Treinar agora','train:'+training,'pj-main-action'):''}${btn('Ver '+name(basic),'dex:'+basic,'small')}</div>
  <p>Assim você pode treinar as duas formas. Se capturar ${name(encounter)} primeiro, ${name(basic)} dará Candy e contará na Pokédex, sem entrar na equipe ou no PC.</p>
 </div>`,'familyTip');
}
function journeyView(){
 const s=game.s;
 let content=PokeJourneyShell.mapView(game,btn,!!currentTip())+PokeJourneyShell.battleScene(game,btn,sprite,battleCard,types,moveName,manualPaused);
 if(s.phase==='capture'&&!s.captureNotice)game.resolveCapture();
 if(s.captureNotice){
  const n=s.captureNotice;
  const result=n.success?(n.duplicate?'duplicate':'caught'):'escaped';
  const title=n.success?'Pokémon capturado!':'Pokémon escapou!';
  const detail=!n.success?'A chance de captura era de 50%.':n.duplicate?
   'Registro na Pokédex e +1 Candy. Nenhum novo exemplar.':
   s.party.some(p=>p.id===n.id)?'Entrou na equipe!':'Enviado ao PC.';
  content+=`<div class="pj-capture-overlay" role="dialog" aria-modal="true" aria-label="Captura" aria-describedby="pj-capture-detail">
    <div class="pj-capture-result" data-result="${result}">
     <b>${title}</b>
     ${sprite(n.id,'front','pj-captured-sprite')}
     <h2>${esc(cap(DEX[n.id].name))} <small>Nv. ${n.level}</small></h2>
     <p id="pj-capture-detail">${detail}</p>
     ${btn('Continuar','captureDismiss','pj-main-action')}
    </div>
   </div>`;
 }
 return content;
}
function teamView(){
 const s=game.s,atBase=['city','boss'].includes(s.phase),battle=s.phase==='battle';
 const hint=battle?'O combate aguarda na Jornada. Escolha quem entra em campo.':atBase?'Abra a ficha de um parceiro ou use as setas para mudar a ordem.':'As setas mudam a ordem. Volte ao Centro para preparar a equipe.';
 return `${top('Formação · '+s.party.length+'/6','Equipe',btn(pjIcon('pc')+' Abrir PC','pc','small tm-service'+(s.pc.length?' tm-prime':''),!atBase))}
 <section class="tm-surface tm-squad" aria-label="Formação da equipe">
  <p class="tm-note">${hint}</p>
  <div class="mobile-party-grid">${s.party.map(partyCard).join('')}</div>
  <div class="tm-title"><h3>${pjIcon('pc')} Reserva no PC</h3><span>${s.pc.length} guardados</span></div>
  ${teamRoster(s.pc,'profile')}
 </section>`;
}
function teamSearchText(value){
 value=String(value).trim();
 if(/^#\d{1,3}$/.test(value))return value.slice(1).padStart(3,'0');
 return value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
}

function teamGrid(entries,mode,card){
 const candies=mode==='candies',slots=mode==='pcswap',search=!slots&&entries.length>6;
 const scope=candies?'.tm-bag':mode==='profile'?'.tm-squad':'.tm-pc';
 const query=search?$(scope+' .tm-search input')?.value||'':'';
 const term=teamSearchText(query);
 let visible=0;
 const cards=entries.map((entry,i)=>{
  if(!search)return card(entry,i,'');
  const ids=candies?[entry.id,...entry.family.map(member=>member.id)]:[entry.id];
  const keys=ids.flatMap(id=>[String(id).padStart(3,'0'),DEX[id].name,...DEX[id].types.map(t=>TYPE_NAMES[t])]).map(teamSearchText).join(' ');
  const match=keys.includes(term);
  if(match)visible++;
  return card(entry,i,`data-team-keys="${keys}" ${match?'':'hidden'}`);
 }).join('');
 return `<div class="tm-roster">
  ${search?`<div class="tm-search">${pjIcon('search')}
   <input type="search" ${candies?'data-candy-search':'data-pc-search'} placeholder="Nome, tipo ou nº" value="${esc(query)}" aria-label="Buscar ${candies?'família ou parceiro':'no PC'} por nome, tipo ou número" autocomplete="off" spellcheck="false">
   <span role="status" aria-live="polite" aria-atomic="true">${visible}/${entries.length}</span>
  </div><p class="tm-empty" ${visible?'hidden':''}>Nenhum resultado. Tente outro nome, tipo ou número.</p>`:''}
  <div class="cards-grid ${slots?'tm-slots':''} ${candies?'tm-candies':''}">${cards}</div>
 </div>`;
}
function teamRoster(list,mode,guest=''){
 if(!list.length)return `<p class="tm-empty">${pjIcon('pc')} O PC está vazio. Quando sua equipe chegar a seis, novos parceiros vão para cá.</p>`;
 const slots=mode==='pcswap';
 return teamGrid(list,mode,(p,i,search)=>{
  const name=teamName(p),numberId=String(p.id).padStart(3,'0');
  const action=slots?'pcswap:'+guest+':'+i:mode+':'+p.uid;
  const label=slots?'Trocar '+name+', vaga '+(i+1):mode==='profile'?'Ficha de '+name:'Escolher '+name;
  const element=DEX[p.id].types.map(t=>TYPE_NAMES[t]).join(' · ');
  return `<button type="button" class="pokemon-tile tm-tile" data-action="${action}" ${search} data-element="${DEX[p.id].types[0]}" aria-label="${label}, ${element}, nível ${p.level}, ${Math.ceil(p.hp)} de ${stats(p)[0]} HP">
   <span class="tm-tile-number">${slots?'Vaga '+(i+1):'#'+numberId}</span>
   ${sprite(p.id)}
   <b>${name}</b><span class="tm-level">Nv. ${p.level}</span>
   ${slots?teamMeter(p)+`<span class="tm-level">${Math.ceil(p.hp)}/${stats(p)[0]} HP</span>`:`<span class="tm-element">${element}</span>`}
  </button>`;
 });
}
// Filtrar a grade sem recriar o campo mantém o cursor e o teclado.
document.addEventListener('input',event=>{
 const input=event.target;
 if(!input.matches?.('[data-pc-search],[data-candy-search]'))return;
 const roster=input.closest('.tm-roster'),tiles=roster.querySelectorAll('[data-team-keys]');
 const term=teamSearchText(input.value);
 let visible=0;
 for(const tile of tiles){
  tile.hidden=!tile.dataset.teamKeys.includes(term);
  if(!tile.hidden)visible++;
 }
 roster.querySelector('[role="status"]').textContent=visible+'/'+tiles.length;
 roster.querySelector('.tm-empty').hidden=!!visible;
});

function trainingGuide(s,available){
 const routes=PokeJourneyShell.collectionRoutes(s);
 const finished=s.caught.length===151;
 const hint=finished?'Pokédex completa! Você registrou as 151 espécies.':
  !s.unlocked?'Vença Brock para liberar o primeiro treino.':
  !available?'Volte ao checkpoint para iniciar um treino.':
  !routes.length?'Confira as evoluções da equipe e do PC ou avance para liberar novas rotas.':'';
 const speciesLink=(id,label)=>`<button class="guide-species" data-action="dex:${id}" type="button">
  ${sprite(id)}<span>${label||esc(cap(DEX[id].name))}</span></button>`;
 const cards=routes.map(({index,steps,ids,gift,repeatEevee},rank)=>{
  const c=CAMPAIGN[index], count=ids.length+(gift?1:0);
  return `<article class="guide-route" data-journey="${index}">
   <header><div><span class="atlas-kicker">${!rank?pjIcon('star')+' Sugestão · ':''}Jornada ${String(index+1).padStart(2,'0')}</span>
   <h3>${esc(c.city)} → ${esc(c.next)}</h3>
   <span class="atlas-caption">${steps} pontos · ${count} ${count===1?'espécie':'espécies'}</span></div>
   ${btn('Treinar','train:'+index,'small'+(!rank?' atlas-primary':''),!available)}</header>
   ${gift?`<div class="atlas-gift"><p>${pjIcon('gift')} Presente no Monte Lua</p>${speciesLink(gift)}</div>`:''}
   ${ids.length?`<p>Encontros possíveis</p><div class="guide-choices">${ids.map(id=>speciesLink(id,repeatEevee&&id===133?'Outro Eevee':'')).join('')}</div>`:''}
  </article>`;
 });
 return `${hint?`<div class="section-note guide-note">${pjIcon(finished?'check':'info')}<span>${hint}</span></div>`:''}
  <div class="route-list guide-list">${cards.join('')}</div>`;
}

function atlasFocus(s,available){
 const active=!available&&s.journey;
 const index=active?s.journey.index:s.unlocked;
 const route=CAMPAIGN[index], ready=s.phase==='boss';
 const here=PJAtlas.locate(s);
 const focus=active?here:{...here,...PJAtlas.destination(index)};
 const location=PokeJourneyShell.journeyData(focus);
 const badges=CAMPAIGN.filter(c=>c.badge);
 const medals=`<div class="atlas-medals" role="img" aria-label="${s.badges.length} de ${badges.length} insígnias">
  ${badges.map((c,index)=>`<span title="${esc(c.badge)}" class="${s.badges.includes(c.badge)?'earned':''}">${sheetIcon('medals',index)}</span>`).join('')}
  <b>${s.badges.length}/${badges.length}</b></div>`;
 if(!route){
  const complete=s.caught.length===151;
  return `<section class="atlas-focus" ${location}>
   <div><span class="atlas-kicker">${pjIcon('badge')} Lendas de Kanto</span>
   <h3>Hall da Fama</h3><p>${s.caught.length} registros na Pokédex</p>${medals}</div>
   ${btn(complete?'Ver Pokédex':'Ver faltantes',complete?'guideDex:all':'guideDex:missing','atlas-primary')}
  </section>`;
 }
 const title=active?(s.journey.training?'Treino livre':s.phase==='battle'?'Em batalha':'Em andamento'):ready?'Chefe liberado':'Próximo destino';
 const action=active||ready?'tab:journey':'route:'+index;
 const steps=journey(index).length;
 const sub=active?'Destino · '+esc(route.next)+(steps?' · '+s.journey.pos+'/'+steps:''):
  esc(route.boss)+' · Nv. '+route.level+(steps&&!ready?' · '+steps+' pontos':'');
 return `<section class="atlas-focus" ${location}>
  <div><span class="atlas-kicker">${pjIcon('pin')} ${String(index+1).padStart(2,'0')} · ${title}</span>
   <h3>${esc(active?here.name:route.next)}</h3><p>${sub}</p>${medals}</div>
  ${btn(active?'Continuar':ready?'Ver chefe':'Partir',action,'atlas-primary')}
 </section>`;
}

function showItinerary(index){
 const trip=PJAtlas.itinerary(index);
 if(!trip)return;
 const s=game.s, route=CAMPAIGN[index], j=s.journey;
 const place=PJAtlas.locate(s);
 const same=index===place.index;
 const atCheckpoint=s.phase==='boss'||s.battle?.boss||s.pending?.boss;
 const active=stop=>same&&(s.phase==='city'?stop.type==='Partida':
  atCheckpoint?stop.type==='Desafio':
  j&&stop.start<=j.pos+1&&j.pos+1<=stop.end);
 const rows=trip.stops.map(stop=>{
  const key=stop.start?(stop.end===stop.start?'Ponto '+stop.start:'Pontos '+stop.start+'–'+stop.end):stop.type;
  const here=active(stop);
  return `<li class="atlas-stop${stop.type==='Ligação'?' connection':''}"${here?' aria-current="step"':''}>
   <details>
    <summary>
     <img src="${stop.image}" alt="" decoding="async">
     <span class="atlas-description"><small>${key}${here?' · Agora':''}</small>
      <b>${esc(stop.name)}</b><span>${esc(stop.detail)}</span></span>
     ${pjIcon('next')}
    </summary>
    <div class="atlas-views" style="--mx:${stop.x};--my:${stop.y};--region-map:url('${stop.map}');--view:url('${stop.image}')">
     <div class="atlas-location" role="img" aria-label="Área de ${esc(stop.name)} com o norte para cima">
      <i class="pj-marker"></i><span aria-hidden="true">↑ N</span>
     </div>
     <div class="atlas-scenery" role="img" aria-label="Paisagem de ${esc(stop.name)}"></div>
    </div>
   </details>
  </li>`;
 }).join('');
 showModal('Percurso '+String(index+1).padStart(2,'0'),`<div class="atlas-itinerary">
  <header><b>${esc(route.city)} → ${esc(route.next)}</b><p>${esc(trip.description)}</p>
   <span>${pjIcon('map')} Abra uma etapa para ver a área e a paisagem.</span></header>
  <ol>${rows}</ol></div>`,'itinerary:'+index);
}

function mapView(){
 const s=game.s, available=['city','boss'].includes(s.phase);
 const heading=`${top('Roteiro da aventura','Mapa de Kanto',`<span class="chip">${s.unlocked} / ${CAMPAIGN.length} jornadas</span>`)}
 <div class="map-toolbar"><div class="map-mode" role="group" aria-label="Exibir no mapa">
 <button type="button" aria-pressed="${!mapGuide}" data-action="mapMode:story">${pjIcon('map')} Jornadas</button>
 <button type="button" aria-pressed="${mapGuide}" data-action="mapMode:guide">${pjIcon('power')} Onde treinar</button></div>
 ${mapGuide?`<div class="guide-links">${btn('Evoluções','guideDex:evolve','small')}${s.caught.length===151?'':btn('Faltantes','guideDex:missing','small')}${btn('Dicas','guideHelp','small')}</div>`:''}</div>`;
 if(mapGuide)return `<div class="atlas-map atlas-training">${heading}${trainingGuide(s,available)}</div>`;
 const groups=[['Rumo à Liga',0,10],['Liga Pokémon',10,15],['Expedições',15,CAMPAIGN.length]];
 const chapters=groups.map(([title,start,end])=>{
  const rows=CAMPAIGN.slice(start,end).map((c,j)=>{
   const i=start+j, done=i<s.unlocked, current=i===s.unlocked, hasRoute=c.segments.length>0;
   const status=done?(s.journey?.training&&s.journey.index===i?'Treinando':'Concluída'):current?'Atual':'Bloqueada';
   const badge=c.badge?' · Insígnia '+esc(c.badge):'';
   const action=done&&hasRoute?btn('Treinar','train:'+i,'small',!available):'';
   return `<div class="route-entry ${done?'done':current?'current':'locked'}"${current?' aria-current="step"':''}>
    <span class="route-num">${String(i+1).padStart(2,'0')}</span>
    <button type="button" class="route-info" data-action="itinerary:${i}" aria-haspopup="dialog"
     aria-label="Ver percurso ${i+1} de ${esc(c.city)} a ${esc(c.next)}. ${esc(c.boss)}, nível ${c.level}${badge}. ${status}.">
     <b>${esc(c.city)} → ${esc(c.next)}</b><span class="route-boss">${esc(c.boss)} · Nv. ${c.level}${badge}</span>
    <span class="atlas-state">${pjIcon(done?'check':current?'pin':'lock')}${status}</span>
     <span class="route-read">Percurso ${pjIcon('next')}</span></button>
    ${action}</div>`;
  }).join('');
  const achieved=Math.min(end-start,Math.max(0,s.unlocked-start));
  return `<section class="atlas-chapter"><h3>${title}<span>${achieved} / ${end-start}</span></h3>${rows}</section>`;
 }).join('');
 const note=available?s.unlocked?'Treine nas jornadas concluídas e volte ao seu checkpoint.':'Vença Brock para liberar o primeiro treino.':'Volte ao checkpoint para treinar ou mudar de rota.';
 return `<div class="atlas-map">${heading}${atlasFocus(s,available)}
  <p class="atlas-note">${pjIcon('info')}${note}</p>
  <div class="route-list">${chapters}</div></div>`;
}
function dexGroups(){
 const s=game.s, present=new Set(owned().map(p=>p.id)), targets=new Set();
 for(const id of present){
  const evo=EVOLUTIONS[id];
  if(evo)for(const next of [].concat(evo[1]))if(!present.has(next))targets.add(next);
 }
 const all=Object.keys(DEX).map(Number), caught=new Set(s.caught);
 return [
  ['all','Todos',all],
  ['caught','Registrados',all.filter(id=>caught.has(id))],
  ['missing','Faltantes',all.filter(id=>!caught.has(id))],
  ['evolve','Evoluções',all.filter(id=>targets.has(id))]
 ];
}

function dexResults(ids){
 const s=game.s;
 const normalize=value=>value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[.\s'-]/g,'').replace(/♀/g,'f').replace(/♂/g,'m');
 const query=normalize(dexSearch), byNumber=query.replace(/^#?0*/,'');
 const matches=ids.filter(id=>!query||normalize(DEX[id].name).includes(query)||String(id)===byNumber);
 const party=new Set(s.party.map(p=>p.id)), pc=new Set(s.pc.map(p=>p.id));
 const seen=new Set(s.seen), caught=new Set(s.caught);
 const tiles=matches.map(id=>{
  const registered=caught.has(id), known=registered||seen.has(id);
  const state=party.has(id)?'Na equipe':pc.has(id)?'No PC':registered?'Registrado':known?'Visto':'Não visto';
  const symbol=party.has(id)?'team':pc.has(id)?'pc':registered?'check':known?'search':'lock';
  const name=esc(cap(DEX[id].name)), n=String(id).padStart(3,'0');
  return `<button type="button" class="pokemon-tile atlas-type-${DEX[id].types[0]} ${registered?'registered':known?'seen':'locked'}" data-action="dex:${id}" aria-label="#${n} ${name} · ${state} · ${DEX[id].types.map(t=>TYPE_NAMES[t]).join(' e ')}">
    <span class="atlas-no">#${n}${pjIcon(symbol)}</span>
    <span class="atlas-specimen">${sprite(id)}</span>
    <b>${name}</b><span class="atlas-types">${types(id)}</span>
    <span class="atlas-place">${state}</span></button>`;
 });
 const complete=s.caught.length===151&&dexFilter==='missing';
 const empty=complete?'Pokédex completa! Todas as 151 espécies foram registradas.':
  dexFilter==='evolve'&&!query?'Sua equipe e o PC não têm novas evoluções disponíveis.':'Nenhuma espécie encontrada.';
 const summary=matches.length===1?'1 espécie':matches.length+' espécies';
 return {summary,html:tiles.join('')||`<p class="atlas-empty">${pjIcon(complete?'badge':'search')}${empty}</p>`};
}

function updateDexResults(input){
 dexSearch=input.value;
 const el=$('#dex-results');
 if(!el)return;
 const selected=dexGroups().find(([key])=>key===dexFilter);
 const result=dexResults(selected[2]);
 // Keep the focused input, selection, live region and scroll container mounted.
 el.innerHTML=result.html;
 $('#dex-count').textContent=result.summary;
}

function dexView(){
 const s=game.s, groups=dexGroups(), selected=groups.find(([key])=>key===dexFilter);
 const count=s.caught.length, result=dexResults(selected[2]);
 return `<div class="atlas-dex">
  ${top('Coleção de Kanto','Pokédex',`<span class="chip">${count} / 151</span>`)}
  <div class="atlas-progress" role="progressbar" aria-label="Espécies registradas" aria-valuenow="${count}" aria-valuemin="0" aria-valuemax="151"><span style="width:${count/151*100}%"></span></div>
  <div class="dex-controls"><label class="atlas-search" for="dex-search">${pjIcon('search')}<input type="search" aria-label="Buscar Pokémon" aria-controls="dex-results" autocapitalize="none" autocomplete="off" spellcheck="false" id="dex-search" placeholder="Nome ou número" value="${esc(dexSearch)}"></label>
   <div class="atlas-filters" role="group" aria-label="Filtrar Pokédex">${groups.map(([key,label,ids])=>`<button type="button" aria-pressed="${dexFilter===key}" class="small ${dexFilter===key?'active':''}" data-action="filter:${key}">${label}<span>${ids.length}</span></button>`).join('')}</div>
  </div>
  ${dexFilter==='evolve'?'<p class="section-note">Evoluções de parceiros da equipe e do PC. Inclui espécies que renderam Candy e ainda estão sem exemplar.</p>':''}
  <span id="dex-count" class="atlas-result-count" role="status">${result.summary}</span>
  <div id="dex-results" class="cards-grid">${result.html}</div>
 </div>`;
}
function bagView(){
 const s=game.s,atBase=['city','boss'].includes(s.phase),members=owned();
 const candies=Object.entries(s.candies).filter(([,n])=>n>0).map(([id,n])=>({
  id:+id,n,family:members.filter(p=>root(p.id)===+id)
 }));
 const open=$('.tm-bag [data-pocket="candy"]')?.checked;
 const cards=teamGrid(candies,'candies',({id,n,family},i,search)=>{
  const name=esc(cap(DEX[id].name));
  const units=n===1?'Candy':'Candies';
  const stock=`<span class="tm-stock">${itemIcon('candy')}${number(n)}</span>`;
  if(family.length===1){
   const p=family[0];
   return `<button type="button" class="tm-tile tm-candy" ${search} data-action="profile:${p.uid}" data-element="${DEX[p.id].types[0]}" aria-label="Ficha de ${teamName(p)}, ${n} ${units} de ${name}">
    ${stock}${sprite(p.id)}<b>${teamName(p)}</b><span class="tm-element">${p.id===id?(s.party.includes(p)?'Na equipe':'No PC'):'De '+name}</span>
   </button>`;
  }
  return `<div class="tm-family" ${search}>
   <b>${stock} Família de ${name}</b>
   ${family.map(p=>btn(sprite(p.id)+teamName(p)+pjIcon('next'),'profile:'+p.uid,'tm-key')).join('')||'<span>Sem parceiro desta família.</span>'}
  </div>`;
 });
 return `${top('Suprimentos','Mochila',btn(pjIcon('shop')+' Loja','shop','small tm-service tm-prime',!atBase))}
 <section class="tm-surface tm-bag" aria-label="Itens e Candies">
  <div class="tm-pockets" role="group" aria-label="Bolsos da mochila">
   <label><input type="radio" name="tm-pocket" data-pocket="items" ${open?'':'checked'}>${pjIcon('potion')} Itens</label>
   <label><input type="radio" name="tm-pocket" data-pocket="candy" ${open?'checked':''}>${itemIcon('candy')} Candies</label>
  </div>
  ${atBase?'':'<p class="tm-note">Use itens e Candies na cidade ou antes de enfrentar o chefe.</p>'}
  ${teamItems(false)}
  <div class="tm-candy-box">
   ${candies.length?`<p class="tm-note">Cada família compartilha um saldo. Abra a ficha de quem vai receber a melhoria.</p>${cards}`:'<p class="tm-empty">Capture um membro de uma família que já tem para ganhar Candy.</p>'}
  </div>
 </section>`;
}
function teamBranches(p){
 const evo=EVOLUTIONS[p.id];
 if(!evo||typeof evo[0]==='number')return [];
 const branch=evo[0]==='branch';
 return (branch?evo[1]:[evo[1]]).map(id=>({
  id,item:branch?{134:'water',135:'thunder',136:'fire'}[id]:evo[0],
  taken:branch&&owned().some(x=>x.id===id)
 }));
}
function teamItems(buying){
 const s=game.s,members=owned(),canUse=['city','boss'].includes(s.phase);
 const sections=[
  ['Recuperação',['potion'],''],
  ['Evolução',['water','fire','thunder','leaf','moon','link'],'Use na ficha em qualquer nível. O cabo permite evoluir sem uma troca.'],
  ['Poké Bolas',['ball','great','ultra'],'A captura automática não consome bolas.']
 ];
 function row(key){
  const item=ITEMS[key],count=s.bag[key]||0;
  const balls=['ball','great','ultra'].includes(key),potion=key==='potion';
  const targets=balls?[]:members.filter(p=>potion?p.hp<stats(p)[0]:teamBranches(p).some(e=>e.item===key&&!e.taken));
  const amount=`<span class="tm-stock" aria-label="Quantidade na mochila ${count}">×${number(count)}</span>`;
  const description=potion?'Recupera até 60 HP.':targets.length&&!balls?`Para ${targets.map(teamName).join(', ')}`:'';
  const buy=n=>`<button type="button" class="tm-key tm-price" data-action="buy:${key}:${n}" aria-label="Comprar ${n} × ${esc(item.name)} por ${number(item.cost*n)} Pokédólares" ${s.money<item.cost*n?'disabled':''}>
    <span>${n===1?'Comprar':'×5'}</span><b>₽ ${number(item.cost*n)}</b>
   </button>`;
  return `<div class="shop-item tm-item" data-item="${key}">
   <div class="tm-item-top"><span class="tm-item-icon">${itemIcon(key)}</span>
    <div><b>${esc(item.name)}</b>${description&&(!count||!canUse||buying||potion)?`<small>${description}</small>`:''}</div>${amount}
   </div>
   ${buying?`<div class="tm-buy">${buy(1)}${balls||potion?buy(5):''}</div>`:
     canUse&&count&&targets.length?`<div class="tm-targets">${targets.map(p=>btn(teamName(p)+pjIcon('next'),'profile:'+p.uid,'tm-key')).join('')}</div>`:''}
  </div>`;
 }
 return `<div class="shop-grid tm-inventory">${sections.map(([label,keys,note])=>`<section class="${keys[0]==='water'?'tm-stones':''}">
  <div class="tm-title"><h3>${label}</h3></div>
  ${note?`<p class="tm-note">${note}</p>`:''}
  <div class="tm-items">${keys.map(row).join('')}</div>
 </section>`).join('')}</div>`;
}

function starterDetail(){
 const [hp,atk,def,,,speed]=stats({id:starter,level:5});
 const tips={1:'Boa defesa especial e dois tipos para começar.',4:'Mais velocidade para atacar com frequência.',7:'Defesa alta para resistir aos golpes físicos.'};
 return `<div class="partner-line"><span>${types(starter)}</span><b>Nv. 5</b></div>
  <p>${tips[starter]}</p>
  <div class="partner-stats">${[['heart','HP',hp],['swords','Ataque',atk],['shield','Defesa',def],['speed','Veloc.',speed]].map(
   ([icon,label,value])=>`<span>${pjIcon(icon)}${label} <b>${value}</b></span>`).join('')}</div>`;
}
function starterConfirm(){
 return (protectedSave!==null?'Recuperar progresso':'Escolher '+cap(DEX[starter].name))+' '+pjIcon('arrow');
}
function starterView(){
 return `<main class="starter-screen pj-intro">
  <div class="entry-tools">
   <span class="entry-region"><span class="pokeball" aria-hidden="true"></span>Kanto <small>v${PokeJourneyShell.BUILD_VERSION}</small></span>
   <button type="button" data-action="settings">${pjIcon('settings')} Opções <span>e backup</span></button>
  </div>
  <div class="entry-sky">
   <h1>Poke<span>Journey</span></h1>
   <p>De Pallet à Liga de Kanto</p>
  </div>
  <section class="entry-select" aria-labelledby="partner-title">
   <div class="entry-title"><h2 id="partner-title">Escolha seu parceiro</h2></div>
   <div class="starter-choices" role="group" aria-labelledby="partner-title">
   ${[1,4,7].map(id=>`<button type="button" class="starter-choice${starter===id?' chosen':''}" data-type="${DEX[id].types[0]}" aria-pressed="${starter===id}" data-action="starter:${id}" aria-label="${cap(DEX[id].name)}, ${DEX[id].types.map(t=>TYPE_NAMES[t]).join(' e ')}">
    <span class="entry-id">#${String(id).padStart(3,'0')}</span><span class="entry-mark">${pjIcon('check')}</span>
    <span class="entry-sprite">${sprite(id)}</span>
    <span class="entry-name">${cap(DEX[id].name)}</span>
   </button>`).join('')}
   </div>
   <div id="partner-info" aria-live="polite" aria-atomic="true">${starterDetail()}</div>
   ${btn(starterConfirm(),'confirmStarter','primary')}
   <div class="entry-notes">
    ${btn(pjIcon('help')+' Como jogar','help','entry-help')}
    <span>${pjIcon('save')} ${temporary?'Sessão temporária':protectedSave!==null?'Save protegido':'Save local automático'}</span>
   </div>
  </section>
 </main>`;
}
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
if(confirm)confirm.innerHTML=starterConfirm();
   const info=rootEl.querySelector('#partner-info');
   if(info)info.innerHTML=starterDetail();
  }else rootEl.innerHTML=starterView();
  game.dirty=false;
  return;
 }
const restore=rootEl.contains(document.activeElement)?document.activeElement:null;
 const byKeyboard=restore?.matches(':focus-visible');
 const sameTab=rootEl.dataset.tab===tab;
 const mainY=sameTab?($('.pj-main')?.scrollTop||0):0;
 const leftY=$('.pj-left')?.scrollTop||0;
 rootEl.dataset.tab=tab;
 const views={journey:journeyView,team:teamView,map:mapView,dex:dexView,bag:bagView};
 rootEl.innerHTML=header()+`<div class="pj-layout ${tab==='journey'?'pj-journey-layout pj-phase-'+game.s.phase:'pj-other-layout'}">${sidebar()}<main class="pj-main">${views[tab]()}</main></div><nav class="pj-mobile-nav" aria-label="Navegação principal">${PokeJourneyShell.navHtml(tab)}</nav>`;
 if(writeFailed)showWriteStatus();
 if(mainY)$('.pj-main').scrollTop=mainY;
 if(leftY)$('.pj-left').scrollTop=leftY;
 if(game.s.captureNotice&&tab==='journey'){
  rootEl.querySelectorAll('.pj-header,.pj-left,.pj-route,.pj-arena,.pj-mobile-nav').forEach(el=>{el.inert=true});
  if(!modal)rootEl.querySelector('[data-action="captureDismiss"]')?.focus({preventScroll:true});
 }else if(!modal&&restore){
  const action=restore.dataset.action;
  if(action?.startsWith('order:')){
   // Follow the moved partner. At the ends, leave the reverse operation in reach.
   const [,from,to]=action.split(':').map(Number);
   const next=to+Math.sign(to-from);
   const target=$(`[data-action="order:${to}:${next}"]:enabled`)||$(`[data-action="order:${to}:${from}"]`);
   target?.focus({preventScroll:true});
   if(target&&byKeyboard)target.scrollIntoView({block:'nearest'});
  }else if(!focusMatch(rootEl,restore)&&action){
   const replacement=focusable(rootEl).find(item=>item.matches('.pj-main-action,.pj-tab.active'));
   replacement?.focus({preventScroll:true});
  }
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
  name[0].textContent=cap(DEX[p.id].name);name[1].textContent='Nv. '+p.level;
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
 if(count){
  count.classList.toggle('paused',manualPaused);
  const status=manualPaused?'Pausa':b.enemies.length>1?(b.foe+1)+' / '+b.enemies.length:'Em combate';
  if(count.textContent!==status)count.textContent=status;
 }
 const dialogue=$('.battle-dialog > p');if(dialogue)dialogue.textContent=s.log[0]||'Preparando o combate…';
 const retreat=$('.battle-dialog [data-action="retreat"]');
 if(retreat){retreat.disabled=b.lock>b.clock||!!b.returning;retreat.querySelector('span').textContent=b.returning?'Retorno em andamento':'Voltar ao Centro'}
 const moves=$('.moves-row');
 if(moves){
  // A troca pode levar a uma ficha com mais ou menos golpes.
  const knownMoves=['basic',...ally.moves];
  while(moves.children.length>knownMoves.length)moves.lastElementChild.remove();
  knownMoves.forEach((n,i)=>{
   const pill=moves.children[i]||moves.appendChild(moves.firstElementChild.cloneNode(true));
   const m=n==='basic'?{type:'normal',power:35}:MOVES[n];
   const remaining=Math.max(0,(b.cdA[n]||0)-b.clock);
   const progress=n==='basic'?100:Math.max(0,100-remaining/moveCD(n)*100);
   pill.title=pill.querySelector('b').textContent=n==='basic'?'Investida':moveName(n);
   pill.querySelector('div:nth-child(2)').firstChild.textContent=TYPE_NAMES[m.type]+' · '+(m.power||'Efeito')+' ';
   pill.querySelector('.muted').textContent=remaining?remaining.toFixed(1)+'s':'Pronto';
   pill.querySelector('.progress > div').style.width=progress+'%';
  });
 }
 $$('.pj-party-member').forEach((card,i)=>{
  const p=s.party[i];if(!p)return;
  const percent=Math.max(0,Math.min(100,p.hp/stats(p)[0]*100));
  const bar=card.querySelector('.pj-party-life i');if(bar)bar.style.width=percent+'%';
  const hp=card.querySelector('.pj-party-hp');if(hp)hp.textContent='HP '+Math.ceil(p.hp)+'/'+stats(p)[0];
  card.classList.toggle('active',b.active===i);
  const label=b.active===i?'Em campo':p.hp?'Trocar para':'Sem forças';
  card.setAttribute('aria-label',label+' '+cap(DEX[p.id].name)+', nível '+p.level+', '+Math.ceil(p.hp)+' de '+stats(p)[0]+' HP');
 });
 $$('.pj-quick-swap button').forEach((button,i)=>{
  const p=s.party[i],active=b.active===i;
  button.disabled=active||!p.hp||b.swapLock||b.lock>b.clock;
  button.classList.toggle('active',active);
  button.classList.toggle('exhausted',!p.hp);
  button.querySelector('span').textContent=Math.ceil(p.hp)+' HP';
  button.setAttribute('aria-label',(active?'Em campo':p.hp?'Trocar para':'Sem forças')+' '+cap(DEX[p.id].name)+', '+Math.ceil(p.hp)+' HP');
  const img=button.querySelector('img'),src='assets/'+p.id+'-front.png';
  if(img.getAttribute('src')!==src){img.src=src;img.alt=cap(DEX[p.id].name)}
 });
 game.dirty=false;
 return true;
}
function refreshBattleControls(){
 function setToggle(button,active){
  button.classList.toggle('active',active);
  button.setAttribute('aria-pressed',String(active));
 }
 const pause=$('.journey-controls [data-action="pause"]');
 if(pause){
  pause.querySelector('span').textContent=manualPaused?'Retomar':'Pausar';
  pause.classList.toggle('active',manualPaused);
 }
 $$('.journey-controls [data-action^="speed:"]').forEach(button=>setToggle(button,button.dataset.action==='speed:'+game.s.speed));
 const auto=$('.journey-controls [data-action="auto"]');
 if(auto){
  auto.querySelector('span').textContent='Auto: '+(game.s.auto?'ON':'OFF');
  setToggle(auto,!!game.s.auto);
 }
}
let modalOrigin=null,trigger=null;
function focusable(parent){
 return [...parent.querySelectorAll('button,select,input,summary,a[href],[tabindex="0"]')]
  .filter(el=>!el.disabled&&!el.closest('[inert]')&&el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden');
}
function focusMatch(parent,old){
 if(!old)return false;
 const elements=focusable(parent);
 const found=elements.includes(old)?old:elements.find(el=>{
  if(old.id)return el.id===old.id;
  if(old.dataset.uid)return el.dataset.uid===old.dataset.uid&&el.dataset.slot===old.dataset.slot;
  if(!old.dataset.action||old.dataset.action!==el.dataset.action)return false;
  return el.classList.contains('pj-tab')===old.classList.contains('pj-tab');
 });
 if(found)found.focus({preventScroll:true});
 return !!found;
}
function showModal(title,body,key){
 const root=$('#modal-root');
 const same=modal===key;
 const previous=same?(trigger||document.activeElement):null;
 const from=$('.modal-body');
 if(!modal)modalOrigin=trigger||document.activeElement;
 const y=same&&from?from.scrollTop:0;
 modal=key;
 $('#app').inert=true;
 const kind=key.split(':')[0];
 root.innerHTML=`<div class="modal-backdrop">
 <section class="modal" data-dialog="${esc(kind)}" role="dialog" aria-modal="true" aria-labelledby="dialog-title">
  <div class="modal-head"><h2 id="dialog-title">${esc(title)}</h2>
   ${key==='other-tab'?'':`<button type="button" class="dialog-close" data-action="close" aria-label="Fechar">${pjIcon('close')}</button>`}
  </div>
  <div class="modal-body">${body}</div>
 </section></div>`;
 const panel=root.querySelector('.modal-body');
 panel.scrollTop=y;
 if(!focusMatch(root,previous))focusable(root)[0]?.focus({preventScroll:true});
}
function closeModal(){
 if(!ownsSession)return;
 window.pendingImport=null;
 modal=null;
 $('#modal-root').replaceChildren();
 $('#app').inert=false;
 if(modalOrigin&&!focusMatch($('#app'),modalOrigin))focusable($('#app')).find(el=>el.matches('.pj-tab.active'))?.focus({preventScroll:true});
 modalOrigin=null;
}
function profile(uid){
 const p=owned().find(x=>x.uid===uid);
 if(!p)return;
 const s=game.s,city=['city','boss'].includes(s.phase),inTeam=s.party.includes(p);
 const r=root(p.id),candy=s.candies[r]||0,values=stats(p),xpGoal=game.xpNeed(p);
 const name=teamName(p),species=DEX[p.id],evo=EVOLUTIONS[p.id];
 const learned=known(p),suggested=Kanto.autoMoves(p);
 const special=esc(moveName(SPECIAL[species.types[0]]));
 const potion=s.bag.potion||0,canHeal=city&&potion&&p.hp<values[0];
 const upgrade=(key,label,text)=>{
  const value=p.up[key],max=key==='special'?1:12;
  const cost=key==='special'?3:1+Math.floor(value/3);
  const price=value>=max?'Máximo':cost+(cost===1?' Candy':' Candies');
  return `<div class="upgrade-row tm-upgrade"><div><b>${label}</b> <small>${value}/${max}</small><p>${text}</p></div>
   <button type="button" class="tm-key" aria-label="${label}, ${price}" data-action="upgrade:${uid}:${key}" ${!city||candy<cost||value>=max?'disabled':''}>${price}</button>
  </div>`;
 };
 const steps=teamBranches(p).map(({id,item,taken})=>{
  const count=s.bag[item]||0;
  return `<button type="button" class="tm-key tm-evolve" data-action="evolve:${uid}:${id}" ${!city||!count||taken?'disabled':''}>
   ${sprite(id)}
   <span><b>Evoluir para ${esc(cap(DEX[id].name))}</b><small>${taken?'Já está com você':esc(ITEMS[item].name)+' · '+(count?number(count)+' na mochila':'Falta o item')}</small></span>
   ${pjIcon(taken?'check':!city||!count?'lock':'next')}
  </button>`;
 }).join('');
 const slot=n=>{
  const current=MOVES[p.moves[n]];
  const options=learned.map(m=>{
   const move=MOVES[m],equipped=p.moves[n]===m;
   const detail=equipped?'':` · ${TYPE_NAMES[move.type]} · ${move.power||'Efeito'} · ${moveCD(m).toFixed(1).replace('.',',')} s`;
   return `<option value="${esc(m)}" ${equipped?'selected':''} ${p.moves[1-n]===m?'disabled':''}>${suggested.includes(m)?'★ ':''}${esc(moveName(m))}${detail}</option>`;
  }).join('');
  return `<div class="move-select tm-move">
   <span class="tm-level">Golpe ${n+1}</span>
   <select aria-label="Movimento ${n+1}" data-uid="${uid}" data-slot="${n}" ${city?'':'disabled'}><option value="">Escolher golpe</option>${options}</select>
   ${current?`<small>${TYPE_NAMES[current.type]} · ${current.power?'Potência '+current.power:'Efeito'} · Recarga ${moveCD(p.moves[n]).toFixed(1).replace('.',',')} s</small>`:''}
  </div>`;
 };
 showModal(name,`<section class="tm-surface tm-sheet" data-element="${species.types[0]}">
  <div class="profile-head tm-hero">
   <div class="tm-portrait">${sprite(p.id)}<span class="tm-number">#${String(p.id).padStart(3,'0')}</span></div>
   <div class="tm-identity">
    <span class="tm-level">${inTeam?'Equipe · '+(s.party.indexOf(p)+1)+'/6':'No PC'} · Nv. ${p.level}</span>
    <div class="tm-types">${types(p.id)}</div>
    <div class="tm-health"><b>HP</b><span>${Math.ceil(p.hp)} / ${values[0]}</span></div>
    ${teamMeter(p)}
    <div class="tm-health"><b>EXP</b><span>${p.level>=100?'Nível máximo':number(p.xp)+' / '+number(xpGoal)}</span></div>
    <span class="tm-life tm-exp" aria-hidden="true"><span style="width:${p.level>=100?100:Math.min(100,p.xp/xpGoal*100)}%"></span></span>
   </div>
  </div>
  ${!city?'<p class="tm-note">Volte ao Centro ou chegue ao chefe para editar a ficha.</p>':''}
  <div class="tm-actions">
   ${btn(pjIcon('potion')+`<span>Usar poção<small>${p.hp>=values[0]?'HP completo':!potion?'Sem poções':'Até 60 HP · ×'+number(potion)}</small></span>`,'potion:'+uid,'tm-key'+(canHeal?' tm-go':''),!canHeal)}
   ${inTeam?btn(pjIcon('pc')+`<span>Guardar no PC${s.party.length===1?'<small>Último da equipe</small>':''}</span>`,'deposit:'+uid,'tm-key',!city||s.party.length<=1):btn(pjIcon('team')+' Colocar na equipe','pcpick:'+uid,'tm-key',!city)}
  </div>
  ${steps?`<div class="tm-title"><h3>Evolução</h3></div><div class="tm-branches">${steps}</div>`:evo?`<p class="tm-evo-note">${pjIcon('next')} Evolui para ${esc(cap(DEX[evo[1]].name))} ${p.level>=evo[0]?'ao subir de nível':'no nível '+evo[0]}.</p>`:''}
  <div class="tm-title"><h3>Atributos</h3></div>
  <div class="stat-grid tm-stats">${values.map((n,i)=>`<div class="stat-box"><span>${['HP máx.','Ataque','Defesa','Atq. esp.','Def. esp.','Velocidade'][i]}</span><strong>${n}</strong></div>`).join('')}</div>
  <div class="tm-title"><h3>Movimentos equipados</h3></div>
  <p class="tm-note">Investida é fixa. Cada um dos dois golpes abaixo tem sua própria recarga.</p>
  ${suggested.some(n=>!p.moves.includes(n))?`<p class="pj-move-guide tm-recommend">${pjIcon('star')}<span>Sugestão por potência, tipo e precisão<b>${suggested.map(n=>esc(moveName(n))).join(' · ')}</b></span></p>`:''}
  <div class="tm-loadout">${slot(0)}${slot(1)}</div>
  <div class="tm-title"><h3>Melhorias</h3><span>${itemIcon('candy')}${number(candy)} ${candy===1?'Candy':'Candies'}</span></div>
  <p class="tm-note">Família de ${esc(cap(DEX[r].name))}. ${r===133?'A melhoria vale apenas para este ramo.':'As melhorias acompanham o parceiro ao evoluir.'}</p>
  ${upgrade('stats','Vitalidade','+4,5% nos atributos base.')}
  ${upgrade('power','Domínio de ataques','+7% no dano dos ataques.')}
  ${upgrade('special','Técnica especial',p.up.special?special+' disponível.':'Libera '+special+' para equipar.')}
 </section>`,'profile:'+uid);
}
function pc(){
 const s=game.s;
 if(!['city','boss'].includes(s.phase)){toast('Use o PC no Centro ou antes de enfrentar o chefe.');return}
 showModal('PC de Pokémon',`<section class="tm-surface tm-pc">
  <div class="tm-pc-summary">${pjIcon('team')} Equipe ${s.party.length}/6 <span>${s.pc.length} no PC</span></div>
  ${s.pc.length?`<p class="tm-note">${s.party.length<6?'Escolha um parceiro para preencher a próxima vaga.':'Escolha um parceiro do PC e depois quem vai sair da equipe.'}</p>`:''}
  ${teamRoster(s.pc,'pcpick')}
 </section>`,'pc');
}
function pcPick(uid){
 if(!['city','boss'].includes(game.s.phase))return;
 const p=game.s.pc.find(x=>x.uid===uid);
 if(!p)return;
 if(game.s.party.length<6){game.pcSwap(uid,game.s.party.length);closeModal();render();save();return}
 showModal('Escolher uma vaga',`<section class="tm-surface tm-pc">
  <div class="tm-swap-in" data-element="${DEX[p.id].types[0]}">${sprite(p.id)}<div><span class="tm-level">Entra na equipe · Nv. ${p.level}</span><b>${teamName(p)}</b>${types(p.id)}</div></div>
  <p class="tm-note">Quem vai para o PC no lugar de ${teamName(p)}?</p>
  ${teamRoster(game.s.party,'pcswap',uid)}
 </section>`,'pcpick:'+uid);
}
function shop(){
 if(!['city','boss'].includes(game.s.phase)){toast('Visite a loja no Centro ou antes de enfrentar o chefe.');return}
 showModal('Poké Mart · ₽ '+number(game.s.money),`<section class="tm-surface tm-mart">${teamItems(true)}</section>`,'shop');
}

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
 const base=root(id), familyIds=Object.keys(DEX).map(Number).filter(n=>root(n)===base);
 const relatives=familyIds.map(n=>{
  const method=PokeJourneyShell.sources(n).evolution?.method;
  const label=!method?'Base':typeof method==='number'?'Nv. '+method:esc(ITEMS[method].name);
  const body=`${sprite(n)}<b>${name(n)}</b><span>${label}</span>`;
  return n===id?`<div aria-current="true">${body}</div>`:btn(body,'dex:'+n);
 }).join('');
 const statsList=DEX[id].stats.map((v,i)=>`<div>
   <dt>${['HP base','Ataque','Defesa','Atq. Esp.','Def. Esp.','Velocidade'][i]}</dt>
   <dd><span><i style="width:${Math.min(v/255*100,100)}%"></i></span>${v}</dd>
  </div>`).join('');
 showModal('#'+String(id).padStart(3,'0')+' '+name(id),`
  <div class="atlas-detail atlas-type-${DEX[id].types[0]}">
   <div class="atlas-portrait"><span class="atlas-specimen">${sprite(id)}</span>
    <div><div class="atlas-types">${types(id)}</div><p>${place}</p>
    ${member?btn('Ver ficha','profile:'+member.uid,'small'):''}</div></div>
   <h3>Como obter</h3><div class="dex-sources">${lines.join('')}</div>
   ${familyIds.length>1?`<h3>Família evolutiva</h3><div class="atlas-line" data-count="${familyIds.length}">${relatives}</div>`:''}
   <h3>Atributos base</h3><dl class="atlas-stats">${statsList}</dl>
  </div>`,'dex:'+id);
}
function help(){
 const section=(icon,title,body,open=false)=>`<details ${open?'open':''}><summary>${pjIcon(icon)}${title}</summary>${body}</details>`;
 showModal('Manual do treinador',`<div class="help-text field-guide">
 <div class="guide-cover"><span>Guia de campo</span><b>De Pallet ao Hall da Fama</b></div>
 ${section('journey','Primeiros passos',`<p>Escolha seu parceiro e toque em <strong>Iniciar jornada</strong>. Avance para o próximo encontro. Os círculos na base da paisagem mostram a ordem dos encontros. O dourado indica o próximo ponto.</p>
  <p>Conquiste oito insígnias, vença a Liga e explore cinco expedições lendárias. No <strong>Mapa</strong>, abra o <strong>Percurso</strong> de uma das 20 jornadas. Selecione uma etapa para ver sua posição na área e a paisagem. As ligações mostram os deslocamentos entre trechos.</p>
  <p>Em <strong>Onde treinar</strong>, veja as formas básicas que faltam nas rotas concluídas.</p>`,true)}
 ${section('swords','Combate e trocas',`<p>Seu Pokémon ataca sozinho. Velocidade e recargas determinam quando os golpes ficam prontos. O combate considera tipos, precisão, ataque e defesa para escolher o golpe de maior dano esperado.</p>
 <p>Investida está sempre equipada. Na ficha você escolhe mais dois golpes. A estrela indica sugestões gerais por potência, afinidade de tipo e precisão. Confira as resistências do adversário.</p>
 <p>Toque em um colega para trocar depois do ataque em andamento. O novo parceiro espera metade do intervalo e precisa atacar antes da próxima troca. Toda a equipe recebe experiência, com uma parcela menor para quem ficou sem forças.</p>`)}
 ${section('ball','Captura automática',`<p>Ao vencer um selvagem, você tem uma chance de <strong>50%</strong>, sem gastar bolas. Toque em Continuar para fechar o resultado. Com Auto ligado, a jornada segue até o próximo aviso ou chefe.</p>
 <p>Uma recaptura na mesma família registra a espécie e rende Candy, sem outro exemplar. Para treinar todas as formas, comece pela primeira. Eevee pode voltar a entrar enquanto faltar uma das três evoluções.</p>`)}
 ${section('team','Equipe, PC e evolução',`<p>Até seis Pokémon viajam com você. Os outros ficam no PC. Na ficha, use Candies para melhorar atributos e dano ou liberar um golpe especial para equipar.</p>
 <p>As evoluções por nível são automáticas e permanentes. Compre pedras e o Cabo de Troca na loja. Depois de evoluir Eevee, capture outro para obter um ramo diferente.</p>
 <p>Na Pokédex, use <strong>Faltantes</strong> para ver o que procurar. Em <strong>Evoluções</strong>, veja o que ainda pode obter com os parceiros da equipe e do PC. Toque em uma espécie para conferir o método.</p>`)}
 ${section('map','Retorno e treino',`<p>Voltar ao checkpoint recupera a equipe sem custo. Ao sair de um combate você abre mão da vitória. Uma derrota custa 10% do dinheiro. PC, loja e melhorias ficam disponíveis na cidade e antes do chefe.</p>
 <p>Use o mapa ou a Pokédex para treinar em rotas concluídas. Os encontros variam e o chefe não se repete. No Monte Lua, volte depois de obter Omanyte para receber Kabuto.</p>`)}
 ${section('phone','Salvar e jogar sem internet',`<p>O progresso fica neste navegador e dispositivo. Faça um backup em Opções antes de mudar de aparelho ou limpar dados. Confira se Jogar sem internet mostra <strong>Pronto</strong> antes de sair da rede.</p>
 <p>Ao voltar ao combate, toque em Retomar. Consultar outra aba do jogo também pausa o combate.</p>`)}
 </div>`,'help');
}
let installOffer=null, installed=window.matchMedia('(display-mode: standalone)').matches||!!navigator.standalone;
function installOptions(){
 if(native?.native||installed)return '';
 return `<div class="settings-row" id="install-options"><div>
  <b>${pjIcon('phone')} Adicionar à tela inicial</b>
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
 if(offlineStatus==='repairing')return ['Reparando','Verificando a cópia e baixando apenas os arquivos necessários. O progresso não será alterado.'];
 if(offlineStatus==='failed'&&repairOffline)return ['Incompleto','Conecte-se à internet e confira o espaço livre. Repare a cópia sem fechar a partida.'];
 if(offlineStatus==='failed'&&retryOffline)return ['Incompleto','Confira a conexão e o espaço livre. Tente novamente sem fechar a partida.'];
 if(offlineStatus==='failed')return ['Incompleto','Verifique a conexão e o espaço disponível. Reabra o jogo para preparar o modo offline.'];
 if(offlineStatus==='unsupported')return ['Online','O modo offline requer um navegador compatível e acesso por HTTPS.'];
 if(offlineReady)return ['Pronto','Arquivos do jogo disponíveis neste dispositivo.'];
 return ['Preparando','Você já pode jogar. Mantenha o jogo aberto para baixar a cópia offline (cerca de 30 MB).'];
}
let offlineProgress;
function showOfflineProgress(){
 const meter=$('#offline-progress');
 if(!meter)return;
 meter.hidden=!['preparing','repairing'].includes(offlineStatus)||!offlineProgress;
 if(meter.hidden)return;
 const {done,total}=offlineProgress;
 meter.querySelector('progress').max=total;
 meter.querySelector('progress').value=done;
 meter.querySelector('span').textContent=done===total?'Conferindo os arquivos…':done+' de '+total+' arquivos';
}
function updateOfflineStatus(status){
 offlineStatus=status;
 if(!['preparing','repairing'].includes(status))offlineProgress=null;
 showOfflineProgress();
 if(status!=='failed')retryOffline=repairOffline=null;
 const [label,detail]=offlineInfo();
 const note=$('#offline-status');
 if(note){note.dataset.state=status;note.querySelector('p').textContent=detail;note.querySelector('.chip').textContent=label}
 for(const [id,action] of [['#retry-offline',retryOffline],['#repair-offline',repairOffline]]){
  const row=$(id);
  if(!row)continue;
  const focused=row.contains(document.activeElement);
  row.hidden=!action;
  if(row.hidden&&focused)note?.focus({preventScroll:true});
 }
}
let checkOffline,retryOffline,repairOffline;
function settings(){
 // A paused session does not run the periodic save. Retry before showing its status.
 if(writeFailed){
  save();
  if(!ownsSession)return;
 }
 checkOffline?.();
 const [label,detail]=offlineInfo();
 const theme=PokeJourneyShell.theme();
 const hasProgress=game.s.started;
 showModal('Opções',`
  ${temporary?'<div class="section-note" role="alert"><b>Sessão temporária</b><p>O progresso deste dispositivo não será alterado. Exporte um backup antes de sair.</p></div>':''}
  ${protectedSave!==null?'<div class="section-note" role="alert">O save local não pôde ser lido. A gravação automática está suspensa para proteger seus dados. Exporte o arquivo original antes de importar um backup ou recomeçar.</div>':''}
  <div id="write-warning" role="alert" ${writeFailed?'':'hidden'}><b>Progresso não salvo</b><p>Exporte uma cópia antes de sair ou trocar de aba.</p></div>
  <div class="settings-tools">
   ${hasProgress?btn(pjIcon('trainer')+' Treinador','trainerCard'):''}
   ${btn(pjIcon('help')+' Como jogar','help')}
  </div>
  <div class="settings-row" id="offline-status" tabindex="-1" data-state="${offlineStatus}" role="status"><div><b>${pjIcon('offline')} Jogar sem internet</b><p>${detail}</p></div><span class="chip">${label}</span></div>
  <div id="offline-progress" hidden><progress aria-label="Arquivos preparados para jogar sem internet"></progress><span></span></div>
  <div id="retry-offline" class="settings-tools" ${retryOffline?'':'hidden'}>
   <button type="button" data-action="retryOffline" aria-describedby="offline-status">Tentar novamente</button>
  </div>
  <div id="repair-offline" class="settings-tools" ${repairOffline?'':'hidden'}>
   <button type="button" data-action="repairOffline" aria-describedby="offline-status">Reparar cópia offline</button>
  </div>
  ${installOptions()}
  <div class="settings-row"><b>Aparência</b><div class="appearance" role="group" aria-label="Tema">
   ${['light','dark'].map((id,i)=>`<button type="button" data-action="theme:${id}" aria-pressed="${theme===id}">${pjIcon(i?'moon':'sun')}${i?'Escuro':'Claro'}</button>`).join('')}
  </div></div>
  <div class="settings-row"><b>Áudio de combate</b><button type="button" data-action="sound" aria-pressed="${soundOn}">${pjIcon(soundOn?'sound':'mute')} ${soundOn?'Ligado':'Desligado'}</button></div>
  <div class="settings-row"><div><b>Backup do progresso</b><p>Guarde uma cópia do seu save.</p></div>${btn(pjIcon('backup')+(protectedSave!==null?' Exportar original':' Exportar save'),'export','',protectedSave===null&&!hasProgress)}</div>
  <div class="settings-row"><div><b>Importar progresso</b><p>${temporary?'Importa somente nesta sessão.':'Substitui o progresso atual após confirmação.'}</p></div>
   <label class="import-label">${pjIcon('upload')} Escolher arquivo<input id="import-save" type="file" accept=".json,application/json"></label>
  </div>
  <details class="credits"><summary>Créditos e licenças</summary>
   <p>PokeJourney v${PokeJourneyShell.BUILD_VERSION} · Fan game gratuito e não oficial. Pokémon, marcas e personagens pertencem aos respectivos titulares. Dados e sprites da PokéAPI.</p>
   <p>Cenários, vistas regionais, viajante, insígnias e itens criados para PokeJourney com Higgsfield. Ícones de interface Lucide e Feather (ISC e MIT). Jersey 10 e Nunito Sans via Fontsource (SIL OFL 1.1).</p>
  </details>
  <div class="settings-row settings-danger"><div><b>Nova aventura</b><p>${temporary?'Recomeça apenas nesta sessão.':'Apaga o save atual neste dispositivo.'}</p></div>${btn('Recomeçar','reset','',protectedSave===null&&!hasProgress)}</div>
  <p class="footer-note">PokeJourney v${PokeJourneyShell.BUILD_VERSION} · Progresso ${temporary?'temporário':'neste dispositivo'}</p>`,'settings');
 showOfflineProgress();
}
function trainerCard(){
 const s=game.s;
 const badges=CAMPAIGN.filter(c=>c.badge);
 const title=s.unlocked>=20?'Lendas de Kanto':s.unlocked>=15?'Campeão de Kanto':'Treinador de Kanto';
 const starter=DEX[s.starter]?`<div class="pass-partner">${sprite(s.starter)}<div><small>Primeiro parceiro</small><strong>${esc(cap(DEX[s.starter].name))}</strong></div></div>`:'';
 showModal('Seu treinador',`<article class="trainer-pass">
  <div class="pass-landscape"><img src="art/trainer.webp" alt=""><b>${title}</b></div>
  ${starter}
  <dl>${[[pjIcon('flag')+' Jornadas',s.unlocked+' / '+CAMPAIGN.length],[pjIcon('dex')+' Pokédex',s.caught.length+' / 151'],[pjIcon('badge')+' Insígnias',s.badges.length+' / 8']].map(([label,result])=>`<div><dt>${label}</dt><dd>${result}</dd></div>`).join('')}</dl>
  <ul aria-label="Insígnias de Kanto">${badges.map((c,index)=>{
   const has=s.badges.includes(c.badge);
   return `<li class="${has?'earned':''}">${has?sheetIcon('medals',index):pjIcon('lock')}<span>${esc(c.badge.replace(/^Insígnia /i,''))}</span><small>${has?'Obtida':'Pendente'}</small></li>`;
  }).join('')}</ul>
 </article>`,'trainer');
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
case 'theme':PokeJourneyShell.setTheme(a);if(modal==='settings')settings();break;
case 'path':if(s.phase==='ready'){const j=PokeJourneyShell.ensureJourney(game);if(PokeJourneyShell.options(game,j.pos).some(o=>o.index===+a)){j.routeChoices[j.pos]=+a;game.touch()}}break;
case 'trainerCard':trainerCard();return;
case 'starter':starter=+a;beep();break;case 'confirmStarter':if(protectedSave!==null){settings();return}game.start(starter);beep(750);break;case 'tab':tab=a;break;
case 'mapMode':mapGuide=a==='guide';break;
case 'itinerary':showItinerary(+a);return;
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
case 'catch':{if(manualPaused){toast('Retome a captura antes de lançar.');return}let quality=Math.max(0,1-Math.abs(needle-.5)*2),r=game.capture(a,quality);if(r){beep(r.success?850:200,.2);toast(r.success?'Captura bem-sucedida!':`Escapou! Precisão ${Math.round(quality*100)}%. Tente outra vez.`)}break}case 'skip':game.skipCapture();break;case 'heal':game.heal();break;case 'pc':pc();return;case 'pcpick':pcPick(a);return;case 'pcswap':game.pcSwap(a,+b);closeModal();break;case 'deposit':game.deposit(a);closeModal();break;case 'profile':profile(a);return;case 'upgrade':if(!game.upgrade(a,b))toast('Candies insuficientes ou limite atingido.');refreshModal();break;case 'evolve':if(!game.stone(a,+b))toast('Item indisponível ou evolução já registrada.');refreshModal();break;case 'potion':game.potion(a);refreshModal();break;case 'shop':shop();return;case 'buy':game.buy(a,+b);shop();break;case 'dex':dexInfo(+a);return;case 'filter':dexFilter=a;break;case 'settings':settings();return;case 'install':installWebApp();return;case 'retryOffline':retryOffline?.();return;case 'repairOffline':repairOffline?.();return;case 'sound':soundOn=!soundOn;beep();settings();return;case 'help':help();return;case 'export':exportSave();return;case 'reset':showModal('Começar uma nova aventura?',`<p>${temporary?'Somente a sessão temporária será reiniciada.':'Exporte seu save antes de continuar. O progresso atual será apagado.'}</p><div class="row">${btn('Cancelar','close')}${btn('Apagar e recomeçar','resetConfirm','reset-action')}</div>`,'reset');return;case 'resetConfirm':returnedWild=null;protectedSave=null;game=new Game();window.game=game;game.changed=()=>{game.dirty=true};game.event=animateAttack;starter=1;tab='journey';manualPaused=false;closeModal();break;case 'takeover':resumeSession();return;case 'close':if(!ownsSession)return;closeModal();return;case 'importConfirm':if(window.pendingImport){returnedWild=null;game=new Game(window.pendingImport);protectedSave=null;window.game=game;game.s.auto=false;game.changed=()=>{game.dirty=true};game.event=animateAttack;window.pendingImport=null;tab='journey';manualPaused=game.s.phase==='battle';closeModal();toast('Progresso importado.')}break;}if(s.phase==='battle'&&tab==='journey'&&$('.battle-stage')&&['pause','speed','auto','swap','retreat'].includes(cmd)){refreshBattleControls();if(!refreshBattleUI())render()}else render();save()}
document.addEventListener('click',event=>{
 const button=event.target.closest('[data-action]');
 if(button&&!button.disabled){
  trigger=button;
  try{handle(button.dataset.action)}finally{trigger=null}
 }else if(event.target.classList.contains('modal-backdrop'))closeModal();
});
document.addEventListener('keydown',event=>{
 if(event.key==='Escape'&&modal)closeModal();
 if(event.key!=='Tab')return;
 const dialog=modal?$('#modal-root'):$('.pj-capture-overlay[role="dialog"]');
 if(!dialog)return;
 const controls=focusable(dialog),first=controls[0],last=controls.at(-1);
 if(!controls.includes(document.activeElement)||controls.length===1||
    (event.shiftKey?document.activeElement===first:document.activeElement===last)){
  event.preventDefault();
  (event.shiftKey?last:first)?.focus();
 }
});
document.addEventListener('input',e=>{if(e.target.id==='dex-search')updateDexResults(e.target)});
document.addEventListener('change',async e=>{if(e.target.matches('select[data-uid]')){game.equip(e.target.dataset.uid,+e.target.dataset.slot,e.target.value);refreshModal();render();save()}if(ownsSession&&e.target.id==='import-save'&&e.target.files[0]){try{if(e.target.files[0].size>2000000)throw Error('Arquivo muito grande');let data=validSave(JSON.parse(await e.target.files[0].text()));if(!ownsSession||modal!=='settings')return;window.pendingImport=data;showModal('Importar este progresso?',`<p>${data.party.length} Pokémon na equipe · ${data.badges.length} insígnias · ${data.caught.length}/151 na Pokédex.</p><p>${temporary?'A importação vale somente para esta sessão temporária.':'O save atual será substituído. Exporte-o antes se quiser preservá-lo.'}</p><div class="row">${btn('Cancelar','close')}${btn('Importar','importConfirm','primary')}</div>`,'import')}catch{toast('Save inválido ou incompatível. Seu progresso foi preservado.')}}});
game.changed=()=>{game.dirty=true};game.event=animateAttack;
let phaseBefore=game.s.phase;
function animateAttack(e){
 // At high speed the log and HP bars give feedback without rapid movement.
 if(game.s.speed<=2&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){
  const fromLeft=e.side==='A';
  const actor=$('.combat-sprite.'+(fromLeft?'ally':'foe')),target=$('.combat-sprite.'+(fromLeft?'foe':'ally'));
  actor?.animate?.([{translate:'0'},{translate:(fromLeft?10:-10)+'px -4px'},{translate:'0'}],{duration:210,easing:'ease-out'});
  if(e.hit)target?.animate?.([{translate:'0'},{translate:(fromLeft?4:-4)+'px 0'},{translate:'0'}],{duration:115,delay:75});
 }
 beep(e.side==='A'?500:280,.04);
}
function frame(now){if(ownsSession&&game.s.phase==='capture'){game.resolveCapture();render();save()}let real=Math.min(.15,(now-lastFrame)/1000);lastFrame=now;if(!document.hidden&&!modal&&ownsSession&&!manualPaused&&native?.isActive!==false&&tab==='journey'){if(game.s.phase==='capture'){captureTime+=real;needle=(Math.sin(captureTime*2.7)+1)/2;let n=$('.capture-needle');if(n)n.style.left=Math.min(98,needle*98)+'%'}else if(game.s.phase==='battle'&&!game.s.captureNotice){game.tick(real*game.s.speed)}else if(game.s.phase==='ready'&&game.s.auto&&!game.s.captureNotice){autoElapsed+=real;if(autoElapsed>.7){autoElapsed=0;game.next()}}if(phaseChanged()){game.dirty=true;save()}if(game.dirty&&now-lastPaint>180){if(!(game.s.phase==='battle'&&tab==='journey'&&$('.battle-stage')&&refreshBattleUI())){render()}lastPaint=now}if(now-lastSave>3000&&game.s.started)save()}requestAnimationFrame(frame)}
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
 // Listen once per page. A retry can replace the registration in every open tab.
 const workers=navigator.serviceWorker;
 const scope=new URL('./',location.href).href;
 const script=new URL('sw.js',scope).href;
 let registration,observedWorker,needsCore,inRepair,check=0;
 const local=reg=>reg?.scope===scope&&[reg.active,reg.installing,reg.waiting].every(w=>!w||w.scriptURL===script);
 const occupied=reg=>reg?.active||reg?.installing||reg?.waiting;
 function failed(reg){
  // A new registration cannot repair an evicted active cache or a staged build.
  inRepair=repairOffline=null;
  retryOffline=!workers.controller&&!occupied(reg)?()=>prepareOffline(true):null;
  updateOfflineStatus('failed');
 }
 function repair(reg,worker,release){
  if(reg!==registration||worker!==workers.controller||worker!==reg.active||
     reg.installing||reg.waiting||worker.state!=='activated'){
   repairOffline=null;
   status(true);
   return;
  }
  const ticket=++check;
  inRepair=worker;
  updateOfflineStatus('repairing');
  $('#offline-status')?.focus({preventScroll:true});
  const {port1,port2}=new MessageChannel();
  let timer;
  function finish(){
   clearTimeout(timer);
   port1.close();
   if(ticket!==check)return;
   inRepair=null;
   // Completion includes failed or interrupted attempts. Trust only a fresh
   // verification of the active release and never a progress message.
   status(true);
  }
  const arm=()=>{clearTimeout(timer);timer=setTimeout(finish,90000)};
  port1.onmessage=({data})=>{
   if(ticket!==check||data?.release!==release||data.type==='repair-finished')return finish();
   if(data.type!=='repair-progress'||!Number.isSafeInteger(data.done)||!Number.isSafeInteger(data.total)||
      data.done<1||data.done>data.total)return;
   offlineProgress={done:data.done,total:data.total};
   showOfflineProgress();
   arm();
  };
  arm();
  try{worker.postMessage({type:'offline-repair',release},[port2])}catch{finish()}
 }
 function status(verifyCore=false){
  const reg=registration;
  if(!reg)return;
  const pending=reg.waiting;
  const worker=pending||reg.active;
  if(inRepair&&!pending&&!reg.installing&&worker===inRepair&&worker===workers.controller)return;
  const verify=verifyCore===true||!!$('#offline-status')||!!inRepair;
  inRepair=null;
  // A key-only check must never supersede a running or failed integrity check.
  // Recheck the bytes on opening Options or returning with the dialog visible.
  if(!verify&&(pending||worker&&worker===needsCore))return;
  const ticket=++check;
  if(!reg.active){
   if(!occupied(reg))failed(reg);
   else updateOfflineStatus('preparing');
   return;
  }
  const release=document.documentElement.dataset.pjRelease;
  if(retryOffline)updateOfflineStatus('checking');
  if(reg.active.state!=='activated')return;
  if(verify){
   if(!pending)needsCore=worker;
   updateOfflineStatus('checking');
  }
  const {port1,port2}=new MessageChannel();
  function finish(result){
   port1.close();
   if(check!==ticket)return;
   if(worker!==(reg.waiting||reg.active))return status(true);
   if(pending){
    updateOfflineStatus(result?.complete&&result.release?'waiting':'pending-error');
    return;
   }
   if(verify&&result?.release===release&&result.complete)needsCore=null;
   offlineReady=!!release&&result?.release===release&&result.complete&&navigator.serviceWorker.controller===reg.active;
   repairOffline=verify&&result?.complete===false&&release&&result.release===release&&
    workers.controller===worker&&!reg.installing?()=>repair(reg,worker,release):null;
   updateOfflineStatus(offlineReady?'ready':result&&!result.complete?'failed':'transition');
  }
  const timeout=setTimeout(()=>finish(null),verify?10000:4000);
  port1.onmessage=event=>{clearTimeout(timeout);finish(event.data)};
  try{
   worker.postMessage({type:'offline-status',release,
    claim:!pending&&!navigator.serviceWorker.controller,verifyCore:verify},[port2]);
  }catch{clearTimeout(timeout);finish(null)}
 }
 function observe(){
  const worker=registration?.installing||registration?.waiting||registration?.active;
  if(observedWorker!==worker){
   observedWorker?.removeEventListener('statechange',status);
   observedWorker=worker;
   observedWorker?.addEventListener('statechange',status);
  }
  status();
 }
 function watch(reg){
  if(registration!==reg){
   ++check;
   registration?.removeEventListener('updatefound',observe);
   registration=reg;
   registration?.addEventListener('updatefound',observe);
  }
  observe();
 }
 async function prepareOffline(retry=false){
  // Clear the retry action synchronously, before a second tap can start a download.
  if(retry){
   offlineProgress=null;
   updateOfflineStatus('preparing');
   watch(null);
  }
  try{
   if(retry){
    const known=await workers.getRegistration();
    if(local(known)&&occupied(known)){watch(known);return}
    if(workers.controller||(known?.scope===scope&&occupied(known))){failed(known);return}
   }
   const reg=await workers.register('sw.js',{updateViaCache:'none'});
   if(local(reg))watch(reg);
   else updateOfflineStatus('unsupported');
  }catch{
   // Registration may fail even though this exact game already works offline.
   let known;
   try{known=await workers.getRegistration()}catch{}
   if(local(known)&&occupied(known))watch(known);
   else if(occupied(registration))status();
   else failed(known);
  }
 }
 workers.addEventListener('message',event=>{
  const data=event.data;
  if(offlineStatus!=='preparing'||data?.type!=='offline-progress'||!registration?.installing||
     event.source!==registration.installing||data.release!==document.documentElement.dataset.pjRelease||
     !Number.isSafeInteger(data.done)||!Number.isSafeInteger(data.total)||data.done<1||data.done>data.total)return;
  offlineProgress={done:data.done,total:data.total};
  showOfflineProgress();
 });
 workers.addEventListener('controllerchange',status);
 window.addEventListener('pageshow',status);
 window.addEventListener('focus',status);
 checkOffline=()=>status(true);
 // Another tab can finish a retry after our original registration went away.
 workers.ready.then(reg=>{if(local(reg)&&reg.active)watch(reg)});
 prepareOffline();
}

})();
