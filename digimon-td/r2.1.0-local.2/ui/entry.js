import {BUILD,HZ,SIZE,STARTERS} from '../domain.js';
import {FORMS} from '../catalog.js';
import {BIOMES} from '../campaign.js';
import {act,btn,esc,fmt,formName,head,logo,single,sky,sprite} from './kit.js';

export function checkpoint(s) {
  if(!s)return 'Sem equipe';
  if(s.phase==='rebirth')return 'Escolha dos novos Digiovos';
  if(s.phase==='result')return (s.result.ended?'Encerrada':s.result.won?'Vitória':'Derrota')+' · '+BIOMES[s.result.route.at(-1)].name;
  if(!s.run)return s.profile.rebirths?'Base · Ciclo '+fmt(1+s.profile.rebirths):'Base';
  const r=s.run;
  const step={battle:'Recomeçar onda ',offer:'Carta da onda '}[s.phase];
  return BIOMES[r.biome].name+' · '+step+fmt(r.local)+'/'+BIOMES[r.biome].waves;
}
export function menu({s,storage}) {
  const party=s?s.profile.partners.map(p=>p.form):STARTERS.slice(0,3);
  const primary=s
    ? btn('continue',`<span>Continuar<small>${esc(checkpoint(s))}</small></span>`,{glyph:'play',cls:'primary'})
    : btn('new','Escolher parceiros',{glyph:'play',cls:'primary'});
  const saveLabel=storage?'Local':'Sem gravação';
  return `<main class="home entry-screen">
    <div class="land entry-art">
      ${sky.replace('v-sky','sky')}
      <div class="entry-line" aria-hidden="true">${party.map(id=>'<span>'+sprite(id)+'</span>').join('')}</div>
    </div>
    <header class="entry-top">
      ${btn('save',saveLabel,{glyph:'save',cls:'quiet',aria:'Salvamento · '+saveLabel,attrs:'aria-haspopup="dialog"'})}
      ${single('options','Opções','options')}
    </header>
    <div class="entry-core"><h1>${logo()}</h1>
      <nav class="entry-nav" aria-label="Menu principal">${primary}
        ${s?btn('album','Coleção',{glyph:'book'}):''}
      </nav>
    </div>
    <footer class="entry-foot"><span>Candidata · ${esc(BUILD)}</span><span>Jogo não oficial</span></footer>
  </main>`;
}

function nest(i,egg,active,allowed) {
  const label='Posto '+(i+1)+', '+(egg?FORMS[egg].name:'vazio');
  return `<button type="button" ${act('slot',i)} class="e-nest" aria-label="${esc(label)}" aria-pressed="${active}" ${allowed?'':'disabled'}>
    ${egg?sprite(egg):'<span class="e-empty" aria-hidden="true">+</span>'}
    <span class="e-index">${i+1}</span>
  </button>`;
}
function pick(egg,active,replacing,reborn) {
  const f=FORMS[egg];
  const cd=fmt(Math.round(f.cd*HZ)/HZ);
  const values='Ataque '+f.attack+', recarga de '+cd+' segundos';
  return `<button class="e-pick" type="button" ${act('egg',egg)} data-egg="${esc(egg)}"
    aria-label="${esc((replacing?'Trocar por ':'Escolher ')+f.name+' · '+f.role+(reborn?'':'. '+values))}" ${active?'aria-pressed="true"':''}>
    <span class="e-podium">${sprite(egg,true)}</span>
    <strong>${formName(egg)}</strong>
    <span class="e-role">${esc(f.role)}</span>
    ${reborn?'':'<span class="e-stats"><span>ATQ '+fmt(f.attack)+'</span> <span>'+cd+' s</span></span>'}
  </button>`;
}
export function eggs({s,v}) {
  const reborn=s?.phase==='rebirth';
  const ids=reborn?s.profile.eggs:STARTERS;
  const lineup=reborn?s.draft.eggs:v.eggs;
  const full=lineup.length===SIZE, current=lineup[v.slot];
  const command=reborn?'rebirth':'hatch';
  const label=reborn?'Renascer':full?'Formar equipe':`Escolha ${SIZE-lineup.length} ${lineup.length===4?'Digiovo':'Digiovos'}`;
  const hint=reborn?`Posto ${v.slot+1} · ${formName(s.profile.partners[v.slot].form)}`:
    current?`Posto ${v.slot+1} · ${formName(current)}`:'Pode repetir a espécie.';
  return `<main class="v-page e-page ${reborn?'e-reborn':''}">
    <div class="e-land" aria-hidden="true">${reborn?sky:''}</div>
    ${head(reborn?'Renascimento':'Digiovos','back',single('options','Opções','options'))}
    <div class="e-body">
      <div class="e-roster">
        <h2>${reborn?'Novas linhagens':'Seus parceiros'} <span>${lineup.length}/${SIZE}</span></h2>
        <div class="e-nests" role="group" aria-label="Posições da equipe">
          ${Array.from({length:SIZE},(_,i)=>nest(i,lineup[i],i===v.slot,i<=lineup.length)).join('')}
        </div>
        <p aria-live="polite">${hint}</p>
      </div>
      <div class="e-picks" role="group" aria-label="Digiovos disponíveis">
        ${ids.map(egg=>pick(egg,current===egg,!!current,reborn)).join('')}
      </div>
      <div class="e-accept">
        ${reborn?'<p>Os cinco voltam ao nível 1 e mantêm seus pontos.</p>':''}
        ${btn(command,label,{a:reborn?s.draft.id:'',cls:'primary',glyph:full?'check':'',disabled:!full})}
      </div>
    </div>
  </main>`;
}
