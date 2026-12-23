(function(G){
'use strict';
const root=id=>{id=+id;for(let n=0;n<5;n++){let parent=Object.entries(EVOLUTIONS).find(([k,v])=>Array.isArray(v[1])?v[1].includes(id):v[1]===id);if(!parent)return id;id=+parent[0]}return id};
const cap=s=>s[0].toUpperCase()+s.slice(1).replaceAll('-',' ');
const moveName=n=>MOVE_PT[n]||cap(n);
function mult(type,types){return types.reduce((v,t)=>v*(CHART[type]?.[t]??1),1)}
function stats(p){let b=DEX[p.id].stats,u=p.up||{stats:0,power:0,special:0},f=1+u.stats*.045,L=p.level;return [Math.floor(((2*b[0]+20)*L/100+L+10)*f),...b.slice(1).map(v=>Math.floor(((2*v+20)*L/100+5)*f))]}
function cooldown(p){return Math.max(1.1,3.6-stats(p)[5]/100)}
function moveCD(n){let fixed={'sonic-boom':6,'dragon-rage':8,'seismic-toss':8,'night-shade':8};if(fixed[n])return fixed[n];let m=MOVES[n];return Math.max(3.5,3+(m?.power||35)/18)}
function known(p){let a=DEX[p.id].learn.filter(([n,l])=>l<=p.level&&MOVES[n]);let r=root(p.id);if(r!==p.id) a.push(...DEX[r].learn.filter(([n,l])=>l<=p.level&&MOVES[n]));if(p.up?.special){let s=SPECIAL[DEX[p.id].types[0]];if(MOVES[s])a.push([s,1])}let names=[...new Set([...a.map(x=>x[0]),...(p.learned||[])])].filter(n=>n!=='tackle'&&MOVES[n]&&(MOVES[n].power||MOVES[n].healing||MOVES[n].changes?.some(c=>['attack','defense','special-attack','special-defense','speed'].includes(c.stat.name))||['sleep','paralysis','poison','burn'].includes(MOVES[n].effect)||['dragon-rage','sonic-boom','seismic-toss','night-shade'].includes(n)));for(let fallback of ['growl','harden'])if(names.length<2&&!names.includes(fallback))names.push(fallback);return names}
function autoMoves(p){return known(p).sort((a,b)=>{let score=n=>{let m=MOVES[n];return (m.power||0)*(DEX[p.id].types.includes(m.type)?1.5:1)*(m.accuracy/100)};return score(b)-score(a)}).slice(0,2)}
function make(id,level=5){let p={uid:Math.random().toString(36).slice(2,10),id:+id,level,xp:0,hp:1,up:{stats:0,power:0,special:0},moves:[]};p.learned=known(p);p.moves=autoMoves(p);p.hp=stats(p)[0];return p}
function stage(b,i){let n=b?.[i]||0;return n>=0?(2+n)/2:2/(2-n)}
const basic={name:'tackle',type:'normal',kind:'physical',power:35,accuracy:100};
function expected(a,d,n,bA={},bD={}){let m=n==='basic'?basic:MOVES[n];if(!m)return 0;if(!m.power){if(n==='dragon-rage')return mult(m.type,DEX[d.id].types)?40*(1+(a.up?.power||0)*.07):0;if(n==='sonic-boom')return mult(m.type,DEX[d.id].types)?20*(1+(a.up?.power||0)*.07):0;if(n==='seismic-toss'||n==='night-shade')return mult(m.type,DEX[d.id].types)?a.level*(1+(a.up?.power||0)*.07):0;return 0}let s=stats(a),v=stats(d),physical=m.kind==='physical',at=physical?1:3,de=physical?2:4;return Math.max(1,((2*a.level/5+2)*m.power*s[at]*stage(bA,at)/(v[de]*stage(bD,de))/50+2)*(DEX[a.id].types.includes(m.type)?1.5:1)*mult(m.type,DEX[d.id].types)*(1+(a.up?.power||0)*.07))*(mult(m.type,DEX[d.id].types)===0?0:1)}
function ai(a,d,clock,cd,bA,bD,status=null){
 const choices=['basic',...a.moves.filter(n=>(cd[n]||0)<=clock)];
 const damage=n=>{const m=n==='basic'?basic:MOVES[n];return expected(a,d,n,bA,bD)*m.accuracy/100*(status?.name==='burn'&&m.kind==='physical'&&m.power?.5:1)};
 const ranked=choices.map(n=>({name:n,damage:damage(n)})).sort((a,b)=>b.damage-a.damage);
 if(ranked[0].damage>0)return ranked[0].name;
 const heal=choices.find(n=>n!=='basic'&&MOVES[n].healing>0&&a.hp<stats(a)[0]*.45);
 return heal||ranked[0].name;
}
function journey(index){let c=CAMPAIGN[index];return c.segments.flatMap((s,i)=>Array.from({length:s.count},(_,j)=>({...s,segment:i,step:j,name:s.name,level:s.level+(j%2),id:s.pool?s.pool[j%s.pool.length]:undefined})));}
class Game{
 constructor(state){this.s=state||{version:1,started:false,starter:1,city:0,unlocked:0,badges:[],money:1800,bag:{ball:15,great:0,ultra:0,potion:3},candies:{},party:[],pc:[],seen:[],caught:[],phase:'starter',journey:null,battle:null,pending:null,auto:false,speed:1,log:[],totalWins:0,playtime:0,achievements:[],rng:Math.floor(Math.random()*2147483646)+1};this.s.defeats=this.s.defeats||0;for(let p of [...this.s.party,...this.s.pc])if(!p.learned)p.learned=known(p);this.changed=()=>{};this.event=()=>{};this.dirty=false}
 random(){this.s.rng=(this.s.rng*16807)%2147483647;return (this.s.rng-1)/2147483646}
 msg(t){this.s.log.unshift(t);this.s.log=this.s.log.slice(0,35);this.dirty=true}
 touch(){this.dirty=true;this.changed()}
 start(id){if(this.s.started||![1,4,7].includes(id))return;this.s.started=true;this.s.starter=id;let p=make(id);this.s.party=[p];this.s.caught=[id];this.s.seen=[id];this.s.phase='city';this.msg('Professor Oak: Sua jornada começa agora. Cuide bem do seu Pokémon!');this.touch()}
 active(){let b=this.s.battle;return this.s.party[b?.active||0]}
 healthy(){return this.s.party.findIndex(p=>p.hp>0)}
 rivalId(){return {1:4,4:7,7:1}[this.s.starter]}
 enemyId(id,level){if(id)return id;let r=this.rivalId();return level<16?r:level<36?r+1:r+2}
 startJourney(index=this.s.unlocked,training=false){let s=this.s;if(!['city','boss'].includes(s.phase)||this.healthy()<0)return false;if(!Number.isInteger(index)||index>s.unlocked||index<0||index>=CAMPAIGN.length)return false;training=training||index<s.unlocked;s.journey={index,pos:0,training,returning:false};s.phase='ready';this.msg(training?'Expedição de treino iniciada.':'Rumo a '+CAMPAIGN[index].next+'!');this.touch();return true}
 next(){
  let s=this.s;if(s.phase!=='ready')return false;
  let j=s.journey,enc=journey(j.index);
  if(j.pos>=enc.length){
   if(j.training){this.goHome('Treino concluído. Você voltou ao Centro Pokémon.');return true}
   s.phase='boss';s.checkpoint=j.index;s.auto=false;
   // A final hit can win the route and also faint the last ally to poison or burn.
   const exhausted=this.healthy()<0;
   if(exhausted)this.heal(false);
   this.msg('Você chegou a '+CAMPAIGN[j.index].next+'. '+(exhausted?'A equipe se recuperou no checkpoint.':'Prepare a ordem da equipe para o chefe.'));
   this.touch();return true
  }
  if(this.healthy()<0)return this.returnHome();
  let e={...enc[j.pos]};if(e.pool)e.id=e.pool[Math.floor(this.random()*e.pool.length)];
  this.begin(e);return true
 }
 begin(e,boss=false){let s=this.s;if(this.healthy()<0)return false;let team=(e.team||[e.id]).map(id=>make(this.enemyId(id,e.level),e.level));if(boss&&!e.trainer)for(let p of team){p.up.stats=8;p.hp=stats(p)[0]}s.battle={enemies:team,foe:0,active:this.healthy(),clock:0,nextA:.6,nextE:1.1,cdA:{},cds:{},cdE:{},buffA:{},buffE:{},statusA:null,statusE:null,lock:0,swapLock:false,attack:null,trainer:!!e.trainer,boss,bossIndex:boss?s.journey.index:null,name:e.name,routeLevel:e.level,returning:!!s.journey?.returning,turns:0};for(let p of team)if(!s.seen.includes(p.id))s.seen.push(p.id);s.battle.cds[s.party[s.battle.active].uid]=s.battle.cdA;s.phase='battle';this.msg((e.trainer?'Desafio de ':'Um Pokémon apareceu: ')+(e.trainer?e.name:cap(DEX[team[0].id].name))+'!');this.touch()}
 boss(){let s=this.s;if(s.phase!=='boss')return;let c=CAMPAIGN[s.journey.index];this.begin({name:c.boss,level:c.level,team:c.team,trainer:!c.legend},true)}
 swap(i){let s=this.s,b=s.battle;if(s.phase!=='battle'||!b||b.lock>b.clock||b.swapLock||i===b.active||!s.party[i]?.hp)return false;b.active=i;b.cds=b.cds||{};b.cdA=b.cds[s.party[i].uid]||(b.cds[s.party[i].uid]={});b.buffA={};b.statusA=null;b.swapLock=true;b.nextA=b.clock+cooldown(this.active())*.5;this.msg('Vai, '+cap(DEX[this.active().id].name)+'!');this.touch();return true}
 tick(dt){if(!Number.isFinite(dt)||dt<=0)return;let s=this.s;s.playtime+=dt;if(s.phase!=='battle')return;let b=s.battle;b.cds=b.cds||{};b.cds[this.active().uid]=b.cdA;let target=b.clock+dt;let iterations=0;while(s.phase==='battle'&&b.clock<target&&iterations++<250){let t=Math.min(b.nextA,b.nextE);if(t>target){b.clock=target;break}b.clock=t;if(b.clock<b.lock){if(b.nextA<=b.clock)b.nextA=b.lock;if(b.nextE<=b.clock)b.nextE=b.lock;continue}let side=b.nextA<=b.nextE?'A':'E';this.attack(side);if(s.phase!=='battle')break;if(b.clock>240||b.turns>350){this.msg('Combate prolongado: desgaste acelerado.');this.active().hp=Math.max(0,this.active().hp-5);b.enemies[b.foe].hp=Math.max(0,b.enemies[b.foe].hp-5);this.checkFaint();b.turns=0} }this.dirty=true}
 attack(side){let s=this.s,b=s.battle,a=side==='A'?this.active():b.enemies[b.foe],d=side==='A'?b.enemies[b.foe]:this.active(),other=side==='A'?'E':'A';if(!a||!d)return;let status=b['status'+side];if(status&&status.until>b.clock&&status.name==='sleep'){b['next'+side]=b.clock+cooldown(a);this.msg(cap(DEX[a.id].name)+' está dormindo.');return}if(status&&status.until<=b.clock){b['status'+side]=null;status=null;}let n=ai(a,d,b.clock,b['cd'+side],b['buff'+side],b['buff'+other],status),m=n==='basic'?basic:MOVES[n],hit=this.random()*100<m.accuracy;b.turns++;b.lock=b.clock+.28;b.attack={side,move:n,until:b.lock};if(n!=='basic')b['cd'+side][n]=b.clock+moveCD(n);b['next'+side]=b.clock+Math.max(.6,cooldown(a)/stage(b['buff'+side],5))*(status?.name==='paralysis'?1.5:1);if(side==='A')b.swapLock=false;if(hit){if(m.healing>0){let heal=Math.round(stats(a)[0]*m.healing/100);a.hp=Math.min(stats(a)[0],a.hp+heal);this.msg(cap(DEX[a.id].name)+' usou '+moveName(n)+' e recuperou HP.')}else if(m.power||['dragon-rage','sonic-boom','seismic-toss','night-shade'].includes(n)){let damage=Math.round(expected(a,d,n,b['buff'+side],b['buff'+other])*(.9+this.random()*.1)*(status?.name==='burn'&&m.kind==='physical'&&m.power?.5:1));damage=Math.min(Math.max(0,d.hp),damage);d.hp=Math.max(0,d.hp-damage);if(['absorb','mega-drain','giga-drain','leech-life','drain-punch'].includes(n))a.hp=Math.min(stats(a)[0],a.hp+Math.ceil(damage/2));this.msg(cap(DEX[a.id].name)+' • '+(n==='basic'?'Investida':moveName(n))+' → '+damage+' HP'+(mult(m.type,DEX[d.id].types)>1?' • Super efetivo!':''));if(m.effect&&m.effect!=='none'&&this.random()*100<(m.effectChance||0))b['status'+other]={name:m.effect,until:b.clock+7};}else{let own=['user','users-field','user-and-allies'].includes(m.target),buff=b['buff'+(own?side:other)];for(let ch of m.changes||[]){let i={attack:1,defense:2,'special-attack':3,'special-defense':4,speed:5}[ch.stat.name];if(i)buff[i]=Math.max(-6,Math.min(6,(buff[i]||0)+ch.change))}if(['sleep','paralysis','poison','burn'].includes(m.effect)&&mult(m.type,DEX[d.id].types)>0)b['status'+other]={name:m.effect,until:b.clock+8};this.msg(cap(DEX[a.id].name)+' usou '+moveName(n)+'.')}}else this.msg(cap(DEX[a.id].name)+' errou '+moveName(n)+'.');if(status&&['poison','burn'].includes(status.name))a.hp=Math.max(0,a.hp-Math.max(1,Math.floor(stats(a)[0]/16)));this.event({side,move:n,hit});this.checkFaint()}
 checkFaint(){let s=this.s,b=s.battle;if(!b)return;let foe=b.enemies[b.foe];if(foe.hp<=0){this.msg(cap(DEX[foe.id].name)+' foi derrotado.');this.exp(foe.level,b.trainer);b.foe++;if(b.foe>=b.enemies.length){this.win(foe);return}b.buffE={};b.statusE=null;b.cdE={};b.nextE=b.clock+1;b.nextA=Math.max(b.nextA,b.clock+.5);this.msg('Oponente enviou '+cap(DEX[b.enemies[b.foe].id].name)+'.')}if(this.active()?.hp<=0){let i=this.healthy();if(i<0){this.defeat();return}b.active=i;b.cds=b.cds||{};b.cdA=b.cds[s.party[i].uid]||(b.cds[s.party[i].uid]={});b.nextA=b.clock+cooldown(this.active())*.5;b.buffA={};b.statusA=null;b.swapLock=true;this.msg('Troca automática: '+cap(DEX[this.active().id].name)+'.')}this.touch()}
 exp(level,trainer){for(let p of this.s.party){let amount=Math.round((trainer?18:13)*level*(p.hp>0?1:.6)/(1+Math.max(0,p.level-level-1)*.65));p.xp+=amount;while(p.xp>=this.xpNeed(p)&&p.level<100){p.xp-=this.xpNeed(p);let prev=stats(p)[0];p.level++;p.learned=known(p);p.hp=p.hp>0?Math.min(stats(p)[0],p.hp+(stats(p)[0]-prev)):0;this.msg(cap(DEX[p.id].name)+' chegou ao nível '+p.level+'!');let evo=EVOLUTIONS[p.id];if(evo&&typeof evo[0]==='number'&&p.level>=evo[0])this.evolve(p,evo[1]);let learned=DEX[p.id].learn.filter(([n,l])=>l===p.level&&known(p).includes(n));for(let [n]of learned)this.msg('Novo golpe disponível: '+moveName(n)+'. Equipe-o na cidade.');if(p.moves.length<2)p.moves=autoMoves(p)} }}
 xpNeed(p){return Math.round(34+p.level*14)}
 evolve(p,id){p.learned=known(p);let before=stats(p)[0],old=p.id;p.id=id;p.learned=known(p);p.hp=p.hp>0?Math.max(1,p.hp+stats(p)[0]-before):0;if(!this.s.caught.includes(id))this.s.caught.push(id);if(!this.s.seen.includes(id))this.s.seen.push(id);this.msg(cap(DEX[old].name)+' evoluiu para '+cap(DEX[id].name)+'!');this.touch()}
 win(foe){let s=this.s,b=s.battle;s.totalWins++;let reward=b.boss?500+b.routeLevel*35:b.trainer?100+b.routeLevel*9:20+b.routeLevel*3;s.money+=reward;this.msg('Vitória! +₽'+reward);if(!b.trainer){s.pending={id:foe.id,level:foe.level,boss:b.boss,bossIndex:b.bossIndex,returning:b.returning,attempts:0};s.phase='capture';s.battle=null;this.resolveCapture();return}this.finishBattle(b.boss,b.bossIndex,b.returning)}
 finishBattle(boss,index,returning){let s=this.s;s.battle=null;s.pending=null;if(returning){this.goHome('Você conseguiu retornar ao Centro Pokémon.');return}if(boss){let c=CAMPAIGN[index];if(c.badge&&!s.badges.includes(c.badge))s.badges.push(c.badge);s.unlocked=Math.max(s.unlocked,index+1);s.city=Math.min(s.unlocked,CAMPAIGN.length);s.phase='city';s.checkpoint=null;s.journey=null;s.auto=false;this.heal(false);if(index===6){this.addCapture(131,38);this.msg('Silph Co. agradece o resgate: Lapras se juntou a você!')}if(index===14){s.achievements.push('Campeão de Kanto');this.msg('CAMPEÃO DE KANTO! Seu nome está no Hall da Fama. As expedições lendárias estão abertas.')}else if(index===19){s.achievements.push('Lendas de Kanto');this.msg('Todas as jornadas concluídas! Complete a Pokédex e fortaleça sua equipe.')}else this.msg('Chefe vencido! Próxima parada: '+(CAMPAIGN[s.unlocked]?.city||'Hall da Fama')+'.');}else{s.journey.pos++;s.phase='ready'}this.touch()}
 resolveCapture(){let s=this.s,p=s.pending;if(s.phase!=='capture'||!p)return false;
  const success=this.random()<.5;
  const result={id:p.id,level:p.level,success,duplicate:false};
  if(success)result.duplicate=this.addCapture(p.id,p.level).duplicate;
  else this.msg(cap(DEX[p.id].name)+' escapou! Chance de captura: 50%.');
  this.finishBattle(p.boss,p.bossIndex,p.returning);
  s.captureNotice=result;
  this.touch();return result;
 }
 capture(ball,precision){let s=this.s,p=s.pending;if(s.phase!=='capture'||!p||!['ball','great','ultra'].includes(ball)||!Number.isFinite(precision)||!(s.bag[ball]>0))return false;s.bag[ball]--;p.attempts++;let rate=DEX[p.id].capture/255;let quality=Math.max(0,Math.min(1,precision));let chance=Math.min(.97,(.27+rate*.4)*({ball:1,great:1.5,ultra:2}[ball]||1)*(.45+.85*quality)+Math.min(.2,(p.attempts-1)*.05));let success=this.random()<chance;if(success){this.addCapture(p.id,p.level);this.finishBattle(p.boss,p.bossIndex,p.returning)}else{this.msg('A Poké Ball se abriu! Tente novamente ou siga viagem.');this.touch()}return {success,chance}}
 addCapture(id,level){
  const s=this.s,r=root(id),owned=[...s.party,...s.pc];
  const duplicate=r===133
   ? owned.some(p=>p.id===id)||(id===133&&[134,135,136].every(x=>owned.some(p=>p.id===x)))
   : owned.some(p=>root(p.id)===r);
  if(duplicate){
   s.candies[r]=(s.candies[r]||0)+1;
   this.msg('Linha já registrada: +1 Candy de '+cap(DEX[r].name)+'.');
  }else{
   const p=make(id,level);
   (s.party.length<6?s.party:s.pc).push(p);
   this.msg(cap(DEX[id].name)+' capturado! '+(s.party.includes(p)?'Entrou na equipe.':'Enviado ao PC.'));
  }
  if(!s.seen.includes(id))s.seen.push(id);
  if(!s.caught.includes(id))s.caught.push(id);
  this.touch();
  return {duplicate};
 }
 skipCapture(){let p=this.s.pending;if(p)this.finishBattle(p.boss,p.bossIndex,p.returning)}
 heal(message=true){if(!['city','boss'].includes(this.s.phase))return false;for(let p of this.s.party)p.hp=stats(p)[0];if(message)this.msg('Seus Pokémon estão totalmente recuperados. Até a próxima!');this.touch();return true}
 goHome(message){let s=this.s;s.phase=s.checkpoint===s.unlocked?'boss':'city';s.battle=null;s.pending=null;s.journey=s.phase==='boss'?{index:s.unlocked,pos:journey(s.unlocked).length,training:false,returning:false}:null;s.auto=false;for(let p of s.party)p.hp=stats(p)[0];this.msg(message);this.touch()}
 returnHome(){if(!['ready','battle'].includes(this.s.phase))return false;this.goHome('Você retornou ao último checkpoint. Sua equipe foi recuperada.');return true}
 retreat(){return this.returnHome()}
 defeat(){let s=this.s;s.defeats=(s.defeats||0)+1;s.money=Math.floor(s.money*.9);this.goHome('Sua equipe ficou sem forças. Resgate: 10% do dinheiro. O Centro Pokémon recuperou sua equipe.');this.heal(false)}
 buy(key,count=1){let s=this.s,item=ITEMS[key];if(!['city','boss'].includes(s.phase)||!item||!Number.isInteger(count)||count<1||s.money<item.cost*count)return false;s.money-=item.cost*count;s.bag[key]=(s.bag[key]||0)+count;this.msg('Comprou '+count+' × '+item.name+'.');this.touch();return true}
 potion(uid){let s=this.s,p=[...s.party,...s.pc].find(p=>p.uid===uid);if(!['city','boss'].includes(s.phase)||!p||!s.bag.potion)return false;s.bag.potion--;p.hp=Math.min(stats(p)[0],p.hp+60);this.msg('Poção usada.');this.touch();return true}
 upgrade(uid,type){let s=this.s,p=[...s.party,...s.pc].find(p=>p.uid===uid);if(!['city','boss'].includes(s.phase)||!p||!['stats','power','special'].includes(type))return false;let cost=type==='special'?3:1+Math.floor(p.up[type]/3),r=root(p.id);if((s.candies[r]||0)<cost||p.up[type]>=(type==='special'?1:12))return false;s.candies[r]-=cost;let hp=stats(p)[0];p.up[type]++;p.hp+=stats(p)[0]-hp;this.msg('Candy aplicado em '+cap(DEX[p.id].name)+'. '+(type==='special'?'Golpe especial liberado.':'Melhoria permanente.'));this.touch();return true}
 stone(uid,target){let s=this.s,p=[...s.party,...s.pc].find(p=>p.uid===uid);if(!['city','boss'].includes(s.phase)||!p)return false;let e=EVOLUTIONS[p.id];if(!e||typeof e[0]==='number')return false;let item=e[0];if(item==='branch'){if(![134,135,136].includes(target)||[...s.party,...s.pc].some(x=>x.id===target))return false;item={134:'water',135:'thunder',136:'fire'}[target]}else target=e[1];if(!(s.bag[item]>0))return false;s.bag[item]--;this.evolve(p,target);return true}
 equip(uid,slot,name){let s=this.s,p=[...s.party,...s.pc].find(p=>p.uid===uid);if(!['city','boss'].includes(s.phase)||!p||![0,1].includes(slot)||!known(p).includes(name)||p.moves[1-slot]===name)return false;p.moves[slot]=name;this.touch();return true}
 reorder(i,j){let s=this.s;if(!['city','ready','boss'].includes(s.phase)||!s.party[i]||!s.party[j])return false;[s.party[i],s.party[j]]=[s.party[j],s.party[i]];this.touch();return true}
 pcSwap(uid,slot){let s=this.s;if(!['city','boss'].includes(s.phase)||!Number.isInteger(slot)||slot<0||slot>5)return false;let i=s.pc.findIndex(p=>p.uid===uid);if(i<0)return false;let p=s.pc[i];s.pc.splice(i,1);if(s.party[slot])s.pc.push(s.party[slot]);s.party[slot]=p;s.party=s.party.filter(Boolean);this.touch();return true}
 deposit(uid){let s=this.s;if(!['city','boss'].includes(s.phase)||s.party.length<=1)return false;let i=s.party.findIndex(p=>p.uid===uid);if(i<0)return false;s.pc.push(s.party.splice(i,1)[0]);this.touch();return true}
}
G.Kanto={Game,root,cap,moveName,mult,stats,cooldown,moveCD,known,autoMoves,make,expected,ai,journey};
})(typeof window==='undefined'?globalThis:window);
