// Resolução de uma onda. A salva é a única fonte de carga e de regras.
// Ecos, marcas, veneno e retaliações são terminais. Não criam outra salva.
import { FIELD,HZ,SIZE,TARGETS,clamp,heal,keyed,member,setMax } from './domain.js';
import {capacity,stats} from './stats.js';
import {awardXP,PRACTICE} from './progress.js';
import {WINDOWS as W,EFFECT_LIMITS as capEffect} from './rules.js';

const BASIC_SPEED=390,SPECIAL_SPEED=570;
const ticks=sec=>Math.max(1,Math.round(HZ*sec));
const originX=i=>(i+.5)*FIELD.width/SIZE;
const distance2=(a,b)=>(a.x-b.x)**2+(a.y-b.y)**2;
const within=(e,range)=>e.hp>0&&FIELD.wall-e.y<=range;
const lossColor='#ff827e',healColor='#b3e57f',bossColor='#ffe0a3';
const PULSE_GAP=ticks(W.pulse),PULSE_WARNING=ticks(.9);
const tone={resposta:'Revide',marca:'Marca',freio:'Lento',prende:'Trava',empurra:'Recuo',veneno:'Pulso',colhe:'Colheita',
  enfraquece:'Fraco',reflexo:'Reflexo',salta:'Arco',raioX:'Linha',onda:'Onda',flanco:'Flanco',
  escudo:'Proteção',repete:'Eco',drena:'Dreno',cura:'Cura',dano:'Impacto'};

export function createBattle(s,schedule) {
  const team=s.profile.partners;
  return {
    run:s.run.id,wave:s.run.wave,elapsed:0,remaining:schedule.length,schedule:schedule.map(e=>({...e})),
    next:0,enemies:[],projectiles:[],later:[],fx:[],guard:null,counter:null,signals:{},practice:{},
    build:keyed(team,p=>stats(s,p)),support:keyed(team,()=>0),serial:keyed(team,()=>0),
    // Métricas transitórias, fora do estado persistido.
    activity:keyed(team,()=>({hits:0,applications:0,blocked:0,echoes:0,marks:0,controls:0})),
  };
}
function current(s, b) {
  return s.phase === 'battle' && b && s.run && b.run === s.run.id && b.wave === s.run.wave;
}

// A posição do parceiro não encurta o alcance na faixa oposta do campo.
// Dentro do alcance, perto e longe comparam as distâncias reais ao atirador.
// Empate conserva a ordem de nascimento. "Rápido" usa a velocidade da espécie.
export function selectTarget(enemies, priority, x, y) {
  if (!Number.isInteger(priority) || priority < 0 || priority >= TARGETS.length) return null;
  let best = null, low = Infinity;
  for (const e of enemies) {
    if (!(e.hp > 0)) continue;
    let score;
    switch (priority) {
      case 0: score = (e.x - x) ** 2 + (e.y - y) ** 2; break;
      case 1: score = -((e.x - x) ** 2 + (e.y - y) ** 2); break;
      case 2: score = -e.hp / e.maxHp; break;
      case 3: score = e.hp / e.maxHp; break;
      case 4: score = -e.hp; break;
      case 5: score = e.hp; break;
      case 6: score = -e.speed; break;
    }
    if (score < low) {
      low = score;
      best = e;
    }
  }
  return best;
}

function feedback(b, point, text, color) {
  b.fx.push({ x: point.x, y: point.y, text, color, ttl: 0.75 });
}

function record(s, p, key, amount) {
  s.run.stats[p.id][key] += amount;
  p.career[key] += amount;
}

function restore(s, b, p, amount) {
  const recovered = heal(s.run, amount);
  if (!recovered) return;
  record(s, p, 'healing', recovered);
  // A equipe recebe a cura. Atribuir seu peso ao próximo abate uma única vez,
  // inclusive quando a cura ocorre durante um intervalo entre nascimentos.
  b.support[p.id] += recovered;
  feedback(b, { x: originX(s.profile.partners.indexOf(p)), y: FIELD.wall }, '+' + recovered, healColor);
}

// A queda da vítima permite transferir uma fração dos pulsos que sobraram.
// Não contar o pulso que causou a queda, não tocar em saldos de outros autores,
// não retransmitir o que já veio de um vizinho. Um destino por autor e queda.
function scatter(b,e){
  if(!e.poisons.length)return;
  const owned=new Map();
  for(const dot of e.poisons){
    if(dot.spread||!dot.remaining||!b.build[dot.id]?.dispersao)continue;
    owned.set(dot.id,(owned.get(dot.id)||0)+dot.remaining);
  }
  for(const [id,rest] of owned){
    const v=b.build[id],{raio,taxa}=v.dispersao;
    const [dest]=adjacent(b.enemies,e,'area',2,raio);
    if(!dest)continue;
    const amount=Math.min(v.attack,Math.round(rest*taxa/100));
    if(!amount)continue;
    dest.poisons.push({id,remaining:amount,next:PULSE_GAP,pulses:W.pulses,spread:true});
    if(b.observe)b.observe({event:'transfer',id,from:e.id,to:dest.id,amount});
    signal(b,{id},'Dispersão','Pólen');
  }
}
function defeat(s, b, p, e) {
  scatter(b,e);
  b.remaining--;
  s.run.kills++;
  record(s, p, 'kills', 1);
  const team = s.profile.partners;
  const levels = team.map(ally => ally.level);
  for (const ally of team) {
    e.weights[ally.id] += b.support[ally.id];
    b.support[ally.id] = 0;
  }
  if (!awardXP(s, e.xp, e.weights)) throw Error('Crédito de XP inválido');
  if (team.some((ally, i) => ally.level !== levels[i])) {
    b.build = keyed(team, ally => stats(s, ally));
    setMax(s.run, capacity(s));
  }
}

// Uma única carga por ataque básico que acertou. O dano útil rende até
// metade de uma carga adicional, mesmo com vários projéteis e área sobreposta.
function charge(r, volley, dealt) {
  const { id, build: v } = volley;
  volley.damage += dealt;
  const factor = 1 + 0.25 * Math.min(2, volley.damage / v.attack);
  const total = Math.round(1000 * v.special.charge * v.chargeRate * factor);
  const balance = Math.round(r.energy[id] * 1000) + total - volley.charged;
  r.energy[id] = Math.min(v.special.cost, balance / 1000);
  volley.charged = total;
}

function hit(s,b,p,e,amount,volley=null,drain=0) {
  if(!(e.hp>0)||!(amount>0))return 0;
  const marked=volley&&e.mark&&e.mark.id!==p.id;
  const raw=Math.max(1,Math.round(amount));
  if(marked)amount*=1+e.mark.value/100;
  const dealt=Math.min(e.hp,Math.max(1,Math.round(amount)));
  if(marked&&dealt>raw){
    const extra=dealt-raw;
    e.weights[e.mark.id]+=extra;
    b.activity[e.mark.id].marks+=extra;
  }
  e.hp-=dealt;
  e.weights[p.id]+=dealt;
  record(s,p,'damage',dealt);
  if(volley&&!volley.special)charge(s.run,volley,dealt);
  if(drain>0)restore(s,b,p,dealt*drain/100);
  feedback(b,e,String(dealt),volley?.special?bossColor:b.build[p.id].color);
  if(!e.hp)defeat(s,b,p,e);
  return dealt;
}

export function matches(test,s,b,e,seq) {
  switch(test){
    case 'sempre':return true;
    case 'par':return seq%2===0;
    case 'terceiro':return seq%3===0;
    case 'inicio':return seq<=2;
    case 'crise':return s.run.hp*10<=s.run.maxHp*6;
    case 'intacto':return s.run.hp*10>=s.run.maxHp*8;
    case 'perto':return within(e,W.near);
    case 'longe':return FIELD.wall-e.y>=W.far;
    case 'duelo':return !!e.boss||matches('solo',s,b,e,seq);
    case 'grupo':case 'solo':return b.enemies.some(t=>t!==e&&t.hp>0&&distance2(t,e)<=W.pack**2)===(test==='grupo');
    case 'cheio':return e.hp*10>=e.maxHp*7;
    case 'ferido':return e.hp*2<=e.maxHp;
    case 'final':return e.hp*10<=e.maxHp*3;
    case 'lider':return !!e.boss;
    case 'rapido':return e.speed>=50;
    case 'ameaca':return e.y>=FIELD.wall-e.range;
    case 'marcado':return !!e.mark;
    case 'lento':return !!(e.slow||e.stun);
    case 'aflito':return !!e.poisons.length;
    case 'alterado':return !!(e.mark||e.slow||e.stun||e.weak||e.mirror||e.poisons.length);
    default:throw Error('Condição não registrada · '+test);
  }
}

// Primeiro impacto segue a mira. A geometria adicional tem seu próprio centro.
// A lista nunca inclui o primeiro alvo duas vezes.
export function adjacent(enemies,e,shape,n,radius,range=FIELD.wall,order=0,x=180){
  if(n<=1)return [];
  let all=enemies.filter(t=>t!==e&&t.hp>0);
  if(shape==='corrente'||shape==='leque'||shape==='estrelas'){
    const out=[];let last=e;
    const chain=shape==='corrente';
    if(!chain)all=all.filter(t=>within(t,range));
    while(all.length&&out.length<n-1){
      const target=chain?selectTarget(all,0,last.x,last.y):selectTarget(all,order,x,FIELD.origin);
      if(!target||chain&&distance2(last,target)>radius**2)break;
      out.push(target);all.splice(all.indexOf(target),1);last=target;
    }
    return out;
  }
  if(shape==='linha')return all.filter(t=>t.y<=e.y&&Math.abs(t.x-e.x)<=radius&&within(t,range))
    .sort((a,b)=>b.y-a.y).slice(0,n-1);
  if(shape==='flanco')return all.filter(t=>within(t,range)).sort((a,b)=>distance2(b,e)-distance2(a,e)).slice(0,1);
  if(shape==='area'||shape==='faixa')return all.filter(t=>shape==='area'?distance2(t,e)<=radius*radius:Math.abs(t.y-e.y)<=radius)
    .sort((a,b)=>distance2(a,e)-distance2(b,e)).slice(0,n-1);
  return [];
}

function projectile(b,v,p,x,target,special){
  const volley={id:p.id,build:v,special,damage:0,charged:0,seq:special?0:++b.serial[p.id]};
  const power=special?v.special.power:(v.basic??1)*(v.basicFactor??1);
  b.projectiles.push({owner:p.id,target:target.id,x,y:FIELD.origin,color:v.color,special,
    volley,damage:Math.max(1,Math.round(v.attack*power))});
}
function basic(s,b,p,x){
  const v=b.build[p.id];
  const target=selectTarget(b.enemies.filter(e=>within(e,v.range)),p.target,x,FIELD.origin);
  if(!target)return;
  projectile(b,v,p,x,target,false);
  s.run.cooldown[p.id]=ticks(v.cd);
  s.run.stats[p.id].shots++;
}

function specialTarget(s,b,p){
  const v=b.build[p.id],r=s.run;
  if(r.energy[p.id]<v.special.cost)return null;
  if(v.special.kind==='heal')return r.hp<r.maxHp?r:null;
  let candidates=b.enemies.filter(e=>within(e,v.range));
  if(p.auto){
    candidates=candidates.filter(e=>{
      let pending=0;
      for(const shot of b.projectiles)if(shot.target===e.id)pending+=shot.damage;
      for(const later of b.later)if(later.e===e)pending+=later.amount;
      return pending<e.hp;
    });
  }
  return selectTarget(candidates,p.target,originX(s.profile.partners.indexOf(p)),FIELD.origin);
}
export function canSpecial(s,b,pid){
  if(!current(s,b)||s.run.hp<=0||b.remaining<=0)return false;
  const p=member(s,pid);
  return !!p&&!p.auto&&!!specialTarget(s,b,p);
}
function signal(b,p,label,short='★'){
  b.signals[p.id]={label,short,tick:b.elapsed,until:b.elapsed+ticks(1.2)};
}
function cast(s,b,p,target){
  const v=b.build[p.id];
  s.run.energy[p.id]-=v.special.cost;
  record(s,p,'specials',1);
  signal(b,p,v.special.name);
  if(v.special.kind==='heal'){
    const rules=effects(s,b,p,null,v,true,0);
    restore(s,b,p,v.attack*v.special.power);
    // Cura manual ocorre entre passos. O primeiro ataque que pode atingir a
    // proteção vem no passo seguinte. A janela deve cobrir os mesmos 120 passos.
    protect(s,b,p,v,rules,p.auto?0:1);
  } else projectile(b,v,p,originX(s.profile.partners.indexOf(p)),target,true);
}
export function fireSpecial(s,b,pid){
  if(!canSpecial(s,b,pid))return false;
  const p=member(s,pid);
  cast(s,b,p,specialTarget(s,b,p));
  return true;
}
const areaEffects=['marca','freio','empurra','prende','veneno','reflexo','enfraquece'];
// A condição observa o estado de entrada. Uma marca deste mesmo impacto não
// satisfaz uma condição retroativamente e nem a ordem de compra muda o teto.
function effects(s,b,p,e,v,special,seq,labels=null){
  const sums={};
  function add([,condition,key,n],label){
    if(!matches(condition,s,b,e,seq)||key==='colhe'&&!e.poisons.some(dot=>dot.id===p.id&&dot.remaining))return;
    const old=sums[key]??0;
    sums[key]=Math.min(capEffect[key],old+n);
    if(labels&&label&&sums[key]>old)labels[key]=label;
    if(b.observe)b.observe({event:'rule',source:label||'native',key,n,id:p.id,condition,special});
  }
  for(const rule of (special?v.special:v.basico).regras)add(rule);
  for(const m of v.mods)if(m.rule[0]===(special?'e':'b'))add(m.rule,m.label);
  if(!e)return sums;
  if(!special&&PRACTICE[p.form]&&!b.practice[p.id]&&matches(PRACTICE[p.form],s,b,e,seq))b.practice[p.id]=true;
  b.activity[p.id].applications+=Object.keys(sums).length;
  return sums;
}
function keep(previous,id,value,until){
  // Não renovar uma potência maior com uma fonte de potência inferior.
  return previous&&previous.value>value?previous:{id,value,until};
}
function protect(s,b,p,v,t,offset=0,paid=null){
  const until=b.elapsed+ticks(W.guard)+offset;
  const {counter,guard}=b,hp=s.run.hp;
  if(t.cura)restore(s,b,p,v.attack*t.cura/100);
  if(t.resposta)b.counter=keep(counter,p.id,Math.round(v.attack*t.resposta/100),until);
  if(t.escudo)b.guard=keep(guard,p.id,t.escudo,until);
  if(paid){
    if(s.run.hp>hp)paid.cura=true;
    if(b.counter!==counter)paid.resposta=true;
    if(b.guard!==guard)paid.escudo=true;
  }
}
function control(b,p,e,t,base,paid){
  if(!e.hp)return;
  if(t.veneno){
    // Crédito e pulsos separados por autor. Limite temporal de 2 s, sem geração recursiva.
    paid.veneno=true;
    const remaining=Math.max(1,Math.round(base*t.veneno/100));
    if(b.observe)b.observe({event:'toxin',id:p.id,amount:remaining});
    e.poisons.push({id:p.id,remaining,next:PULSE_GAP,pulses:W.pulses});
  }
  const mark=e.mark,weak=e.weak,mirror=e.mirror;
  if(t.marca)e.mark=keep(e.mark,p.id,t.marca,b.elapsed+ticks(W.mark));
  if(t.enfraquece)e.weak=keep(e.weak,p.id,t.enfraquece,b.elapsed+ticks(W.guard));
  if(t.reflexo)e.mirror=keep(e.mirror,p.id,t.reflexo,b.elapsed+ticks(W.guard));
  if(e.mark!==mark)paid.marca=true;
  if(e.weak!==weak)paid.enfraquece=true;
  if(e.mirror!==mirror)paid.reflexo=true;
  const score=b.activity[p.id];
  if(t.freio){
    const slow=t.freio/100*(e.boss ? .55 : 1);
    if(e.slowAmount<=slow){
      paid.freio=true;e.slow=ticks(W.slow);e.slowOwner=p.id;e.slowAmount=slow;score.controls++;
    }
  }
  if(t.prende&&b.elapsed>=e.stunReady){
    paid.prende=true;e.stun=ticks(t.prende/100*(e.boss ? .45 : 1));e.stunReady=b.elapsed+e.stun+ticks(W.stunLock);
    e.weights[p.id]+=.4*e.speed*e.stun/HZ;
    score.controls++;
  }
  if(t.empurra){
    const shift=Math.min(e.y,t.empurra*(e.boss ? .42 : 1),e.pushPool);
    if(shift>0){
      paid.empurra=true;e.y-=shift;e.pushPool-=shift;e.windup=0;e.weights[p.id]+=.4*shift;score.controls++;
    }
  }
}
function harvest(s,b,p,e,extra){
  if(!extra||!e.hp)return;
  let reserve=0;
  e.poisons=e.poisons.filter(dot=>{
    if(dot.id!==p.id)return true;
    reserve+=dot.remaining;
    return false;
  });
  if(reserve){
    const dealt=hit(s,b,p,e,reserve*(1+extra/100));
    if(b.observe)b.observe({event:'harvest',id:p.id,amount:reserve,dealt});
    if(dealt){signal(b,p,tone.colhe,'Colhe');return true;}
  }
}
function statusStep(s,b,e){
  if(!e.poisons.length)return;
  for(const dot of e.poisons){
    if(--dot.next>0)continue;
    const amount=Math.ceil(dot.remaining/dot.pulses);
    dot.remaining-=amount;dot.pulses--;dot.next=PULSE_GAP;
    const dealt=hit(s,b,member(s,dot.id),e,amount);
    if(b.observe)b.observe({event:'pulse',id:dot.id,amount:dealt});
    if(!e.hp)return;
  }
  e.poisons=e.poisons.filter(d=>d.remaining>0);
}

function delayed(s,b){
  let n=0;
  for(const item of b.later){
    if(item.tick>b.elapsed){b.later[n++]=item;continue;}
    const {p,amount,volley,drain}=item;
    let e=item.e;
    if(!e.hp&&item.redirect){
      const pool=b.enemies.filter(t=>within(t,volley.build.range));
      e=selectTarget(pool,p.target,originX(s.profile.partners.indexOf(p)),FIELD.origin);
    }
    if(!e?.hp)continue;
    if(hit(s,b,p,e,amount,volley,drain)&&item.notice)signal(b,p,item.notice,tone.repete);
  }
  b.later.length=n;
}
const extras={onda:['area',4,W.echoRadius],raioX:['linha',4,W.channel],salta:['corrente',3,W.arc],flanco:['flanco',2,0]};
function impact(s,b,shot,e){
  const {volley,special}=shot,{build:v,seq}=volley,p=member(s,shot.owner);
  const shape=special?v.special:v.basico;
  // Só sinalizar o efeito que de fato passou pelo teto, teve alvo e foi aplicado.
  const paid={},labels={};
  const t=effects(s,b,p,e,v,special,seq,labels);
  const stock=shot.damage*(e.hp*2>e.maxHp?(v.opener??1):(v.finisher??1));
  const damage=Math.max(1,Math.round(stock*(1+(t.dano||0)/100)));
  const fan=shape.forma==='estrelas',pulse=fan||shape.forma==='rajada';
  const x=originX(s.profile.partners.indexOf(p));
  const others=adjacent(b.enemies,e,shape.forma,shape.n,shape.raio,v.range,p.target,x);
  const score=b.activity[p.id];score.hits++;
  protect(s,b,p,v,t,0,paid);
  const hpBefore=s.run.hp;
  if(pulse){
    const list=fan?[e,...others]:[e];
    // Resto no primeiro pulso. A rajada não divide o orçamento uma segunda vez.
    for(let i=0;i<shape.n;i++){
      const n=Math.floor(damage/shape.n)+Number(i<damage%shape.n);
      if(!n)continue;
      const target=list[i%list.length];
      if(!i)hit(s,b,p,e,n,volley,t.drena);
      else b.later.push({tick:b.elapsed+ticks(i*.1),e:target,p,amount:n,volley,
        redirect:fan,drain:target===e?t.drena:0});
    }
  } else {
    hit(s,b,p,e,damage,volley,t.drena);
    for(const other of others){
      const dealt=hit(s,b,p,other,damage*shape.eco/100,volley);
      if(b.observe)b.observe({event:'secondary',id:p.id,shape:shape.forma,dealt,special});
    }
  }
  if(s.run.hp>hpBefore&&t.drena)paid.drena=true;
  if(t.dano)paid.dano=true;
  // A colheita consome só o saldo antigo do próprio autor. Veneno novo fica fora.
  if(t.colhe&&!harvest(s,b,p,e,t.colhe))delete t.colhe;
  if(t.colhe)paid.colhe=true;
  control(b,p,e,t,damage,paid);
  if(special&&areaEffects.some(key=>t[key]))for(const other of others){
    control(b,p,other,t,pulse?damage/shape.n:damage*shape.eco/100,paid);
  }
  if(t.repete&&e.hp)b.later.push({tick:b.elapsed+ticks(W.delay),e,p,amount:damage*t.repete/100,volley:null,notice:labels.repete});
  for(const key of Object.keys(extras))if(t[key]){
    const targets=adjacent(b.enemies,e,...extras[key],v.range,p.target,x);
    for(const other of targets){
      hit(s,b,p,other,damage*t[key]/100);
      paid[key]=true;score.echoes++;
    }
  }
  if(!special){
    if(v.radius>0)for(const other of adjacent(b.enemies,e,'area',4,v.radius,v.range)){
      hit(s,b,p,other,damage*.47);
    }
    if(v.shots>1){
      const side=selectTarget(b.enemies.filter(t=>t!==e&&within(t,v.range)),p.target,x,FIELD.origin);
      if(side||e.hp)hit(s,b,p,side||e,damage*.5);
    }
  }
  const triggered=Object.keys(paid);
  const cue=triggered.find(k=>k!=='dano');
  const badge=triggered.findLast(k=>labels[k]&&k!=='colhe');
  if(badge&&!special&&!t.colhe)signal(b,p,labels[badge],tone[badge]);
  if(cue&&special)feedback(b,e,tone[cue],v.color);
  if(b.observe)b.observe({event:'impact',id:p.id,target:e.id,shape:shape.forma,seq,damage,others:others.length,effects:t,triggered,special});
}
function follow(s, b, shot) {
  let target = b.enemies.find(t => t.id === shot.target && t.hp > 0);
  if (!target) {
    const slot = s.profile.partners.findIndex(p => p.id === shot.owner);
    const candidates = b.enemies.filter(t => within(t, shot.volley.build.range));
    target = selectTarget(candidates, s.profile.partners[slot].target, originX(slot), FIELD.origin);
    if (!target) return false;
    shot.target = target.id;
  }
  const distance = Math.sqrt(distance2(shot, target));
  const delta = (shot.special ? SPECIAL_SPEED : BASIC_SPEED) * (shot.volley.build.flight??1) / HZ;
  if (distance <= delta) {
    impact(s, b, shot, target);
    return false;
  }
  shot.x += (target.x - shot.x) * delta / distance;
  shot.y += (target.y - shot.y) * delta / distance;
  return true;
}

function spawn(s, b) {
  while (b.next < b.schedule.length && b.schedule[b.next].tick <= b.elapsed) {
    const entry = b.schedule[b.next++];
    b.enemies.push({
      ...entry, maxHp: entry.hp, baseX: entry.x, y: 5, age: 0,
      swing: 8 + b.next % 17, cooldown: ticks(entry.cd), attacks: 0, windup: 0,
      slow: 0, slowAmount: 0, poisons: [], triggered: false, pulse: 0, mark:null,weak:null,mirror:null,
      pushPool:entry.boss?22:54,stun:0,stunReady:0,
      weights: keyed(s.profile.partners, () => 0),
    });
  }
}

// Oscilação parabólica em ticks. Os mesmos pontos da curva são visitados
// em todo dispositivo, sem depender de relógio, quadros ou trigonometria.
function oscillate(age, period) {
  const t = 2 * ((age + period * 0.5) % period) / period - 1;
  return 4 * t * (1 - Math.abs(t));
}

const periods = {
  zig: 3.8, sine: 4.7, quickzig: 1.6, flutter: 1.25, diagonal: 15,
  bounce: 2.2, swoop: 8.5, ranger: 3.4, bonewalk: 3,
};

function advance(b, e) {
  let speed = e.speed;
  switch (e.move) {
    case 'stop': if (e.age % ticks(1.3) >= ticks(0.9)) speed = 0; break;
    case 'step':
    case 'stomp': speed *= e.age % HZ > ticks(0.7) ? 0.4 : 1.2; break;
    case 'accelerate': speed *= Math.min(1.2, 0.8 + 0.04 * e.age / HZ); break;
    case 'bounce': speed *= 1 + 0.2 * oscillate(e.age, ticks(1.25)); break;
    case 'rush': if (e.y > FIELD.wall / 2) speed *= 1.2; break;
  }
  if (e.pattern === 'dash' && e.triggered) speed *= 1.6;
  const limit = FIELD.wall - e.range;
  const unimpeded = Math.min(limit, e.y + speed / HZ);
  e.y = Math.min(limit, e.y + speed * (1 - e.slowAmount) / HZ);
  if (e.slow) e.weights[e.slowOwner] += 0.4 * (unimpeded - e.y);
  const period = periods[e.move];
  if (period) e.x = clamp(e.baseX + e.swing * oscillate(e.age, ticks(period)), 18, FIELD.width - 18);
  if (e.triggered || e.y < FIELD.wall / 2) return;
  if (e.pattern === 'dash' || e.pattern === 'pulse') {
    e.triggered = true;
    if (e.pattern === 'pulse') e.pulse = PULSE_WARNING;
    feedback(b, e, e.pulse ? 'Pulso' : 'Arrancada', bossColor);
  }
}

function damageBarrier(s,b,e,amount){
  const raw=Math.max(1,Math.round(amount));
  let pending=raw;
  // Três fontes, cada uma para um golpe. Somente a parte que de fato
  // interceptou o impacto dá crédito. Pelo menos um quarto atravessa.
  for(const effect of [e.weak,e.mirror,b.guard]){
    if(!effect||effect.until<=b.elapsed)continue;
    const fraction=effect.value/(effect===e.mirror?200:100);
    const stop=Math.max(0,Math.min(pending-Math.ceil(raw*.25),Math.round(pending*fraction)));
    if(stop){
      pending-=stop;
      b.support[effect.id]+=stop;
      b.activity[effect.id].blocked+=stop;
      signal(b,member(s,effect.id),'Bloqueio '+stop,'−'+stop);
    }
  }
  const reflected=e.mirror,counter=b.counter;
  e.weak=e.mirror=b.guard=b.counter=null;
  const dealt=Math.min(s.run.hp,pending);
  s.run.hp-=dealt;
  b.lastHit={tick:b.elapsed,x:e.x,damage:dealt};
  feedback(b,{x:e.x,y:FIELD.wall},'−'+dealt,lossColor);
  if(s.run.hp&&reflected)hit(s,b,member(s,reflected.id),e,raw*reflected.value/100);
  // Revide da equipe é terminal, não reduz o impacto e só responde uma vez.
  if(s.run.hp&&counter&&e.hp){
    const p=member(s,counter.id);
    hit(s,b,p,e,counter.value);signal(b,p,'Revide da barreira','Revide');
  }
  return dealt;
}
function attack(s, b, e) {
  e.cooldown = ticks(e.cd);
  e.attacks++;
  const dealt = damageBarrier(s, b, e, e.damage);
  if (!s.run.hp || !e.hp) return;
  if (e.pattern === 'drain') {
    const recovered = Math.min(e.maxHp - e.hp, Math.ceil(dealt * 0.4));
    e.hp += recovered;
    if (recovered) feedback(b, e, '+' + recovered, bossColor);
  } else if (e.pattern === 'double' && e.attacks % 2 === 0) {
    feedback(b, e, 'Duplo', bossColor);
    damageBarrier(s, b, e, e.damage * 0.5);
  }
}

function enemyTurn(s, b, e) {
  e.age++;
  statusStep(s, b, e);
  if (!e.hp) return;
  if (e.pulse && --e.pulse === 0) {
    damageBarrier(s, b, e, e.damage * 0.6);
    if (!s.run.hp || !e.hp) return;
  }
  e.pushPool=Math.min(e.boss?22:54,e.pushPool+e.speed*(e.boss ? .09 : .2)/HZ);
  const stopped=e.stun>0;
  if(stopped)e.stun--;
  else if (e.y < FIELD.wall - e.range) advance(b, e);
  else if (--e.cooldown <= 0) attack(s, b, e);
  if (e.slow && --e.slow === 0) e.slowAmount = 0;
  const warning = ticks(e.boss ? 0.9 : 0.45);
  e.windup = e.y >= FIELD.wall - e.range && e.cooldown <= warning ? e.cooldown : 0;
}

// Ordem fixa nos empates de tempo: nascimento, ação dos parceiros, impacto,
// veneno e ação inimiga. Um golpe fatal interrompe a simulação no mesmo tick.
export function step(s, b) {
  if (!current(s, b)) return null;
  const r = s.run;
  if (!r.hp) return 'lost';
  if (!b.remaining) return 'won';
  for (const f of b.fx) {
    f.ttl -= 1 / HZ;
    f.y -= 20 / HZ;
  }
  b.fx = b.fx.filter(f => f.ttl > 0);
  if(b.guard&&b.elapsed+1>=b.guard.until)b.guard=null;
  if(b.counter&&b.elapsed+1>=b.counter.until)b.counter=null;
  for(const e of b.enemies)for(const k of ['mark','weak','mirror'])if(e[k]&&b.elapsed+1>=e[k].until)e[k]=null;
  spawn(s, b);
  b.elapsed++;
  r.ticks++;
  for (const [slot, p] of s.profile.partners.entries()) {
    if (r.cooldown[p.id] > 0) r.cooldown[p.id]--;
    if (p.auto) {
      const target = specialTarget(s, b, p);
      if (target) cast(s, b, p, target);
    }
    if (!r.cooldown[p.id]) basic(s, b, p, originX(slot));
  }
  delayed(s,b);
  b.projectiles = b.projectiles.filter(shot => follow(s, b, shot));
  for (const e of b.enemies) {
    if (e.hp) enemyTurn(s, b, e);
    if (!r.hp) break;
  }
  b.enemies = b.enemies.filter(e => e.hp > 0);
  if (!r.hp) return 'lost';
  if (!b.remaining) {
    b.projectiles.length = 0;
    return 'won';
  }
  return null;
}
