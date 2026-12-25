import assert from 'node:assert/strict';
import {Game,rngSeed} from './engine.js';
import {LINES,ENEMIES,stats,LEVELS,REQUIRED_XP,BASE_HP} from './data.js';
assert.equal(LINES.length,8);assert.equal(LINES.flatMap(l=>l.forms).length,48);assert.equal(ENEMIES.length,18);
assert.equal(ENEMIES.filter(e=>e.range>100).length,2);
for(let s=0;s<6;s++)assert.equal(ENEMIES.filter(e=>e.stage===s).length,3);
for(let i=0;i<8;i++){const g=new Game([i],i,rngSeed(1));assert.equal(g.allies[0].line,i);assert.equal(g.allies[0].slot,2);assert.equal(g.allies.length,1)}
assert.throws(()=>new Game([1,1],1));assert.throws(()=>new Game([0,1,2,3,4,5],0));assert.throws(()=>new Game([1],2));
let g=new Game([0,1,2,3,4],0,rngSeed(42));
assert(g.addAlly(1));assert(!g.addAlly(1));assert.equal(g.allies[1].level,1);g.gainXP(20);
assert.equal(g.allies[0].level,2);assert.equal(g.allies[1].xp,2);assert(g.addAlly(2));assert.equal(g.allies[2].xp,0);
g.state='reward';g.cards=g.rewards();assert(g.cards.some(c=>c.type==='egg'));assert(g.cards.some(c=>c.type==='evolve'));assert.equal(g.cards.length,3);assert.equal(new Set(g.cards.map(c=>c.type+':'+c.line)).size,g.cards.length);
let evo=g.cards.findIndex(c=>c.type==='evolve'),line=g.cards[evo].line,ally=g.allies.find(a=>a.line===line);ally.up.damage=2;let xp=ally.xp;assert(g.choose(evo));assert.equal(ally.stage,1);assert.equal(ally.up.damage,2);assert.equal(ally.xp,xp);
ally.up.cd=100;ally.up.range=100;assert.equal(stats(ally).cd,.32);assert.equal(stats(ally).range,500);
g.paused=true;let t=g.time;g.step(1);assert.equal(g.time,t);g.paused=false;
g.spawn({type:7,elite:false});let e=g.enemies[0];e.y=350;g.fire(ally);assert(g.projectiles.length>0);let p=g.projectiles[0];assert.equal(p.target,e.id);let oldX=p.x;e.x+=20;g.step(.05);assert.notEqual(p.x,oldX);
g.damageBase(100000,100);assert.equal(g.state,'gameover');assert.equal(g.base,0);
const opening=[];
for(let i=0;i<8;i++){
 const hp=[],duration=[];
 for(let seed=1;seed<=30;seed++){
  const g=new Game([i],i,rngSeed(seed));while(g.state==='playing'&&g.time<300)g.step(.05);
  assert.equal(g.state,'reward');hp.push(g.base);duration.push(g.time);
 }
 opening.push({name:LINES[i].forms[0],minHP:Math.min(...hp),maxHP:Math.max(...hp),minSeconds:Math.round(Math.min(...duration)),maxSeconds:Math.round(Math.max(...duration))});
}
console.table(opening);
const outcomes=[];const seen=new Set();
for(let i=0;i<8;i++){
  const g=new Game([i,(i+1)%8,(i+2)%8,(i+3)%8,(i+4)%8],i,rngSeed(12));
  while(g.wave<26&&g.state!=='gameover'){
    g.step(.05);for(const e of g.enemies)seen.add(e.type);
    if(g.state==='reward'){
      const t=g.time,k=g.kills;g.step(1);assert.equal(g.time,t);assert.equal(g.kills,k);
      let idx=g.cards.findIndex(c=>c.type==='evolve');
      if(g.wave<6&&g.cards.some(c=>c.type==='egg'))idx=g.cards.findIndex(c=>c.type==='egg');
      if(idx<0)idx=g.cards.findIndex(c=>c.type==='damage');
      if(idx<0)idx=0;assert(g.choose(idx));assert.equal(new Set(g.allies.map(x=>x.line)).size,g.allies.length);
    }
    if(g.time>15000)throw Error('Wave did not resolve');
  }
  outcomes.push({starter:LINES[i].forms[0],wave:g.wave,hp:g.base,kills:g.kills,state:g.state});
}
assert.equal(seen.size,18);assert(outcomes.filter(x=>x.wave>=26).length>=5);
console.table(outcomes);console.log('PASS: 8 starting partners, 48 forms, 18 enemies, recruitment, XP, evolution, upgrade caps, pause, guided attacks, game-over, reward pause, 25 completed waves.');
