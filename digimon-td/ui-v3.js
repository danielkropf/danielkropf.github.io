// Composição das telas e navegação. O motor e os saves não dependem desta camada.
import * as E from './engine-v3.js';
import {
  esc,
  plain,
  count,
  groupedCount,
  format,
  icon,
  marca,
  flag,
  btn,
  square,
  sky,
  sprite,
  pending,
  book,
  options,
  desenhar,
} from './ui/base.js';
import { prepareArena, refreshArena } from './ui/combate.js';
export { intro, preparation, selectOffer } from './ui/aventura.js';
export { collection, shelf, records, results, details, speciesDetails, collectionChanges } from './ui/colecao.js';
export { battle, pause, showTeam, updateBattle, renderArena } from './ui/combate.js';
export { icon, flag, showCard, btn, groupedCount, compactList, priority } from './ui/base.js';

const version = document.querySelector('#version').content.textContent;
function checkpoint(r) {
  const amount = pending(r);
  const state = [
    r.team.length && count(r.team.length, 'parceiro'),
    r.phase === 'battle' && 'A onda recomeça',
    r.phase === 'egg' && 'Escolha de Digiovo',
    r.phase === 'prep' && r.eggOffers && (r.replacements ? 'Reposição' : 'Reforço'),
    amount && count(amount, 'carta'),
  ].filter(Boolean);
  const wave = r.phase === 'battle' ? 'Onda&nbsp;' + r.wave : r.wave ? 'Após a onda&nbsp;' + r.wave : '';
  return `<div class="continue">
    <strong><span>${esc(E.BIOMES[r.biome].name)}${r.endless ? ' · Endless' : ''}</span>${wave ? ' <span class="mint">' + wave + '</span>' : ''}</strong>
    ${state.length ? '<span class="mini">' + state.join(' · ') + '</span>' : ''}
    <span class="sr-only">${r.team.length ? 'Equipe em ordem. ' + r.team.map((a) => plain(a.species)).join(', ') : ''}</span>
  </div>`;
}
export function home(r, p, connected = false) {
  const end = r && ['defeat', 'victory'].includes(r.phase);
  const initial = E.babies.filter((id) => E.SPECIES[id].starter && p.unlocked.includes(id));
  const party = r?.team.length ? r.team.slice(0, 3).map((a) => a.species) : initial;
  const focus = r && !end;
  const trophy = btn('records', 'Recordes', 'trophy', '', 'aria-haspopup="dialog"');
  const mainAction = focus
    ? btn('resume', 'Continuar', 'play', 'primary start')
    : btn('new', 'Nova aventura', 'play', 'primary start');
  const otherAction = focus
    ? btn('new', 'Nova', 'plus', '', 'aria-label="Nova aventura"')
    : end
      ? btn('resume', 'Resultado', 'trophy')
      : trophy;
  return `<div class="home ${focus ? 'has-save' : ''}">
    <div class="land">${sky}<div class="party" aria-hidden="true">
      ${party.map((id) => '<div>' + sprite(id) + '</div>').join('')}
    </div></div>
    <header class="row end home-top">
      <div class="row">${btn(
        'save',
        connected ? 'Conta' : 'Local',
        'save',
        'quiet',
        'id="save" aria-label="' +
          (connected ? 'Conta e sincronização' : 'Salvamento local e sincronização') +
          '" aria-haspopup="dialog"',
      )}${options()}</div>
    </header>
    <div class="home-main">
      <div class="home-brand"><h1>${marca()}</h1></div>
      <div class="home-commands">
        ${focus ? checkpoint(r) : ''}${mainAction}
        <div class="home-actions">${book()}${otherAction}</div>

      </div>
    </div>
    <footer class="home-foot"><span class="tag">${esc(version)}</span><span>Jogo não oficial</span></footer>
  </div>`;
}

export function settings() {
  const option = (key, title) => `<label class="toggle">
    <input type="checkbox" data-pref="${key}" ${document.body.classList.contains(key) ? 'checked' : ''}>
    ${title}</label>`;
  return `<h2>Opções</h2>
    <div class="prefs">${option('contrast', 'Alto contraste')}${option('large-text', 'Texto ampliado')}</div>
    <p class="mini">Válidas até recarregar a página.</p>
    <details><summary>Como jogar</summary>
      <p>O ataque é automático. Use a mira de cada parceiro para mudar o alvo.</p>
      <p>A posição 1 recebe o dano. O excesso passa ao próximo. Não há cura automática entre ondas.</p>
      <p>Cada ponto de maturidade dá uma carta. Veja os requisitos de evolução em Dados.</p>
      <p>Voltar ao menu reinicia a onda em combate.</p></details>
    ${btn('records', 'Recordes', 'trophy', 'quiet')}
    <p class="mini">DigiTD · Kropf Studios</p>
    <a class="license" href="ui/fonts/OFL.txt" target="_blank" rel="noopener">Oxanium · Licença OFL</a>`;
}

export function prepareDialog(modal, tag = '', glyph = 'info') {
  const content = modal.querySelector('#modalContent');
  const close = square('close-panel', 'Fechar', 'close', 'id="closeModal"');
  const heading = content.querySelector('h2');
  if (heading) {
    const row = document.createElement('header');
    heading.before(row);
    row.innerHTML = '<div>' + (tag ? flag(tag, glyph) : '') + '</div>' + close;
    row.firstElementChild.append(heading);
    heading.id = 'dialogTitle';
    heading.tabIndex = -1;
    modal.setAttribute('aria-labelledby', heading.id);
  } else {
    modal.removeAttribute('aria-labelledby');
    content.insertAdjacentHTML('afterbegin', close);
  }
  if (!modal.open) modal.showModal();
  const safe = content.querySelector('[data-act=new-cancel]');
  const critical = content.querySelector(
    '[data-act=confirm-import], [data-act=recover-reset], [data-act=recover-apply], [data-act=logout-apply], [data-act=cloud-choose-remote], [data-act=guest-copy]',
  );
  const first =
    safe || (critical && content.querySelector('#closeModal')) || heading || content.querySelector('#closeModal');
  modal.scrollTop = 0;
  first?.focus({ preventScroll: true });
  if (safe && safe.getBoundingClientRect().bottom > modal.getBoundingClientRect().bottom)
    safe.scrollIntoView({ block: 'nearest' });
}

document.addEventListener('change', (event) => {
  if (!event.target.matches('#modal [data-pref]')) return;
  const { dataset, checked } = event.target;
  document.body.classList.toggle(dataset.pref, checked);
  document.documentElement.toggleAttribute(dataset.pref === 'contrast' ? 'data-contraste' : 'data-texto', checked);
  refreshArena();
});

export function jump(dest) {
  const section = document.getElementById(dest);
  const title = section?.querySelector('h1,h2');
  if (title) {
    title.tabIndex = -1;
    title.focus({ preventScroll: true });
    section.scrollIntoView({ block: 'start', behavior: 'instant' });
  }
}
let intent = null,
  previous = null,
  release = null,
  timer;
const live = document.querySelector('#gameAnnouncement');
// Os retornos visuais usam o espaço da ação, nunca uma camada sobre a arena.
export function announce(value, short = value) {
  if (!value) return;
  live.textContent = value;
  const mission = document.querySelector('.battle-hud .mission h1');
  if (mission) {
    clearTimeout(timer);
    const complete = mission.querySelector('.region');
    const event = mission.querySelector('.battle-event');
    if (!short) return;
    event.textContent = short;
    complete.hidden = true;
    event.hidden = false;
    timer = setTimeout(() => {
      complete.hidden = false;
      event.hidden = true;
      event.textContent = '';
    }, 2800);
  }
}
function receipt(main, value, action) {
  if (!value || !action || !main.classList.contains('view-prep')) return;
  const uid = action.equip || action.id;
  const partner = uid && main.querySelector('.ally[data-uid="' + uid + '"]');
  const target =
    action.act === 'buy'
      ? main.querySelector('[data-item="' + action.item + '"] .product')
      : action.act === 'equip' || action.act === 'order'
        ? partner
        : action.act === 'cycle'
          ? null
          : main.querySelector('.offer .offers, .recruitment .eggs, .ready .wave-log');
  if (!target) return;
  const feedback = document.createElement('span');
  feedback.className = 'mini receipt';
  feedback.textContent = value;
  if (target.matches('.offers,.eggs')) target.after(feedback);
  else target.append(feedback);
}
document.addEventListener(
  'click',
  (e) => {
    if (e.defaultPrevented) return;
    const b = e.target.closest('#main [data-act]');
    intent = b ? { ...b.dataset, label: b.querySelector('strong')?.textContent || b.textContent } : null;
  },
  true,
);
document.addEventListener(
  'change',
  (e) => {
    if (e.target.matches('[data-equip]')) intent = { act: 'equip', equip: e.target.dataset.equip };
  },
  true,
);

function eventMessage(r, act) {
  if (!r || !previous || r.id !== previous.id) return '';
  const evolved = r.history.slice(previous.evolutions);
  if (evolved.length > 1) return count(evolved.length, 'evolução', 'evoluções');
  if (evolved.length) return evolved[0];
  if (!act) return '';
  const unit = r.team.find((a) => a.uid === Number(act.id));
  const who = unit && r.team.indexOf(unit) + 1 + ' · ' + E.SPECIES[unit.species].name;
  switch (act.act) {
    case 'cycle':
      return who + ' · ' + E.TARGETS[unit.target];
    case 'card':
      return who + ' · ' + act.label;
    case 'egg':
      return act.label + ' entrou na equipe';
    case 'reroll':
      return 'Troca · −' + groupedCount(previous.coins - r.coins, 'moeda');
    case 'buy': {
      const change = act.item === 'heal' ? 'Cura · +' + format(r.hp - previous.hp) + ' HP' : act.label;
      return change + ' · −' + groupedCount(previous.coins - r.coins, 'moeda');
    }
    case 'order':
      return 'Nova posição · ' + who;
    case 'equip':
      return act.equip ? 'Item equipado' : 'Item devolvido ao inventário';
    default:
      return '';
  }
}
function nextFocus(main, action) {
  const uid = action.equip || action.id;
  const ally = uid && main.querySelector('.ally[data-uid="' + uid + '"]');
  if (action.act === 'equip') return ally?.querySelector('[data-equip]') || ally?.querySelector('.name');
  if (['card', 'egg', 'select-offer', 'reroll'].includes(action.act)) {
    if (action.act === 'egg' || (action.act === 'reroll' && !uid)) {
      const recruit = main.querySelector('.recruitment h2');
      if (recruit) return recruit;
    }
    return main.querySelector('.offer h2, .recruitment h2, .ready h2, .first-prep h2');
  }
  for (const el of main.querySelectorAll('[data-act]:not(:disabled)')) {
    if (Object.entries(el.dataset).every(([k, v]) => action[k] === v)) return el;
  }
  if (action.act === 'buy') return main.querySelector('.shop h2');
  if (action.act === 'order') return ally?.querySelector('.name');
  return null;
}
export function mount(main, html, screen, r = null) {
  const same = previous?.phase === screen && previous?.id === r?.id;
  const focused = main.contains(document.activeElement);
  const message = eventMessage(r, intent);
  const y = window.scrollY;
  release?.();
  clearTimeout(timer);
  live.textContent = '';
  const pause = document.querySelector('#pauseMenu');
  if (pause.open) pause.close();
  pause.replaceChildren();
  main.className = 'view-' + screen;
  main.innerHTML = html;
  document.body.dataset.screen = screen;
  release = screen === 'battle' ? prepareArena(r, announce) : desenhar(main);
  receipt(main, message, intent);
  if (!same) {
    window.scrollTo(0, 0);
    const heading = main.querySelector('h1');
    if (heading && (focused || previous)) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
  } else if (intent) {
    const next = nextFocus(main, intent);
    window.scrollTo(0, y);
    if (next) {
      if (focused) next.focus({ preventScroll: true });
      const group = next.closest('.offer,.recruitment');
      if (group) {
        const box = group.getBoundingClientRect();
        if (box.top < 0 || box.bottom > window.innerHeight)
          group.scrollIntoView({ block: 'start', behavior: 'instant' });
      } else if (next.closest('.ready,.first-prep')) window.scrollTo(0, 0);
      else if (focused) next.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    }
  }
  const evolutions = r && previous?.id === r.id ? r.history.length - previous.evolutions : 0;
  previous = { id: r?.id, phase: screen, evolutions: r?.history.length, coins: r?.coins, hp: r?.hp };
  intent = null;
  announce(message, evolutions > 1 ? evolutions + ' evoluções' : message);
}
