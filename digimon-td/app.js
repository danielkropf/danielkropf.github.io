import {Game,talentDescription,currentTalentDescription} from './engine.js';
import {LINES,ENEMIES,STAGES,LEVELS,W,H,WALL,BASE_HP,slug,stats,REQUIRED_XP} from './data.js';
const $=s=>document.querySelector(s),q=id=>document.getElementById(id), menu=q('menu'),battle=q('battle'),overlay=q('overlay'),modal=q('modal-content'),canvas=q('arena'),ctx=canvas.getContext('2d');
let selected=[],game=null,last=0,accum=0,displayState='',lastHud=0,record=0,oldPause=false,modalReturn=null,lineupKey='',infoKey='',rewardSelected=-1,inspectRange=null;
const VIEW_H=550;
const reduceMotion=window.matchMedia('(prefers-reduced-motion: reduce)');
try{record=Number(localStorage.getItem('digimon-td-record'))||0}catch{}
const imgCache=new Map();
function getImage(path){if(!imgCache.has(path)){const img=new Image();img.src=path;imgCache.set(path,img)}return imgCache.get(path)}
const missingSprites=new Set();
const isMissing=name=>missingSprites.has(slug(name));
const spritePath=name=>isMissing(name)?'assets/placeholder.png':'assets/sprites/'+slug(name)+'.png';
const darkEnemies=new Set(['Mokumon','BlackAgumon','Devimon','LadyDevimon','VenomMyotismon']);
const fxNames=['fire','ice','bubble','lightning','plant','water','light','light'];
const iconNames={egg:'egg',evolve:'evolution',damage:'damage',cd:'cooldown',range:'range',talent:'talent',repair:'repair'};
function portrait(name,color,egg=false){return '<span class="portrait" style="--c:'+color+'"><span class="fallback">'+(egg?'◉':name.slice(0,2).toUpperCase())+'</span><img src="'+(egg?'assets/eggs/'+slug(name)+'.png':spritePath(name))+'" alt="" onerror="this.hidden=true" onload="'+(!egg&&isMissing(name)?'this.previousElementSibling.classList.add(\'placeholder-label\')':'this.previousElementSibling.hidden=true')+'"></span>'}
function rewardIcon(type){return '<span class="reward-icon"><img src="assets/icons/'+iconNames[type]+'.png" onerror="this.hidden=true" alt=""></span>'}
function showModal(html){
 if(overlay.hidden)modalReturn=document.activeElement;
 modal.innerHTML=html;const title=modal.querySelector('h2');if(title)title.id='dialog-title';
 overlay.hidden=false;menu.inert=true;battle.inert=true;q('help').inert=true;
 const first=modal.querySelector('button');if(first)first.focus({preventScroll:true})
}
function closeModal(){overlay.hidden=true;inspectRange=null;overlay.classList.remove('inspecting');menu.inert=false;battle.inert=false;q('help').inert=false;
 if(modalReturn?.isConnected&&modalReturn.getClientRects().length)modalReturn.focus({preventScroll:true});modalReturn=null
}
overlay.addEventListener('keydown',e=>{
 if(e.key==='Tab'){
 const buttons=Array.from(modal.querySelectorAll('button:not(:disabled)'));
 const first=buttons[0],last=buttons.at(-1);if(!first)return;
 if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}
 if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}
 }
 if(e.key==='Escape'){const cancel=modal.querySelector('#cancel-quit,#back,#resume');if(cancel){e.preventDefault();cancel.click()}}
});
function updateRecord(){q('record-menu').textContent=record?'Recorde: onda '+record:'Seu recorde aparece aqui.'}
function roster(){
 q('roster').innerHTML=LINES.map(l=>'<button class="partner '+(selected.includes(l.id)?'selected':'')+'" data-line="'+l.id+'" aria-pressed="'+selected.includes(l.id)+'">'+portrait(l.forms[0],l.color)+'<span><strong>'+l.forms[0]+'</strong><small>'+l.role+'</small><small class="form-preview">'+l.forms[2]+' → '+l.forms[5]+'</small></span><span class="check">✓</span></button>').join('');
 q('selected-count').textContent=selected.length+' / 5';q('start').disabled=!selected.length;
 q('selected-count').nextElementSibling.textContent=selected.length===5?'Equipe completa · desmarque para trocar':'Parceiros selecionados';
 q('roster').querySelectorAll('button').forEach(b=>b.onclick=()=>{const i=Number(b.dataset.line);if(selected.includes(i))selected=selected.filter(x=>x!==i);else if(selected.length<5)selected.push(i);roster();q('roster').querySelector('[data-line="'+i+'"]').focus({preventScroll:true})});
}
q('start').onclick=()=>showModal('<div class="eyebrow">EQUIPE / POSIÇÃO CENTRAL</div><h2>Quem começa?</h2><p>O parceiro inicial entra no campo no nível 1. Os demais continuam como reserva.</p><div class="cards">'+selected.map(i=>{const l=LINES[i];return '<button class="card" data-starter="'+i+'">'+portrait(l.forms[0],l.color)+'<span><span class="tag">PARCEIRO</span><h3>'+l.forms[0]+'</h3><small>'+l.role+'</small><small>'+l.forms.slice(1).join(' → ')+'</small></span></button>'}).join('')+'</div><button class="quiet" id="back">Voltar</button>')||null;
modal.addEventListener('click',e=>{const btn=e.target.closest('button');if(!btn)return;if(btn.dataset.starter!=null)start(Number(btn.dataset.starter));if(btn.dataset.card!=null){rewardSelected=Number(btn.dataset.card);modal.querySelectorAll('[data-card]').forEach(b=>{const selected=Number(b.dataset.card)===rewardSelected;b.setAttribute('aria-pressed',String(selected));b.classList.toggle('chosen',selected)});q('confirm-reward').disabled=false;return}
 if(btn.id==='confirm-reward'&&rewardSelected>=0){const c=game.cards[rewardSelected],a=c?.line!=null?game.allies.find(x=>x.line===c.line):null;const previous=a?.stage;
 if(game.choose(rewardSelected)){closeModal();displayState='';let notice='Onda '+game.wave;
 if(c.type==='egg')notice=LINES[c.line].forms[0]+' se juntou à equipe';
 else if(c.type==='evolve')notice=LINES[c.line].forms[previous]+' → '+LINES[c.line].forms[previous+1];
 else if(c.type==='repair')notice='Base reparada';
 else notice=LINES[c.line].forms[a.stage]+' · '+labels[c.type][0];
 toast(notice);hud()}}if(btn.id==='back')closeModal();if(btn.id==='resume'){closeModal();if(game)game.paused=oldPause;hud()}if(btn.id==='restart'){game=null;document.body.classList.remove('in-battle');menu.hidden=false;battle.hidden=true;closeModal();roster();updateRecord();window.scrollTo(0,0);q('roster').querySelector('button')?.focus({preventScroll:true})}if(btn.id==='cancel-quit'){closeModal();game.paused=oldPause;hud()}});
function start(i){game=new Game(selected,i);displayState='';lastHud=0;accum=0;lineupKey='';infoKey='';menu.hidden=true;battle.hidden=false;document.body.classList.add('in-battle');closeModal();window.scrollTo(0,0);q('pause').focus({preventScroll:true});hud();toast('ONDA 1');for(const line of LINES)for(const name of line.forms)getImage(spritePath(name));for(const e of ENEMIES)getImage(spritePath(e.name));for(const name of ['base','wall','pedestal'])getImage('assets/ui/'+name+'.png');for(const name of new Set([...fxNames,'shadow']))getImage('assets/fx/'+name+'.png');}
let toastTimer;
function toast(str){q('toast').textContent=str;clearTimeout(toastTimer);toastTimer=setTimeout(()=>q('toast').textContent='',1300)}
q('pause').onclick=()=>{if(!game||game.state!=='playing')return;game.paused=!game.paused;hud()};
q('speed').onclick=()=>{if(game){game.speed=game.speed===1?2:1;hud()}};
q('quit').onclick=()=>{if(!game)return;oldPause=game.paused;game.paused=true;showModal('<div class="eyebrow">PARTIDA ATUAL</div><h2>Voltar ao menu?</h2><p>O recorde de ondas concluídas é mantido, mas a partida atual será encerrada.</p><button class="primary" id="restart">Encerrar partida</button><button class="quiet" id="cancel-quit">Continuar jogando</button>')};
q('help').onclick=()=>{oldPause=game?.paused||false;if(game)game.paused=true;showModal('<div class="eyebrow">MANUAL</div><h2>Como jogar</h2><ol><li>Monte uma equipe de até cinco Digimon bebê. Escolha quem entra primeiro.</li><li>O combate é automático. Os inimigos avançam pelo topo; os parceiros defendem o muro.</li><li>Todos os parceiros em campo recebem a experiência integral das derrotas.</li><li>Após cada onda, selecione UMA carta: incubar ovo, evoluir, melhorar um golpe ou reparar a base.</li><li>Evoluções exigem níveis 2, 4, 7, 11 e 16. Cada forma mantém apenas um golpe, que preserva os upgrades.</li><li>Se o HP da base zerar, a partida termina.</li></ol><button class="primary" id="resume">Entendi</button>')};
const labels={damage:['Potência','+18% de dano','⬆'],cd:['Cadência','−12% no tempo de recarga','⏱'],range:['Alcance','+10% de alcance de ataque','◎'],talent:['Intensificar talento','Aprimora o efeito especial do golpe','✦'],repair:['Reparo','+36 HP para a base','✚']};
function reward(){
 rewardSelected=-1;record=Math.max(record,game.wave);try{localStorage.setItem('digimon-td-record',record)}catch{}
 const cards=game.cards.map((c,i)=>{
  if(c.type==='repair')return '<button class="card reward-card repair" data-card="'+i+'" aria-pressed="false"><span class="portrait"><span class="fallback">✚</span><img src="assets/icons/repair.png" alt="" onerror="this.hidden=true" onload="this.previousElementSibling.hidden=true"></span><span><span class="tag">Base</span><h3>Reparo</h3><small>HP '+Math.round(game.base)+' → '+Math.min(BASE_HP,Math.round(game.base+Math.round(BASE_HP*.08)))+' / '+BASE_HP+'</small></span></button>';
  const l=LINES[c.line],a=game.allies.find(x=>x.line===c.line);let head,detail,tag,art,extra='';
  if(c.type==='egg'){
    tag='Recrutamento · Nv. 1';head='Digiovo de '+l.forms[0];detail=l.role;
    const st=stats({line:c.line,stage:0,level:1,up:{damage:0,cd:0,range:0,talent:0}});
    extra=st.skill+' · Dano '+Math.round(st.damage)+' · '+st.cd.toFixed(2)+' s';art=portrait(l.forms[0],l.color,true)
  }else if(c.type==='evolve'){
    tag='Digievolução · Nv. '+a.level+' · '+STAGES[a.stage+1];head=l.forms[a.stage]+' → '+l.forms[a.stage+1];
    const st=stats(a),next=stats({...a,stage:a.stage+1});detail=st.skill+' → '+next.skill;
    extra='Dano '+Math.round(st.damage)+' → '+Math.round(next.damage)+' · Mantém melhorias';
    art=portrait(l.forms[a.stage+1],l.color)
  }else{
    tag=STAGES[a.stage]+' · Nv. '+a.level+' · '+l.forms[a.stage];head=labels[c.type][0];art=portrait(l.forms[a.stage],l.color);
    detail=c.type==='talent'?talentDescription(a):labels[c.type][1];
    if(c.type==='damage'||c.type==='cd'||c.type==='range'){
      const st=stats(a),next=stats({...a,up:{...a.up,[c.type]:a.up[c.type]+1}}),k=c.type;
      const fmt=v=>k==='cd'?v.toFixed(2)+' s':Math.round(v);
      detail=fmt(st[k])+' → '+fmt(next[k])+' · '+labels[c.type][1]
    }
    extra=l.skills[a.stage];
  }
  return '<button class="card reward-card '+c.type+'" data-card="'+i+'" aria-pressed="false">'+art+rewardIcon(c.type)+'<span><span class="tag">'+tag+'</span><h3>'+head+'</h3><small>'+detail+'</small>'+(extra?'<small class="reward-extra">'+extra+'</small>':'')+'</span></button>'
 }).join('');
 showModal('<div class="eyebrow">Onda '+game.wave+' concluída</div><h2>Escolha uma recompensa</h2><p>Selecione uma opção e confirme para começar a próxima onda.</p><div class="cards">'+cards+'</div><button class="primary" id="confirm-reward" disabled>Confirmar e continuar</button><p class="reward-status">Base: '+Math.round(game.base)+' / '+BASE_HP+' HP · '+game.allies.length+' em campo</p>');
}
function gameover(){
 showModal('<div class="eyebrow">SINAL PERDIDO</div><h2>A base caiu.</h2><p>Reúna novos parceiros e defenda o Mundo Digital novamente.</p><div class="summary"><div>Ondas concluídas<strong>'+Math.max(0,game.wave-1)+'</strong></div><div>Inimigos abatidos<strong>'+game.kills+'</strong></div></div><button class="primary" id="restart">Nova partida</button>');
}
function hud(){if(!game)return;q('wave').textContent=String(game.wave).padStart(2,'0');q('elite-status').textContent=game.wave%5===0?'Onda elite':'Onda';q('elite-status').classList.toggle('elite',game.wave%5===0);q('health').textContent=Math.round(game.base)+' / '+BASE_HP;q('hp').style.width=100*game.base/BASE_HP+'%';q('wave-progress').textContent=game.waveKills+' de '+game.waveTotal+' derrotados';q('hp').classList.toggle('critical',game.base<BASE_HP*.25);q('speed').textContent=game.speed+'×';q('pause').textContent=game.paused?'▶':'Ⅱ';q('kills').textContent=game.kills+(game.kills===1?' abate':' abates');q('bench').textContent=game.allies.length+' em campo · '+(game.team.length-game.allies.length)+' na reserva';updateFieldInfo();q('pause').setAttribute('aria-label',game.paused?'Continuar':'Pausar');q('pause').setAttribute('aria-pressed',String(game.paused));q('speed').setAttribute('aria-label','Velocidade '+game.speed+' vezes');updateLineup()}
function updateFieldInfo(){
 const threats=game.enemies.reduce((m,e)=>{const k=e.name+' · '+STAGES[e.stage]+(e.elite?' (Elite)':'');m.set(k,(m.get(k)||0)+1);return m},new Map());
 const next=game.allies.map(a=>[a,LINES[a.line],stats(a)]);
 const key=JSON.stringify([game.wave,[...threats],next.map(([a,l,st])=>[st.name,st.skill,a.level]),game.kills]);
 if(key===infoKey)return;infoKey=key;
 q('field-info').innerHTML='<strong>Onda '+game.wave+(game.wave%5===0?' · Elite':'')+'</strong><p>'+game.enemies.length+' em campo · '+game.kills+' abatidos no total</p><p>'+game.queue.length+' por surgir · '+game.waveKills+' de '+game.waveTotal+' derrotados · Recorde: '+record+'</p>'+
 (threats.size?'<ul class="threat-list">'+[...threats].map(([name,count])=>'<li><span>'+name+'</span><b>'+count+'</b></li>').join('')+'</ul>':'<p>Aguardando a chegada da horda.</p>')+
 '<strong>Golpes ativos</strong>'+next.map(([a,l,st])=>'<div class="mission-ally"><span>'+st.name+'</span><small>'+st.skill+'</small><small>'+(a.stage<5?'Evolui no Nv. '+LEVELS[a.stage]:'Forma final')+'</small></div>').join('');
}
function updateLineup(){
 const lineup=q('lineup');
 const key=game.team.map(id=>{const a=game.allies.find(x=>x.line===id);return id+':'+(a?a.stage:'reserve')}).join(',');
 if(key!==lineupKey){
 lineupKey=key;lineup.style.setProperty('--team-count',game.team.length);lineup.dataset.count=String(game.team.length);const active=document.activeElement?.dataset?.inspect;
 lineup.innerHTML=game.team.map(id=>{const l=LINES[id],a=game.allies.find(x=>x.line===id),name=a?l.forms[a.stage]:l.forms[0];return '<button class="ally-card '+(a?'deployed':'reserve')+'" data-inspect="'+id+'">'+portrait(name,l.color,!a)+'<span class="ally-details"><strong>'+name+'</strong><small class="ally-meta">'+(a?'':'Reserva')+'</small><span class="charge-track"><i></i></span><span class="xp-track"><i></i></span></span></button>'}).join('');
 if(active!=null)lineup.querySelector('[data-inspect="'+active+'"]')?.focus({preventScroll:true});
 }
 for(const b of lineup.children){const id=Number(b.dataset.inspect),a=game.allies.find(x=>x.line===id),l=LINES[id];if(!a)continue;const st=stats(a),meta=b.querySelector('.ally-meta');const ready=a.stage<5&&a.level>=LEVELS[a.stage];const str='Nv. '+a.level; if(meta.textContent!==str)meta.textContent=str;b.classList.toggle('evolution-ready',ready);b.setAttribute('aria-label',st.name+', '+STAGES[a.stage]+', nível '+a.level+(ready?', evolução disponível':''));b.title=ready?'Evolução disponível':'Consultar '+st.name;b.querySelector('.xp-track i').style.width=Math.min(100,100*a.xp/REQUIRED_XP(a.level))+'%';b.querySelector('.charge-track i').style.width=Math.max(0,100*(1-a.cooldown/st.cd))+'%';}
}
q('lineup').addEventListener('click',e=>{const b=e.target.closest('[data-inspect]');if(!b||game?.state!=='playing')return;const id=Number(b.dataset.inspect),a=game.allies.find(x=>x.line===id);if(a){inspectAlly(a);return}const l=LINES[id];oldPause=game.paused;game.paused=true;showModal('<div class="eyebrow">Parceiro na reserva</div><h2>'+l.forms[0]+'</h2><div class="card">'+portrait(l.forms[0],l.color,true)+'<span><h3>'+l.role+'</h3><small>Recrutamento por Digiovo</small></span></div><p>Escolha seu Digiovo como recompensa após uma onda para colocar este parceiro em campo.</p><p>'+l.forms.join(' → ')+'</p><button class="primary" id="resume">Continuar</button>')});
function circle(x,y,r,color,stroke){ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);if(color){ctx.fillStyle=color;ctx.fill()}if(stroke){ctx.strokeStyle=stroke;ctx.stroke()}}
function rect(x,y,w,h,color){ctx.fillStyle=color;ctx.fillRect(x,y,w,h)}
function txt(text,x,y,size,color,align='center',weight='700'){ctx.textAlign=align;ctx.font=weight+' '+size+'px system-ui,sans-serif';ctx.fillStyle=color;ctx.fillText(text,x,y)}
function drawImage(path,x,y,w,h){const img=getImage(path);if(img.complete&&img.naturalWidth>0){const scale=Math.min(w/img.naturalWidth,h/img.naturalHeight);const a=img.naturalWidth*scale,b=img.naturalHeight*scale;ctx.drawImage(img,x-a/2,y-b/2,a,b);return true}return false}
function sprite(name,x,y,size,color){ctx.fillStyle='#02091480';ctx.beginPath();ctx.ellipse(x,y+size*.28,size*.38,size*.12,0,0,7);ctx.fill();if(!drawImage(spritePath(name),x,y,size,size)){circle(x,y,size*.28,'#213149',color);txt(name.slice(0,2).toUpperCase(),x,y+3,Math.max(8,size*.23),color)}else if(isMissing(name)){txt(name.slice(0,2).toUpperCase(),x,y+size*.28,Math.max(8,size*.18),'#e8fbff')}}
function render(){
 if(!game)return;ctx.setTransform(canvas.width/W,0,0,canvas.height/VIEW_H,0,0);ctx.clearRect(0,0,W,VIEW_H);
 const arena=getImage('assets/arena.webp');
 if(arena.complete&&arena.naturalWidth)ctx.drawImage(arena,0,0,W,H);
 else{
  const gr=ctx.createLinearGradient(0,0,0,H);gr.addColorStop(0,'#172e3d');gr.addColorStop(1,'#071d2d');ctx.fillStyle=gr;ctx.fillRect(0,0,W,H);
  ctx.strokeStyle='#456c7b33';ctx.lineWidth=.6;for(let x=20;x<W;x+=40){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,WALL);ctx.stroke()}for(let y=25;y<WALL;y+=40){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.stroke()}
 }

 if(inspectRange){ctx.save();ctx.globalAlpha=.65;ctx.setLineDash([7,4]);ctx.lineWidth=2;circle(inspectRange.x,inspectRange.y,inspectRange.r,null,inspectRange.color);ctx.restore()}
 rect(0,WALL-7,W,11,'#071726');rect(0,WALL-7,W,2,'#86e7e3');rect(0,WALL+1,W,2,'#315372');
 rect(0,WALL+4,W,H-WALL-4,'#0b162be8');
 drawImage('assets/ui/base.png',180,WALL-23,54,50);const wallImg=getImage('assets/ui/wall.png');if(wallImg.complete&&wallImg.naturalWidth)for(let x=0;x<W;x+=90)ctx.drawImage(wallImg,x,WALL-12,90,23);
 for(let slot=0;slot<5;slot++){const x=40+slot*70;circle(x,532,26,'#16283e','#36566d');drawImage('assets/ui/pedestal.png',x,540,52,27);const a=game.allies.find(k=>k.slot===slot);if(!a){txt('—',x,537,17,'#587894') ;continue}const st=stats(a),l=LINES[a.line];circle(x,532,26,null,l.color);sprite(st.name,x,516,[46,49,54,60,64,68][a.stage],l.color);}

 for(const e of game.enemies){const size=30+e.stage*8+(e.elite?14:0);if(e.elite)circle(e.x,e.y, size*.52,null,'#ffd977');ctx.shadowColor=darkEnemies.has(e.name)?'#e6f4e2bb':'#bac7d555';ctx.shadowBlur=darkEnemies.has(e.name)?2.5:1;sprite(e.name,e.x,e.y,size,'#d4a7ff');ctx.shadowBlur=0;const ww=Math.min(42,size*.85);rect(e.x-ww/2,e.y-size*.52-4,ww,4,'#140e24');rect(e.x-ww/2,e.y-size*.52-4,ww*Math.max(0,e.hp/e.maxHp),4,e.elite?'#ffd176':'#f27892');if(e.slowUntil>game.time)circle(e.x-size*.28,e.y+size*.3,3,'#9fe9ff');if(e.venom)circle(e.x+size*.28,e.y+size*.3,3,'#86d68a')}
 for(const p of game.projectiles){ctx.shadowColor=p.color;ctx.shadowBlur=reduceMotion.matches?0:4;if(!drawImage('assets/fx/'+(p.owner==='enemy'?'shadow':fxNames[p.line])+'.png',p.x,p.y,17,17))circle(p.x,p.y,p.owner==='enemy'?4:3.4,p.color);ctx.shadowBlur=0}
 for(const f of game.fx){ctx.globalAlpha=Math.min(1,f.ttl*2.5);if(f.type==='text'){txt(f.text,f.x,f.y,9,f.color)}else if(f.type==='beam'){ctx.strokeStyle=f.color;ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(f.x,f.y);ctx.lineTo(f.x2,f.y2);ctx.stroke()}else if(!reduceMotion.matches){ctx.lineWidth=1.5;circle(f.x,f.y,(f.radius||20)*(1.25-f.ttl),null,f.color)}ctx.globalAlpha=1}
 if(game.paused&&game.state==='playing'&&!inspectRange){rect(0,170,W,100,'#081225dd');txt('PAUSADO',W/2,220,23,'#c9fff2');txt('Toque em ▶ para continuar',W/2,239,10,'#b0c7e0')}
}
canvas.onclick=e=>{if(!game||game.state!=='playing')return;const r=canvas.getBoundingClientRect(),x=(e.clientX-r.left)*W/r.width,y=(e.clientY-r.top)*VIEW_H/r.height;if(y<505){const enemy=game.enemies.filter(k=>Math.hypot(k.x-x,k.y-y)<(18+k.stage*3)).sort((a,b)=>Math.hypot(a.x-x,a.y-y)-Math.hypot(b.x-x,b.y-y))[0];if(!enemy)return;inspectEnemy(enemy);return;}if(y>595)return;const a=game.allies.find(a=>Math.abs(a.x-x)<34);if(!a)return;inspectAlly(a)};

function inspectEnemy(enemy){oldPause=game.paused;game.paused=true;showModal('<div class="eyebrow">INIMIGO · '+STAGES[enemy.stage]+(enemy.elite?' · ELITE':'')+'</div><h2>'+enemy.name+'</h2><div class="card">'+portrait(enemy.name,'#d4a7ff')+'<span><span class="tag">GOLPE</span><h3>'+enemy.skill+'</h3><small>Alcance '+enemy.range+' px · '+enemy.cd+' s</small></span></div><div class="summary"><div>HP<strong>'+Math.ceil(enemy.hp)+'/'+enemy.maxHp+'</strong></div><div>Defesa<strong>'+Math.round(enemy.def*100)+'%</strong></div><div>Velocidade<strong>'+Math.round(enemy.speed)+'</strong></div><div>Dano à base<strong>'+Math.round(enemy.damage*.6)+'</strong></div></div><button class="primary" id="resume">Continuar</button>');}
canvas.addEventListener('keydown',e=>{
 if((e.key==='Enter'||e.key===' ')&&game?.state==='playing'){
  e.preventDefault();const enemy=[...game.enemies].sort((a,b)=>b.y-a.y)[0];if(enemy)inspectEnemy(enemy);else toast('Nenhum inimigo em campo')
 }
});
function inspectAlly(a){oldPause=game.paused;game.paused=true;const l=LINES[a.line],s=stats(a);inspectRange={x:a.x,y:a.y,r:s.range,color:l.color};overlay.classList.add('inspecting');showModal('<div class="eyebrow">'+STAGES[a.stage]+' · NÍVEL '+a.level+'</div><h2>'+s.name+'</h2><div class="card">'+portrait(s.name,l.color)+'<span><span class="tag">GOLPE ÚNICO</span><h3>'+s.skill+'</h3><small>'+l.role+'</small></span></div><div class="summary"><div>Dano<strong>'+Math.round(s.damage)+'</strong></div><div>Recarga<strong>'+s.cd.toFixed(2)+'s</strong></div><div>Alcance<strong>'+Math.round(s.range)+'</strong></div><div>XP<strong>'+a.xp+'/'+REQUIRED_XP(a.level)+'</strong></div></div><p>'+ (currentTalentDescription(a)||'Efeito especial ainda indisponível nesta forma.') +'</p><p>Dano por segundo nominal: '+Math.round(s.damage/s.cd)+' (antes de defesa e efeitos especiais).</p><p>'+(a.stage<5?'Próxima forma: '+l.forms[a.stage+1]+' · exige Nv. '+LEVELS[a.stage]+(a.level>=LEVELS[a.stage]?' · Evolução disponível':''):'Evolução máxima atingida.')+'</p><button class="primary" id="resume">Continuar</button>')};
function frame(now){let dt=Math.min(.12,(now-last)/1000||0);last=now;if(game&&!battle.hidden){if(!game.paused&&game.state==='playing'){accum+=dt*game.speed;while(accum>=1/60){game.step(1/60);accum-=1/60;if(game.state!=='playing')break}}else accum=0;if(game.state!==displayState){displayState=game.state;if(game.state==='reward')reward();if(game.state==='gameover')gameover()}render();if(now-lastHud>100){hud();lastHud=now}}requestAnimationFrame(frame)}
roster();updateRecord();
// Prewarm only the battlefield and opening enemies while the player chooses a team.
for(const p of ['assets/arena.webp','assets/ui/base.png','assets/ui/wall.png','assets/ui/pedestal.png',...ENEMIES.slice(0,3).map(e=>spritePath(e.name))])getImage(p);
requestAnimationFrame(frame);
