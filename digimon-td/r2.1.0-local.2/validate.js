// Só o contrato da reformulação. A validação não conserta arquivos silenciosamente.
import { validDeck,SCHEMA,SIZE,STARTERS,TARGETS,validEggs } from './domain.js';
import { FORMS,EGGS } from './catalog.js';
import { needXP,MAX_LEVEL,validBuild,maxResultPoints,resultPoints } from './progress.js';
import { cardTier,validCards } from './cards.js';
import { capacity,stats } from './stats.js';
import { GLOBAL_TREE } from './global.js';
import { BIOMES,EVENTS,BOSS_EGGS,exits,regionsFor,enemyCount,isMajor,rebirthLock,globalLeft } from './campaign.js';

import {CYCLE,ORDER,countsForCycle,waveXP} from './pacing.js';

const obj=x=>!!x&&typeof x==='object'&&Object.getPrototypeOf(x)===Object.prototype;
const nat=n=>Number.isSafeInteger(n)&&n>=0;
const positive=n=>nat(n)&&n>0;
const flag=x=>typeof x==='boolean';
const has=(data,key)=>typeof key==='string'&&Object.hasOwn(data,key);
const list=(v,allowed)=>Array.isArray(v)&&v.length===new Set(v).size&&v.every(id=>typeof id==='string'&&allowed.includes(id));
const same=(a,b)=>Array.isArray(a)&&a.length===b.length&&a.every((v,i)=>v===b[i]);
const keys=(o,v)=>obj(o)&&same(Object.keys(o).sort(),[...v].sort());
const totals=(o,v)=>keys(o,v)&&Object.values(o).every(nat);
function ok(v,what){if(!v)throw Error('Dados inválidos · '+what);}
function validLevel(p,a) {
  return positive(a.level)&&a.level<=MAX_LEVEL&&nat(a.xp)&&nat(a.points)&&a.points>=a.level-1&&
    (a.level===MAX_LEVEL?a.xp===0:a.xp<needXP(a.level,p.rebirths));
}
const maxBonus=maxResultPoints(Math.max(...Object.values(BIOMES).map(b=>b.rank)));
function levelCost(p,before,after) {
  let total=0;
  for(let i=before;i<after;i++)total+=needXP(i,p.rebirths);
  return total;
}
function checkPartner(a,p,completedTrips) {
  ok(obj(a)&&typeof a.id==='string'&&/^p-[0-9a-z]+-[0-9a-z]+$/.test(a.id)&&
    p.eggs.includes(a.egg)&&has(FORMS,a.form)&&FORMS[a.form].egg===a.egg&&
    p.discovered.includes(a.form)&&nat(a.equipped)&&a.equipped<FORMS[a.form].specials.length&&nat(a.practice)&&a.practice<=a.merit?.waves&&flag(a.auto)&&nat(a.target)&&a.target<TARGETS.length,'parceiro');
  ok(validLevel(p,a)&&validBuild(a)&&totals(a.career,['damage','healing','kills','specials','waves']),'progressão');
  // Derrotas muito curtas não concedem pontos de resultado.
  const levelPoints=a.level-1;
  ok(a.points>=levelPoints+completedTrips&&
    a.points<=levelPoints+p.rebirths*(MAX_LEVEL-1)+completedTrips*maxBonus,'saldo de pontos');
  ok(totals(a.merit,['waves','impact','kills','specials'])&&
    ['impact','kills','specials'].every(k=>a.merit[k]<=a.merit.waves),'marcas por onda');
  if(!p.serial)ok(a.xp===0&&a.level===1&&Object.values(a.career).every(n=>n===0),'parceiro inicial');
  ok(Array.isArray(a.history)&&STARTERS.includes(a.history[0])&&a.history.at(-1)===a.form&&a.history.every((id,i)=>
    p.discovered.includes(id)&&(p.eggs.includes(id)||i>0&&FORMS[a.history[i-1]].next.includes(id)))&&
    a.history.filter(id=>p.eggs.includes(id)).length===p.rebirths+1,'trajetória');
}
function profile(p,active) {
  ok(obj(p)&&typeof p.id==='string'&&/^[a-z0-9-]{1,64}$/i.test(p.id)&&nat(p.serial)&&nat(p.rebirths)&&
    flag(p.campaign)&&Array.isArray(p.partners)&&p.partners.length===SIZE,'equipe');
  ok(list(p.eggs,EGGS)&&STARTERS.every(id=>p.eggs.includes(id))&&list(p.discovered,Object.keys(FORMS))&&
    list(p.biomes,Object.keys(BIOMES))&&p.biomes.includes('forest')&&list(p.bosses,p.biomes)&&
    list(p.story,Object.keys(EVENTS)),'coleção');
  const done=b=>p.bosses.includes(b);
  ok(Array.isArray(p.trips)&&p.trips.every(nat)&&nat(p.cycle)&&p.cycle<=CYCLE.mandatory,'viagens');
  const validTrips=p.trips.filter(countsForCycle).length;
  ok(same(p.biomes,regionsFor(p))&&same(p.bosses,ORDER.slice(0,p.bosses.length))&&
    p.campaign===p.story.includes('ending')&&p.campaign===done('core')&&
    (done('ice')||validTrips>=CYCLE.linkAfter)===p.story.includes('link')&&
    (!p.rebirths||p.story.includes('link')),'marcos');
  ok(done('forest')===p.story.includes('signal')&&(done('ice')&&done('ruins'))===p.story.includes('key')&&
     (p.rebirths>0)===p.story.includes('dawn'),'história');
  const completedTrips=p.serial-Number(active);
  ok(completedTrips>=p.rebirths&&(!p.story.includes('defeat')||completedTrips>0),'expedições concluídas');
  ok(p.trips.length===completedTrips,'recibos');
  for(const a of p.partners)checkPartner(a,p,validTrips);
  const seen=new Set(p.partners.flatMap(a=>a.history));
  const pool=new Set([...STARTERS,...p.bosses.flatMap(id=>BOSS_EGGS[id])]);
  ok(pool.size===p.eggs.length&&p.eggs.every(id=>pool.has(id))&&seen.size===p.discovered.length,'origem das formas');
  ok(new Set(p.partners.map(a=>a.id)).size===SIZE,'identidades');
  ok(obj(p.global)&&Object.entries(p.global).every(([id,n])=>{
    const t=GLOBAL_TREE.find(x=>x.id===id);
    return t&&positive(n)&&n<=t.max&&(!t.requires||p.global[t.requires]);
  })&&globalLeft(p)>=0,'árvore coletiva');
  ok(Array.isArray(p.ledger)&&p.ledger.length===p.serial+p.rebirths-Number(active)&&new Set(p.ledger).size===p.ledger.length,'créditos');
  let serial=0,cycle=0,valid=0,cycleWaves=0,allWaves=0;
  for(const id of p.ledger){
    if(id===p.id+'-e'+(serial+1)){
      ok(valid<CYCLE.mandatory,'renascimento obrigatório');
      const waves=p.trips[serial++];
      cycleWaves+=waves; allWaves+=waves;
      if(countsForCycle(waves))valid++;
    }else if(id===p.id+'-r'+(cycle+1)&&valid>=CYCLE.voluntary){
      cycle++;valid=0;cycleWaves=0;
    }else ok(false,'sequência');
  }
  ok(serial===completedTrips&&cycle===p.rebirths&&valid===p.cycle&&(!active||valid<CYCLE.mandatory),'operações');
  return {cycleWaves,allWaves};
}
function checkRoute(p,r) {
  ok(Array.isArray(r.route)&&r.route.length>0&&(r.endless||r.route.length<=ORDER.length)&&
    r.route.every((id,i)=>id===ORDER[i%ORDER.length]&&p.biomes.includes(id)),'rota');
  const area=BIOMES[r.route.at(-1)];
  ok(positive(r.wave)&&positive(r.local)&&r.local<=area.waves&&
    r.wave===r.route.slice(0,-1).reduce((n,id)=>n+BIOMES[id].waves,r.local)&&
    flag(r.endless)&&(!r.endless||p.campaign)&&positive(r.maxHp)&&nat(r.hp)&&r.hp<=r.maxHp&&nat(r.ticks)&&nat(r.kills),'onda');
}
function checkEvents(p,r) {
  ok(list(r.events,p.story)&&list(r.unlocked,[...p.biomes,...p.eggs]),'descobertas');
}
// O número de alvos, a XP e o tipo de oferta têm a mesma origem da fila.
function completed(r) {
  let kills=0,wave=0,xp=0;
  const bosses=new Set();
  for(const id of r.route) {
    for(let local=1;local<=BIOMES[id].waves&&wave<r.cleared;local++){
      wave++;
      kills+=enemyCount(id,local);
      const major=isMajor(id,local);
      xp+=waveXP(id,local,major);
      if(major)bosses.add(wave);
    }
  }
  return {kills,bosses,xp};
}
function checkCareer(partner,earned,cleared){
  const c=partner.career;
  ok(c.waves>=cleared&&['damage','healing','kills','specials'].every(key=>c[key]>=earned[key]),'histórico do parceiro');
}
function checkRun(s) {
  const {profile:p,run:r}=s,ids=p.partners.map(a=>a.id);
  ok(obj(r)&&validDeck(r.deck)&&r.id===p.id+'-e'+p.serial&&nat(r.seed)&&r.seed<=0xffffffff&&r.resultPoints===undefined&&r.hp>0,'expedição');
  checkRoute(p,r);checkEvents(p,r);
  ok(r.biome===r.route.at(-1)&&r.highest===Math.max(...r.route.map(id=>BIOMES[id].rank))&&
     r.cleared===r.wave-Number(s.phase==='battle'),'região');
  const boundary=r.local===BIOMES[r.biome].waves;
  const options=s.phase==='battle'?[]:exits(s);
  ok(same(r.paths,options)&&
     (!boundary||s.phase==='battle'||options.length>0),'continuidade');
  const won=completed(r);
  ok(won.kills===r.kills&&r.ticks>=r.cleared,'inimigos da onda');
  ok(validCards(s)&&r.cards.length===r.cleared-Number(s.phase==='offer')&&
    r.cards.every((c,i)=>c.wave===i+1&&cardTier(c.card)===(won.bosses.has(c.wave)?'major':'minor'))&&(s.phase!=='offer'||r.offer.large===isMajor(r.biome,r.local)),'cartas');
  ok(keys(r.energy,ids)&&keys(r.cooldown,ids)&&keys(r.stats,ids)&&keys(r.start,ids)&&capacity(s)===r.maxHp,'barreira');
  if(!r.cleared){
    ok(r.hp===r.maxHp&&r.ticks===0&&r.events.length===0&&r.unlocked.length===0&&
      ids.every(id=>r.energy[id]===0&&r.cooldown[id]===0&&obj(r.stats[id])&&
        Object.values(r.stats[id]).every(n=>n===0)),'início da expedição');
  }
  let kills=0;
  for(const a of p.partners) {
    const id=a.id,v=stats(s,a),entry=r.stats[id],start=r.start[id];
    ok(Number.isFinite(r.energy[id])&&r.energy[id]>=0&&r.energy[id]<=v.special.cost&&nat(r.cooldown[id])&&r.cooldown[id]<=600,'energia');
    ok(totals(entry,['damage','healing','kills','specials','xp','shots'])&&obj(start)&&start.equipped===a.equipped&&validLevel(p,start)&&
      a.level>=start.level&&a.points===start.points+a.level-start.level,'contribuição');
    kills+=entry.kills;
    checkCareer(a,entry,r.cleared);
    const xp=a.xp-start.xp+levelCost(p,start.level,a.level);
    ok(a.level===MAX_LEVEL?entry.xp>=xp:entry.xp===xp,'XP');
  }
  ok(kills===r.kills&&Object.values(r.stats).reduce((n,row)=>n+row.xp,0)===won.xp,'abates e XP');
}
function checkResult(s) {
  const {profile:p,result:r}=s;
  ok(obj(r)&&r.id===p.ledger.at(-1)&&r.id===p.id+'-e'+p.serial&&flag(r.won)&&flag(r.ending)&&
    (r.ended===undefined||r.ended===true&&!r.won&&r.hp>0)&&
    (r.ended?r.cleared===r.wave||r.cleared===r.wave-1:
      r.cleared===r.wave-Number(!r.won)&&r.won===(r.hp>0)),'resultado');
  checkRoute(p,r);checkEvents(p,r);
  ok(r.ending===(r.won&&r.route.at(-1)==='core'&&!r.endless)&&(!r.won||!r.endless&&r.local===BIOMES[r.route.at(-1)].waves)&&
    Array.isArray(r.gains)&&r.gains.length===SIZE,'desfecho');
  const resolved=completed(r),last=r.route.at(-1);
  ok(r.cleared===p.trips.at(-1)&&r.counted===countsForCycle(r.cleared)&&
    (!r.won||!BIOMES[last].paths.some(id=>p.biomes.includes(id))),'objetivo do percurso');
  const closed=r.cleared===r.wave;
  if(r.ended) {
    ok(!r.events.includes('defeat')&&(!closed||r.endless||r.local<BIOMES[last].waves||
      BIOMES[last].paths.some(id=>p.biomes.includes(id))),'encerramento');
    if(!r.ticks)ok(r.wave===1&&!r.cleared&&!r.kills&&r.hp===r.maxHp&&
      r.gains.every(a=>!a.damage&&!a.healing&&!a.specials),'saída imediata');
  }
  const xp=r.gains.reduce((n,a)=>n+a.xp,0);
  ok(xp>=resolved.xp&&xp<=resolved.xp+(closed||r.kills===resolved.kills?0:waveXP(last,r.local,isMajor(last,r.local))),'XP da equipe');
  ok(r.gains.reduce((n,a)=>n+a.kills,0)===r.kills&&(r.ticks>0||r.ended)&&r.ticks>=r.cleared&&r.kills>=resolved.kills&&
     (closed?r.kills===resolved.kills:r.kills<resolved.kills+enemyCount(last,r.local)),
    'abates da expedição');
  const highest=Math.max(...r.route.map(id=>BIOMES[id].rank));
  const scores=Object.fromEntries(r.gains.map(a=>[a.id,a]));
  const rewards=resultPoints({...r,highest},r.won,p.partners,scores);
  r.gains.forEach((a,i)=>{
    const b=p.partners[i];
    ok(obj(a)&&a.id===b.id&&a.form===b.form&&a.level===b.level&&positive(a.before)&&a.before<=a.level&&
      nat(a.xp)&&nat(a.points)&&nat(a.extra)&&a.points===a.extra+a.level-a.before&&a.points<=b.points&&
      nat(a.damage)&&nat(a.healing)&&nat(a.kills)&&nat(a.specials)&&a.extra===rewards[b.id],'prêmio');
    checkCareer(b,a,r.cleared);
    const residual=b.xp+levelCost(p,a.before,a.level)-a.xp;
    ok(residual<needXP(a.before,p.rebirths)&&(a.level===MAX_LEVEL||
      (residual>=0&&(p.serial!==1||a.before===1&&residual===0))),'XP do resultado');
  });
}
export function validate(s) {
  ok(obj(s)&&s.schema===SCHEMA&&['base','battle','offer','result','rebirth'].includes(s.phase),'versão ou fase');
  const active=['battle','offer'].includes(s.phase);
  const {cycleWaves,allWaves}=profile(s.profile,active);
  if(active)checkRun(s);else ok(s.run===null,'expedição encerrada');
  if(s.phase==='result')checkResult(s);else ok(s.result===null,'resultado anterior');
  if(s.phase==='rebirth'){
    ok(!rebirthLock(s.profile)&&obj(s.draft)&&s.draft.id===s.profile.id+'-r'+(s.profile.rebirths+1)&&
      validEggs(s.draft.eggs,s.profile.eggs),'Digiovos');
  }else ok(s.draft===null,'confirmação');
  const inTrip=active?s.run.cleared:0;
  for(const a of s.profile.partners)ok(a.career.waves===allWaves+inTrip&&a.merit.waves===cycleWaves+inTrip,'ondas consolidadas');
  if(s.notice!==undefined)checkEvents(s.profile,s.notice);
  return s;
}
