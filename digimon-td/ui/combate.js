// A geometria do combate pertence ao motor. A moldura, o HUD e a base são escaláveis.
import * as E from '../engine-v3.js';
import {
  esc,
  name,
  localized,
  format,
  duration,
  count,
  icon,
  flag,
  btn,
  number,
  bar,
  hp,
  coin,
  coinLabel,
  sprite,
  inspect,
  identity,
  allyLabel,
  priority,
  hpReading,
  boss,
  bossReport,
  percent,
  book,
  options,
  save,
} from './base.js';
const { BIOMES, TARGETS, MAX_TEAM, WAVES, WALL, COMBAT } = E;
const height = WALL + COMBAT.teamHeight;
const shortTargets = ['Perto', 'Longe', '↑ %HP', '↓ %HP', '↑ HP', '↓ HP', 'Rápido'];
const remaining = (n) => `<b>${format(n)}</b> <span>${n === 1 ? 'restante' : 'restantes'}</span>`;
const remainingLabel = (n) => count(n, 'inimigo restante', 'inimigos restantes');
const cooldown = (a) => (a.cooldown > 0 ? 'Recarga · ' + duration(a.cooldown) : 'Golpe pronto');
const label = (r, a) => 'Mudar alvo do ' + allyLabel(r, a) + '. Atual · ' + TARGETS[a.target];
function circuitArt() {
  // Trilhas, pequenas placas e a abertura do Núcleo. SVG sob o campo útil.
  const circuit = [0, 1]
    .map(
      (side) => `<g transform="${side ? 'translate(360) scale(-1 1)' : ''}">
      <path d="M0 10h90l30 30h32m-93-40 21 22h16m-79 40v48l-10 10v96m-5 6 18 18v71l-9 9v104l9 9v46M0 80l7-7V17m21 126v35l-9 10v40M0 284l12 12v60M0 410l27 27v28l-8 8M0 490h36l18 18" fill="none" stroke="var(--field-edge)" stroke-width="2" opacity=".45"/>
      <path d="M0 5h91l31 31h28M15 112l-9 10v43M1 223l18 18v32M11 384v42l9 9v11" fill="none" stroke="var(--field-signal)" stroke-width="2" opacity=".75"/>
      ${[38, 130, 248, 362, 457]
        .map(
          (y, i) => `<g transform="translate(0 ${y})">
        <path d="M0 0h9v8h6v27H8v7H0Z" fill="var(--field-deep)" stroke="var(--field-glow)" stroke-width="2"/>
        <path d="M0 7h6v5h4v14H6v6H0Z" fill="var(--field-glow)"/>
        <path d="M3 12h4v14H3Z" fill="${i % 2 ? 'var(--field-signal)' : 'var(--ui-info)'}"/>
        <path d="M21 0h4v4h-4zm5 9h3v3h-3z" fill="var(--field-signal)" opacity=".7"/>
      </g>`,
        )
        .join('')}
    </g>`,
    )
    .join('');
  return `<svg class="circuit" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 570" aria-hidden="true">
      <g opacity=".54" fill="none" stroke="var(--field-edge)" stroke-width="2">
      <path d="M180 202l59 59-59 59-59-59Z M180 217l44 44-44 44-44-44Z" opacity=".28"/>
      <path d="M174 245h12v10h10v12h-10v10h-12v-10h-10v-12h10Z" opacity=".2"/></g>
      ${circuit}
      <path d="M101 0h158l-17 18h-18l-16 16h-56l-16-16h-18Z" fill="var(--field-glow)" stroke="var(--field-edge)" stroke-width="2"/>
      <path d="M130 0h100l-18 16h-64Z" fill="var(--field-deep)"/>
      <path d="M145 0h70l-10 9h-50Z" fill="var(--field-edge)"/>
      <path d="M160 0h40l-6 5h-28Z" fill="var(--ref-white)"/>
      <path d="M0 505h36l8 5h270l10-5h36" stroke="var(--ui-life)" stroke-width="2" fill="none"/>
    </svg>`;
}
const circuit = circuitArt();
function target(r, a, i) {
  return `<button type="button" class="btn aim ally-aim" data-act="cycle" data-id="${a.uid}"
    aria-label="${label(r, a)}">
    <span class="aim-id">${number(i + 1)}<span class="aim-name">${name(a.species)}</span>
      <span class="mat">M${a.maturity}</span></span>
    <span class="aim-now"><span class="short">${shortTargets[a.target]}</span>
      <span class="long" data-priority>${esc(priority(a))}</span></span></button>`;
}
function targets(r) {
  return `<div class="aim-title"><h2 id="aimTitle" tabindex="-1">Mudar alvo</h2>${icon('aim')}</div>
    ${r.team.map((a, i) => target(r, a, i)).join('')}
    ${r.wave === 1 && !r.profile.records.runs ? '<p class="mini aim-tip">' + icon('aim') + '<span>Toque no número para mudar o alvo.</span></p>' : ''}`;
}
function roster(r, inDialog = false) {
  return r.team
    .map((a) => {
      const stats = E.stat(a),
        cd = stats.cd;
      const skill =
        !inDialog && r.team.length <= 2
          ? `<span class="role-summary"><b>${esc(E.SPECIES[a.species].skill)}</b>
        <span class="mini">${localized(E.effectInfo(a).slice(0, 2).join(' '))}</span>
        <span class="mini">ATQ ${format(stats.attack)} · DEF ${format(stats.def)}</span></span>`
          : '';
      const status = inDialog
        ? `<span class="mini team-reading">
           <span>${icon('aim')}<span class="sr-only">Alvo · </span>${esc(priority(a))}</span>
           ${a.cooldown > 0 ? '<span class="blue"><span class="sr-only">Recarga </span>' + duration(a.cooldown) + '</span>' : '<span class="gold">' + icon('lightning') + '<span class="sr-only">Golpe pronto</span></span>'}
          </span>`
        : `<span class="cadence">${cooldown(a)}</span>`;
      const caption = bar(cd - a.cooldown, cd, 'charge') + status + skill;
      return `<article class="partner" data-uid="${a.uid}">
      ${identity(r, a, inspect(r, a, inDialog ? 'team' : 'field'), caption, inDialog)}
    </article>`;
    })
    .join('');
}
function left(r) {
  return `<div class="between"><h2>Fila de dano</h2>${flag(r.team.length + '/' + MAX_TEAM, 'team')}</div>${roster(r)}`;
}
function base(r) {
  return Array.from({ length: MAX_TEAM }, (_, i) => {
    const a = r.team[i];
    if (!a) return `<div class="vacant">${number(i + 1)}</div>`;
    const cd = E.stat(a).cd;
    return `<div>${sprite(a.species)}${number(i + 1)}<span class="ready-mark" ${a.cooldown > 0 ? 'hidden' : ''}>${icon('lightning')}</span>${bar(a.hp, a.maxHp)}${bar(cd - a.cooldown, cd, 'charge')}</div>`;
  }).join('');
}
export function showTeam(r) {
  return `<h2>Equipe</h2>
    <p class="mini team-key">M · Maturidade <span class="blue"><span class="sr-only">Barra azul · </span>${bar(1, 1, 'charge')} Recarga</span> <span class="gold">${icon('lightning')} Golpe pronto</span></p>
    <div class="stack team-data">${roster(r, true)}</div>
    ${!r.paused ? book() : ''}
    ${btn('close-panel', r.paused ? 'Voltar à pausa' : 'Retomar', 'back', 'quiet')}`;
}
export function pause(r) {
  return `<div class="dialog-inner">
    <header><div>${flag('Onda ' + r.wave + ' · ' + esc(BIOMES[r.biome].name), 'pause')}
      <h2 id="pauseHeading">Em pausa</h2></div>
      ${options()}</header>

    <div class="dialog-actions">
      ${btn('pause', 'Retomar', 'play', 'primary', 'aria-pressed="true" autofocus')}
      ${btn('team-data', 'Equipe', 'team', '', 'aria-haspopup="dialog"')}
      ${book()}<p class="notice gold mini" role="status" data-save-notice hidden></p>${save()}
    </div>
    <p class="notice mini">Voltar ao menu reinicia esta onda.</p>
    ${btn('menu', 'Menu', 'home', 'quiet', 'id="home"')}
  </div>`;
}
export function battle(r) {
  const foe = boss(r);
  const header = `<header class="battle-hud hud">
    <div class="mission">${flag((r.endless ? 'Endless · ' : '') + 'Onda ' + r.wave + ' · ' + r.biomeWave + '/' + WAVES, 'mountain')}
      <h1 aria-label="${esc(BIOMES[r.biome].name)}"><span class="region">${esc(BIOMES[r.biome].name)}</span><span class="battle-event" hidden></span></h1></div>
    <div class="team-health"><div class="between"><span>Equipe</span>${hp(r, 'id="totalValue"')}</div>${bar(r.hp, r.maxHp)}</div>
    <div class="remaining">${icon('sword')}<div id="battleStatus" role="img" aria-label="${remainingLabel(r.queue.length + r.enemies.length)}">${remaining(r.queue.length + r.enemies.length)}</div></div>
    ${coin(r.coins)}
  </header>`;
  const arena = `<div class="area-slot">
    <div class="field">${circuit}
      <canvas id="arena" width="${COMBAT.width}" height="${height}" aria-label="Combate automático. Use os botões de alvo por parceiro."></canvas>
      <div class="defenders" aria-hidden="true">${base(r)}</div>
    </div>
  </div>`;
  const targetPanel = `<section id="allyList" class="aims" aria-label="Mira por parceiro">${targets(r)}</section>`;
  const bossInfo =
    r.biomeWave === WAVES
      ? `<section class="boss-info">${sprite(foe.id)}<div>${flag('Chefe · ' + esc(foe.type), '', 'gold')}
        <h2>${esc(foe.name)}</h2><p class="mini">${esc(E.BOSSES[r.biome].action)}</p></div></section>`
      : '';
  const controls = `<div class="battle-controls">
    ${btn(r.paused ? 'paused' : 'pause', 'Pausar', 'pause', 'pause', 'aria-label="Pausar combate" aria-pressed="false"' + (r.paused ? ' disabled' : ''))}
    ${btn('speed', r.speed + '×', 'forward', 'speed', 'aria-label="Velocidade atual ' + r.speed + '×. Mudar velocidade"')}
    ${btn('team-data', 'Dados', 'team', 'see-team', 'aria-label="Pausar e ver dados da equipe" data-inspect aria-haspopup="dialog"')}
  </div>`;
  return `<div class="battle ${esc(r.biome)}"><div class="battle-shell">
    ${header}${arena}<section class="roster stack" aria-label="Dados da equipe">${left(r)}</section>
    ${targetPanel}${bossInfo}${controls}
  </div></div>`;
}

// Somente a camada visual é substituída quando a equipe perde alguém.
// Mudanças de alvo e velocidade preservam o controle que recebeu o gesto.
let ui = null;
const text = (node, value) => {
  if (node.textContent !== value) node.textContent = value;
};
const width = (node, value, limit) => {
  const newValue = percent(value, limit);
  if (node.style.getPropertyValue('--valor') !== newValue) node.style.setProperty('--valor', newValue);
};
export function readTheme() {
  const style = getComputedStyle(document.documentElement);
  const read = (key) => style.getPropertyValue('--ui-' + key).trim();
  return {
    dark: read('dark'),
    hp: read('loss'),
    boss: read('boss'),
    focus: read('focus'),
    support: read('life'),
    info: read('info'),
    gold: read('gold'),
    text: read('ink'),
    team: read('action'),
    font: style.getPropertyValue('--font-display').trim(),
  };
}
function bindTeam(r) {
  const partners = ui.list.querySelectorAll('.partner');
  const aims = ui.aims.querySelectorAll('.ally-aim');
  ui.rows = r.team.map((a, i) => {
    const item = partners[i],
      base = ui.base.children[i],
      aim = aims[i];
    return {
      uid: a.uid,
      aim,
      ready: base.querySelector('.ready-mark'),
      caption: aim.querySelector('.mat'),
      rank: aim.querySelector('.short'),
      long: aim.querySelector('.long'),
      hp: item.querySelector('[data-hp]'),
      maturity: item.querySelector('[data-maturity]'),
      cd: item.querySelector('.cadence'),
      life: [item, base].map((x) => x.querySelector('.meter.life span')),
      charge: [item, base].map((x) => x.querySelector('.meter.charge span')),
    };
  });
}
export function prepareArena(r, announce) {
  const canvas = document.querySelector('#arena');
  const n = (ui = {
    run: r,
    canvas,
    ctx: canvas.getContext('2d'),
    colors: readTheme(),
    announce,
    reduced: matchMedia('(prefers-reduced-motion:reduce)'),
    base: document.querySelector('.defenders'),
    list: document.querySelector('.roster'),
    aims: document.querySelector('#allyList'),
    speed: document.querySelector('[data-act=speed]'),
    coins: document.querySelector('.hud .money'),
    total: document.querySelector('#totalValue'),
    life: document.querySelector('.team-health .meter span'),
    status: document.querySelector('#battleStatus'),
    bossUses: r.lastWave?.bossMove?.uses || 0,
  });
  bindTeam(r);
  canvas.onclick = (e) => {
    if (r.paused || document.querySelector('dialog[open]')) return;
    const b = canvas.getBoundingClientRect();
    if (((e.clientY - b.top) * height) / b.height < WALL - 10) return;
    const index = Math.floor(((e.clientX - b.left) * MAX_TEAM) / b.width);
    if (r.team[index]?.uid === n.rows[index]?.uid) n.rows[index]?.aim.click();
  };
  const observer = new ResizeObserver(([entry]) => {
    n.logicalPixel = COMBAT.width / Math.max(120, entry.contentRect.width);
    if (ui === n) renderArena(r);
  });
  observer.observe(canvas);
  return () => {
    observer.disconnect();
    ui = null;
  };
}

export function updateBattle(r, targetId = null) {
  const n = ui;
  if (!n) return;
  if (r.lastWave?.bossMove?.uses > n.bossUses) {
    n.bossUses = r.lastWave.bossMove.uses;
    n.announce(E.bossLabel(r.biome) + ' · ' + bossReport(r), E.BOSSES[r.biome].action);
  }
  if (n.rows.length !== r.team.length) {
    const active = document.activeElement;
    const uid = Number(active.dataset.id);
    const lost = r.fallen.slice(r.team.length - n.rows.length);
    n.list.innerHTML = left(r);
    n.aims.innerHTML = targets(r);
    n.base.innerHTML = base(r);
    bindTeam(r);
    if (uid) {
      const selector = '[data-act="' + active.dataset.act + '"][data-id="' + uid + '"]';
      const parent = active.dataset.act === 'cycle' ? n.aims : n.list;
      (parent.querySelector(selector) || parent.querySelector('button') || n.speed).focus({ preventScroll: true });
    }
    n.announce('Baixa · ' + lost.map((a) => E.SPECIES[a.species].name).join(', '), count(lost.length, 'baixa'));
  }
  text(n.total, hpReading(r));
  width(n.life, r.hp, r.maxHp);
  const leftCount = r.queue.length + r.enemies.length;
  if (n.count !== leftCount) {
    n.status.innerHTML = remaining(leftCount);
    n.status.setAttribute('aria-label', remainingLabel(leftCount));
    n.count = leftCount;
  }
  if (n.coins.dataset.value !== String(r.coins)) {
    n.coins.dataset.value = r.coins;
    n.coins.setAttribute('aria-label', coinLabel(r.coins));
    text(n.coins.querySelector('span'), format(r.coins));
  }
  if (n.speedValue !== r.speed) {
    n.speedValue = r.speed;
    text(n.speed.querySelector('span'), r.speed + '×');
    n.speed.setAttribute('aria-label', 'Velocidade atual ' + r.speed + '×. Mudar velocidade');
  }
  n.rows.forEach((row, i) => {
    const a = r.team[i],
      cd = E.stat(a).cd;
    text(row.hp, hpReading(a) + ' HP');
    text(row.maturity, 'Mat. ' + a.maturity);
    text(row.caption, 'M' + a.maturity);
    if (row.long.textContent !== priority(a)) {
      text(row.long, priority(a));
      text(row.rank, shortTargets[a.target]);
      row.aim.setAttribute('aria-label', label(r, a));
    }
    if (a.uid === targetId) {
      const short = i + 1 + ' · ' + priority(a);
      n.announce(i + 1 + ' · ' + E.SPECIES[a.species].name + ' · ' + TARGETS[a.target], short);
    }
    text(row.cd, cooldown(a));
    if (row.ready.hidden !== a.cooldown > 0) row.ready.hidden = a.cooldown > 0;
    for (const el of row.life) width(el, a.hp, a.maxHp);
    for (const el of row.charge) width(el, cd - a.cooldown, cd);
  });
}

export function refreshArena() {
  if (ui) ui.colors = readTheme();
}
const images = new Map();
const outlined = new WeakMap();
// Recortar a luz de contorno pelo alfa do sprite uma vez por imagem e tema.
// Preserva as cores da arte e evita filtros e sombras no ciclo de combate.
function enemyArt(img, ink) {
  const cached = outlined.get(img);
  if (cached?.ink === ink) return cached.sprite;
  const create = () => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    return canvas.getContext('2d');
  };
  const mask = create(),
    art = create();
  const ratio = 120 / Math.max(img.naturalWidth, img.naturalHeight);
  const w = img.naturalWidth * ratio,
    h = img.naturalHeight * ratio;
  const paint = (ctx) => ctx.drawImage(img, 64 - w / 2, 64 - h / 2, w, h);
  paint(mask);
  mask.globalCompositeOperation = 'source-in';
  mask.fillStyle = ink;
  mask.fillRect(0, 0, 128, 128);
  art.globalAlpha = 0.6;
  for (const [x, y] of [
    [0, 3],
    [3, 0],
    [0, -3],
    [-3, 0],
  ])
    art.drawImage(mask.canvas, x, y);
  art.globalAlpha = 1;
  paint(art);
  const sprite = art.canvas;
  outlined.set(img, { sprite, ink });
  return sprite;
}
function drawSprite(ctx, enemy, size, r, color) {
  const id = enemy.enemyId;
  let img = images.get(id);
  if (!img) {
    img = new Image();
    img.src = 'assets/sprites/' + id + '.png';
    images.set(id, img);
    img.onload = () => {
      if (ui && ui.run === r && (r.paused || document.querySelector('dialog[open]'))) renderArena(r);
    };
  }
  const x = enemy.x,
    y = enemy.y;
  if (img.complete && img.naturalWidth) {
    const side = (size * 128) / 120;
    ctx.drawImage(enemyArt(img, ui.colors.text), x - side / 2, y - side / 2, side, side);
  } else {
    ctx.fillStyle = color;
    ctx.fillRect(x - 7, y - 7, 14, 14);
  }
}

export function renderArena(r) {
  if (!ui || ui.run !== r) return;
  const { ctx, colors: c, reduced, logicalPixel: unit = 1 } = ui;
  ctx.clearRect(0, 0, COMBAT.width, height);
  const occupied = [];
  const barHeight = Math.max(5, 3 * unit);
  for (const e of r.enemies) {
    if (e.dead) continue;
    const size = e.boss ? 68 : Math.max(45, 27 * unit);
    const x = e.x - size / 2,
      y = e.y + size / 2,
      color = e.boss ? c.boss : c.hp;
    ctx.fillStyle = c.dark;
    ctx.beginPath();
    ctx.ellipse(e.x, y - 4, size * 0.42, 5, 0, 0, 2 * Math.PI);
    ctx.fill();
    drawSprite(ctx, e, size, r, color);
    ctx.fillStyle = c.dark;
    ctx.fillRect(x - 1, y - 1, size + 2, barHeight + 2);
    ctx.fillStyle = color;
    ctx.fillRect(x, y, (size * Math.max(0, e.hp)) / e.maxHp, barHeight);
    occupied.push({ x: e.x, y: y + barHeight / 2, w: size, h: barHeight });
    if (e.boss) {
      const px = Math.max(12, 12 * unit);
      ctx.font = '800 ' + px + 'px ' + c.font;
      const tagWidth = px * 3.8;
      const top = Math.min(WALL - px - 6, y + barHeight + 2);
      ctx.fillStyle = c.dark;
      ctx.fillRect(e.x - tagWidth / 2, top, tagWidth, px + 5);
      ctx.fillStyle = c.boss;
      ctx.textAlign = 'center';
      ctx.fillText('CHEFE', e.x, top + px);
      occupied.push({ x: e.x, y: top + (px + 5) / 2, w: tagWidth, h: px + 5 });
    }
  }
  for (const p of r.projectiles) {
    const enemy = r.enemies.find((e) => e.id === p.target);
    ctx.save();
    ctx.translate(p.x, p.y);
    if (enemy) ctx.rotate(Math.atan2(enemy.x - p.x, p.y - enemy.y));
    ctx.fillStyle = p.secondary ? c.info : c.gold;
    if (!reduced.matches) {
      ctx.globalAlpha = 0.32;
      ctx.fillRect(-3, 3, 6, 14);
      ctx.globalAlpha = 0.16;
      ctx.fillRect(-2, 17, 4, 7);
      ctx.globalAlpha = 1;
    }
    ctx.fillRect(-4, -4, 8, 8);
    ctx.fillStyle = c.focus;
    ctx.fillRect(-2, -2, 4, 4);
    ctx.restore();
  }
  drawFeedback(ctx, r.fx, occupied, c, unit, reduced.matches);
}

// As barras e o título do chefe ficam livres. Habilidades e cura têm prioridade
// sobre os números de dano. A simulação nunca depende do espaço disponível.
function drawFeedback(ctx, events, occupied, colors, unit, reduced) {
  if (!events.length) return;
  const size = Math.max(15, 13 * unit);
  ctx.font = '800 ' + size + 'px ' + colors.font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.strokeStyle = colors.dark;
  ctx.lineJoin = 'round';
  ctx.lineWidth = 4;
  const isDamage = (f) => /^\d+$/.test(f.text);
  const messages = events.filter((f) => !isDamage(f));
  if (!reduced) messages.push(...events.filter(isDamage));
  const max = COMBAT.width - 12;
  for (const f of messages) {
    const w = Math.min(max, ctx.measureText(f.text).width) + 6,
      h = size + 5;
    const x = Math.max(w / 2, Math.min(COMBAT.width - w / 2, f.x));
    const origin = Math.min(WALL - h / 2 - 3, Math.max(h / 2 + 3, f.y - size / 2));
    const shifts = isDamage(f) ? [0, -1, 1, -2, 2] : [0, -1, 1, -2, 2, -3, 3, -4, 4];
    for (const shift of shifts) {
      const y = origin + shift * h;
      if (y < h / 2 || y > WALL - h / 2) continue;
      if (occupied.some((box) => Math.abs(x - box.x) * 2 < w + box.w && Math.abs(y - box.y) * 2 < h + box.h))
        continue;
      occupied.push({ x, y, w, h });
      ctx.strokeText(f.text, x, y, max);
      ctx.fillStyle = String(f.text).startsWith('+') ? colors.support : colors.gold;
      ctx.fillText(f.text, x, y, max);
      break;
    }
  }
  ctx.textBaseline = 'alphabetic';
}
