import {LINES,ENEMIES,LEVELS,stats,REQUIRED_XP,W,WALL,ALLY_Y,BASE_HP} from './data.js';
const clamp=(x,min,max)=>Math.min(max,Math.max(min,x));
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
export const rngSeed=(seed=1)=>()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
// Report only the effects that the current form can actually use. Keep cards honest.
function talentEffects(a,t){
 const {line:l,stage:s}=a,base=LINES[l].effect[s],ef=base*(1+.2*t);
 switch(l){
  case 0:return [['Raio da explosão',ef,' px']];
  case 1:return [['Lentidão',Math.min(.6,ef)*100,'%']];
  case 2:return [['Alvos por ataque',Math.min(6,Math.ceil(base+Math.min(3,t))),'']];
  case 3:return [['Alvos em cadeia',Math.min(8,Math.ceil(ef)),''],['Atordoamento',Math.min(1.5,[0,0,.2,.3,.4,.55][s]*(1+.2*t)),' s']];
  case 4:return [['Dano de veneno',ef*100,'%'],['Raio do veneno',[0,0,15,20,28,36][s]*(1+.2*t),' px']];
  case 5:return [['Repulsão',ef,' px'],['Raio da onda',[0,0,20,35,45,55][s]*(1+.2*t),' px']];
  case 6:return s>=3?[['Alvos perfurados',Math.min(9,base+Math.min(3,t)),''],['Largura do feixe',[12,16,20][s-3]*(1+.2*t),' px']]:[];
  case 7:return [['Vulnerabilidade',Math.min(.6,ef)*100,'%']];
  default:return [];
 }
}
export function currentTalentDescription(a){
 const {line:l,stage:s}=a;
 if(l===6&&s<3)return 'Projétil teleguiado; feixe perfurante a partir de Angemon.';
 if(l===7&&s<2)return 'Alvo único; vulnerabilidade a partir de Salamon.';
 const fmt=n=>Number(n.toFixed(2)).toLocaleString('pt-BR');
 const effects=talentEffects(a,a.up.talent).filter(([,n])=>n>0).map(([label,n,unit])=>`${label}: ${fmt(n)}${unit}`);
 if(l===1)effects.push(`Duração: ${fmt(1.2+.26*s)} s`);
 if(l===2&&s===5)effects.push('Área secundária: 20 px');
 if(l===4){effects.push('Veneno por 3 s');if(s>=4)effects.push('Lentidão: 15% por 2 s')}
 if(l===5)effects.push('Elites recebem metade da repulsão');
 if(l===7){effects.push('Duração: 2 s');if(s>=3)effects.push('Crítico: 25%, dano ×1,5')}
 return effects.join(' · ');
}
export function talentDescription(a){
 if(a.up.talent>=8)return null;
 const before=talentEffects(a,a.up.talent),after=talentEffects(a,a.up.talent+1);
 const number=n=>Number(n.toFixed(2)).toLocaleString('pt-BR');
 return before.map(([label,n,unit],i)=>after[i]&&after[i][1]>n+1e-8?`${label}: ${number(n)}${unit} → ${number(after[i][1])}${unit}`:null).filter(Boolean).join(' · ')||null;
}
export class Game{
 constructor(team,starter,rng=Math.random){
  if(!Array.isArray(team)||team.length<1||team.length>5||new Set(team).size!==team.length||!team.every(i=>LINES[i])||!team.includes(starter))throw Error('Equipe inválida');
  this.rng=rng;this.team=[...team];this.allies=[];this.enemies=[];this.projectiles=[];this.fx=[];this.base=BASE_HP;this.wave=0;this.kills=0;this.time=0;this.nextId=0;this.speed=1;this.paused=false;this.recruited=new Set();this.addAlly(starter);this.startWave();
 }
 pick(arr){return arr[Math.floor(this.rng()*arr.length)]}
 addAlly(line){
  if(this.recruited.has(line)||!this.team.includes(line))return false;
  const slot=[2,1,3,0,4].find(s=>!this.allies.some(a=>a.slot===s));
  if(slot==null)return false;
  this.recruited.add(line);this.allies.push({line,slot,x:40+70*slot,y:ALLY_Y,level:1,xp:0,stage:0,up:{damage:0,cd:0,range:0,talent:0},cooldown:0});
  return true;
 }
 startWave(){
  this.wave++;this.state='playing';this.cards=[];this.enemies=[];this.projectiles=[];this.fx=[];this.spawnTimer=.3;this.waveKills=0;this.waveStart=this.time;this.queue=[];
  const unlocked=[1,3,6,11,17,23].filter(w=>w<=this.wave).length-1;
  this.waveTotal=9+Math.floor(1.6*(this.wave-1));
  for(let i=0;i<this.waveTotal;i++){
   const r=this.rng();let stage=unlocked;
   if(i>0&&unlocked>0&&r>.6)stage=r<.9?unlocked-1:Math.floor(this.rng()*Math.max(1,unlocked-1));
   this.queue.push({type:stage*3+Math.floor(this.rng()*3),elite:false});
  }
  if(this.wave%5===0)this.queue.push({type:unlocked*3+Math.floor(this.rng()*3),elite:true});
  this.waveTotal=this.queue.length;
  this.interval=Math.max(.27,1.45*.975**(this.wave-1));
  for(const a of this.allies)a.cooldown=0;
 }
 spawn({type,elite}){
  const d=ENEMIES[type],x=18+this.rng()*(W-36);
  const hp=Math.ceil(d.hp*1.035**(this.wave-1)*1.04**Math.max(0,this.wave-30)*(elite?2.4:1));
  this.enemies.push({...d,id:this.nextId++,type,elite,hp,maxHp:hp,damage:d.damage*1.018**(this.wave-1)*(elite?1.3:1),speed:d.speed*Math.min(1.35,1+.008*(this.wave-1)),xp:Math.ceil(d.xp*(1+.03*(this.wave-1))*(elite?2:1)),x,y:15,startX:x,age:0,cooldown:d.cd*.45,slow:0,slowUntil:0,stunUntil:0,venom:null,vuln:0,vulnUntil:0});
 }
 effect(type,x,y,color,extra={}){this.fx.push({type,x,y,color,ttl:.45,...extra})}
 gainXP(xp){
  for(const a of this.allies){
   a.xp+=xp;
   while(a.xp>=REQUIRED_XP(a.level)){a.xp-=REQUIRED_XP(a.level);a.level++;this.effect('text',a.x,a.y-40,'#b8fdf0',{text:'NÍVEL '+a.level,ttl:1.0})}
  }
 }
 hurt(e,damage,color,show=true){
  if(!e||e.hp<=0)return;
  const vulnerability=e.vulnUntil>this.time?e.vuln:0;
  const dealt=Math.max(1,Math.round(damage*(1-e.def)*(1+vulnerability)));
  e.hp-=dealt;
  if(show)this.effect('text',e.x,e.y-20,color,{text:String(dealt),ttl:.55});
  if(e.hp<=0){this.kills++;this.waveKills++;this.gainXP(e.xp);this.effect('burst',e.x,e.y,color,{radius:25,ttl:.5})}
 }
 target(a,range){return this.enemies.filter(e=>e.hp>0&&dist(a,e)<=range).sort((a,b)=>b.y-a.y||a.hp-b.hp)}
 fire(a){
  const s=stats(a),targets=this.target(a,s.range);
  if(!targets.length)return;
  a.cooldown=s.cd;const l=a.line,stage=a.stage,first=targets[0];
  const talent=a.up.talent;
  let n=l===2?Math.min(6,Math.ceil(LINES[l].effect[stage]+Math.min(3,talent))):1;
  if(l===6&&stage>=3){
    const count=Math.min(9,LINES[l].effect[stage]+Math.min(3,talent));this.effect('beam',a.x,a.y,s.color,{x2:first.x,y2:Math.max(15,first.y-30),ttl:.25});
    // The beam hits targets within a narrow corridor, up to its piercing limit.
    const dx=first.x-a.x,dy=first.y-a.y,len=Math.hypot(dx,dy)||1;
    const hits=targets.filter(e=>{const ex=e.x-a.x,ey=e.y-a.y,along=(ex*dx+ey*dy)/len;return along>0&&along<=s.range&&Math.abs(ex*dy-ey*dx)/len<([12,16,20][stage-3])*(1+.2*talent)});
    for(const enemy of hits.slice(0,count))this.hurt(enemy,s.damage,s.color);return;
  }
  for(const target of targets.slice(0,n)){
   this.projectiles.push({owner:'ally',a,stats:{...s},x:a.x,y:a.y-18,target:target.id,speed:365+(stage*30),ttl:2.5,retarget:1,color:s.color,line:l,stage,talent});
  }
 }
 impact(p,e){
  const {line:l,stage:s,talent:t,stats:st}=p,ef=st.effect;
  const victims=(radius)=>[e,...this.enemies.filter(x=>x.id!==e.id&&x.hp>0&&dist(x,e)<=radius)];
  const apply=(x,d)=>this.hurt(x,d,p.color);
  if(l===0){this.effect('burst',e.x,e.y,p.color,{radius:ef});for(const x of victims(ef))apply(x,st.damage*(x===e?1:.7))}
  else if(l===1){apply(e,st.damage);e.slow=Math.min(.6,ef);e.slowUntil=this.time+1.2+.26*s;this.effect('burst',e.x,e.y,p.color,{radius:18})}
  else if(l===2){for(const x of victims(s===5?20:0))apply(x,st.damage*(x===e?1:.65))}
  else if(l===3){
   let x=e;const used=new Set();for(let i=0;i<Math.min(8,Math.ceil(ef))&&x;i++){
    used.add(x.id);apply(x,st.damage*.8**i);
    x.stunUntil=Math.max(x.stunUntil,this.time+Math.min(1.5,[0,0,.2,.3,.4,.55][s]*(1+.2*t)));
    const next=this.enemies.find(y=>y.hp>0&&!used.has(y.id)&&dist(x,y)<=65);if(next)this.effect('beam',x.x,x.y,p.color,{x2:next.x,y2:next.y,ttl:.25});x=next;
   }
  }else if(l===4){
   for(const x of victims([0,0,15,20,28,36][s]*(1+.2*t))){apply(x,st.damage*(x===e?1:.7));x.venom={remaining:st.damage*ef,ticks:6,next:this.time+.5,color:p.color};if(s>=4){x.slow=Math.max(x.slow,.15);x.slowUntil=this.time+2}}
  }else if(l===5){
   for(const x of victims([0,0,20,35,45,55][s]*(1+.2*t))){apply(x,st.damage*(x===e?1:.7));x.y=Math.max(15,x.y-ef*(x.elite?.5:1))}
  }else if(l===6){apply(e,st.damage)}
  else {apply(e,st.damage*(s>=3&&this.rng()<.25?1.5:1));e.vuln=Math.min(.6,ef);e.vulnUntil=this.time+2;this.effect('burst',e.x,e.y,p.color,{radius:14})}
 }
 moveEnemy(e,dt){
  e.age+=dt;if(e.stunUntil>this.time)return;
  const a=e.age,m=e.move;
  if(e.venom&&e.venom.next<=this.time){const v=e.venom;const d=v.remaining/v.ticks;this.hurt(e,d,v.color,false);v.remaining-=d;v.ticks--;v.next+=.5;if(!v.ticks)e.venom=null;if(e.hp<=0)return}
  const wallDistance=WALL-e.y;
  if(wallDistance>e.range){
   let rate=1,offset=0;
   if(m==='zig')offset=14*Math.sin(a*3);if(m==='sine')offset=25*Math.sin(a*1.8);
   if(m==='stop')rate=a%.95<.7?1:0;
   if(m==='bounce')offset=18*Math.sin(a*4);
   if(m==='step')rate=a%1.5<1.2?1:0;
   if(m==='quickzig')offset=28*Math.sin(a*5);if(m==='flutter')offset=32*Math.sin(a*7);
   if(m==='diagonal')offset=30*Math.sin(a*.6);
   if(m==='stomp')rate=1+.2*Math.sin(a*3);
   if(m==='accelerate')rate=Math.min(1.4,1+a*.035);
   if(m==='swoop')offset=38*Math.sin(a*2.8);
   if(m==='lane')offset=25*Math.tanh(Math.sin(a*Math.PI/2)*5);
   if(m==='rush')rate=.8+Math.max(0,Math.sin(a*3))*.7;
   if(m==='heavy')rate=.96+.04*Math.cos(a*2);if(m==='bonewalk')rate=a%1.6<1.35?1:.25;if(m==='tank')rate=.98;
   if(m==='ranger')offset=8*Math.sin(a);
   e.x=clamp(e.startX+offset,15,W-15);
   const slow=e.slowUntil>this.time?e.slow:0;
   e.y=Math.min(WALL-e.range,e.y+e.speed*rate*(1-slow)*dt);
  }else{
   e.cooldown-=dt;
   if(e.cooldown<=0){e.cooldown=e.cd;if(e.range>100){this.projectiles.push({owner:'enemy',x:e.x,y:e.y,targetY:WALL,damage:e.damage,speed:240,ttl:2.5,color:'#e88cfa'});}else{this.effect('beam',e.x,e.y,'#ed769b',{x2:e.x,y2:WALL,ttl:.18});this.damageBase(e.damage,e.x)}}
  }
 }
 damageBase(d,x){this.base=Math.max(0,this.base-Math.round(d*.6));this.effect('text',x,WALL-18,'#ff717a',{text:'-'+Math.round(d*.6),ttl:.7});if(this.base<=0)this.state='gameover'}
 step(dt){
  if(this.state!=='playing'||this.paused)return;
  // The UI splits time into 60 Hz steps, and tests may use 20 Hz.
  this.time+=dt;
  this.spawnTimer-=dt;
  if(this.queue.length&&this.spawnTimer<=0&&this.enemies.length<65){this.spawn(this.queue.shift());this.spawnTimer+=this.interval;if(this.spawnTimer<0)this.spawnTimer=0}
  for(const e of this.enemies)if(e.hp>0)this.moveEnemy(e,dt);
  if(this.state==='gameover')return;
  for(const a of this.allies){a.cooldown=Math.max(0,a.cooldown-dt);if(a.cooldown<=0)this.fire(a)}
  for(const p of this.projectiles){
   p.ttl-=dt;if(p.ttl<=0)continue;
   if(p.owner==='enemy'){p.y+=p.speed*dt;if(p.y>=WALL){this.damageBase(p.damage,p.x);p.ttl=0}continue}
   let e=this.enemies.find(x=>x.id===p.target&&x.hp>0);
   if(!e&&p.retarget>0){p.retarget--;e=this.target(p.a,p.stats.range)[0];if(e)p.target=e.id}
   if(!e){p.ttl=0;continue}
   const d=dist(p,e);if(d<=p.speed*dt+5){this.impact(p,e);p.ttl=0}else{p.x+=(e.x-p.x)/d*p.speed*dt;p.y+=(e.y-p.y)/d*p.speed*dt}
  }
  this.projectiles=this.projectiles.filter(p=>p.ttl>0);
  this.enemies=this.enemies.filter(e=>e.hp>0);
  for(const f of this.fx){f.ttl-=dt;if(f.type==='text')f.y-=dt*22}
  this.fx=this.fx.filter(f=>f.ttl>0);
  if(this.state==='playing'&&!this.queue.length&&!this.enemies.length&&!this.projectiles.some(p=>p.owner==='enemy')){
    this.state='reward';this.cards=this.rewards();
  }
 }
 rewards(){
  const available=this.team.filter(i=>!this.recruited.has(i)),eligible=this.allies.filter(a=>a.stage<5&&a.level>=LEVELS[a.stage]);
  const cards=[];
  if(available.length)cards.push({type:'egg',line:this.pick(available)});
  if(eligible.length){
   // Rotate the evolution opportunity among eligible partners instead of letting
   // random rolls repeatedly favor the same one for many consecutive waves.
   const oldest=Math.min(...eligible.map(a=>a.lastEvoOffer||0));
   const candidate=this.pick(eligible.filter(a=>(a.lastEvoOffer||0)===oldest));
   candidate.lastEvoOffer=this.wave;cards.push({type:'evolve',line:candidate.line});
  }
  const pool=[];
  for(const a of this.allies)for(const type of ['damage','cd','range','talent']){
    const s=stats(a);
    if(type==='range'&&s.range>=500||type==='cd'&&s.cd<=.32||type==='talent'&&!talentDescription(a))continue;
    pool.push({type,line:a.line});
  }
  if(this.base<BASE_HP)pool.push({type:'repair'});
  while(cards.length<3&&pool.length){const i=Math.floor(this.rng()*pool.length);cards.push(pool.splice(i,1)[0])}
  if(cards.length===0)cards.push({type:'repair'});
  return cards;
 }
 choose(index){
  if(this.state!=='reward'||!this.cards[index])return false;
  const c=this.cards[index],a=this.allies.find(a=>a.line===c.line);
  if(c.type==='egg')this.addAlly(c.line);
  else if(c.type==='evolve'&&a.stage<5&&a.level>=LEVELS[a.stage]){a.stage++}
  else if(c.type==='repair')this.base=Math.min(BASE_HP,this.base+Math.round(BASE_HP*.08));
  else if(a&&Object.hasOwn(a.up,c.type))a.up[c.type]++;
  else return false;
  this.startWave();return true;
 }
}
