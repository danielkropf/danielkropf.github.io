import {LINES,ENEMIES,STAGES,slug} from './data.js';
export const TARGETS=['Inimigo mais próximo','Inimigo mais distante','Maior % HP','Menor % HP','Mais HP','Menos HP','Mais rápido'];
export const MAX_TEAM=5, CAP=999, WALL=510;
export const BIOMES={forest:{name:'Floresta Digital',foes:[0,1,2,3,4,5],boss:8,next:['ice','ruins']},ice:{name:'Glaciar de Dados',foes:[3,4,5,6,7,8,10],boss:12,next:['core']},ruins:{name:'Ruínas de Firewall',foes:[4,5,6,8,9,10,11],boss:13,next:['core']},core:{name:'Núcleo Corrompido',foes:[6,7,8,9,10,11,12,14],boss:15,next:[]}};
export const WAVES=3, RECRUIT=[2,4,6,8], TYPES=['Vacina','Vírus','Dados'];
const clone=o=>JSON.parse(JSON.stringify(o)), clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export const SPECIES={};
for(const l of LINES)l.forms.forEach((name,s)=>SPECIES[slug(name)]={id:slug(name),name,line:l.id,stage:s,skill:l.skills[s],role:l.role,color:l.color,element:['Fogo','Gelo','Vento','Eletricidade','Natureza','Água','Luz','Luz'][l.id],type:TYPES[[0,2,2,0,2,2,0,0][l.id]],hp:[95,125,170,245,340,475][s]+l.id*3,attack:Math.round([15,23,36,57,84,126][s]*l.mult),def:Math.round(3+s*3+(l.id%3)),cd:l.cd[s],range:l.range[s],effect:l.effect[s],next:s<5?[slug(l.forms[s+1])]:[]});
for(const [id,name,line,from,stage,skill] of [['darktyrannomon','DarkTyrannomon',0,'agumon',3,'Fire Blast'],['ogremon','Ogremon',1,'gabumon',3,'Pummel Whack']]){
 const original=SPECIES[slug(LINES[line].forms[stage])];
 SPECIES[id]={...original,id,name,skill,type:'Vírus',hp:original.hp+30,attack:original.attack+6,def:original.def+2,cd:original.cd*1.15,next:[slug(LINES[line].forms[stage+1])]};
 SPECIES[from].next.push(id);
}
const babies=LINES.map(l=>slug(l.forms[0]));
export const DEFAULT_UNLOCKS=Object.values(SPECIES).filter(s=>s.line<3&&s.stage<=3&&s.type!=='Vírus').map(s=>s.id);
DEFAULT_UNLOCKS.push('darktyrannomon'); // one available branch for testing, Ogremon starts locked
export const createProfile=()=>({version:1,unlocked:[...new Set(DEFAULT_UNLOCKS)],seen:[],species:{},records:{wave:0,wins:0,runs:0},currency:0,settled:[]});
export function validateProfile(p){if(!p||p.version!==1||!Array.isArray(p.unlocked)||!Array.isArray(p.seen)||!Array.isArray(p.settled)||!p.records||!p.species||!p.unlocked.every(id=>Object.hasOwn(SPECIES,id))||!p.seen.every(id=>Object.hasOwn(SPECIES,id))||!['wave','wins','runs'].every(k=>Number.isFinite(p.records[k])&&p.records[k]>=0)||!Number.isFinite(p.currency)||!Object.entries(p.species).every(([id,v])=>Object.hasOwn(SPECIES,id)&&Number.isFinite(v.xp)&&Number.isFinite(v.level)&&Array.isArray(v.marks)&&v.marks.every(m=>typeof m==='string')))throw Error('Perfil inválido');return p}
export function profileEntry(p,id){return p.species[id]??{xp:0,level:1,marks:[]}}
function mark(p,id,key){let v=p.species[id]??={xp:0,level:1,marks:[]};if(!v.marks.includes(key))v.marks.push(key);}
export function updateUnlocks(p){
 for(const s of Object.values(SPECIES)){
  if(p.unlocked.includes(s.id))continue;
  if(s.stage===0&&p.records.runs>=Math.max(1,s.line-2))p.unlocked.push(s.id);
  else if(s.id==='ogremon'&&profileEntry(p,'gabumon').level>=2)p.unlocked.push(s.id);
  else if(s.stage>0&&Object.values(SPECIES).some(prev=>prev.next.includes(s.id)&&profileEntry(p,prev.id).level>=2))p.unlocked.push(s.id);
 }
}
export const xpNeeded=m=>30+Math.floor(14*m**1.25);
export const matchup=(a,b)=>a===b?1:((TYPES.indexOf(a)+1)%3===TYPES.indexOf(b)?1.12:.88);
export function evolutionConditions(a,id){
 const s=SPECIES[id],threshold=[0,2,4,7,11,16][s.stage];
 const criteria=[['Maturidade adicional',a.maturity>=threshold+1],['Experiência de combate',a.formKills>=Math.max(1,s.stage)],['Vigor',a.hp>=a.maxHp*.35],['Ataque aumentado',a.formUp.attack>0||a.bonus.attack>0],['Defesa aumentada',a.formUp.def>0||a.bonus.def>0]];
 const required=s.stage<=2?1:2;
 return {threshold,required,criteria,kp:criteria.filter(x=>x[1]).length};
}
export function eligible(a,p,id){const c=evolutionConditions(a,id);return (p.unlocked.includes(id)||a.maturity>=c.threshold+6&&a.formKills>=12)&&a.maturity>=c.threshold&&c.kp>=c.required}
export function chooseEvolution(a,p,rand){
 let candidates=SPECIES[a.species].next.filter(id=>eligible(a,p,id)).map(id=>({id,aff:a.affinity[id]||0,kp:evolutionConditions(a,id).kp}));
 candidates.sort((a,b)=>b.aff-a.aff||b.kp-a.kp);
 if(!candidates.length)return null;
 candidates=candidates.filter(c=>c.aff===candidates[0].aff&&c.kp===candidates[0].kp);
 return candidates[Math.floor(rand()*candidates.length)].id;
}
export const stat=a=>{
 const s=SPECIES[a.species],u=a.formUp,b=a.bonus,e=a.equipment?ITEMS[a.equipment]??{}:{};
 return {hp:a.maxHp,attack:s.attack+2*(a.maturity-1)+b.attack+u.attack*5+(e.attack||0)+a.perm.attack,def:s.def+Math.floor((a.maturity-1)/2)+b.def+u.def*2+(e.def||0)+a.perm.def,cd:Math.max(.35,s.cd*(.88**u.cd)*(.97**b.cd)),range:Math.min(500,s.range+u.range*20+b.range),effect:s.effect*(1+.22*u.talent),color:s.color};
};
const emptyUp=()=>({attack:0,def:0,cd:0,range:0,talent:0,hp:0});
export const ITEMS={claw:{name:'Garra reforçada',attack:9,cost:20},shield:{name:'Placa protetora',def:5,cost:20},core:{name:'Núcleo ofensivo',attack:15,cost:36}};
const CARDS=[
 {id:'attack',name:'Força',desc:'+5 ataque nesta forma',inherit:'+3 ataque',add:{attack:3},aff:[3,-1]},
 {id:'def',name:'Resistência',desc:'+2 defesa nesta forma',inherit:'+1 defesa',add:{def:1},aff:[-1,3]},
 {id:'cd',name:'Ritmo',desc:'−12% recarga nesta forma',inherit:'−3% recarga',add:{cd:1},aff:[1,1]},
 {id:'range',name:'Mira',desc:'+20 alcance nesta forma',inherit:'+8 alcance',add:{range:8},aff:[0,2]},
 {id:'talent',name:'Especialização',desc:'+22% efeito da habilidade',inherit:'+2 ataque, +1 defesa',add:{attack:2,def:1},aff:[2,2]},
 {id:'hp',name:'Fôlego',desc:'+15 HP máximo e atual',inherit:'+10 HP máximo',add:{hp:10},aff:[0,2]},
 {id:'heal',name:'Recuperação',desc:'Cura 25% do HP máximo',inherit:'Efeito imediato; sem bônus',add:{},aff:[0,0],global:true},
 {id:'global',name:'Determinação',desc:'+2 ataque nesta e futuras formas',inherit:'Mantém +2 ataque',add:{},aff:[0,0],global:true}, {id:'navigation',name:'Mapa digital',desc:'Escolhe o caminho na próxima bifurcação',inherit:'Benefício da run',add:{},aff:[0,0],global:true}, {id:'veteran',name:'Experiência acumulada',desc:'+5 ataque permanente na run (nível da espécie 2+)',inherit:'Mantém +5 ataque',add:{},aff:[0,0],global:true,minLevel:2}
];
export class Run{
 constructor(profile=createProfile(),seed=Date.now()>>>0){
  this.profile=clone(profile);this.seed=seed>>>0;this.rngState=this.seed;this.id='run-'+this.seed.toString(36)+'-'+Date.now().toString(36);this.team=[];this.fallen=[];this.inventory=[];this.coins=0;this.wave=0;this.biome='forest';this.biomeWave=0;this.route=['forest'];this.endless=false;this.victory=false;this.kills=0;this.phase='egg';this.offers=[];this.replacements=0;this.normalEggs=0;this.routeChoice=false;this.shop=false;this.history=[];this.nextId=1;this.speed=1;this.paused=false;this.time=0;this.enemies=[];this.projectiles=[];this.fx=[];this.eggOffers=this.drawEggs();this.checkpoint=null;this.rev=0;
 }
 rand(){this.rngState=(Math.imul(this.rngState,1664525)+1013904223)>>>0;return this.rngState/4294967296}
 pick(xs){return xs[Math.floor(this.rand()*xs.length)]}
 drawEggs(){const pool=babies.filter(id=>this.profile.unlocked.includes(id));const arr=[];while(arr.length<3){const available=pool.filter(id=>!arr.includes(id));arr.push(this.pick(available.length?available:pool))}return arr}
 add(id){
  if(this.team.length>=MAX_TEAM||!babies.includes(id))return false;
  const s=SPECIES[id],v=profileEntry(this.profile,id),permanent=Math.max(0,v.level-1);
  const a={uid:this.nextId++,species:id,maturity:1,xp:0,maxHp:s.hp+permanent*3,hp:s.hp+permanent*3,perm:{attack:permanent+v.marks.length,def:Math.floor(permanent/2)},bonus:emptyUp(),formUp:emptyUp(),cardHistory:[],affinity:{},pending:0,target:0,cooldown:0,equipment:null,formKills:0,forms:[id],ledger:{[id]:{seconds:0,damage:0,kills:0,healing:0,joinedWave:this.wave}},alive:true};
  this.team.push(a);this.discover(id);return true;
 }
 discover(id){if(!this.profile.seen.includes(id))this.profile.seen.push(id)}
 selectEgg(i){if(!this.eggOffers?.[i]||!['egg','prep'].includes(this.phase))return false;if(!this.add(this.eggOffers[i]))return false;if(this.phase==='egg'){this.phase='prep'}else if(this.replacements>0)this.replacements--;else this.normalEggs=Math.max(0,this.normalEggs-1);this.eggOffers=this.replacements+this.normalEggs>0&&this.team.length<MAX_TEAM?this.drawEggs():null;return true}
 order(uid,dir){if(this.phase!=='prep')return false;let i=this.team.findIndex(a=>a.uid===uid),j=i+dir;if(i<0||j<0||j>=this.team.length)return false;[this.team[i],this.team[j]]=[this.team[j],this.team[i]];return true}
 cycle(uid){const a=this.team.find(a=>a.uid===uid);if(!a)return false;a.target=(a.target+1)%TARGETS.length;return true}
 get hp(){return this.team.reduce((s,a)=>s+a.hp,0)}
 get maxHp(){return this.team.reduce((s,a)=>s+a.maxHp,0)}
 gain(a,xp){if(!a.alive)return;a.xp+=xp;while(a.maturity<CAP&&a.xp>=xpNeeded(a.maturity)){a.xp-=xpNeeded(a.maturity);a.maturity++;a.pending++;a.maxHp+=3;/* max HP increases; no free healing */}}
 kill(e,owner){if(e.dead)return;e.dead=true;this.kills++;this.coins+=e.boss?12:2;for(const a of this.team)this.gain(a,e.xp*.7);if(owner?.alive){this.gain(owner,e.xp*.3);owner.formKills++;owner.ledger[owner.species].kills++}if(e.boss){for(const a of this.team)for(const id of a.forms)mark(this.profile,id,'Chefe: '+e.name)}}
 takeDamage(raw,type=null){let rest=raw;while(rest>0&&this.team.length){let a=this.team[0];const cap=type?Math.max(1,Math.round(rest*matchup(type,SPECIES[a.species].type)-stat(a).def*.3)):rest;const hit=Math.min(a.hp,cap);a.hp-=hit;rest=cap-hit;type=null;if(a.hp<=0){a.alive=false;if(a.equipment)this.inventory.push(a.equipment);a.equipment=null;this.fallen.push(a);this.team.shift();this.replacements++}}if(!this.team.length){this.phase='defeat';this.settle(false)}}
 targets(a){let s=stat(a);let rank=[e=>-e.y,e=>e.y,e=>-e.hp/e.maxHp,e=>e.hp/e.maxHp,e=>-e.hp,e=>e.hp,e=>-e.speed][a.target];return this.enemies.filter(e=>!e.dead&&WALL-e.y<=s.range).sort((x,y)=>rank(x)-rank(y)||x.id-y.id)}
 strike(a,e,power=1){if(!e||e.dead)return;const s=stat(a),sp=SPECIES[a.species];const dealt=Math.min(e.hp,Math.max(1,Math.round(s.attack*power*matchup(sp.type,e.type)*(1-e.def))));e.hp-=dealt;a.ledger[a.species].damage+=dealt;this.fx.push({x:e.x,y:e.y,text:String(dealt),color:sp.color,ttl:.55});if(e.hp<=0)this.kill(e,a)}
 fire(a){let ts=this.targets(a);if(!ts.length)return;let sp=SPECIES[a.species],s=stat(a);a.cooldown=s.cd;const e=ts[0];if(sp.line===2){for(const target of ts.slice(0,Math.ceil(s.effect)))this.projectiles.push({owner:a.uid,target:target.id,x:36+this.team.indexOf(a)*72,y:WALL+24,ttl:2.5})}else this.projectiles.push({owner:a.uid,target:e.id,x:36+this.team.indexOf(a)*72,y:WALL+24,ttl:2.5})}
 impact(a,e){let sp=SPECIES[a.species],s=stat(a);this.strike(a,e);if(sp.line===0||sp.line===5){for(const n of this.enemies)if(n!==e&&!n.dead&&Math.hypot(n.x-e.x,n.y-e.y)<Math.max(8,s.effect))this.strike(a,n,.6)}if(sp.line===1)e.slow=1.5;if(sp.line===3){for(const n of this.enemies.filter(n=>n!==e&&!n.dead&&Math.hypot(n.x-e.x,n.y-e.y)<55).slice(0,Math.max(0,Math.floor(s.effect)-1)))this.strike(a,n,.6)}if(sp.line===4)e.poison={uid:a.uid,t:2,next:.5};if(sp.line===5)e.y=Math.max(0,e.y-s.effect);if(sp.line===7&&sp.stage>=2){let low=this.team.reduce((x,y)=>x.hp/x.maxHp<y.hp/y.maxHp?x:y);let h=Math.min(low.maxHp-low.hp,Math.ceil(s.attack*.15));low.hp+=h;a.ledger[a.species].healing+=h}}
 takeCard(uid,i){if(this.phase!=='prep')return false;const a=this.team.find(a=>a.uid===uid);const c=this.offers.find(o=>o.uid===uid)?.cards[i];if(!a||!c||!a.pending)return false;
  if(c.id==='heal'){let h=Math.min(a.maxHp-a.hp,Math.ceil(a.maxHp*.25));a.hp+=h}else if(c.id==='global')a.bonus.attack+=2;else if(c.id==='veteran')a.bonus.attack+=5;else if(c.id==='navigation')this.routeChoice=true;else{a.formUp[c.id]++;a.cardHistory.push(c.id);if(c.id==='hp'){a.maxHp+=15;a.hp+=15}}
  SPECIES[a.species].next.forEach((id,j)=>{a.affinity[id]=(a.affinity[id]||0)+(c.aff[j%c.aff.length]||0)});a.pending--;this.offers=this.offers.filter(o=>o.uid!==uid);if(a.pending)this.offers.push({uid,cards:this.drawCards(a)});return true;
 }
 drawCards(a){let pool=CARDS.filter(c=>(!c.minLevel||profileEntry(this.profile,a?.species).level>=c.minLevel)&&(c.id!=='navigation'||!this.routeChoice&&this.biome==='forest')),cards=[];while(cards.length<3)cards.push(clone(pool.splice(Math.floor(this.rand()*pool.length),1)[0]));return cards}
 evolve(a){const id=chooseEvolution(a,this.profile,()=>this.rand());if(!id)return false;
  if(!this.profile.unlocked.includes(id))this.profile.unlocked.push(id);const prev=SPECIES[a.species];const oldMax=a.maxHp,oldHp=a.hp;
  for(const key of a.cardHistory){const c=CARDS.find(c=>c.id===key);for(const [k,v] of Object.entries(c.add))a.bonus[k]+=v}
  a.formUp=emptyUp();a.cardHistory=[];a.affinity={};a.species=id;a.formKills=0;a.forms.push(id);a.ledger[id]??={seconds:0,damage:0,kills:0,healing:0,joinedWave:this.wave};this.discover(id);
  const v=profileEntry(this.profile,id);a.perm={attack:Math.max(0,v.level-1)+v.marks.length,def:Math.floor((v.level-1)/2)};a.maxHp=SPECIES[id].hp+3*(a.maturity-1)+a.bonus.hp+Math.max(0,v.level-1)*3;a.hp=clamp(oldHp,1,a.maxHp);this.history.push(prev.name+' → '+SPECIES[id].name);return true;
 }
 reroll(uid=null){if(this.phase!=='prep'||this.coins<8)return false;if(uid===null&&this.eggOffers)this.eggOffers=this.drawEggs();else if(uid!==null){let offer=this.offers.find(o=>o.uid===uid);if(!offer)return false;offer.cards=this.drawCards(this.team.find(a=>a.uid===uid))}else return false;this.coins-=8;return true}
 buy(id){if(!this.shop||this.phase!=='prep')return false;if(id==='heal'){if(this.coins<12)return false;this.coins-=12;for(const a of this.team)a.hp=Math.min(a.maxHp,a.hp+Math.ceil(a.maxHp*.35));return true}if(id==='route'){if(this.coins<18)return false;this.coins-=18;this.routeChoice=true;return true}let item=ITEMS[id];if(!item||this.coins<item.cost)return false;this.coins-=item.cost;this.inventory.push(id);return true}
 equip(uid,index){if(this.phase!=='prep')return false;let a=this.team.find(a=>a.uid===uid);if(!a)return false;if(index===-1){if(!a.equipment)return false;this.inventory.push(a.equipment);a.equipment=null;return true}if(!this.inventory[index])return false;const [item]=this.inventory.splice(index,1);if(a.equipment)this.inventory.push(a.equipment);a.equipment=item;return true}
 finishPrep(route=null){if(this.phase!=='prep'||this.team.some(a=>a.pending)||this.eggOffers)return false;for(const a of this.team)this.evolve(a);if(this.biomeWave>=WAVES){
  const next=BIOMES[this.biome].next;if(!next.length&&!this.endless){this.victory=true;this.phase='victory';for(const a of this.team)for(const id of a.forms)mark(this.profile,id,'Vitória');this.settle(true);return true}
  if(this.endless&&next.length===0)this.biome=this.pick(['forest','ice','ruins']);else if(next.length){this.biome=this.routeChoice&&next.includes(route)?route:this.pick(next)}this.route.push(this.biome);this.biomeWave=0;this.routeChoice=false;
 }this.startWave();return true}
 startWave(){this.phase='battle';this.wave++;this.biomeWave++;this.shop=false;this.offers=[];this.enemies=[];this.projectiles=[];this.fx=[];this.time=0;this.nextSpawn=.25;this.queue=[];const d=BIOMES[this.biome],n=10+Math.min(18,this.wave*2);for(let i=0;i<n;i++){let typ=d.foes[Math.min(d.foes.length-1,Math.floor(this.rand()*Math.min(d.foes.length,2+this.biomeWave+Math.floor(this.wave/3))))];this.queue.push({type:typ,boss:false,x:25+this.rand()*310})}if(this.biomeWave===WAVES)this.queue.push({type:d.boss,boss:true,x:180});this.total=this.queue.length;this.spawnInterval=1.48;for(const a of this.team)a.cooldown=0;this.checkpoint=this.snapshot(false)}
 spawn(q){const d=ENEMIES[q.type];const scale=1+this.wave*.105;const hp=Math.round((q.boss?d.hp*.9+50:d.hp)*scale);this.enemies.push({...d,id:this.nextId++,hp,maxHp:hp,boss:q.boss,damage:d.damage*scale*(q.boss?1.15:.9),speed:d.speed*(q.boss?.8:1),xp:d.xp*(q.boss?2:1),type:TYPES[1+(q.type%2)],x:q.x,baseX:q.x,y:5,age:0,cooldown:d.cd,slow:0,dead:false})}
 step(dt){if(this.phase!=='battle'||this.paused)return;this.time+=dt;this.nextSpawn-=dt;if(this.nextSpawn<=0&&this.queue.length){this.spawn(this.queue.shift());this.nextSpawn+=this.spawnInterval}for(const a of this.team){a.ledger[a.species].seconds+=dt;a.cooldown-=dt;if(a.cooldown<=0)this.fire(a)}
 for(const p of this.projectiles){p.ttl-=dt;if(p.ttl<=0)continue;const a=this.team.find(a=>a.uid===p.owner);let e=this.enemies.find(e=>e.id===p.target&&!e.dead);if(!a){p.ttl=0;continue}if(!e){e=this.targets(a)[0];if(e)p.target=e.id;else{p.ttl=0;continue}}const dx=e.x-p.x,dy=e.y-p.y,dist=Math.hypot(dx,dy);if(dist<=340*dt+6){this.impact(a,e);p.ttl=0}else{p.x+=dx/dist*340*dt;p.y+=dy/dist*340*dt}}
 this.projectiles=this.projectiles.filter(p=>p.ttl>0);for(const e of this.enemies){if(e.dead)continue;e.age+=dt;if(e.poison){const a=this.team.find(a=>a.uid===e.poison.uid);e.poison.next-=dt;if(a&&e.poison.next<=0){this.strike(a,e,.22);e.poison.next+=.5}e.poison.t-=dt;if(e.poison.t<=0)e.poison=null;if(e.dead)continue}e.slow=Math.max(0,e.slow-dt);if(WALL-e.y>e.range){e.y=Math.min(WALL-e.range,e.y+e.speed*(e.slow>0?.65:1)*dt*(e.move==='stop'&&e.age%1.3>.9?0:1));if(e.move!=='straight'&&e.move!=='heavy')e.x=clamp(e.baseX+Math.sin(e.age*(1+e.stage*.3))*Math.min(28,8+e.id%17),12,348)}else{e.cooldown-=dt;if(e.cooldown<=0){e.cooldown=e.cd;this.takeDamage(e.damage,e.type);if(this.phase==='defeat')return}}}
 this.enemies=this.enemies.filter(e=>!e.dead);for(const f of this.fx){f.ttl-=dt;f.y-=dt*20}this.fx=this.fx.filter(f=>f.ttl>0);if(!this.queue.length&&!this.enemies.length)this.endWave();
 }
 endWave(){this.phase='prep';this.shop=this.biomeWave===WAVES;this.coins+=4;this.offers=this.team.filter(a=>a.pending).map(a=>({uid:a.uid,cards:this.drawCards(a)}));if(RECRUIT.includes(this.wave)&&this.team.length+this.replacements<MAX_TEAM)this.normalEggs++;this.replacements=Math.min(this.replacements,MAX_TEAM-this.team.length);this.eggOffers=this.replacements+this.normalEggs>0&&this.team.length<MAX_TEAM?this.drawEggs():null;this.checkpoint=null}
 settle(win){const key=this.id+(win?':win':':end');if(this.profile.settled.includes(key))return;const first=!this.profile.settled.some(x=>x.startsWith(this.id+':'));this.profile.settled.push(key);if(first)this.profile.records.runs++;if(win)this.profile.records.wins++;this.profile.records.wave=Math.max(this.profile.records.wave,this.wave);this.profile.currency+=Math.max(0,Math.floor(this.wave/2)-(this.currencyCredited||0))+(win?10:0);this.currencyCredited=Math.floor(this.wave/2);for(const a of [...this.fallen,...this.team])for(const [id,l] of Object.entries(a.ledger)){let xp=Math.round(l.seconds*.15+l.damage*.02+l.kills*2+l.healing*.05+Math.min(6,this.wave-l.joinedWave+1));let delta=Math.max(0,xp-(l.credited||0));l.credited=xp;let v=this.profile.species[id]??={xp:0,level:1,marks:[]};v.xp+=delta;v.level=1+Math.floor(Math.sqrt(v.xp/30));}updateUnlocks(this.profile)}
 continueEndless(){if(this.phase!=='victory')return false;this.endless=true;this.phase='prep';this.biome=this.pick(['forest','ice','ruins']);this.biomeWave=0;this.route.push(this.biome);this.startWave();return true}
 snapshot(useCheckpoint=true){if(useCheckpoint&&this.phase==='battle'&&this.checkpoint)return clone({...this.checkpoint,rev:this.rev,speed:this.speed});const {checkpoint,projectiles,fx,...rest}=this;return clone({...rest,projectiles:[],fx:[],schema:1})}
 static restore(data){if(!data||data.schema!==1||!Array.isArray(data.team)||data.team.length>5||!Object.hasOwn(BIOMES,data.biome)||!['egg','prep','battle','victory','defeat'].includes(data.phase)||!['wave','biomeWave','coins','kills','rev','rngState','nextId','replacements','normalEggs'].every(k=>Number.isFinite(data[k])&&data[k]>=0)||!Array.isArray(data.route)||!data.route.every(id=>Object.hasOwn(BIOMES,id))||!Array.isArray(data.inventory)||!data.inventory.every(id=>Object.hasOwn(ITEMS,id))||!Array.isArray(data.offers)||!Array.isArray(data.fallen)||!data.team.every(a=>Object.hasOwn(SPECIES,a.species)&&['uid','maturity','xp','maxHp','hp','pending','target','cooldown'].every(k=>Number.isFinite(a[k]))&&a.target>=0&&a.target<TARGETS.length&&a.hp>=0&&a.maxHp>0&&a.hp<=a.maxHp&&(!a.equipment||Object.hasOwn(ITEMS,a.equipment)))||data.eggOffers&&!data.eggOffers.every(id=>babies.includes(id)))throw Error('Salvamento inválido');validateProfile(data.profile);const g=Object.create(Run.prototype);Object.assign(g,clone(data));delete g.schema;g.checkpoint=g.phase==='battle'?clone(data):null;g.paused=false;return g}
}
