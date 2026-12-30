import {dispersal} from '../rules.js';
import { FORMS } from '../catalog.js';
import { HZ, STAGES } from '../domain.js';
import { MAX_LEVEL, needXP, pathRequirements, paths } from '../progress.js';
import { cardGallery } from '../cards.js';
import { act, bar, btn, esc, fmt, formName, head, icon, single, sprite, pattern, triggers } from './kit.js';
import { face } from './rewards.js';

const forms = Object.values(FORMS);
const members = (s,id) => s.profile.partners.filter(p => p.form === id);
const position = (s,p) => s.profile.partners.indexOf(p) + 1;

// O verso não contém nome, ID, imagem nem atributo da forma não descoberta.
function back() {
  return '<span class="a-back" aria-hidden="true">?</span>';
}

function card(f) {
  return `<span class="a-card a-stage-${f.stage}">
    <strong>${formName(f.id)}</strong>
    <span class="a-art">${sprite(f.id)}<span>${STAGES[f.stage]}</span></span>
  </span>`;
}

function attributes(f) {
  // A ficha e o leque comparam o mesmo intervalo entre ataques do motor.
  const cd = Math.round(f.cd * HZ) / HZ;
  const pairs = [['HP',f.hp],['ATQ',f.attack],['Recarga',fmt(cd)+' s'],['Alcance',f.range]];
  return `<dl class="a-stats" aria-label="Atributos básicos">${pairs.map(([key,value]) =>
    `<div><dt>${key}</dt><dd>${value}</dd></div>`).join('')}</dl>`;
}

function preview(f) {
  return `<section class="a-preview" aria-label="Forma selecionada">
    ${card(f)}
    <div class="a-info">
      <div><strong>${esc(f.type)} · ${esc(f.element)}</strong>
        <p class="mini">${esc(f.role)}</p>
      </div>
      ${attributes(f)}
      ${btn('sheet','Ver ficha',{a:f.id,cls:'primary',aria:'Ver ficha de '+f.name})}
    </div>
  </section>`;
}

function collection(s,v,known,selected) {
  const available = s.profile.eggs.filter(id => known.has(id));
  const filter = available.includes(v.filter) ? v.filter : 'all';
  const pool = forms.filter(f => filter==='all' || f.egg===filter);
  const open = pool.filter(f => known.has(f.id));
  const f = open.find(a => a.id===selected) || open[0];
  const count = known.size + ' de ' + forms.length + ' formas descobertas';
  const options = [btn('filter','Todas',{a:'all',pressed:filter==='all'})];
  for (const id of available) {
    options.push(btn('filter',sprite(id,true),{
      a:id, cls:'a-egg', pressed:filter===id, aria:'Linhagem de '+FORMS[id].name,
    }));
  }
  return `<main class="v-page a-page">
    ${head('Coleção')}
    <p class="a-count">${count}</p>
    <div class="a-book">
      ${preview(f)}
      <section class="a-shelf" aria-label="Álbum de formas">
        <div class="a-filters" role="group" aria-label="Filtrar por Digiovo">${options.join('')}</div>
        <div class="a-grid" role="group" aria-label="${open.length} de ${pool.length} formas descobertas">
          ${open.map(item => `<button type="button" ${act('focus-form',item.id)}
            aria-pressed="${item.id===f.id}" aria-label="${esc(item.name)}, ${STAGES[item.stage]}">
            ${card(item)}</button>`).join('')}
          ${back().repeat(pool.length-open.length)}
        </div>
      </section>
    </div>
  </main>`;
}

function progress(s,f) {
  const current = members(s,f.id);
  return `<div class="a-members">${current.map(p => {
    const need = needXP(p.level,s.profile.rebirths);
    return `<div>
      <div class="a-level">
        <strong>${position(s,p)} · Nível ${p.level}</strong>
        <span>${p.level >= MAX_LEVEL ? 'Máximo' : fmt(p.xp)+' / '+fmt(need)+' XP'}</span>
      </div>${bar(p.level >= MAX_LEVEL ? need : p.xp,need)}
    </div>`;
  }).join('')}</div>`;
}

function tree(f,known) {
  const parents = forms.filter(t => t.next.includes(f.id));
  const left = parents.map(t => known.has(t.id)
    ? `<button type="button" class="a-node" ${act('sheet',t.id)}
         aria-label="Ficha de ${esc(t.name)}">${sprite(t.id)}</button>`
    : '<span class="a-node a-hidden" aria-hidden="true">?</span>');
  const right = f.next.map((id,i) => {
    const shown = known.has(id);
    const label = shown ? FORMS[id].name : 'caminho '+(i+1);
    return `<button type="button" class="a-node${shown ? '' : ' a-hidden'}"
      ${act('node',shown ? id : String(i))} aria-label="Requisitos de ${esc(label)}">
      ${shown ? sprite(id) : '?'}
    </button>`;
  });
  return `<div class="a-tree">
    <div class="a-branches a-before">${left.join('')}</div>
    <span class="a-node a-current" aria-label="${esc(f.name)}" role="img">${sprite(f.id)}</span>
    <div class="a-branches a-after">${right.join('')}</div>
  </div>`;
}

function requirements(s,f,to,known) {
  const target = FORMS[to], shown = known.has(to);
  const header = shown ? formName(to) : 'Forma desconhecida';
  const req = pathRequirements(f.id,to);
  const active = members(s,f.id);
  const lines = active.map(p => paths(s,p.id).find(path => path.to===to));
  const criteria = active.length===1 ? lines[0].criteria : req.criteria.map(text => ({text}));
  return `<section class="a-layer" aria-label="Requisitos de evolução">
    <div class="between">
      <h3>${header}</h3>${single('node','Fechar requisitos','close')}
    </div>
    <div class="a-gate">
      <div>Nível mínimo <b>${req.level}</b></div>
      <div>KP necessários <b>${req.required} de ${req.criteria.length}</b></div>
    </div>
    <ul class="a-criteria">${criteria.map(c => `<li class="${c.met?'a-met':''}">
      ${c.met ? icon('check')+'<span class="sr-only">Cumprido </span>' : ''}${esc(c.text)}
    </li>`).join('')}</ul>
    ${active.map((p,i) => `<div class="a-path">
      <b>Parceiro ${position(s,p)}</b>
      <span>Nível ${p.level} · ${lines[i].kp} / ${req.required} KP</span>
    </div>`).join('')}
    <p class="mini">Cada condição cumprida vale 1 KP. Evolua na base.</p>
    ${shown ? btn('sheet','Ver ficha de '+esc(target.name),{a:to,cls:'quiet'}) : ''}
  </section>`;
}

function gallery(f,run) {
  const options = cardGallery(f.id,run);
  return `<section class="a-layer a-gallery" aria-label="Cartas do golpe">
    <div class="between">
      <div><h3>${esc(f.skill)}</h3><p class="mini">${esc(f.role)}</p></div>
      ${single('gallery','Fechar cartas','close')}
    </div>
    <div class="between">
      <h4>Cartas individuais</h4>
      <span class="a-total">${options.length} cartas <span aria-hidden="true">↔</span></span>
    </div>
    <div class="a-strip" tabindex="0" role="region" aria-label="Cartas individuais, rolagem horizontal">
      ${options.map(d => `<article class="r-face">
        ${face(d.card,d,d.large ? '<span class="a-major">Carta de chefe</span>' : '')}
      </article>`).join('')}
    </div>
  </section>`;
}

function sheet(s,v,known,f) {
  // O nó oculto usa apenas seu índice local. O nome só sai do domínio depois da descoberta.
  const node = f.next.find((id,i) => known.has(id) ? id===v.node : String(i)===v.node);
  const layer = v.gallery ? gallery(f,s.run) : node ? requirements(s,f,node,known) : tree(f,known);
  return `<main class="v-page a-page a-sheet">
    ${head(formName(f.id))}
    <div class="a-sheet-body">
      <section class="a-profile" aria-label="Dados da forma">
        <div class="a-bio">
          ${sprite(f.id)}
          <div><h2>${STAGES[f.stage]}</h2><p>${esc(f.type)} · ${esc(f.element)}</p>
            ${progress(s,f)}
          </div>
        </div>
        <div class="a-base-stats">
          <h3>Atributos básicos</h3>${attributes(f)}
        </div>
        <button type="button" class="a-skill" ${act('gallery',v.gallery?'':'1')} aria-expanded="${!!v.gallery}" aria-controls="a-panel">
          ${icon('spark')}
          <span><strong>${esc(f.skill)}</strong><span>${esc(pattern(f.basico))} · ${esc([triggers(f.basico),dispersal(f,true)].filter(Boolean).join(' • '))}</span></span>
          <span>Cartas</span>
        </button>
        ${f.specials.map(m=>`<div class="a-special">
          ${icon('lightning')}
          <span><strong>${esc(m.nome)}</strong>
          <span>${esc(pattern(m))} · ${fmt(m.power)}× ATQ${['rajada','estrelas'].includes(m.forma)?' no total':''}<br>${esc(triggers(m))}</span></span>
          <span>${m.cost} energia</span>
        </div>`).join('')}
      </section>
      <section class="a-evolution">
        <h2>${v.gallery ? 'Golpe e cartas' : 'Evoluções'}</h2>
        <div class="a-panel" id="a-panel">${layer}</div>
      </section>
    </div>
  </main>`;
}

export function album({s,v}) {
  const known = new Set(s.profile.discovered);
  const id = known.has(v.albumId) ? v.albumId : s.profile.discovered[0];
  return v.sheet ? sheet(s,v,known,FORMS[id]) : collection(s,v,known,id);
}
