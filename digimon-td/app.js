import {Game} from './engine.js';
import {LINES,ENEMIES,STAGES,LEVELS,W,H,WALL,BASE_HP,slug,stats,REQUIRED_XP} from './data.js';
const $=s=>document.querySelector(s),q=id=>document.getElementById(id), menu=q('menu'),battle=q('battle'),overlay=q('overlay'),modal=q('modal-content'),canvas=q('arena'),ctx=canvas.getContext('2d');
let selected=[],game=null,last=0,accum=0,displayState='',lastHud=0,record=0,oldPause=false;
try{record=Number(localStorage.getItem('digimon-td-record'))||0}catch{}
const imgCache=new Map();
function getImage(path){if(!imgCache.has(path)){const img=new Image();img.src=path;imgCache.set(path,img)}return imgCache.get(path)}
const missingSprites=new Set(['botamon','agumon','greymon','metalgreymon','wargreymon','punimon','tsunomon','gabumon','garurumon','weregarurumon','metalgarurumon']);
const isMissing=name=>missingSprites.has(slug(name));
const spritePath=name=>isMissing(name)?'assets/placeholder.png':'assets/sprites/'+slug(name)+'.png';
const fxNames=['fire','ice','bubble','lightning','plant','water','light','light'];
const iconNames={egg:'egg',evolve:'evolution',damage:'damage',cd:'cooldown',range:'range',talent:'talent',repair:'repair'};
function portrait(name,color,egg=false){return '<span class="portrait" style="--c:'+color+'"><span class="fallback">'+(egg?'◉':name.slice(0,2).toUpperCase())+'</span><img src="'+(egg?'assets/eggs/'+slug(name)+'.png':spritePath(name))+'" alt="" onerror="this.hidden=true" onload="'+(!egg&&isMissing(name)?'this.previousElementSibling.classList.add(\'placeholder-label\')':'this.previousElementSibling.hidden=true')+'"></span>'}
function rewardIcon(type){return '<span class="reward-icon"><img src="assets/icons/'+iconNames[type]+'.png" onerror="this.hidden=true" alt=""></span>'}
function showModal(html){modal.innerHTML=html;overlay.hidden=false;const first=modal.querySelector('button');if(first)first.focus({preventScroll:true})}
function closeModal(){overlay.hidden=true}
function updateRecord(){q('record-menu').textContent=record?'Recorde: onda '+record:'Seu recorde aparece aqui.'}
function roster(){
 q('roster').innerHTML=LINES.map(l=>'<button class="partner '+(selected.includes(l.id)?'selected':'')+'" data-line="'+l.id+'" aria-pressed="'+selected.includes(l.id)+'">'+portrait(l.forms[0],l.color)+'<span><strong>'+l.forms[0]+'</strong><small>'+l.role+'</small></span><span class="check">✓</span></button>').join('');
 q('selected-count').textContent=selected.length+' / 5';q('start').disabled=!selected.length;
 q('roster').querySelectorAll('button').forEach(b=>b.onclick=()=>{const i=Number(b.dataset.line);if(selected.includes(i))selected=selected.filter(x=>x!==i);else if(selected.length<5)selected.push(i);roster()});
}
q('start').onclick=()=>showModal('<div class="eyebrow">EQUIPE / POSIÇÃO CENTRAL</div><h2>Quem começa?</h2><p>O parceiro inicial entra no campo no nível 1. Os demais continuam como reserva.</p><div class="cards">'+selected.map(i=>{const l=LINES[i];return '<button class="card" data-starter="'+i+'">'+portrait(l.forms[0],l.color)+'<span><span class="tag">PARCEIRO</span><h3>'+l.forms[0]+'</h3><small>'+l.role+'</small></span></button>'}).join('')+'</div><button class="quiet" id="back">Voltar</button>')||null;
modal.addEventListener('click',e=>{const btn=e.target.closest('button');if(!btn)return;if(btn.dataset.starter!=null)start(Number(btn.dataset.starter));if(btn.dataset.card!=null){if(game.choose(Number(btn.dataset.card))){closeModal();displayState='';toast('ONDA '+game.wave);hud()}}if(btn.id==='back')closeModal();if(btn.id==='resume'){closeModal();if(game)game.paused=oldPause;hud()}if(btn.id==='restart'){game=null;menu.hidden=false;battle.hidden=true;closeModal();roster();updateRecord()}if(btn.id==='cancel-quit'){closeModal();game.paused=oldPause;hud()}});
function start(i){game=new Game(selected,i);displayState='';lastHud=0;accum=0;menu.hidden=true;battle.hidden=false;closeModal();hud();toast('ONDA 1');for(const line of LINES)for(const name of line.forms)getImage(spritePath(name));for(const e of ENEMIES)getImage(spritePath(e.name));for(const name of ['base','wall','pedestal'])getImage('assets/ui/'+name+'.png');for(const name of new Set([...fxNames,'shadow']))getImage('assets/fx/'+name+'.png');}
let toastTimer;
function toast(str){q('toast').textContent=str;clearTimeout(toastTimer);toastTimer=setTimeout(()=>q('toast').textContent='',1300)}
q('pause').onclick=()=>{if(!game||game.state!=='playing')return;game.paused=!game.paused;hud();toast(game.paused?'PAUSADO':'CONTINUAR')};
q('speed').onclick=()=>{if(game){game.speed=game.speed===1?2:1;hud()}};
q('quit').onclick=()=>{if(!game)return;oldPause=game.paused;game.paused=true;showModal('<div class="eyebrow">PARTIDA ATUAL</div><h2>Voltar ao menu?</h2><p>O recorde de ondas concluídas é mantido, mas a partida atual será encerrada.</p><button class="primary" id="restart">Encerrar partida</button><button class="quiet" id="cancel-quit">Continuar jogando</button>')};
q('help').onclick=()=>{oldPause=game?.paused||false;if(game)game.paused=true;showModal('<div class="eyebrow">MANUAL</div><h2>Como jogar</h2><ol><li>Monte uma equipe de até cinco Digimon bebê. Escolha quem entra primeiro.</li><li>O combate é automático. Os inimigos avançam pelo topo; os parceiros defendem o muro.</li><li>Todos os parceiros em campo recebem a experiência integral das derrotas.</li><li>Após cada onda, selecione UMA carta: incubar ovo, evoluir, melhorar um golpe ou reparar a base.</li><li>Evoluções exigem níveis 2, 4, 7, 11 e 16. Cada forma mantém apenas um golpe, que preserva os upgrades.</li><li>Se o HP da base zerar, a partida termina.</li></ol><button class="primary" id="resume">Entendi</button>')};
const labels={damage:['Potência','+18% de dano','⬆'],cd:['Cadência','−12% no tempo de recarga','⏱'],range:['Alcance','+10% de alcance de ataque','◎'],talent:['Intensificar talento','Aprimora o efeito especial do golpe','✦'],repair:['Reparo','+36 HP para a base','✚']};
function reward(){
 record=Math.max(record,game.wave);try{localStorage.setItem('digimon-td-record',record)}catch{}
 const cards=game.cards.map((c,i)=>{
  if(c.type==='repair')return '<button class="card" data-card="'+i+'"><span class="portrait"><span class="fallback">✚</span><img src="assets/icons/repair.png" alt="" onerror="this.hidden=true" onload="this.previousElementSibling.hidden=true"></span><span><span class="tag">BASE</span><h3>Reparo</h3><small>Recupere 36 HP (até 450).</small></span></button>';
  const l=LINES[c.line],a=game.allies.find(x=>x.line===c.line);
  let head,detail,tag,art;
  if(c.type==='egg'){tag='RECRUTAMENTO';head='Digiovo de '+l.forms[0];detail=l.role+' · entra no nível 1';art=portrait(l.forms[0],l.color,true)}
  else if(c.type==='evolve'){tag='DIGIEVOLUÇÃO · Nv. '+LEVELS[a.stage]+'+';head=a.stage<5?l.forms[a.stage]+' → '+l.forms[a.stage+1]:l.forms[a.stage];detail=l.skills[a.stage+1]+' · mantém melhorias';art=portrait(l.forms[a.stage+1],l.color)}
  else{tag='MELHORIA · '+l.forms[a.stage];head=labels[c.type][0];detail=c.type==='talent'?l.role+' · intensifica efeito':labels[c.type][1];art=portrait(l.forms[a.stage],l.color)}
  return '<button class="card" data-card="'+i+'">'+art+rewardIcon(c.type)+'<span><span class="tag">'+tag+'</span><h3>'+head+'</h3><small>'+detail+'</small></span></button>'
 }).join('');
 showModal('<div class="eyebrow">ONDA '+game.wave+' CONCLUÍDA</div><h2>Recompensa digital</h2><p>Escolha uma melhoria. A próxima horda chega assim que você confirmar.</p><div class="cards">'+cards+'</div><p>Base: '+Math.round(game.base)+' / 450 HP · '+game.allies.length+' em campo</p>');
}
function gameover(){
 showModal('<div class="eyebrow">SINAL PERDIDO</div><h2>A base caiu.</h2><p>Reúna novos parceiros e defenda o Mundo Digital novamente.</p><div class="summary"><div>Ondas concluídas<strong>'+Math.max(0,game.wave-1)+'</strong></div><div>Inimigos abatidos<strong>'+game.kills+'</strong></div></div><button class="primary" id="restart">Nova partida</button>');
}
function hud(){if(!game)return;q('wave').textContent=String(game.wave).padStart(2,'0');q('health').textContent=Math.round(game.base)+' / '+BASE_HP;q('hp').style.width=100*game.base/BASE_HP+'%';q('wave-progress').textContent=game.waveKills+' / '+game.waveTotal+' inimigos';q('speed').textContent=game.speed+'×';q('pause').textContent=game.paused?'▶':'Ⅱ';q('kills').textContent=game.kills+' abates';q('bench').textContent=game.allies.length+' em campo · '+(game.team.length-game.allies.length)+' reserva(s)'}
function circle(x,y,r,color,stroke){ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);if(color){ctx.fillStyle=color;ctx.fill()}if(stroke){ctx.strokeStyle=stroke;ctx.stroke()}}
function rect(x,y,w,h,color){ctx.fillStyle=color;ctx.fillRect(x,y,w,h)}
function txt(text,x,y,size,color,align='center',weight='700'){ctx.textAlign=align;ctx.font=weight+' '+size+'px system-ui,sans-serif';ctx.fillStyle=color;ctx.fillText(text,x,y)}
function drawImage(path,x,y,w,h){const img=getImage(path);if(img.complete&&img.naturalWidth>0){const scale=Math.min(w/img.naturalWidth,h/img.naturalHeight);const a=img.naturalWidth*scale,b=img.naturalHeight*scale;ctx.drawImage(img,x-a/2,y-b/2,a,b);return true}return false}
function sprite(name,x,y,size,color){ctx.fillStyle='#02091480';ctx.beginPath();ctx.ellipse(x,y+size*.28,size*.38,size*.12,0,0,7);ctx.fill();if(!drawImage(spritePath(name),x,y,size,size)){circle(x,y,size*.28,'#213149',color);txt(name.slice(0,2).toUpperCase(),x,y+3,Math.max(8,size*.23),color)}else if(isMissing(name)){txt(name.slice(0,2).toUpperCase(),x,y+size*.28,Math.max(8,size*.18),'#e8fbff')}}
function render(){
 if(!game)return;ctx.setTransform(2,0,0,2,0,0);ctx.clearRect(0,0,W,H);
 const arena=getImage('assets/arena.webp');
 if(arena.complete&&arena.naturalWidth)ctx.drawImage(arena,0,0,W,H);
 else{
  const gr=ctx.createLinearGradient(0,0,0,H);gr.addColorStop(0,'#172e3d');gr.addColorStop(1,'#071d2d');ctx.fillStyle=gr;ctx.fillRect(0,0,W,H);
  ctx.strokeStyle='#456c7b33';ctx.lineWidth=.6;for(let x=20;x<W;x+=40){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,WALL);ctx.stroke()}for(let y=25;y<WALL;y+=40){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.stroke()}
 }
 rect(0,0,W,18,'#06101e88');txt('▼  HORDA CORROMPIDA  ▼',W/2,12,8,'#c09fe7');
 rect(0,WALL-7,W,11,'#071726');rect(0,WALL-7,W,2,'#86e7e3');rect(0,WALL+1,W,2,'#315372');
 rect(0,WALL+4,W,H-WALL-4,'#0b162be8');
 drawImage('assets/ui/base.png',180,496,90,50);const wallImg=getImage('assets/ui/wall.png');if(wallImg.complete&&wallImg.naturalWidth)ctx.drawImage(wallImg,0,WALL-12,W,20);
 for(let slot=0;slot<5;slot++){const x=40+slot*70;circle(x,532,26,'#16283e','#36566d');drawImage('assets/ui/pedestal.png',x,542,52,30);const a=game.allies.find(k=>k.slot===slot);if(!a){txt('+',x,538,24,'#587894');txt('RESERVA',x,570,8,'#6d89a5') ;continue}const st=stats(a),l=LINES[a.line];circle(x,532,26,null,l.color);sprite(st.name,x,527,53,l.color);txt('Nv. '+a.level,x,562,10,'#f7fffe');txt(st.name.length>14?st.name.slice(0,13)+'…':st.name,x,576,8,l.color);rect(x-23,583,46,3,'#24384c');rect(x-23,583,46*Math.min(1,a.xp/REQUIRED_XP(a.level)),3,l.color);rect(x-23,589,46,2,'#273348');rect(x-23,589,46*(1-a.cooldown/st.cd),2,'#85f8ea')}
 txt('PARCEIROS EM CAMPO',W/2,611,9,'#8ba9c7');txt('TOQUE EM UM PARCEIRO PARA VER SEU GOLPE',W/2,625,8,'#6e8ba8');
 for(const e of game.enemies){const size=26+e.stage*7+(e.elite?12:0);if(e.elite)circle(e.x,e.y, size*.52,null,'#ffd977');sprite(e.name,e.x,e.y,size,'#d4a7ff');const ww=Math.min(42,size*.85);rect(e.x-ww/2,e.y-size*.52-4,ww,4,'#140e24');rect(e.x-ww/2,e.y-size*.52-4,ww*Math.max(0,e.hp/e.maxHp),4,e.elite?'#ffd176':'#f27892');if(e.slowUntil>game.time)circle(e.x-size*.28,e.y+size*.3,3,'#9fe9ff');if(e.venom)circle(e.x+size*.28,e.y+size*.3,3,'#86d68a')}
 for(const p of game.projectiles){ctx.shadowColor=p.color;ctx.shadowBlur=8;if(!drawImage('assets/fx/'+(p.owner==='enemy'?'shadow':fxNames[p.line])+'.png',p.x,p.y,17,17))circle(p.x,p.y,p.owner==='enemy'?4:3.4,p.color);ctx.shadowBlur=0}
 for(const f of game.fx){ctx.globalAlpha=Math.min(1,f.ttl*2.5);if(f.type==='text'){txt(f.text,f.x,f.y,9,f.color)}else if(f.type==='beam'){ctx.strokeStyle=f.color;ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(f.x,f.y);ctx.lineTo(f.x2,f.y2);ctx.stroke()}else{ctx.lineWidth=1.5;circle(f.x,f.y,(f.radius||20)*(1.25-f.ttl),null,f.color)}ctx.globalAlpha=1}
 if(game.paused&&game.state==='playing'){rect(0,170,W,100,'#081225aa');txt('PAUSADO',W/2,220,23,'#c9fff2');txt('Toque em ▶ para continuar',W/2,239,10,'#b0c7e0')}
}
canvas.onclick=e=>{if(!game||game.state!=='playing')return;const r=canvas.getBoundingClientRect(),x=(e.clientX-r.left)*W/r.width,y=(e.clientY-r.top)*H/r.height;if(y<505){const enemy=game.enemies.filter(k=>Math.hypot(k.x-x,k.y-y)<(18+k.stage*3)).sort((a,b)=>Math.hypot(a.x-x,a.y-y)-Math.hypot(b.x-x,b.y-y))[0];if(!enemy)return;oldPause=game.paused;game.paused=true;showModal('<div class="eyebrow">INIMIGO · '+STAGES[enemy.stage]+'</div><h2>'+enemy.name+'</h2><div class="card">'+portrait(enemy.name,'#d4a7ff')+'<span><span class="tag">GOLPE</span><h3>'+enemy.skill+'</h3><small>Alcance '+enemy.range+' px · '+enemy.cd+' s</small></span></div><div class="summary"><div>HP<strong>'+Math.ceil(enemy.hp)+'/'+enemy.maxHp+'</strong></div><div>Defesa<strong>'+Math.round(enemy.def*100)+'%</strong></div><div>Velocidade<strong>'+Math.round(enemy.speed)+'</strong></div><div>Dano à base<strong>'+Math.round(enemy.damage*.6)+'</strong></div></div><button class="primary" id="resume">Continuar</button>');return;}if(y>595)return;const a=game.allies.find(a=>Math.abs(a.x-x)<34);if(!a)return;oldPause=game.paused;game.paused=true;const l=LINES[a.line],s=stats(a);showModal('<div class="eyebrow">'+STAGES[a.stage]+' · NÍVEL '+a.level+'</div><h2>'+s.name+'</h2><div class="card">'+portrait(s.name,l.color)+'<span><span class="tag">GOLPE ÚNICO</span><h3>'+s.skill+'</h3><small>'+l.role+'</small></span></div><div class="summary"><div>Dano<strong>'+Math.round(s.damage)+'</strong></div><div>Recarga<strong>'+s.cd.toFixed(2)+'s</strong></div><div>Alcance<strong>'+Math.round(s.range)+'</strong></div><div>XP<strong>'+a.xp+'/'+REQUIRED_XP(a.level)+'</strong></div></div><p>'+(a.stage<5?'Próxima forma: '+l.forms[a.stage+1]+' · exige Nv. '+LEVELS[a.stage]:'Evolução máxima atingida.')+'</p><button class="primary" id="resume">Continuar</button>')};
function frame(now){let dt=Math.min(.12,(now-last)/1000||0);last=now;if(game&&!battle.hidden){if(!game.paused&&game.state==='playing'){accum+=dt*game.speed;while(accum>=1/60){game.step(1/60);accum-=1/60;if(game.state!=='playing')break}}else accum=0;if(game.state!==displayState){displayState=game.state;if(game.state==='reward')reward();if(game.state==='gameover')gameover()}render();if(now-lastHud>100){hud();lastHud=now}}requestAnimationFrame(frame)}
roster();updateRecord();requestAnimationFrame(frame);
