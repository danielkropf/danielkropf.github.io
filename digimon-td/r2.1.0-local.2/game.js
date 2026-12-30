import {clone,makeRun,member,setMax,TARGETS} from './domain.js';
import {FORMS} from './catalog.js';
import {capacity} from './stats.js';
import {BIOMES, finishTrip, isMajor, cancelRebirth,exits,globalAction,note,onBoss,openRebirth,rebirth,schedule,setEgg} from './campaign.js';
import {mustRebirth} from './pacing.js';
import {recordWave,awardResult,evolve,invest,refund} from './progress.js';
import {buildOffer,selectCard,claimCard} from './cards.js';
import {createBattle,step,fireSpecial} from './combat.js';

const has=(array,x)=>array.includes(x);
// Uma sessão só publica checkpoints inteiros. O combate, inclusive níveis
// conquistados no meio da onda, é provisório até o desfecho da onda ou o encerramento confirmado.
export class Game {
  constructor(snapshot) {
    this.state=clone(snapshot);
    this.battle=null;
    this.paused=false;
    this.startState=null;
    if(this.state.phase==='battle')this.enterWave();
  }
  snapshot() { return clone(this.startState || this.state); }
  enterWave() {
    const s=this.state,r=s.run;
    s.phase='battle';
    r.highest=Math.max(r.highest,BIOMES[r.biome].rank);
    this.startState=clone(s);
    this.battle=createBattle(s,schedule(r));
    this.paused=false;
    return true;
  }
  start(biome,seed,endless=false) {
    const s=this.state,p=s.profile;
    if(s.phase!=='base'||s.run||biome!=='forest'||mustRebirth(p)||!p.biomes.includes(biome)||!Object.hasOwn(BIOMES,biome)||
       !Number.isInteger(seed)||seed<0||seed>0xffffffff||typeof endless!=='boolean'||(endless&&!p.campaign))return false;
    delete s.notice;
    s.run=makeRun(p,biome,seed,endless);
    setMax(s.run,capacity(s));
    return this.enterWave();
  }
  tick() {
    if(!this.battle||this.paused||this.state.phase!=='battle')return false;
    const result=step(this.state,this.battle);
    if(!result)return false;
    const s=this.state,r=s.run;
    const opening=this.startState,practice=this.battle.practice;
    this.startState=null;this.battle=null;
    if(result==='lost')return settle(s,false);
    if(result!=='won'||r.cleared!==r.wave-1)throw Error('Limite de onda inválido');
    r.cleared=r.wave;
    recordWave(s,opening.run.stats,practice);
    const last=onBoss(s);
    r.paths=last?exits(s):[];
    if(last&&!r.paths.length)return settle(s,true);
    r.offer=buildOffer(s,isMajor(r.biome,r.local));
    if(!r.offer)throw Error("Nenhuma oferta válida na onda "+r.wave);
    s.phase='offer';
    return true;
  }
  // Rejeita um segundo comando com o identificador de uma oferta anterior.
  claim(id) {
    const s=this.state;
    if(!claimCard(s,id))return false;
    return this.advance(s.run.paths[0]||null);
  }
  advance(to) {
    const s=this.state,r=s.run;
    if(s.phase!=='offer'||!r||r.offer||r.cleared!==r.wave)return false;
    if(r.paths.length) {
      if(!r.paths.includes(to))return false;
      r.biome=to;r.route.push(to);r.local=1;r.paths=[];
    } else {
      if(to||r.local>=BIOMES[r.biome].waves)return false;
      r.local++;
    }
    r.wave++;
    return this.enterWave();
  }
  command(name,a,b,c) {
    const s=this.state,p=s.profile;
    switch(name) {
      case 'start':return this.start(a,b,c);
      case 'select':return selectCard(s,a,b);
      case 'claim':return this.claim(a);
      case 'end-trip':
        // A confirmação referencia a expedição exibida. O saldo vem do
        // combate atual, nunca da cópia de retomada do início da onda.
        if(!s.run||s.run.id!==a||!settle(s,false,true))return false;
        this.battle=null;this.startState=null;this.paused=false;
        return true;
      case 'return':
        if(s.phase!=='result'||!s.result||s.result.id!==a)return false;
        s.result=null;s.phase='base';return true;
      case 'evolve':return evolve(s,a,b);
      case 'equip': {
        const m=member(s,a);
        if (s.phase!=='base'||s.run||!m||!Number.isInteger(b)||b<0||b>=FORMS[m.form].specials.length||m.equipped===b)return false;
        m.equipped=b;
        return true;
      }
      case 'invest':return invest(s,a,b);
      case 'refund':return refund(s,a);
      case 'global':return globalAction(s,a);
      case 'rebirth-open':return openRebirth(s);
      case 'rebirth-cancel':return cancelRebirth(s);
      case 'rebirth-egg':return setEgg(s,a,b);
      case 'rebirth':return rebirth(s,a);
      case 'notice':
        if(s.phase!=='base'||!s.notice)return false;
        delete s.notice;return true;
      case 'special':
        return !!this.battle&&!this.paused&&fireSpecial(s,this.battle,a);
      case 'target':
      case 'auto': {
        if(!['base','battle','offer'].includes(s.phase))return false;
        const partner=member(s,a);
        if(!partner)return false;
        if(name==='target')partner.target=(partner.target+1)%TARGETS.length;
        else partner.auto=!partner.auto;
        // Reabrir a onda preserva configurações, não dano nem XP provisórios.
        if(this.startState)member(this.startState,a)[name]=partner[name];
        return true;
      }
      default:return false;
    }
  }
}
function settle(s,won,ended=false) {
  const r=s.run,p=s.profile;
  const between=ended&&s.phase==='offer'&&r?.offer&&r.cleared===r.wave;
  if(!r||(s.phase!=='battle'&&!between)||has(p.ledger,r.id))return false;
  const bonus=awardResult(s,won,ended);
  if(!bonus)return false;
  if(!won&&!ended)note(p,'defeat',r.events);
  const counted=finishTrip(p,r);
  const gains=p.partners.map(a=>{
    const prev=r.start[a.id],data=r.stats[a.id];
    return {id:a.id,form:a.form,before:prev.level,level:a.level,xp:data.xp,
      points:a.points-prev.points,extra:bonus[a.id],damage:data.damage,healing:data.healing,
      kills:data.kills,specials:data.specials};
  });
  s.result={id:r.id,won,counted,endless:r.endless,route:[...r.route],wave:r.wave,local:r.local,
    cleared:r.cleared,ticks:r.ticks,kills:r.kills,hp:r.hp,maxHp:r.maxHp,gains,
    unlocked:[...r.unlocked],events:[...r.events],ending:won&&r.biome==='core'&&!r.endless};
  if(ended)s.result.ended=true;
  p.ledger.push(r.id);
  s.run=null;s.phase='result';
  return true;
}
