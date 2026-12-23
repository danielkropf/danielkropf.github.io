/* PokeJourney · interface de jornada em nós, v1.3 — jogos e saves existentes permanecem no motor. */
(function (G) {
'use strict';
const glyph={journey:'⚑',team:'◓',map:'◇',dex:'▣',bag:'▤'};
const nav=[['journey','Jornada'],['team','Equipe'],['map','Mapa'],['dex','Pokédex'],['bag','Mochila']];
const e=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
let preference='vanilla',theme='dark';
try{theme=localStorage.getItem('pokejourney-theme')==='light'?'light':'dark'}catch{}
const syncTheme=()=>{document.documentElement.dataset.pokeTheme=theme};syncTheme();
function mode(value){/* Modos adiados; preservados somente para leitura de saves legados. */}
function setTheme(value){if(!['light','dark'].includes(value))return;theme=value;try{localStorage.setItem('pokejourney-theme',value)}catch{}syncTheme()}
function chooseSeed(seed,step,lane){let x=(seed+step*2654435761+lane*1013904223)>>>0;x^=x<<13;x^=x>>>17;x^=x<<5;return x>>>0}
function ensureJourney(g){const j=g.s.journey;if(!j)return null;if(!Number.isInteger(j.routeSeed))j.routeSeed=g.s.rng;j.routeMode='vanilla';if(!j.routeChoices||typeof j.routeChoices!=='object')j.routeChoices={};return j}
function eventKind(e){if(!e)return 'boss';if(/fósseis do monte lua/i.test(e.name||''))return 'gift';return e.trainer?'trainer':'wild'}
// Estimate new base-form entries per step, conditional on winning wild encounters.
// This is read-only advice. Never consume the save's RNG or include trainer teams.
function collectionRoutes(state){
 const caught=new Set(state.caught);
 const members=new Set([...state.party,...state.pc].map(p=>p.id));
 const needEevee=caught.has(133)&&!members.has(133)&&[134,135,136].some(id=>!caught.has(id));
 const options=[];
 for(let index=0;index<state.unlocked;index++){
  const steps=Kanto.journey(index), chances=new Map();
  let gift;
  for(const step of steps){
   const kind=eventKind(step);
   if(kind==='gift'){
    if(!caught.has(138))gift=138;
    else if(!caught.has(140))gift=140;
   }else if(kind==='wild'&&step.pool){
    for(const id of step.pool){
     if(Kanto.root(id)!==id)continue;
     if(caught.has(id)&&!(needEevee&&id===133))continue;
     const chance=.5/step.pool.length;
     chances.set(id,1-(1-(chances.get(id)||0))*(1-chance));
    }
   }
  }
  if(!chances.size&&!gift)continue;
  const ids=[...chances.keys()];
  const score=[...chances.values()].reduce((a,b)=>a+b,0)/steps.length;
  options.push({index,steps:steps.length,ids,gift,repeatEevee:needEevee&&ids.includes(133),score});
 }
 return options.sort((a,b)=>Number(!!b.gift)-Number(!!a.gift)||b.score-a.score||a.index-b.index);
}
// Optional after a voluntary return. Never infer an encounter from "seen":
// it can also reflect a trainer's team. Only suggest routes open for training.
function familyAdvice(state,encounter){
 if(!DEX[encounter])return null;
 const basic=Kanto.root(encounter);
 if(basic===encounter||state.caught.includes(basic))return null;
 if([...state.party,...state.pc].some(p=>Kanto.root(p.id)===basic))return null;
 const route=collectionRoutes(state).find(r=>r.ids.includes(basic));
 const first=sources(basic).routes[0]?.index;
 if(first===undefined)return null;
 return {encounter,basic,first,training:route?.index};
}
// Only pool entries actually visited by Game.next are wild encounters.
function sources(id){
 const routes=[];
 CAMPAIGN.forEach((c,index)=>{
  const areas=c.segments.filter(segment=>eventKind(segment)==='wild'&&segment.pool?.includes(id));
  if(areas.length)routes.push({index,areas:areas.map(segment=>segment.name)});
 });
 const prior=Object.entries(EVOLUTIONS).find(([,evo])=>[].concat(evo[1]).includes(id));
 let evolution=null;
 if(prior){
  const [from,[requirement]]=prior;
  const method=requirement==='branch'?{134:'water',135:'thunder',136:'fire'}[id]:requirement;
  evolution={from:Number(from),method};
 }
 const gift={138:1,140:1,131:6}[id];
 return {routes,evolution,gift,starter:[1,4,7].includes(id),legend:CAMPAIGN.findIndex(c=>c.legend===id)};
}
function options(g,pos){const j=ensureJourney(g);if(!j)return [];const entry=Kanto.journey(j.index)[pos];if(!entry)return [];return [{kind:eventKind(entry),index:0,label:entry.name,original:entry}]}
function activateNext(g){
 if(g.s.phase!=='ready'||g.healthy()<0)return false;
 const j=ensureJourney(g),entry=Kanto.journey(j.index)[j.pos];
 if(!entry)return false;
 if(eventKind(entry)!=='gift')return false;
 // O fóssil do Monte Lua é um presente garantido, sem minijogo/captura.
 const fossil=g.s.caught.includes(138)&&!g.s.caught.includes(140)?140:138;
 const {duplicate}=g.addCapture(fossil,entry.level);
 j.pos++;
 if(!duplicate)g.msg('Fóssil do Monte Lua: '+(fossil===140?'Kabuto':'Omanyte')+' foi registrado.');
 g.touch();
 return true;
}
function setupJourney(g){const j=ensureJourney(g);if(j){j.routeMode='vanilla';j.routeSeed=g.s.rng;j.routeChoices={}}return j}
function navHtml(tab){return nav.map(([id,label])=>`<button type="button" data-action="tab:${id}" class="pj-tab ${tab===id?'active':''}" ${tab===id?'aria-current="page"':''}><span aria-hidden="true">${glyph[id]}</span>${label}</button>`).join('')}
const BUILD_VERSION='1.4.3';
function header(g,tab,number){return `<header class="pj-header"><button class="pj-logo" type="button" data-action="tab:journey" aria-label="Ir para a jornada"><span class="pokeball" aria-hidden="true"></span></button><nav class="pj-tabs" aria-label="Menu principal">${navHtml(tab)}</nav><span class="pj-build-version" title="Versão do código carregado nesta aba" aria-label="Versão em execução">v${BUILD_VERSION}</span><div class="pj-head-right">${["city","boss"].includes(g.s.phase)?`<button type="button" class="pj-service-btn" data-action="pc">▣ PC</button><button type="button" class="pj-service-btn" data-action="shop">▤ Loja</button>`:""}<span class="pj-money" title="Pokédólares">🟡 <b>₽ ${number(g.s.money)}</b></span><button class="pj-profile" type="button" data-action="trainerCard" title="Perfil do treinador"><span class="pj-avatar">◉</span><span><b>Treinador</b><small>${g.s.badges.length} insígnias</small></span></button><button type="button" class="pj-icon-btn" data-action="settings" aria-label="Configurações">⚙</button><div class="pj-theme" role="group" aria-label="Aparência"><button type="button" data-action="theme:light" aria-label="Modo claro" aria-pressed="${theme==='light'}" class="${theme==='light'?'selected':''}">☀</button><button type="button" data-action="theme:dark" aria-label="Modo escuro" aria-pressed="${theme==='dark'}" class="${theme==='dark'?'selected':''}">☾</button></div><button type="button" class="pj-mobile-theme" data-action="theme:${theme==='dark'?'light':'dark'}" aria-label="Alternar tema">${theme==='dark'?'☀':'☾'}</button></div></header>`}
function sidebar(g,sprite,hpbar,stats){const list=g.s.party.map((p,i)=>{const pct=clamp(p.hp/stats(p)[0]*100,0,100);return `<button type="button" class="pj-party-member ${g.s.phase==='battle'&&g.s.battle?.active===i?'active':''}" data-action="${g.s.phase==='battle'?'swap:'+i:'profile:'+p.uid}" title="${e(DEX[p.id].name)}: abrir ficha ou trocar"><span class="pj-party-sprite">${sprite(p.id)}</span><span class="pj-party-details"><span class="pj-party-name">${e(Kanto.cap(DEX[p.id].name))}<small> Nv. ${p.level}</small></span><span class="pj-party-life"><i style="width:${pct}%"></i></span><span class="pj-party-hp">HP ${Math.ceil(p.hp)}/${stats(p)[0]}</span></span></button>`}).join('');const empty=Array.from({length:6-g.s.party.length},()=>'<span class="pj-party-empty">+ Vaga disponível</span>').join('');return `<aside class="pj-left"><section class="pj-frame pj-team"><div class="pj-frame-title"><span>◓ Equipe</span><small>${g.s.party.length}/6</small></div><div class="pj-members">${list}${empty}</div></section><section class="pj-frame pj-collection" aria-label="Progresso de Kanto">
 <div class="pj-frame-title"><span>Pokédex</span><small>${g.s.caught.length} / 151</small></div>
 <div class="pj-progress"><i style="width:${100*g.s.caught.length/151}%"></i></div>
 <p>${g.s.badges.length} insígnias · ${g.s.unlocked} / ${CAMPAIGN.length} jornadas</p>
 </section><p class="pj-disclaimer">PROTÓTIPO NÃO COMERCIAL · PROGRESSO SALVO LOCALMENTE</p></aside>`}
// Scenic backdrop is an original vector tiling composition built inside the app. No remote images.
function landscape(seed,kind='map'){
 const w=1200,h=330;let trees='',bushes='';for(let i=0;i<47;i++){const x=(i*137+seed*19)%1220-20,y=(i*73+seed*7)%390-50,r=24+(i%5)*8;const b=(i%3);trees+=`<g transform="translate(${x} ${y})"><rect x="-7" y="-4" width="14" height="${r+27}" fill="#544c43"/><path d="M ${-r} ${r*.55} L 0 ${-r*.8} L ${r} ${r*.55} Z" fill="${['#1e6c58','#237b60','#328765'][b]}"/><path d="M ${-r*.7} ${r*.05} L 0 ${-r*.9} L ${r*.7} ${r*.05} Z" fill="${['#438e68','#55a778','#397f65'][b]}"/></g>`}
 for(let i=0;i<35;i++){const x=(i*197+seed*13)%1210, y=200+(i*29)%155; bushes+=`<ellipse cx="${x}" cy="${y}" rx="${12+i%4*3}" ry="9" fill="${i%3?'#2c7358':'#3b9166'}"/>`}
 return `<svg class="pj-landscape" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="pj-sky-${kind}" x2="0" y2="1"><stop stop-color="#548f9b"/><stop offset="1" stop-color="#9dcab0"/></linearGradient><pattern id="pj-pixels-${kind}" width="38" height="38" patternUnits="userSpaceOnUse"><path d="M4 26l8-5m12-11l6 7" stroke="#e1d9a455" stroke-width="2"/></pattern></defs><rect width="1200" height="330" fill="url(#pj-sky-${kind})"/><path d="M0 140 L210 43 370 139 535 33 775 165 925 74 1200 142V330H0" fill="#668e87"/><path d="M0 170Q170 135 320 195Q510 152 630 178T1200 155V330H0" fill="#729d74"/><rect y="187" width="1200" height="143" fill="#78a675"/><path d="M-40 323 C190 280 260 240 422 220S680 270 845 224 1110 220 1240 200" fill="none" stroke="#e7d7a3" stroke-width="89"/><path d="M-40 323 C190 280 260 240 422 220S680 270 845 224 1110 220 1240 200" fill="none" stroke="#efdfaf" stroke-width="75"/><path d="M760 -10 Q710 80 810 135 T875 375" fill="none" stroke="#75b6c5" stroke-width="43"/><path d="M760 -10 Q710 80 810 135 T875 375" fill="none" stroke="#b7e1db" stroke-width="15" stroke-dasharray="13 25"/><g opacity=".90">${trees}</g>${bushes}<rect width="1200" height="330" fill="url(#pj-pixels-${kind})" opacity=".3"/></svg>`}
const iconFor={wild:'✿',trainer:'♟',gift:'★',boss:'◆'};
function mapView(g,btn,tip=false){
 const s=g.s,j=s.journey,started=s.phase!=='city'&&s.phase!=='starter',idx=j?.index??s.unlocked;
 const info=CAMPAIGN[idx],events=info?Kanto.journey(idx):[],pos=j?.pos??0;
 const exhausted=s.started&&g.healthy()<0;
 const needsRecovery=exhausted&&['city','boss'].includes(s.phase);
 const recover=needsRecovery?btn('Recuperar equipe','heal','pj-main-action'):'';
 if(!info){
  const count=s.caught.length;
  return `<section class="pj-frame pj-route"><div class="pj-map-head"><div class="pj-route-name"><span class="pj-tree">★</span><span><small>CAMPEÃO DE KANTO · ${s.badges.length} INSÍGNIAS</small><b>Hall da Fama</b></span></div></div>
   <div class="pj-map-image">${landscape(11,'map')}
    <div class="pj-hall"><span>★ EXPEDIÇÕES CONCLUÍDAS ★</span><b>${count===151?'Pokédex completa':'Campeão de Kanto'}</b>
     <div>${s.party.map(p=>`<img src="assets/${p.id}-front.png" alt="${e(Kanto.cap(DEX[p.id].name))}">`).join('')}</div>
     <small>${s.totalWins} vitórias · ${s.badges.length} insígnias</small>
    </div></div>
   <div class="pj-map-footer"><div class="pj-route-progress"><b>${count===151?'Pokédex completa!':'Pokédex de Kanto'}</b><span>${count} / 151 espécies registradas</span><div class="pj-progress"><i style="width:${count/151*100}%"></i></div></div><div class="pj-route-buttons">${btn('Ver Pokédex','tab:dex','pj-main-action')}${needsRecovery?recover:btn('Treinar','tab:map','pj-muted-action')}</div></div></section>`;
 }
 const atBoss=s.phase==='boss', endOfRoute=started&&pos>=events.length;
 const title=started?(events[pos]?.name||info.next):info.city;
 const windowSize=7, from=started?Math.max(0,Math.min(pos-2,Math.max(0,events.length-windowSize+1))):0;
 const visible=events.slice(from,from+windowSize).map((event,k)=>({kind:eventKind(event),name:event.name,step:from+k}));
 if(!j?.training&&events.length<=from+windowSize)visible.push({kind:'boss',name:info.boss,step:events.length});
 const slots=visible.length;
 const nodes=visible.map((event,k)=>({...event,x:slots<2?50:8+k*84/(slots-1),y:50+(k%3===1?-17:k%3===2?17:0)}));
 const paths=nodes.slice(0,-1).map((n,i)=>`<line x1="${n.x}" y1="${n.y}" x2="${nodes[i+1].x}" y2="${nodes[i+1].y}"/>`).join('');
 let next=recover;
 if(!needsRecovery){
  if(atBoss)next=btn('◆ Desafiar '+e(info.boss),'boss','pj-main-action');
  else if(s.phase==='ready'){
   if(endOfRoute)next=btn(j.training?'Concluir treino':'Ir ao checkpoint','next','pj-main-action');
   else if(exhausted)next=btn('↩ Voltar ao checkpoint','return','pj-main-action');
   else next=btn('▶ Avançar','next','pj-main-action');
  }else if(s.phase==='city')next=btn('▶ Iniciar jornada','start','pj-main-action');
 }
 const canReturn=s.phase==='ready'&&!exhausted&&!endOfRoute&&s.checkpoint!==j.index;
 return `<section class="pj-frame pj-route"><div class="pj-map-head"><div class="pj-route-name"><span class="pj-tree">♣</span><span><small>${j?.training?'TREINO':started?'CAMINHO EM ANDAMENTO':'PRÓXIMA JORNADA'} · ${e(info?.next||'KANTO')}</small><b>${e(title)}</b></span></div><div class="pj-map-right"><span class="pj-next-boss">${j?.training?'Treino sem chefe':'Chefe · Nv. '+info.level} <strong>${j?.training?e(info.next):e(info.boss)}</strong></span></div></div><div class="pj-map-image">${landscape((idx+1)*9+2,'map')}<div class="pj-path-board"><svg class="pj-path-links" viewBox="0 0 100 100" preserveAspectRatio="none">${paths}</svg>${nodes.map((n,k)=>`<div class="pj-map-node ${n.step===pos&&started?'current':n.step<pos&&started?'completed':''} pj-node-${n.kind}" style="left:${n.x}%;top:${n.y}%" title="${e(n.name)}" aria-label="${e(n.name)} — ${n.kind==='wild'?'Encontro selvagem':n.kind==='trainer'?'Treinador':n.kind==='gift'?'Presente':'Líder'}"><span>${iconFor[n.kind]}</span></div>`).join('')}</div><div class="pj-map-legend"><span>✿ Selvagem</span><span>♟ Treinador</span><span>★ Presente</span><span>◆ Chefe</span></div></div><div class="pj-map-footer"><div class="pj-route-progress"><b>${atBoss?'Prepare a equipe · Nv. '+info.level:started?(j?.training?'Treino livre':'A caminho de '+e(info.next)):'Preparação em '+e(info.city)}</b><span>${started?(events.length?`${Math.min(pos,events.length)} / ${events.length} pontos`:'Desafio da Liga'):`${events.length?events.length+' pontos até ':''}${e(info.boss)} · Nv. ${info.level}`}</span><div class="pj-progress"><i style="width:${events.length?clamp(pos/events.length*100,0,100):0}%"></i></div></div><div class="pj-route-buttons">${next}${canReturn?btn('↩ Checkpoint','return','pj-muted-action'):tip&&!needsRecovery?btn('Dica de treino','familyTip','pj-muted-action'):''}</div></div></section>`;
}
function trainer(){return `<svg viewBox="0 0 64 104" class="pj-trainer" shape-rendering="crispEdges" aria-label="Treinador olhando para a direita"><ellipse cx="32" cy="99" rx="28" ry="5" fill="#183b3e70"/><path d="M16 10H43V16H54V23H33V28H17Z" fill="#d94c4d" stroke="#222d48" stroke-width="3"/><path d="M20 24H42V41H20Z" fill="#edbf91" stroke="#25324b" stroke-width="3"/><rect x="34" y="29" width="5" height="4" fill="#202636"/><path d="M16 42H48V70H19Z" fill="#d9504b" stroke="#1b3352" stroke-width="4"/><rect x="22" y="41" width="20" height="10" fill="#f5efdb"/><rect x="12" y="45" width="9" height="26" fill="#d3a36b" stroke="#1d3352" stroke-width="2"/><path d="M24 70H40V96H26Z" fill="#357fa7" stroke="#25324a" stroke-width="3"/><path d="M34 70H50V94H35Z" fill="#4382ae" stroke="#25324a" stroke-width="3"/><path d="M25 94h18v7H18v-7m24 0h14v7H39" fill="#d4dce5" stroke="#283248" stroke-width="2"/></svg>`}
function quickSwap(g,sprite){
 const b=g.s.battle;
 if(!b||g.s.party.length<2)return '';
 return `<div class="pj-quick-swap" role="group" aria-label="Trocar Pokémon">${g.s.party.map((p,i)=>{
  const active=b.active===i,blocked=active||!p.hp||b.swapLock||b.lock>b.clock;
  return `<button type="button" data-action="swap:${i}" aria-label="${active?'Em campo':'Trocar para'} ${e(Kanto.cap(DEX[p.id].name))}, ${p.hp} HP" class="${active?'active':''}" ${blocked?'disabled':''}>${sprite(p.id)}<span>${Math.ceil(p.hp)} HP</span></button>`;
 }).join('')}</div>`;
}
function battleScene(g,btn,sprite,battleCard,types,moveName,manualPaused){const s=g.s,phase=s.phase,b=s.battle,ally=phase==='battle'?g.active():s.party[g.healthy()>=0?g.healthy():0];let opp=phase==='battle'?b.enemies[b.foe]:null;let idle=phase!=='battle';let pending=phase==='capture'?s.pending:null;let oppId=opp?.id||pending?.id||19;
const hp=(p)=>p?Math.max(0,p.hp)/Kanto.stats(p)[0]*100:0;
let leftInfo=opp&&ally?battleCard(ally,'ally'):`<div class="pj-idle-status">${ally?`${e(Kanto.cap(DEX[ally.id].name))} · Nv. ${ally.level}`:'Seu parceiro'}<span>Preparando a jornada</span></div>`;
let rightInfo=opp?battleCard(opp,'foe'):pending?`<div class="pj-idle-status right">${e(Kanto.cap(DEX[oppId].name))} · Captura</div>`:`<div class="pj-idle-status right">${s.phase==='city'?'Próximo desafio':s.phase==='ready'?'Aguardando encontro':'Rota de Kanto'}</div>`;
const enemySprite=opp||pending?sprite(oppId,'front','combat-sprite foe'):'<span class="pj-empty-enemy" aria-label="Aguardando adversário">?</span>';const activeSprite=ally?sprite(ally.id,'back','combat-sprite ally'):'';
const canPrepare=phase==='city'||phase==='boss';
const partyCandy=s.party.reduce((total,p)=>total+(s.candies[Kanto.root(p.id)]||0),0);
const teamLink=canPrepare?btn(partyCandy?'Equipe · Candy':'Ver equipe','tab:team','pj-muted-action'):'';
return `<section class="pj-frame pj-arena"><div class="pj-arena-head"><div><span class="pj-eyebrow">${b?.boss?'CHEFE':b?.trainer?'TREINADOR':opp?'SELVAGEM':'KANTO'}</span><b>${phase==='battle'?e(b.name):phase==='capture'?'Tentativa de captura':phase==='boss'?'Chefe à frente':phase==='city'?'Área segura':'Campo de batalha'}</b></div>${phase==='battle'?`<span class="pj-live">${manualPaused?'Ⅱ PAUSA':b.enemies.length>1?(b.foe+1)+' / '+b.enemies.length:'● EM COMBATE'}</span>`:`<span class="pj-live quiet">${phase==='city'?'● DESCANSO':'○ AGUARDANDO'}</span>`}</div><div class="battle-stage pj-stage">${landscape(15+(s.journey?.index||0),'battle')}${leftInfo}${rightInfo}<div class="pj-trainer-wrap">${trainer()}</div>${activeSprite}${enemySprite}</div><div class="pj-arena-foot"><div class="battle-dialog"><p>${e(s.log[0]||'Seu próximo encontro aparecerá aqui.')}</p>${teamLink}${phase==='battle'?btn(b.returning?'Retorno em andamento':'↩ Voltar ao Centro','retreat','pj-muted-action',b.lock>b.clock||b.returning):''}</div><div class="pj-timer">${phase==='battle'?`<span>Autoataques ativos</span><span>Intervalos em tempo real</span>`:'<span>Os combates acontecem automaticamente</span>'}</div></div><div class="pj-battle-actions"><div class="journey-controls">${btn(manualPaused?'▶ Retomar':'Ⅱ Pausar','pause','small '+(manualPaused?'active':''))}<div class="speed-group">${[1,2,4,8].map(v=>btn(v+'×','speed:'+v,v===s.speed?'active':'')).join('')}</div>${btn('Auto: '+(s.auto?'ON':'OFF'),'auto',s.auto?'small active':'small')}</div>${phase==='battle'?quickSwap(g,sprite):''}${phase==='battle'? `<div class="moves-row">${['basic',...(ally?.moves||[])].map(n=>{const m=n==='basic'?{type:'normal',power:35}:MOVES[n],remaining=Math.max(0,(b.cdA[n]||0)-b.clock);return `<div class="move-pill"><b>${e(n==='basic'?'Investida':moveName(n))}</b><div>${TYPE_NAMES[m.type]} · ${m.power||'Efeito'} <span class="muted">${remaining?remaining.toFixed(1)+'s':'Pronto'}</span></div><div class="progress"><div style="width:100%"></div></div></div>`}).join('')}</div>`:'<div class="moves-row pj-empty-moves" aria-hidden="true"></div>'}</div></section>`}
function starterModeLine(){return ''}
G.PokeJourneyShell={BUILD_VERSION,sources,collectionRoutes,familyAdvice,navHtml,header,sidebar,mapView,battleScene,setTheme,mode,setupJourney,ensureJourney,options,activateNext,starterModeLine,theme:()=>theme,modeName:()=>preference};
})(window);