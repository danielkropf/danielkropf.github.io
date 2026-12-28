// As consultas mantêm apenas estado de apresentação. Nenhum filtro, seleção ou foco vai para o perfil.
import * as E from '../engine-v3.js';
import { STAGES } from '../data.js';
import {
  esc, name, plain, localized, format, signed, duration, count, groupedCount, icon, flag, btn, square,
  bar, metric, coin, coinLabel, sprite, slot, itemOf,
} from './base.js?v=0.3.5';
import { catalogCard } from './cartas.js?v=0.3.5';

const { SPECIES, BIOMES, profileEntry } = E;
const forms = Object.values(SPECIES);
const seen = (p, id) => p.seen.includes(id);
const free = (p, id) => p.unlocked.includes(id);
const visible = (p, id) => seen(p, id) || free(p, id);

export function goal(p) {
  const g = E.eggGoal(p);
  const objective = g.next
    ? 'Digiovo · Conclua a ' + esc(BIOMES[E.START_BIOME].name) + ' · ' + format(g.clears) + '/' + format(g.target)
    : 'Todos os Digiovos liberados';
  return `<p class="album-goal">${icon(g.next ? 'spark' : 'check')}<span>${objective}</span></p>`;
}

// Na comparação de saves, a aventura mantém os seus dados de referência.
// Só os valores diferentes do perfil precisam de espaço adicional.
export function collectionChanges(p, other, hasRun) {
  const facts = [
    hasRun &&
      p.unlocked.length !== other.unlocked.length &&
      groupedCount(p.unlocked.length, 'espécie liberada', 'espécies liberadas'),
    p.seen.length !== other.seen.length && groupedCount(p.seen.length, 'descoberta'),
    p.currency !== other.currency && coinLabel(p.currency, 'permanent', groupedCount),
    hasRun && p.records.wins !== other.records.wins && groupedCount(p.records.wins, 'vitória'),
    p.records.wave !== other.records.wave && 'Recorde · Onda&nbsp;' + format(p.records.wave),
    p.records.runs !== other.records.runs && groupedCount(p.records.runs, 'aventura'),
    (p.firstBiomeClears ?? 0) !== (other.firstBiomeClears ?? 0) &&
      'Floresta Digital · ' + groupedCount(p.firstBiomeClears ?? 0, 'conclusão', 'conclusões'),
  ].filter(Boolean);
  const changed = [];
  const ids = new Set([...Object.keys(p.species), ...Object.keys(other.species)]);
  for (const id of ids) {
    if (!p.seen.includes(id) && !p.unlocked.includes(id)) continue;
    const a = profileEntry(p, id),
      b = profileEntry(other, id);
    if (a.level === b.level && a.xp === b.xp && JSON.stringify(a.marks) === JSON.stringify(b.marks)) continue;
    changed.push(
      `<li>${name(id)} · Nível&nbsp;${format(a.level)} · ${format(a.xp)}&nbsp;XP · ${groupedCount(a.marks.length, 'marco')}</li>`,
    );
  }
  const summary = facts.length ? '<span class="mini">' + facts.join(' · ') + '</span>' : '';
  return (
    summary +
    (changed.length
      ? '<details><summary>Progresso por espécie</summary><ul class="mini">' + changed.join('') + '</ul></details>'
      : '')
  );
}

// Cada chefe distinto e a vitória podem dar um marco. Manter também os marcos de perfis anteriores.
const bosses = new Map(Object.values(BIOMES).map(({ boss }) => {
  const foe = E.ENEMY_CATALOG[E.enemyIdFor(boss)];
  return ['Chefe: ' + foe.name, foe.id];
}));
const milestones = [...bosses.keys(), 'Vitória'];
export function earnedBadge(mark) {
  const art = bosses.has(mark) ? sprite(bosses.get(mark)) : icon(mark === 'Vitória' ? 'trophy' : 'star');
  return `<span class="badge-slot earned" role="img" aria-label="${esc(mark)}" title="${esc(mark)}">${art}</span>`;
}
function badges(marks, preview = false) {
  const slots = [...new Set([...milestones, ...marks])];
  const total = format(marks.length) + ' / ' + format(slots.length);
  const icons = slots.map((m) => {
    if (!marks.includes(m)) return '<span class="badge-slot" aria-hidden="true">?</span>';
    return earnedBadge(m);
  }).join('');
  return `<div class="album-badges">
    <div class="${preview ? 'between' : 'sr-only'}"><b>Insígnias</b> <span>${total}</span></div>
    <div class="badge-line">${icons}</div>
  </div>`;
}

function historyPanel(p) {
  const entries = p.history?.slice(0, 10) || [];
  if (!entries.length) return '<p class="mini">Nenhuma aventura concluída.</p>';
  const title = { victory: 'Vitória', defeat: 'Derrota', abandon: 'Encerrada' };
  const lines = entries.map((h) => {
    const route = h.route.map((id) => esc(BIOMES[id]?.name)).join(' → ');
    const outcome = h.endless && h.win ? 'Vitória · Endless · ' + title[h.reason] : title[h.reason];
    const total = Math.max(0, Math.floor(h.seconds));
    const time = format(Math.floor(total / 60)) + '&nbsp;min ' + String(total % 60).padStart(2, '0') + '&nbsp;s';
    return `<li>
      <div class="between"><strong>${esc(outcome)}</strong><b>Onda&nbsp;${format(h.wave)}</b></div>
      <p class="mini">${groupedCount(h.kills, 'abate')} · ${time} de combate</p>
      <p class="mini">${route}</p>
    </li>`;
  }).join('');
  return `<details open><summary>Últimas aventuras</summary><ol>${lines}</ol></details>`;
}
export function records(p) {
  return `<h2>Recordes</h2>
    <section class="album-records">
      <div class="metrics">${metric('Melhor onda', format(p.records.wave))}${metric('Vitórias', format(p.records.wins))}${metric('Aventuras', format(p.records.runs))}</div>
      <div class="between">${flag('Moedas permanentes', 'coin', 'gold')}<b>${format(p.currency)}</b></div>
      ${historyPanel(p)}
    </section>`;
}

const stat = (label, value) => `<div><dt>${label}</dt><dd>${value}</dd></div>`;
function stats(v, ally, skill = false) {
  const hp = ally ? format(Math.ceil(ally.hp)) + ' / ' + format(ally.maxHp) : format(v.hp);
  const label = skill ? 'Atributos do golpe' : ally ? 'Atributos na aventura' : 'Atributos base da espécie';
  return `<dl class="album-stats" aria-label="${label}">
    ${skill ? '' : stat('HP', hp)}${stat('ATQ', format(v.attack))}${skill ? '' : stat('DEF', format(v.def))}
    ${stat('Recarga', duration(v.cd))}${stat('Alcance', format(v.range))}
  </dl>`;
}
const status = (p, id) => seen(p, id) ? (free(p, id) ? 'Descoberta · Liberada' : 'Descoberta · Bloqueada') : 'Liberada · Sem uso';
const stage = (s) => esc(STAGES[s.stage]);
// Nos títulos estreitos, permitir a quebra antes do sufixo sem abreviar o nome.
const compactName = (id) => name(id).replace(/mon$/, '<wbr>mon');

function cardArt(p, s) {
  const v = profileEntry(p, s.id);
  return `<span class="album-caption${s.name.length > 8 ? ' long-name' : ''}"><strong>${compactName(s.id)}</strong>${icon(seen(p, s.id) ? 'star' : 'check')}</span>
    <span class="album-art">${sprite(s.id)}<span>${stage(s)}</span></span>
    <span class="album-caption"><span>Nv.&nbsp;${format(v.level)}</span>
      <span class="mark-count"><span aria-hidden="true">◆</span> ${format(v.marks.length)}<span class="sr-only"> ${v.marks.length === 1 ? 'insígnia' : 'insígnias'}</span></span>
    </span>`;
}
const back = '<span class="card-back" aria-hidden="true">?</span><span class="sr-only">Desconhecida</span>';
function tile(p, s, selected) {
  const attrs = s
    ? `class="digi-card album-card species" data-stage-id="${s.stage}" data-id="${esc(s.id)}"`
    : 'class="digi-card album-card unknown"';
  return `<button type="button" ${attrs} aria-pressed="${selected}" tabindex="${selected ? 0 : -1}">
    ${s ? cardArt(p, s) + '<span class="sr-only">' + status(p, s.id) + '</span>' : back}
  </button>`;
}
function preview(p, s) {
  if (s === undefined) return '';
  if (!s) return `<div class="digi-card album-card">${back}</div>
    <div class="preview-info"><h2>Forma desconhecida</h2>
      <p class="mini">Jogue para descobrir novas formas.</p></div>`;
  return `<div class="digi-card album-card" data-stage-id="${s.stage}">${cardArt(p, s)}</div>
    <div class="preview-info">
      <div class="preview-type"><b>${esc(s.type)} · ${esc(s.element)}</b><span>${status(p, s.id)}</span></div>
      ${stats(s)}${badges(profileEntry(p, s.id).marks, true)}
      ${btn('species', 'Ver ficha', '', 'primary', `aria-haspopup="dialog" aria-label="Ver ficha de ${plain(s.id)}" data-id="${esc(s.id)}"`)}
    </div>`;
}

// Primeiro retirar os dados secretos. Os versos não têm espécie, estágio, chave de ordenação ou nome pesquisável.
function catalog(p, filter, stage, sort, query) {
  let known = forms.filter((s) => visible(p, s.id));
  const hidden = forms.length - known.length;
  if (filter === 'unknown') known = [];
  if (filter === 'seen' || filter === 'unlocked') known = known.filter((s) => p[filter].includes(s.id));
  if (stage !== '') known = known.filter((s) => s.stage === Number(stage));
  const text = query.trim().toLocaleLowerCase('pt-BR');
  if (text) known = known.filter((s) => s.name.toLocaleLowerCase('pt-BR').includes(text));
  const compare = {
    default: (a, b) => Number(seen(p, b.id)) - Number(seen(p, a.id)),
    name: (a, b) => a.name.localeCompare(b.name, 'pt-BR'),
    level: (a, b) => profileEntry(p, b.id).level - profileEntry(p, a.id).level,
    marks: (a, b) => profileEntry(p, b.id).marks.length - profileEntry(p, a.id).marks.length,
    stage: (a, b) => a.stage - b.stage,
  };
  known.sort(compare[sort]);
  return !text && stage === '' && ['all', 'unknown'].includes(filter) ? known.concat(Array(hidden).fill(null)) : known;
}
const filters = [['all', 'Descoberta'], ['seen', 'Descobertas'], ['unlocked', 'Liberadas'], ['unknown', 'Ocultas']];
const order = [['default', 'Ordem'], ['name', 'Nome'], ['level', 'Maior nível'], ['marks', 'Marcos'], ['stage', 'Estágio']];
function picker(key, label, options, selected) {
  const items = options.map(([value, text]) => {
    const filter = key === 'discovery' ? ' data-filter="' + value + '"' : '';
    const option = value === 'all' ? 'Todas' : value === '' ? 'Todos' : value === 'default' ? 'Padrão' : text;
    return `<option value="${value}"${filter}${value === selected ? ' selected' : ''}>${esc(option)}</option>`;
  }).join('');
  return `<label class="album-picker">
    <span aria-hidden="true">${esc(options.find(([value]) => value === selected)?.[1])}</span>
    <select aria-label="${label}" data-${key} data-label="${esc(options[0][1])}">${items}</select></label>`;
}
function rows(p, list, selected, filter) {
  if (list.length) return list.map((s, i) => tile(p, s, i === selected)).join('');
  const empty = filter === 'seen' && !p.seen.length ? 'Escolha seu primeiro Digiovo.' : 'Nenhuma forma encontrada.';
  return `<p class="notice">${empty}</p><button class="btn quiet" type="button" data-clear-filters>Limpar filtros</button>`;
}
export function shelf(p, filter = 'all') {
  const list = catalog(p, filter, '', 'default', '');
  return `<div class="shelf-head" role="group" aria-label="Filtrar formas">
      ${picker('stage', 'Estágio', [['', 'Estágio'], ...STAGES.map((label, i) => [String(i), label])], '')}
      ${picker('discovery', 'Descoberta', filters, filter)}
      ${picker('sort', 'Ordenação', order, 'default')}
      <button type="button" class="btn square quiet" data-search-toggle aria-expanded="false"
        aria-controls="albumSearch" aria-label="Buscar por nome"><span class="magnifier" aria-hidden="true"></span></button>
      <input hidden id="albumSearch" type="search" aria-label="Buscar forma conhecida" placeholder="Nome da forma" autocomplete="off">
      <span role="status" class="sr-only" data-result-count>${count(list.length, 'forma')}</span>
    </div>
    <div class="shelf" role="group" aria-label="Cartas da coleção" aria-describedby="albumKeys">
      ${rows(p, list, 0, filter)}
    </div>
    <span class="sr-only" id="albumKeys">Use as setas para selecionar uma carta e Enter para abrir a ficha.</span>`;
}
export function collection(p, inRun) {
  const list = catalog(p, 'all', '', 'default', '');
  const context = inRun === 'battle' ? ' · Combate em pausa' : '';
  return `<div class="world album-world"><div class="page">
    <header class="album-head">
      ${inRun ? square('back-to-run', 'Voltar à aventura', 'back', '', 'quiet') : square('menu', 'Voltar ao menu', 'back', 'id="home"', 'quiet')}
      <div><h1>Coleção</h1>
        <p>${p.unlocked.length} / ${forms.length} liberadas · ${count(p.seen.length, 'descoberta')}${context}</p>
      </div>
      ${coin(p.currency, 'permanent')}
      ${square('records', 'Recordes', 'trophy', 'aria-haspopup="dialog"', 'quiet')}
    </header>
    <div class="album">
      <aside aria-label="Prévia da carta"><div class="album-preview">${preview(p, list[0])}</div>${goal(p)}</aside>
      <section id="prateleira" aria-label="Formas da coleção">${shelf(p)}</section>
    </div>
  </div></div>`;
}

export function bindCollection(root, p) {
  const album = root.querySelector('.album');
  if (!album) return;
  const find = (selector) => album.querySelector(selector);
  const grid = find('.shelf'), focus = find('.album-preview');
  const discovery = find('[data-discovery]'), stage = find('[data-stage]'), sort = find('[data-sort]');
  const search = find('#albumSearch'), toggle = find('[data-search-toggle]');
  const active = () => grid.querySelector('[aria-pressed=true]');
  function select(card) {
    const previous = active();
    if (card === previous) return;
    previous.tabIndex = -1;
    previous.setAttribute('aria-pressed', 'false');
    card.tabIndex = 0;
    card.setAttribute('aria-pressed', 'true');
    focus.innerHTML = preview(p, card.dataset.id ? SPECIES[card.dataset.id] : null);
  }
  function update() {
    const list = catalog(p, discovery.value, stage.value, sort.value, search.value);
    const id = active()?.dataset.id;
    const i = id ? Math.max(0, list.findIndex((s) => s?.id === id)) : 0;
    for (const control of [discovery, stage, sort]) {
      control.previousElementSibling.textContent = control.selectedIndex ? control.selectedOptions[0].textContent : control.dataset.label;
    }
    grid.innerHTML = rows(p, list, i, discovery.value);
    grid.scrollTop = 0;
    if (i && active().offsetTop + active().offsetHeight > grid.clientHeight) grid.scrollTop = active().offsetTop;
    find('[data-result-count]').textContent = count(list.length, 'forma');
    focus.innerHTML = preview(p, list[i]);
  }
  function searchOpen(open) {
    search.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Fechar e limpar busca' : 'Buscar por nome');
    if (!open) {
      search.value = '';
      update();
    }
    (open ? search : toggle).focus();
  }
  for (const control of [discovery, stage, sort]) control.addEventListener('change', update);
  toggle.addEventListener('click', () => searchOpen(search.hidden));
  search.addEventListener('input', update);
  search.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      searchOpen(false);
    } else if (e.key === 'Enter' && !e.isComposing) active()?.focus();
  });
  grid.addEventListener('click', (e) => {
    const button = e.target.closest('button');
    if (!button) return;
    if (button.hasAttribute('data-clear-filters')) {
      for (const control of [discovery, stage, sort]) control.selectedIndex = 0;
      searchOpen(false);
      stage.focus();
      return;
    }
    select(button);
  });
  grid.addEventListener('keydown', (e) => {
    if (!e.target.matches('.album-card') || e.altKey || e.metaKey || e.ctrlKey) return;
    if (e.key === 'Enter' && e.target.dataset.id) {
      e.preventDefault();
      focus.querySelector('[data-act=species]')?.click();
      return;
    }
    const cols = getComputedStyle(grid).gridTemplateColumns.split(' ').length;
    const cells = [...grid.children], index = cells.indexOf(e.target);
    const next = {
      ArrowLeft: index - 1, ArrowRight: index + 1, ArrowUp: index - cols, ArrowDown: index + cols,
      Home: 0, End: cells.length - 1,
    }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    const card = cells[Math.min(cells.length - 1, Math.max(0, next))];
    select(card);
    card.focus({ preventScroll: true });
    card.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  });
}

// Ficha de espécie e do parceiro na aventura. A espécie mostra o catálogo base, sem aplicar bônus da run.
const criterion = (text) => esc(text).replace(/^(\d+) abate\(s\)/, (_, n) => count(Number(n), 'abate'));
function pathContent(p, from, to, ally) {
  const route = from.next.indexOf(to.id) + 1;
  const unlocked = free(p, to.id);
  if (!seen(p, to.id)) {
    return `<h4>Caminho ${route}</h4>
      <p class="mini">${unlocked ? 'Liberado' : 'Desconhecido'} · Requisitos visíveis após a descoberta.</p>`;
  }
  const info = E.pathInfo(from.id, to.id);
  const req = ally ? E.evolutionConditions(ally, to.id) : null;
  const state = req && E.eligible(ally, p, to.id) ? 'Elegível'
    : !unlocked ? 'Bloqueado' : req ? 'Faltam requisitos' : 'Liberado';
  const rows = info.criteria.map((label, i) => {
    const ok = req?.criteria[i][1];
    const mark = req ? (ok ? icon('check') + '<span class="sr-only">Cumprido · </span>' : 'Falta · ') : '';
    return `<li>${mark}${criterion(label)}</li>`;
  });
  return `<h4>${compactName(to.id)}</h4>
    <p class="mini">${name(from.id)} → ${stage(to)} · ${state}</p>
    <dl class="path-stats">
      ${stat(ally ? 'Maturidade' : 'Maturidade mínima', (ally ? format(ally.maturity) + ' / ' : '') + info.threshold)}
      ${stat(ally ? 'KP' : 'KP exigidos', ally ? req.kp + ' / ' + info.required : info.required + ' de ' + info.criteria.length)}
      ${ally ? stat('Afinidade', signed(ally.affinity[to.id] || 0)) : ''}
    </dl>
    <ul class="path-criteria">${rows.join('')}</ul>
    <p class="mini">Cada condição vale 1 Key Point (KP).</p>`;
}
function tree(p, s, ally) {
  if (!seen(p, s.id)) return '<p class="mini">Use esta forma para revelar os caminhos.</p>';
  // Não inferir nem contar antecessores secretos a partir das arestas do catálogo.
  const sources = forms.filter((from) => from.next.includes(s.id) && seen(p, from.id));
  const node = (from, to, incoming) => {
    const known = seen(p, to.id);
    const id = incoming ? from.id : to.id;
    const label = incoming ? 'De ' + plain(from.id)
      : 'Caminho ' + (from.next.indexOf(id) + 1) + (known ? ' para ' + plain(id) : ' · desconhecido');
    return `<button type="button" class="tree-node${known ? '' : ' secret-node'}" data-path
        aria-expanded="false" aria-label="${label}">
      ${known ? sprite(id) : '<span aria-hidden="true">?</span>'}
      <template>${pathContent(p, from, to, incoming ? null : ally)}</template>
    </button>`;
  };
  const left = sources.map((from) => '<span>' + node(from, s, true) + '</span>').join('');
  const right = s.next.map((id) => node(s, SPECIES[id], false)).join('');
  return `<div class="tree-map">
      <div class="tree-sources">${left}</div>
      <span class="tree-node tree-current" role="img" aria-label="Forma atual · ${plain(s.id)}">${sprite(s.id)}</span>
      <div class="paths">${right}</div>
    </div>${!right ? '<p class="mini">Forma final.</p>' : ''}`;
}
function skillContent(p, s, run, ally) {
  // Apenas os campos neutros lidos por effectDescription/stat. Não criar aventura nem consumir sorteio.
  const base = { attack: 0, def: 0, talent: 0, cd: 0, range: 0 };
  const form = ally || { species: s.id, maxHp: s.hp, maturity: 1, formUp: base, bonus: base, perm: base };
  const level = profileEntry(p, s.id).level;
  const cards = run ? run.availableCards(ally) : E.CARDS.filter((c) => !c.minLevel || level >= c.minLevel);
  return `<h4>${esc(s.skill)}</h4>
    <p class="mini">${esc(s.element)} · ${localized(E.effectDescription(form))}</p>
    ${stats(ally ? E.stat(ally) : s, ally, true)}
    <div class="gallery-head">
      <strong>Melhorias possíveis</strong>
      <button type="button" class="btn quiet square" data-slide="-1" aria-label="Cartas anteriores">${icon('back')}</button>
      <button type="button" class="btn quiet square" data-slide="1" aria-label="Próximas cartas">${icon('back')}</button>
    </div>
    <div class="skill-gallery" tabindex="0" role="region" aria-label="Cartas de melhoria, somente consulta">
      ${cards.map((card) => catalogCard(p, s, card)).join('')}
    </div>`;
}

function bonusText(p, id) {
  const { hp, attack, def } = E.permanentBonus(p, id);
  return [hp && '+' + hp + '&nbsp;HP', attack && '+' + attack + '&nbsp;ATQ', def && '+' + def + '&nbsp;DEF']
    .filter(Boolean)
    .join(' · ');
}

function origin(p, s) {
  if (E.DEFAULT_UNLOCKS.includes(s.id)) return 'Desde o início';
  if (!s.stage) return 'Concluir a Floresta Digital em aventuras diferentes';
  if (!p.seen.includes(s.id)) return '';
  const sources = Object.values(SPECIES).filter((from) => from.next.includes(s.id) && p.seen.includes(from.id));
  return sources
    .map((from) => {
      const info = E.pathInfo(from.id, s.id);
      return `${name(from.id)} no nível ${info.unlockLevel} ou ao evoluir dessa forma com maturidade ${info.exceptionMaturity} e ${info.exceptionKills} abates.`;
    })
    .join(' ');
}
function journal(p, s, a) {
  const source = origin(p, s), bonus = bonusText(p, s.id);
  const { marks } = profileEntry(p, s.id);
  const locked = E.CARDS.filter((c) => c.minLevel).map((c) => esc(c.name) + ' · Nível ' + c.minLevel + '+');
  return `<details class="album-notes">
    <summary>Como evoluir?</summary>
    <p>Ao avançar, após as melhorias, o parceiro evolui se atingir a maturidade e os KP de um caminho disponível. Cada condição vale 1 Key Point (KP).</p>
    <p>Entre caminhos elegíveis, vence a maior afinidade. Em empate, valem os KP e depois o sorteio.</p>
    <p>A afinidade zera ao evoluir. A herança dura até o fim da aventura.</p>
    ${source ? '<p>Liberação · ' + source + '</p>' : ''}
    ${a?.forms.length > 1 ? '<p>Trajetória · ' + a.forms.map(name).join(' → ') + '</p>' : ''}
  </details>
  <details class="album-notes">
    <summary>Insígnias e progresso</summary>
    ${bonus ? '<p>Bônus permanente · ' + bonus + '</p>' : ''}
    <p>+1 ATQ por marco. Vença chefes com esta espécie ou conclua a aventura.</p>
    ${marks.length ? '<ul>' + marks.map((m) => '<li>' + esc(m) + '</li>').join('') + '</ul>' : ''}
    ${locked.map((c) => '<p>Carta · ' + c + '</p>').join('')}
    <p>HP são pontos de vida. O dano segue a fila. Não há cura automática entre ondas.</p>
    <p>Vacina tem vantagem sobre Vírus, Vírus sobre Dados e Dados sobre Vacina. O elemento não altera o dano.</p>
    <p>A maturidade dura uma aventura. O nível da espécie é permanente.</p>
  </details>`;
}
function runReading(r, a, v) {
  const maxed = a.maturity >= E.CAP, xp = E.xpNeeded(a.maturity);
  return `<div class="run-reading">
    <div class="between"><b>Maturidade ${format(a.maturity)}</b>
      <span>${maxed ? 'Limite atingido' : format(a.xp) + ' / ' + format(xp) + '&nbsp;XP'}</span>
    </div>${bar(maxed ? 1 : a.xp, maxed ? 1 : xp, 'xp')}
    <p class="row">${icon('aim')}<span>Alvo · ${esc(E.TARGETS[a.target])}</span>
      ${a.equipment ? '<span>· ' + itemOf(a) + '</span>' : ''}</p>
    ${r.phase === 'battle' ? `<p>${a.cooldown > 0 ? 'Próximo golpe em ' + duration(a.cooldown) : 'Golpe pronto'}</p>${bar(v.cd - a.cooldown, v.cd, 'charge')}` : ''}
  </div>`;
}

function sheet(p, s, r = null, a = null) {
  const entry = profileEntry(p, s.id);
  const action = s.role.includes(s.element) ? s.role : s.element + ' · ' + s.role;
  const xp = E.profileXpNeeded(entry.level), v = a ? E.stat(a) : s;
  return `<div class="species-sheet${a ? ' individual' : ''}">
    <h2>${a ? slot(r, a) + ' · ' : ''}${compactName(s.id)}</h2>
    <div class="form-overview">
      <div class="form-hero">
        ${sprite(s.id)}
        <div class="form-info">
          <h3>${stage(s)}</h3>
          <p>${esc(s.type)} · ${esc(s.element)}</p>
          <p class="form-status">${status(p, s.id)}</p>
          <div class="between"><b>${a ? 'Espécie · ' : ''}Nível&nbsp;${format(entry.level)}</b>
            <span>${format(entry.xp)} / ${format(xp)}&nbsp;XP</span></div>
          ${bar(entry.xp, xp, 'xp')}${badges(entry.marks)}
        </div>
      </div>
      ${stats(v, a)}
      ${a ? bar(a.hp, a.maxHp) + runReading(r, a, v) : ''}
      <button class="skill-button" type="button" data-skill aria-expanded="false">
        ${icon('spark')}<span><strong>${esc(s.skill)}</strong><span>${esc(action)}</span></span>
        ${icon('back')}
      </button>
      <template data-skill-details>${skillContent(p, s, r, a)}</template>
    </div>
    <section class="detail-paths">
      <h3>Evoluções</h3>
      <div class="tree-zone">
        <div class="tree-stage">${tree(p, s, a)}</div>
        <div class="tree-overlay" role="region" aria-labelledby="treeTitle" hidden>
          <div class="tree-title">
            <div></div>
            <button type="button" class="btn square quiet" data-tree-close aria-label="Voltar à árvore">${icon('close')}</button>
          </div>
          <div class="tree-reading"></div>
        </div>
      </div>
    </section>
    ${journal(p, s, a)}
  </div>`;
}
export function speciesDetails(p, id) {
  if (!Object.hasOwn(SPECIES, id) || !visible(p, id)) return '';
  return sheet(p, SPECIES[id]);
}
export function details(r, a) {
  return sheet(r.profile, SPECIES[a.species], r, a);
}

// A faixa é só de leitura. A rolagem nativa continua disponível com toque, trilho e teclado.
function bindGallery(panel) {
  const gallery = panel.querySelector('.skill-gallery');
  const arrows = [...panel.querySelectorAll('[data-slide]')];
  const positions = () => [...gallery.children].map((el) => el.offsetLeft - gallery.firstElementChild.offsetLeft);
  const sync = () => {
    const max = gallery.scrollWidth - gallery.clientWidth;
    arrows[0].setAttribute('aria-disabled', String(gallery.scrollLeft < 2));
    arrows[1].setAttribute('aria-disabled', String(gallery.scrollLeft >= max - 2));
  };
  function slide(dir) {
    const steps = positions();
    const target = dir < 0 ? steps.findLast((x) => x < gallery.scrollLeft - 2) : steps.find((x) => x > gallery.scrollLeft + 2);
    if (target !== undefined) gallery.scrollTo({ left: target, behavior: 'instant' });
    sync();
  }
  for (const btn of arrows) btn.addEventListener('click', () => slide(Number(btn.dataset.slide)));
  gallery.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    slide(e.key === 'ArrowLeft' ? -1 : 1);
  });
  gallery.addEventListener('scroll', sync, { passive: true });
  sync();
  return sync;
}

export function bindDetails(modal) {
  const form = modal.querySelector('.species-sheet');
  if (!form) return;
  const tree = form.querySelector('.tree-stage'), panel = form.querySelector('.tree-overlay');
  const heading = panel.querySelector('.tree-title > div'), reading = panel.querySelector('.tree-reading');
  let origin, scrollTop, observer;
  function close() {
    observer?.disconnect();
    panel.hidden = true;
    tree.hidden = false;
    heading.replaceChildren();
    reading.replaceChildren();
    origin.setAttribute('aria-expanded', 'false');
    origin.focus({ preventScroll: true });
    modal.scrollTop = scrollTop;
    const rect = origin.getBoundingClientRect(), bounds = modal.getBoundingClientRect();
    if (rect.top < bounds.top || rect.bottom > bounds.bottom) origin.scrollIntoView({ block: 'nearest' });
    origin = null;
  }
  form.addEventListener('click', (e) => {
    const control = e.target.closest('button');
    if (!control) return;
    if (control.matches('[data-tree-close]') || control === origin) return close();
    if (!control.matches('[data-skill], [data-path]')) return;
    observer?.disconnect();
    origin?.setAttribute('aria-expanded', 'false');
    scrollTop = modal.scrollTop;
    origin = control;
    origin.setAttribute('aria-expanded', 'true');
    const skill = control.hasAttribute('data-skill');
    const source = skill ? form.querySelector('[data-skill-details]') : control.querySelector('template');
    const body = source.content.cloneNode(true);
    const title = body.querySelector('h4');
    heading.replaceChildren(title, title.nextElementSibling);
    reading.replaceChildren(body);
    title.id = 'treeTitle';
    title.tabIndex = -1;
    tree.hidden = true;
    panel.hidden = false;
    reading.scrollTop = 0;
    const sync = skill ? bindGallery(panel) : null;
    const resize = () => {
      reading.tabIndex = reading.scrollHeight > reading.clientHeight + 1 ? 0 : -1;
      sync?.();
    };
    resize();
    observer = new ResizeObserver(resize);
    observer.observe(reading);
    if (skill) observer.observe(reading.querySelector('.skill-gallery'));
    title.focus({ preventScroll: true });
    const rect = panel.getBoundingClientRect(), bounds = modal.getBoundingClientRect();
    if (rect.top < bounds.top || rect.bottom > bounds.bottom) panel.scrollIntoView({ block: 'nearest' });
  });
  form.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && origin) {
      e.preventDefault();
      close();
    }
  });
}
