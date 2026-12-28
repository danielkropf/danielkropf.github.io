// Entrada e desfecho são leituras do mesmo checkpoint. O motor já creditou o resultado.
import * as E from '../engine-v3.js';
import {
  book, bossReport, btn, count, esc, format, groupedCount, icon, marca, name,
  options, pending, plain, signed, sky, sprite,
} from './base.js?v=0.3.5';
import { earnedBadge, goal } from './colecao.js?v=0.3.5';

const version = document.querySelector('#version').content.textContent;
const records = (style = '') => btn('records', 'Recordes', 'trophy', style, 'aria-haspopup="dialog"');

function lineup(ids, label) {
  const figures = ids.filter((id) => Object.hasOwn(E.SPECIES, id));
  if (!figures.length) return '';
  const alt = label ? 'role="img" aria-label="' + label + '. ' + figures.map(plain).join(', ') + '"' : 'aria-hidden="true"';
  return `<div class="entry-line" ${alt}>
    ${figures.map((id) => '<span>' + sprite(id) + '</span>').join('')}
  </div>`;
}

function checkpoint(r) {
  if (r.phase === 'victory') return `Vitória · Onda&nbsp;${format(r.wave)} · Endless disponível`;
  if (r.phase === 'egg') return 'Escolha de Digiovo';
  const wave = r.wave ? 'onda&nbsp;' + format(r.wave) : '';
  const place = r.endless ? 'Endless' : esc(E.BIOMES[r.biome].name);
  const state = r.phase === 'battle' ? 'A ' + wave + ' recomeça' : wave ? 'Após a ' + wave : 'Preparação';
  const amount = pending(r);
  const extra = [
    r.endless && esc(E.BIOMES[r.biome].name),
    r.eggOffers && (r.replacements ? 'Reposição' : 'Reforço'),
    amount && count(amount, 'carta'),
  ].filter(Boolean);
  return place + ' · ' + state + (extra.length ? '<span class="sr-only">. ' + extra.join('. ') + '</span>' : '');
}

export function home(r, p, connected = false) {
  const resume = r && r.phase !== 'defeat';
  const won = r?.phase === 'victory';
  const party = r?.team.length
    ? r.team.map((a) => a.species)
    : E.babies.filter((id) => E.SPECIES[id].starter && p.unlocked.includes(id));
  const saveLabel = connected ? 'Conta e sincronização' : 'Salvamento local e sincronização';
  const main = resume
    ? btn('resume', (won ? 'Ver resultado' : 'Continuar aventura') +
        '<small class="continue entry-checkpoint">' + checkpoint(r) + '</small>', won ? 'trophy' : 'play', 'primary')
    : btn('new', 'Nova aventura', 'play', 'primary');
  const other = resume
    ? btn('new', 'Nova aventura', '', '', 'aria-haspopup="dialog"')
    : r ? btn('resume', 'Ver resultado', 'list') : '';
  return `<div class="home entry-screen">
    <div class="land entry-art">
      ${sky}
      ${lineup(party, r?.team.length ? 'Equipe em ordem' : '')}
    </div>
    <header class="entry-top">
      ${btn('save', connected ? 'Conta' : 'Local', 'save', 'quiet',
        'id="save" aria-label="' + saveLabel + '" aria-haspopup="dialog"')}
      ${options()}
    </header>
    <div class="entry-core">
      <h1>${marca()}</h1>
      <nav class="entry-nav" aria-label="Menu principal">
        ${main}${other}
        <div class="home-actions entry-pair">${book()}${records()}</div>
      </nav>
    </div>
    <footer class="entry-foot"><span>${esc(version)}</span><span>Jogo não oficial</span></footer>
  </div>`;
}

// Uma vitória ou um mesmo chefe pode premiar várias formas de cada parceiro.
// Agrupar por conquista deixa visível exatamente quem recebeu cada insígnia.
function badgeList(ids, badges) {
  const earned = new Map();
  for (const id of ids) {
    if (!Array.isArray(badges[id])) continue;
    for (const mark of badges[id]) {
      if (!earned.has(mark)) earned.set(mark, []);
      earned.get(mark).push(name(id));
    }
  }
  if (!earned.size) return '';
  const list = [...earned].map(([mark, forms]) =>
    `<li><span aria-hidden="true">${earnedBadge(mark)}</span>
      <div><b>${esc(mark)}</b><p>${forms.join(', ')}</p></div></li>`);
  return '<div><h3>Novas insígnias</h3><ul class="outcome-badges">' + list.join('') + '</ul></div>';
}

function progress(r) {
  const p = r.profile;
  const report = r.results;
  const points = report?.xp || {};
  const badges = report?.marks || {};
  const unlocked = (Array.isArray(report?.unlocked) ? report.unlocked : []).filter((id) => p.unlocked.includes(id));
  const gainFor = (id) => Number.isFinite(points[id]) ? points[id] : 0;
  const earned = (id) => Array.isArray(badges[id]) ? badges[id].length : 0;
  const ids = [...new Set([...Object.keys(points), ...Object.keys(badges)])]
    .filter((id) => (p.seen.includes(id) || p.unlocked.includes(id)) && (gainFor(id) || earned(id)))
    .sort((a, b) => gainFor(b) - gainFor(a));
  const total = ids.reduce((sum, id) => sum + gainFor(id), 0);
  const gains = ids.map((id) => {
    const { xp, level } = E.profileEntry(p, id);
    const gain = gainFor(id);
    const raised = gain > 0 && level > 1 && xp - gain < E.profileXpNeeded(level - 1);
    const marks = earned(id);
    const label = [
      'Nível&nbsp;' + format(level),
      gain && signed(gain) + '&nbsp;XP',
      marks && '+' + groupedCount(marks, 'insígnia'),
    ].filter(Boolean).join(' · ');
    const up = raised ? icon('up') + '<span class="sr-only">Subiu de nível. </span>' : '';
    return `<li>${sprite(id)}<div><b>${name(id)}</b><div>${up}${label}</div></div></li>`;
  });
  const list = (items) => items.length ? '<ul class="outcome-gains">' + items.join('') + '</ul>' : '';
  const route = r.route.map((id) => esc(E.BIOMES[id].name)).join(' → ');
  const boss = r.lastWave?.boss && !r.lastWave.bossMove ? esc(E.bossLabel(r.biome)) : '';
  return `<section class="outcome-progress" aria-label="Ganhos permanentes">
    <div class="outcome-heading"><h2>Coleção</h2>${report ? '<b>' + signed(total) + '&nbsp;XP</b>' : ''}</div>
    ${list(gains.slice(0, 2))}
    ${!report ? '<p>Ganhos indisponíveis neste salvamento.</p>' :
      !gains.length && !unlocked.length ? '<p>Sem novos ganhos na coleção.</p>' : ''}
    <details>
      <summary><span>${report ? 'Ver todos os ganhos' : 'Ver percurso'}</span><span>Recolher detalhes</span>${icon('play')}</summary>
      <div class="outcome-log">
        ${list(gains.slice(2))}
        ${badgeList(ids, badges)}
        ${unlocked.length ? '<div><h3>Liberações</h3><p>' + unlocked.map(name).join(', ') + '</p></div>' : ''}
        <div><h3>Percurso</h3><p>${route}</p>${boss ? '<p>' + boss + '</p>' : ''}</div>
        <div><p>Recorde · Onda&nbsp;${format(p.records.wave)}</p>
          <p>Saldo · ${groupedCount(p.currency, 'moeda permanente', 'moedas permanentes')}</p>
          ${r.phase === 'victory' && report?.currency ? '<p>Prêmio de vitória incluído.</p>' : ''}</div>
        ${goal(p)}
      </div>
    </details>
  </section>`;
}

export function results(r) {
  const won = r.phase === 'victory';
  const v = r.results;
  const team = (won ? r.team : r.fallen.slice(-1)).map((a) => a?.species);
  const record = v?.record === true ? '<span class="outcome-record">' + icon('spark') + 'Novo recorde</span>' : '';
  const reserved = pending(r);
  const next = won && r.endlessPrepPending
    ? 'Loja' + (reserved ? ' e ' + count(reserved, 'carta') : '') + ' na preparação'
    : '';
  const defeat = r.endless && r.victory ? 'Derrota no endless · Vitória mantida' : 'Derrota';
  const reward = Number.isFinite(v?.currency) ? signed(v.currency) : '—';
  const main = won
    ? btn('endless', 'Continuar no endless' + (next ? '<small>' + next + '</small>' : ''), 'play', 'primary')
    : btn('new', 'Nova aventura', 'play', 'primary');
  return `<div class="result outcome ${won ? 'outcome-win' : 'outcome-loss'}">
    <div class="outcome-layout">
      <div class="outcome-scene">
        <header>
          ${won ? icon('trophy') : '<span class="outcome-diamond" aria-hidden="true"></span>'}
          <h1>${won ? 'Vitória!' : 'Fim da aventura'}</h1>
          <div class="outcome-status">${won ? '' : '<span>' + defeat + '</span>'}${record}</div>
        </header>
        ${lineup(team, won ? 'Equipe vitoriosa' : 'Último parceiro derrotado')}
        <dl class="outcome-stats">
          <div><dt>Onda</dt><dd>${format(r.wave)}</dd></div>
          <div><dt>${r.kills === 1 ? 'Abate' : 'Abates'}</dt><dd>${format(r.kills)}</dd></div>
          <div><dt>${v?.currency === 1 ? 'Moeda permanente' : 'Moedas permanentes'}</dt><dd>${reward}</dd></div>
        </dl>
        ${r.lastWave?.bossMove ? '<p class="outcome-boss">' + esc(E.bossLabel(r.biome) + ' · ' + bossReport(r)) + '</p>' : ''}
      </div>
      <div class="outcome-info">
        ${progress(r)}
        <nav class="entry-nav" aria-label="Após a aventura">
          ${main}
          <div class="entry-pair">${book()}${btn('menu', 'Menu', 'home', '', 'id="home"')}</div>
          ${records('outcome-records')}
        </nav>
      </div>
    </div>
  </div>`;
}
