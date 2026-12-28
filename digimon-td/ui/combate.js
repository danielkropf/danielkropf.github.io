// A cena projeta o campo lógico do motor. O DOM mantém cada gesto vinculado
// ao mesmo indivíduo, mesmo quando o dano remove os primeiros postos da fila.
import * as E from '../engine-v3.js';
import {
  esc, format, duration, count, icon, btn, bar, coin, coinLabel, inspect,
  identity, priority, hpReading, boss, bossReport, percent, book,
} from './base.js?v=0.3.5';
import { equipeCampo, targetLabel, targetText } from './campo.js?v=0.3.5';

const { BIOMES, TARGETS, WAVES, WALL, COMBAT } = E;
const remainingLabel = (n) => count(n, 'inimigo restante', 'inimigos restantes');
const speedLabel = (r) => 'Velocidade atual ' + r.speed + '×. Mudar velocidade';

function roster(r) {
  return r.team.map((a) => {
    const cd = E.stat(a).cd;
    const state = a.cooldown > 0
      ? '<span class="blue"><span class="sr-only">Recarga </span>' + duration(a.cooldown) + '</span>'
      : '<span class="gold">' + icon('lightning') + '<span class="sr-only">Golpe pronto</span></span>';
    const caption = bar(cd - a.cooldown, cd, 'charge') +
      `<span class="mini team-reading"><span>${icon('aim')}<span class="sr-only">Alvo </span>${esc(priority(a))}</span>${state}</span>`;
    return `<article class="partner" data-uid="${a.uid}">
      ${identity(r, a, inspect(r, a, 'team'), caption, true)}
    </article>`;
  }).join('');
}
export function showTeam(r) {
  const foe = r.biomeWave === WAVES ? boss(r) : null;
  return `<h2>Equipe</h2>
    <p class="mini">${esc(BIOMES[r.biome].name)} · Onda ${r.wave} (${r.biomeWave}/${WAVES} no bioma)${r.endless ? ' · Endless' : ''}</p>
    ${foe ? `<p class="mini gold">Chefe · ${esc(foe.name)} (${esc(foe.type)}) · ${esc(E.BOSSES[r.biome].action)}</p>` : ''}
    <p class="mini team-key">M · Maturidade <span class="blue"><span class="sr-only">Barra azul · </span>${bar(1, 1, 'charge')} Recarga</span> <span class="gold">${icon('lightning')} Golpe pronto</span></p>
    <div class="stack team-data">${roster(r)}</div>
    ${!r.paused ? book() : ''}
    ${btn('close-panel', r.paused ? 'Voltar à pausa' : 'Retomar', 'back', 'quiet')}`;
}
export function pause(r) {
  return `<div class="pause-scene">
    <div class="pause-heading">${icon('pause')}<h2 id="pauseHeading">Em pausa</h2>
      <p class="mini">${r.endless ? 'Endless · ' : ''}Onda ${r.wave}</p></div>
    ${btn('pause', 'Retomar', 'play', 'primary', 'aria-pressed="true" autofocus')}
    <div class="pause-options">
      <div>${btn('team-data', 'Equipe', 'team', '', 'aria-haspopup="dialog"')}${book()}</div>
      <div>${btn('save', 'Salvar', 'save', '', 'id="save" aria-label="Salvamento" aria-haspopup="dialog"')}
        ${btn('settings', 'Opções', 'options', '', 'aria-label="Acessibilidade e opções" aria-haspopup="dialog"')}</div>
    </div>
    <p class="notice mini gold" role="status" data-save-notice hidden></p>
    <div class="pause-exit">
      ${btn('menu', 'Menu', 'home', 'quiet', 'id="home" aria-describedby="pauseExit"')}
      <p class="mini" id="pauseExit">Voltar ao menu reinicia esta onda.</p>
    </div>
  </div>`;
}
export function battle(r) {
  const remaining = r.queue.length + r.enemies.length;
  const wave = (r.endless ? 'Endless · ' : '') + 'Onda ' + format(r.wave);
  const area = esc(BIOMES[r.biome].name);
  return `<div class="field-world battle ${esc(r.biome)}">
    <header class="field-hud battle-hud hud battle-controls">
      ${btn(r.paused ? 'paused' : 'pause', '', 'pause', 'pause', 'aria-label="Pausar combate" aria-pressed="false" aria-haspopup="dialog"' + (r.paused ? ' disabled' : ''))}
      <div class="mission">
        <h1 aria-label="${wave} · ${area}" title="${area}"><span class="region">${wave}</span><span class="battle-event" hidden></span></h1>
        <div class="field-summary">
          <span class="field-foes">${icon('sword')}<span id="battleStatus" role="img" aria-label="${remainingLabel(remaining)}">${format(remaining)}</span></span>
          ${coin(r.coins)}
        </div>
      </div>
      ${btn('speed', r.speed + '×', 'forward', 'speed', 'aria-label="' + speedLabel(r) + '"')}
    </header>
    <div class="field-content field-play">
      <canvas class="field-canvas" id="arena" aria-label="Combate automático. Use cada parceiro para mudar o alvo."></canvas>
    </div>
    ${equipeCampo(r)}
  </div>`;
}

let ui = null;
function text(node, value) {
  if (node.textContent !== value) node.textContent = value;
}
export function readTheme() {
  const style = getComputedStyle(document.documentElement);
  const read = (key) => style.getPropertyValue('--ui-' + key).trim();
  return {
    dark: read('dark'), hp: read('loss'), boss: read('boss'), focus: read('focus'),
    support: read('life'), info: read('info'), gold: read('gold'), text: read('ink'),
    font: style.getPropertyValue('--font-display').trim(),
    size: parseFloat(style.fontSize),
  };
}
export function refreshArena() {
  if (!ui) return;
  ui.colors = readTheme();
  renderArena(ui.run);
}
export function prepareArena(r, announce) {
  const canvas = document.querySelector('#arena');
  const world = canvas.closest('.field-world');
  const aims = world.querySelectorAll('.ally-aim');
  const n = ui = {
    run: r, world, canvas, announce, ctx: canvas.getContext('2d'), colors: readTheme(),
    reduced: matchMedia('(prefers-reduced-motion:reduce)'),
    speed: world.querySelector('[data-act=speed]'),
    coins: world.querySelector('.money'),
    total: world.querySelector('#totalValue'),
    life: world.querySelector('.team-health .meter span'),
    status: world.querySelector('#battleStatus'),
    notice: world.querySelector('.battle-event'),
    shield: world.querySelector('.field-shield'),
    hint: world.querySelector('.field-hint'),
    rows: r.team.map((a, i) => ({ a, hp: a.hp, target: a.target, aim: aims[i] })),
    bossUses: r.lastWave?.bossMove?.uses || 0,
    cooldowns: new WeakMap(r.enemies.map((e) => [e, e.cooldown])),
    heals: new WeakSet(r.fx),
    contacts: new Map(),
  };
  const resize = () => {
    if (ui !== n) return;
    const { width, height, left, right, top, bottom } = canvas.getBoundingClientRect();
    if (!width || !height) return;
    // Preservar a resolução em telas densas sem alocar um buffer 4K por quadro.
    const dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(3000000 / (width * height)));
    // O navegador alinha as duas bordas à grade física. Arredondar só a
    // largura pode criar um pixel de diferença e borrar toda a camada.
    canvas.width = Math.max(1, Math.round(right * dpr) - Math.round(left * dpr));
    canvas.height = Math.max(1, Math.round(bottom * dpr) - Math.round(top * dpr));
    n.ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    n.projection = project(width, height);
    renderArena(r);
  };
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  return () => {
    observer.disconnect();
    if (r.phase === 'defeat' && !r.hp) collapse(n);
    if (ui === n) ui = null;
  };
}

// A simulação resolve primeiro. Comparar os mesmos objetos após cada passo
// identifica o atacante (recarga reiniciada) e todos que absorveram o excesso.
export function observeBattleStep(r) {
  const n = ui;
  if (!n || n.run !== r) return;
  if (n.hint && r.time > 8) {
    n.hint.remove();
    n.hint = null;
  }
  for (const [enemy, record] of n.contacts) {
    if (enemy.dead || r.time - record.time > .28 * r.speed) record.remove();
  }
  let hit = false, healed = false;
  for (const f of r.fx) {
    if (f.y <= WALL || !String(f.text).startsWith('+') || n.heals.has(f)) continue;
    n.heals.add(f);
    const row = n.rows.find((_, i) => E.allyX(i) === f.x);
    if (row) {
      row.hp += Number(f.text);
      healed = true;
    }
  }
  for (const row of n.rows) {
    if (row.a.hp < row.hp) {
      hit = true;
      showHit(row);
    }
    row.hp = row.a.hp;
  }
  for (const e of r.enemies) {
    if (hit && e.cooldown > n.cooldowns.get(e)) contact(n, e);
    n.cooldowns.set(e, e.cooldown);
  }
  if (!r.team.length) health(n, r);
  else if (hit || healed || r.enemies.length + r.queue.length !== n.count) updateBattle(r);
}
function contact(n, enemy) {
  if (!n.projection) return;
  n.contacts.get(enemy)?.remove();
  const mark = document.createElement('span');
  mark.className = 'field-contact';
  const { projection: v } = n;
  const x = v.points.get(enemy)?.x ?? v.x(enemy.x);
  mark.style.setProperty('--hit-x', percent(x, v.width));
  n.shield.append(mark);
  if (!n.reduced.matches) mark.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 280, fill: 'forwards' });
  const remove = () => {
    clearTimeout(timer);
    n.contacts.delete(enemy);
    mark.remove();
  };
  const timer = setTimeout(remove, 280);
  n.contacts.set(enemy, { time: n.run.time, remove });
}
function showHit(row) {
  const aim = row.aim;
  aim.classList.add('field-hit');
  clearTimeout(row.release);
  row.release = setTimeout(() => aim.classList.remove('field-hit'), 300);
}
function collapse(n) {
  if (n.reduced.matches) return;
  // A derrota e seu salvamento são imediatos. O último quadro permanece
  // apenas como transição visual, sem IDs, atalhos ou controles acionáveis.
  const world = n.world;
  renderArena(n.run);
  text(n.status, format(n.run.queue.length + n.run.enemies.filter((e) => !e.dead).length));
  n.hint?.remove();
  world.inert = true;
  world.setAttribute('aria-hidden', 'true');
  world.classList.add('field-loss');
  for (const el of world.querySelectorAll('[id]:not(pattern), [data-act]')) {
    if (el.matches('button')) el.disabled = true;
    el.removeAttribute('id');
    el.removeAttribute('data-act');
  }
  document.body.append(world);
  n.shield.animate([{ transform: 'scaleY(1)' }, { transform: 'scaleY(0)', opacity: 0 }],
    { duration: 220, easing: 'ease-in', fill: 'forwards' });
  world.animate([{ opacity: 1, offset: .42 }, { opacity: 0 }], { duration: 330, fill: 'forwards' });
  setTimeout(() => world.remove(), 340);
}
function removeFallen(n, r) {
  const lost = n.rows.splice(0, n.rows.length - r.team.length);
  const moveFocus = lost.some((row) => row.aim === document.activeElement);
  for (const row of lost) row.aim.remove();
  for (const row of n.rows) row.aim.title = row.aim.ariaLabel = targetLabel(r, row.a);
  if (moveFocus) (n.rows[0]?.aim || n.speed).focus({ preventScroll: true });
  const names = lost.map(({ a }) => E.SPECIES[a.species].name).join(', ');
  n.announce('Baixa · ' + names, lost.length === 1 ? names + ' caiu' : count(lost.length, 'baixa'));
}
function health(n, r) {
  text(n.total, r.team.length ? hpReading(r) : '0 HP');
  const value = percent(r.hp, r.maxHp);
  if (n.life.style.getPropertyValue('--valor') !== value) n.life.style.setProperty('--valor', value);
}
export function updateBattle(r, targetId = null) {
  const n = ui;
  if (!n || n.run !== r) return;
  if (r.lastWave?.bossMove?.uses > n.bossUses) {
    n.bossUses = r.lastWave.bossMove.uses;
    n.announce(E.bossLabel(r.biome) + ' · ' + bossReport(r), E.BOSSES[r.biome].action);
  }
  if (n.rows.length !== r.team.length) removeFallen(n, r);
  health(n, r);
  const leftCount = r.queue.length + r.enemies.length;
  if (n.count !== leftCount) {
    text(n.status, format(leftCount));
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
    n.speed.setAttribute('aria-label', speedLabel(r));
  }
  n.rows.forEach((row, i) => {
    const { a, aim } = row;
    if (row.target !== a.target) {
      row.target = a.target;
      aim.querySelector('.field-caption').innerHTML = targetText(a);
      aim.title = aim.ariaLabel = targetLabel(r, a);
    }
    if (a.uid === targetId) {
      n.hint?.remove();
      const short = i + 1 + ' · ' + priority(a);
      n.announce(i + 1 + ' · ' + E.SPECIES[a.species].name + ' · ' + TARGETS[a.target], short);
    }
  });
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

// Converter apenas para a exibição. O mesmo espaço de coordenadas serve
// para inimigos, projéteis e retornos visuais, sem esticar as ilustrações.
function project(width, height) {
  const size = Math.max(24, Math.min(96, width * .155, height * .132));
  const top = size * .64;
  const travel = Math.max(1, height - top - size * .53 - 5);
  return {
    width, height, size, points: new WeakMap(),
    x: (value) => width * value / COMBAT.width,
    y: (value) => top + value * travel / WALL,
  };
}
function drawSprite(ctx, id, x, y, size, color) {
  let img = images.get(id);
  if (!img) {
    img = new Image();
    img.onload = () => {
      if (ui && (ui.run.paused || document.querySelector('dialog[open]'))) renderArena(ui.run);
    };
    img.onerror = () => {
      img.onerror = null;
      img.src = 'assets/placeholder.png';
    };
    img.src = 'assets/sprites/' + id + '.png';
    images.set(id, img);
  }
  if (img.complete && img.naturalWidth) {
    const side = (size * 128) / 120;
    ctx.drawImage(enemyArt(img, ui.colors.text), x - side / 2, y - side / 2, side, side);
  } else {
    ctx.fillStyle = color;
    ctx.fillRect(x - 7, y - 7, 14, 14);
  }
}
const bound = (value, min, max) => Math.max(min, Math.min(value, max));

// Separar silhuetas muito próximas só no eixo lateral. A profundidade da
// ameaça, a ordem, o alcance e as coordenadas do motor permanecem intactos.
function layoutEnemies(r, v, barHeight) {
  const points = [];
  for (const e of r.enemies) {
    if (e.dead) continue;
    const size = e.boss ? v.size * 1.25 : v.size;
    const radius = size / 2;
    const x = bound(v.x(e.x), radius + 1, v.width - radius - 1);
    const y = bound(v.y(e.y), radius, v.height - radius - barHeight - 1);
    const point = { e, x, y, size, left: Math.max(radius, x - radius), right: Math.min(v.width - radius, x + radius) };
    points.push(point);
    v.points.set(e, point);
  }
  // Uma segunda passagem acomoda grupos de três ou mais. O desvio de cada
  // sprite permanece limitado a meia largura, inclusive junto às bordas.
  for (let pass = 0; pass < 2; pass++) {
    let moved = false;
    for (let i = 0; i < points.length; i++) {
      const a = points[i];
      for (let j = i + 1; j < points.length; j++) {
        const b = points[j];
        const distance = (a.size + b.size) * .51;
        const dx = a.x - b.x, dy = a.y - b.y;
        if (dx * dx + dy * dy >= distance * distance) continue;
        const gap = Math.sqrt(distance * distance - dy * dy) - Math.abs(dx);
        const d = Math.sign(dx || a.e.id - b.e.id) * gap * .5;
        a.x = bound(a.x + d, a.left, a.right);
        b.x = bound(b.x - d, b.left, b.right);
        moved = true;
      }
    }
    if (!moved) break;
  }
  return points;
}

export function renderArena(r) {
  if (!ui || ui.run !== r || !ui.projection) return;
  const { ctx, colors: c, reduced, projection: v } = ui;
  ctx.clearRect(0, 0, v.width, v.height);
  const occupied = [];
  const barHeight = bound(v.size * .08, 3, 7);
  const points = layoutEnemies(r, v, barHeight);
  for (const { e, x, y, size } of points) {
    const bottom = y + size / 2;
    ctx.fillStyle = c.dark;
    ctx.globalAlpha = .65;
    ctx.beginPath();
    ctx.ellipse(x, bottom - size * .07, size * .37, size * .075, 0, 0, 2 * Math.PI);
    ctx.fill();
    ctx.globalAlpha = 1;
    drawSprite(ctx, e.enemyId, x, y, size, e.boss ? c.boss : c.hp);
    occupied.push({ x, y: bottom + barHeight / 2, w: size * .8, h: barHeight, e });
  }
  for (const p of r.projectiles) {
    const target = points.find(({ e }) => e.id === p.target);
    const y = v.y(p.y);
    let x = v.x(p.x);
    if (target) {
      const origin = v.x(target.e.x);
      const near = bound(1 - Math.hypot(origin - x, target.y - y) / (v.size * 2), 0, 1);
      x += (target.x - origin) * near;
    }
    ctx.save();
    ctx.translate(x, y);
    if (target) ctx.rotate(Math.atan2(target.x - x, y - target.y));
    const scale = bound(v.size / 54, .7, 1.6);
    ctx.scale(scale, scale);
    ctx.fillStyle = p.secondary ? c.info : c.gold;
    if (!reduced.matches) {
      ctx.globalAlpha = .42;
      ctx.fillRect(-3, 3, 6, 14);
      ctx.globalAlpha = .22;
      ctx.fillRect(-2, 17, 4, 7);
      ctx.globalAlpha = 1;
    }
    ctx.fillRect(-4, -4, 8, 8);
    ctx.fillStyle = c.focus;
    ctx.fillRect(-2, -2, 4, 4);
    ctx.restore();
  }
  // Manter as barras na frente das ilustrações, inclusive em grupos densos.
  const bars = occupied.length;
  for (let i = 0; i < bars; i++) {
    const { x, y, w, h, e } = occupied[i];
    const left = x - w / 2, top = y - h / 2;
    ctx.fillStyle = c.dark;
    ctx.fillRect(left - 1, top - 1, w + 2, h + 2);
    ctx.fillStyle = e.boss ? c.boss : c.hp;
    ctx.fillRect(left, top, w * Math.max(0, e.hp) / e.maxHp, h);
    if (e.boss) {
      const px = Math.max(.75 * c.size, Math.round(v.size * .2));
      ctx.font = '800 ' + px + 'px ' + c.font;
      const width = ctx.measureText('CHEFE').width + 8;
      const center = bound(x, width / 2, v.width - width / 2);
      const y0 = top + h + 2 + px + 5 > v.height ? top - w * 1.6 - px : top + h + 2;
      ctx.fillStyle = c.dark;
      ctx.fillRect(center - width / 2, y0, width, px + 5);
      ctx.fillStyle = c.boss;
      ctx.textAlign = 'center';
      ctx.fillText('CHEFE', center, y0 + px);
      occupied.push({ x: center, y: y0 + (px + 5) / 2, w: width, h: px + 5 });
    }
  }
  if (r.fx.length) drawFeedback(ctx, r.fx, occupied, c, v, reduced.matches, ui.notice.textContent);
}

// As barras e o título do chefe ficam livres. Habilidades e cura têm prioridade
// sobre os números de dano. A simulação nunca depende do espaço disponível.
function drawFeedback(ctx, events, occupied, colors, v, reduced, notice) {
  const size = Math.max(colors.size * .9, v.size * .28);
  ctx.font = '800 ' + size + 'px ' + colors.font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.strokeStyle = colors.dark;
  ctx.lineJoin = 'round';
  ctx.lineWidth = 4;
  const isDamage = (f) => /^\d+$/.test(f.text);
  const messages = events.filter((f) => !isDamage(f) && f.text !== notice);
  if (!reduced) messages.push(...events.filter(isDamage));
  const max = Math.max(1, v.width - 12);
  for (const f of messages) {
    const w = Math.min(max, ctx.measureText(f.text).width) + 6,
      h = size + 5;
    const x = bound(v.x(f.x), w / 2, v.width - w / 2);
    const origin = bound(v.y(f.y) - v.size * .6, h / 2 + 3, v.height - h / 2 - 3);
    const shifts = isDamage(f) ? [0, -1, 1, -2, 2] : [0, -1, 1, -2, 2, -3, 3, -4, 4];
    for (const shift of shifts) {
      const y = origin + shift * h;
      if (y < h / 2 || y > v.height - h / 2) continue;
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
