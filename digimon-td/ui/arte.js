// Marca e cenário do DigiTD. Compartilhados com o catálogo aberto por file://.
'use strict';
const DigiArt = (() => {
  const formas = {
    play: 'M4 1h2v1h2v1h2v2h2v1h2v4h-2v1h-2v2H8v1H6v1H4Z',
    pause: 'M3 2h4v12H3zm6 0h4v12H9z',
    forward: 'M1 2h2v2h2v1h2v2h1V2h2v2h2v1h2v2h1v2h-1v2h-2v1h-2v2H8V9H7v2H5v1H3v2H1z',
    back: 'M7 1h2v3H7v2H5v1h10v2H5v1h2v2h2v3H7v-2H5v-2H3V9H1V7h2V5h2V3h2z',
    close: 'M2 2h3v2h2v2h2V4h2V2h3v3h-2v2h-2v2h2v2h2v3h-3v-2H9v-2H7v2H5v2H2v-3h2V9h2V7H4V5H2Z',
    book: 'M1 2h5v1h1v1h2V3h1V2h5v11h-5v1H6v-1H1zm2 2v7h3v1h1V6H6V5H5V4zm10 0h-2v1h-1v1H9v6h1v-1h3Z',
    save: 'M2 1h10v1h1v1h1v1h1v11H1V2h1zm2 1v5h8V3h-1V2zm1 8v3h6v-3zm4-7h2v3H9z',
    options: 'M1 3h3V1h3v2h8v2H7v2H4V5H1zm0 8h8V9h3v2h3v2h-3v2H9v-2H1z',
    heart: 'M1 4h2V2h4v2h2V2h4v2h2v5h-2v2h-2v2H9v2H7v-2H5v-2H3V9H1Z',
    spark: 'M7 0h2v4h2v2h2v1h3v2h-3v1h-2v2H9v4H7v-4H5v-2H3V9H0V7h3V6h2V4h2Z',
    coin: 'M5 1h6v1h2v2h2v8h-2v2h-2v1H5v-1H3v-2H1V4h2V2h2Z',
    check: 'M1 7h3v2h2v1h1V8h2V6h2V4h2V2h2v4h-2v2h-2v2H9v2H7v2H5v-2H3v-2H1z',
    trophy: 'M4 1h8v2h4v5h-2v1h-3v1H9v3h3v2H4v-2h3v-3H5V9H2V8H0V3h4zm-2 4v2h2V5zm10 0v2h2V5z',
    aim: 'M7 0h2v2h2v1h2v2h1v2h2v2h-2v2h-1v2h-2v1H9v2H7v-2H5v-1H3v-2H2V9H0V7h2V5h1V3h2V2h2zm-1 4v1H5v1H4v4h1v1h1v1h4v-1h1v-1h1V6h-1V5h-1V4zm1 3h2v2H7z',
    plus: 'M6 1h4v5h5v4h-5v5H6v-5H1V6h5Z',
    star: 'M7 1h2v2h1v2h5v2h-1v1h-1v1h-1v3h1v3h-2v-1H9v-1H7v1H5v1H3v-3h1V9H3V8H2V7H1V5h5V3h1Z',
    team: 'M6 1h4v1h1v4h-1v1H6V6H5V2h1zM1 4h3v4H1zm11 0h3v4h-3zM5 9h6v1h1v5H4v-5h1zm-5 1h3v4H0zm13 0h3v4h-3z',
    shield: 'M7 0h2v1h3v1h3v7h-1v2h-2v2h-2v2H6v-2H4v-2H2V9H1V2h3V1h3zm1 3v9h1v-1h2V9h1V8h1V4h-3V3z',
    lock: 'M5 1h6v1h1v4h2v9H2V6h2V2h1zm1 2v3h4V3zm1 6v3h2V9z',
    info: 'M7 1h3v3H7zM5 6h5v7h2v2H5v-2h2V8H5z',
    warning: 'M7 0h2v3h2v3h2v3h2v3h1v3H0v-3h1V9h2V6h2V3h2zm0 5v5h2V5zm0 6v2h2v-2z',
    up: 'M7 1h2v2h2v2h2v2h2v2h-5v6H6V9H1V7h2V5h2V3h2Z',
    redo: 'M4 2h8v1h2v2h2v3h-2V6h-2V5H5v1h2v2H0V1h2v3h2zM0 9h2v2h2v1h7v-1H9V9h7v7h-2v-3h-2v2H4v-1H2v-2H0z',
    mountain: 'M6 2h2v2h1v2h1v2h1V7h1V5h1v2h1v2h1v2h1v3H0v-3h1V9h1V7h1V5h2V3h1zm0 4v1H5v2h2V8h2V7H8V6z',
    home: 'M7 1h2v1h2v2h2v2h2v2h-2v7H9v-5H7v5H3V8H1V6h2V4h2V2h2Z',
    list: 'M1 2h3v3H1zm5 0h9v3H6zM1 7h3v3H1zm5 0h9v3H6zM1 12h3v3H1zm5 0h9v3H6z',
    menu: 'M1 2h14v2H1zm0 5h14v2H1zm0 5h14v2H1z',
    lightning: 'M8 0h6l-4 6h5L4 16l2-7H1Z',
    sword: 'M11 1h4v4h-1v2h-2v2h-2v2H9v1h2v2H8v-1H6v-2H5v2H3v2H1v-3h2v-2h2V9H3V7H2V5h2v1h2V5h2V3h2V2h1Z',
  };
  function icon(name) {
    if (!name) return '';
    if (!formas[name]) throw Error('Ícone ausente · ' + name);
    const coin =
      name === 'coin'
        ? '<path d="M5 3h6v1h2v8h-2v1H5v-1H3V4h2z" fill="var(--ref-gold-600)"/><path d="M6 4h4v1h1v6h-1v1H6v-1H5V5h1z" fill="var(--ref-gold-300)"/><path d="M6 4h4v1H7v3H5V5h1z" fill="var(--ref-gold-100)"/>'
        : '';
    return `<svg aria-hidden="true" class="icon i-${name}" viewBox="0 0 16 16" fill="currentColor" fill-rule="evenodd" shape-rendering="crispEdges"><path d="${formas[name]}"/>${coin}</svg>`;
  }

  function marca(classe = '') {
    // Desenho original do estudo em uma grade de 65 × 15 unidades.
    const d = 'M0 0h8v1h2v2h1v7h-1v2H8v1H0zm4 3v7h2V9h1V4H6V3Z';
    const i = 'M0 0h4v3H0zm0 4h4v9H0z';
    const g = 'M3 0h8v3H5v1H4v5h1v1h3V8H6V5h6v8H3v-1H1v-2H0V3h1V1h2Z';
    const t = 'M0 0h12v4H8v9H4V4H0Z';
    const face = (a, b) =>
      `<g fill-rule="evenodd"><g fill="${a}"><path d="${d}"/><path transform="translate(12)" d="${i}"/><path transform="translate(17)" d="${g}"/><path transform="translate(30)" d="${i}"/></g><g fill="${b}"><path transform="translate(36)" d="${t}"/><path transform="translate(49)" d="${d}"/></g></g>`;
    const dark = 'var(--ref-midnight)';
    return `<svg class="word ${classe}" viewBox="-3 -2 68 20" role="img" aria-label="DigiTD" xmlns="http://www.w3.org/2000/svg">
      <g transform="translate(2 0) skewX(-7)">
        <g stroke="${dark}" stroke-width="2.4" transform="translate(0 1.8)">${face(dark, dark)}</g>
        <g stroke="${dark}" stroke-width="2.4">${face(dark, dark)}</g>
        <g transform="translate(0 1.6)">${face('var(--ref-navy-400)', 'var(--ref-mint-700)')}</g>
        ${face('var(--ref-white)', 'var(--ref-mint-200)')}
        <path fill="var(--ref-mint-100)" d="M36 0h12v1H36zm13 0h8v1h-8z"/>
        <path fill="var(--ref-sky-200)" d="M0 12h8v1H0zm12 0h4v1h-4zm8 0h9v1h-9zm10 0h4v1h-4z"/>
        <path fill="var(--ref-mint-400)" d="M40 12h4v1h-4zm9 0h8v1h-8zM61 5h2v2h-2z"/>
      </g>
    </svg>`;
  }

  function paisagem(el) {
    const largura = el.clientWidth,
      altura = el.clientHeight;
    if (!largura || !altura) return;
    const mobile = el.closest('.land')
      ? getComputedStyle(el).getPropertyValue('--portrait-menu').trim() === '1'
      : largura / altura < 1.26;
    const H = mobile ? 224 : 270,
      W = Math.max(120, Math.min(900, Math.round((H * largura) / altura)));
    el.width = W;
    el.height = H;
    const ctx = el.getContext('2d', { alpha: false });
    const css = getComputedStyle(el);
    const colors = {};
    const color = (k) => (colors[k] ||= css.getPropertyValue('--art-' + k).trim());
    let seed = 381;
    const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    const int = (n) => Math.floor(rnd() * n);
    const r = (x, y, w, h, c, a = 1) => {
      ctx.fillStyle = color(c);
      ctx.globalAlpha = a;
      ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
    };
    const gr = (start, end, stops) => {
      const g = ctx.createLinearGradient(0, start, 0, end);
      stops.forEach(([f, c]) => g.addColorStop(f, color(c)));
      ctx.globalAlpha = 1;
      ctx.fillStyle = g;
      ctx.fillRect(0, start, W, end - start);
    };
    function disk(x, y, radius, c, a = 1) {
      for (let dy = -radius; dy <= radius; dy++) {
        const dx = Math.floor(Math.sqrt(radius * radius - dy * dy));
        r(x - dx, y + dy, dx * 2 + 1, 1, c, a);
      }
    }
    function star(x, y, c, d = 1, a = 1) {
      r(x - d, y, d * 2 + 1, 1, c, a);
      r(x, y - d - 1, 1, 2 * d + 3, c, a);
    }
    const lx = W * (mobile ? 0.5 : 0.735),
      sy = H * (mobile ? 0.43 : 0.31),
      sx = W * (mobile ? 0.78 : 0.72);
    // A entrada reserva espaço para os comandos abaixo da grama. Outras cenas
    // e o catálogo preservam a altura original do terreno.
    const line = Math.round(H * 0.54),
      land = Math.round(H * (Number(css.getPropertyValue('--entry-floor')) || 0.755));
    gr(0, line, [
      [0, 'zenith'],
      [0.32, 'cobalt'],
      [0.61, 'aqua'],
      [0.83, 'mist'],
      [1, 'peach'],
    ]);
    gr(line, H, [
      [0, 'iris'],
      [0.18, 'water'],
      [0.5, 'hill'],
      [1, 'ground-shadow'],
    ]);
    for (let i = 0; i < W / 2; i++) {
      const x = int(W),
        y = int(H * 0.33);
      if (rnd() > 0.93) star(x, y, 'glint', 1, rnd() * 0.6 + 0.4);
      else r(x, y, 1, 1, 'glint', rnd() * 0.8);
    }
    // Halo, disco, nuvens em blocos e raros rastros de dados.
    for (let n = 6; n > 0; n--) disk(sx, sy, 19 + n * 7, 'ray', 0.07);
    disk(sx, sy, 18, 'ray');
    disk(sx, sy, 16, 'sun');
    for (let i = 0; i < 4; i++) r(sx - 22, sy + 6 + i * 3, 44, 1, 'peach', 0.3);
    function cloud(x, y, d, a) {
      const base = int(25) + 18;
      for (let i = 0; i < 7; i++) {
        const b = int(base),
          h = d + Math.floor((1 - Math.abs((2 * b) / base - 1)) * 7) + int(4);
        r(x + b, y - h, 10 + d, h, 'cloud-dark', a);
        r(x + b + 2, y - h, 9 + d, h - 3, 'cloud', a);
        r(x + b + 2, y - h, 9 + d, 1, 'cloud-light', a);
      }
      r(x, y - 2, base + 19, 2, 'cloud', a);
      r(x + 6, y - 1, base + 26, 1, 'cloud-light', a);
      r(x - 12, y + 2, base, 1, 'cloud', a);
    }
    for (let i = 0; i < W / 21; i++)
      cloud(int(W + 60) - 40, Math.floor(sy) - 9 + int(48), int(4), 0.24 + rnd() * 0.56);
    for (let i = 0; i < W / 15; i++) r(int(W), line - 5 - int(34), 6 + int(30), 1, 'sun', 0.26);
    for (let i = 0; i < W * 2; i++) {
      const y = line + int(48),
        x = int(W),
        zone = Math.abs(x - sx) < (y - line) * 0.9 + 7;
      r(x, y, 1 + int(9), 1, zone ? 'sun' : 'cloud', zone ? rnd() * 0.7 : rnd() * 0.27);
    }
    function peak(x, y, d) {
      for (let p = 0; p <= d; p++) {
        const w = Math.floor(p * 1.37),
          q = int(3);
        r(x - w + q, y + p, w * 2 + 1, 1, 'range');
        r(x - w + q, y + p, w * 0.54 + q + 1, 1, 'peak');
        if (p < d * 0.35) r(x - w + q, y + p, w * 0.9 + int(2), 1, 'cloud-light', 0.56);
        if (p > d * 0.35) r(x + w * 0.6, y + p, w * 0.4, 1, 'rock', 0.3);
      }
    }
    for (let i = 0; i < W / 23; i++) {
      const x = int(W),
        d = 4 + int(Math.abs(x - sx) < W * 0.15 ? 12 : 38);
      peak(x, line - d, d);
    }
    function pine(x, y, d, c) {
      r(x - 1, y - d, 2, d, c);
      for (let j = 0; j < 4; j++) {
        const p = y - d + j * d * 0.18;
        for (let k = 0; k < d * 0.39; k++) {
          const b = (k * 0.38 + j * 0.31) | 0;
          r(x - b, p + k, 2 * b + 1, 1, c);
        }
      }
    }
    for (let layer = 0; layer < 3; layer++) {
      const c = ['rock', 'hill', 'pine'][layer];
      for (let x = 0; x < W; x++) {
        const dist = Math.abs(lx - x) / W;
        const h = (14 + 58 * dist + 10 * Math.sin(x / 23 + layer) + 5 * Math.sin(x / 11)) * (0.6 + layer * 0.1);
        if (dist < 0.08 + layer * 0.12) continue;
        const where = line + layer * 9;
        const top = Math.round(where - Math.max(0, h - Math.max(0, 16 - dist * 48)));
        if (top >= where) continue;
        r(x, top, 1, where - top, c);
        if (int(5) === 0) pine(x, top + 2, int(10) + 3, c);
      }
    }

    // Cristais de dados e ilhas flutuantes.
    function island(x, y, d) {
      for (let j = 0; j < d; j++) {
        const w = Math.floor(d - j * 0.85 - int(3));
        r(x - w, y + j, w * 2 + 1, 1, 'hill');
        r(x - w, y + j, w, 1, 'pine');
      }
      r(x - d, y - 2, d * 2, 3, 'shrub');
      r(x - d + 1, y - 3, d * 2 - 4, 2, 'turf');
      for (let k = 0; k < d / 5; k++) pine(x - d * 0.7 + int(d), y - 3, int(d) + 3, 'pine');
      r(x + 2, y + 1, 2, d + 5, 'aqua');
      r(x + 2, y + 3, 1, d + 8, 'mist');
    }
    if (!mobile) {
      island(W * 0.91, sy - 13, 13);
      island(W * 0.49, sy + 5, 11);
      island(W * 0.53, sy + 16, 5);
    } else {
      island(W * 0.12, H * 0.41, 9);
      island(W * 0.22, H * 0.37, 4);
    }
    function data(x, y, s, alpha) {
      r(x, y - 6, s, 6, 'iris', 0.18 * alpha);
      r(x, y, s, s, 'magic', alpha);
      if (s > 2) r(x + 1, y + 1, s - 2, s - 2, 'cobalt', 0.88);
    }
    for (let i = 0; i < 16; i++) data(int(W), int(line), 1 + int(4), rnd() * 0.45 + 0.4);
    // Contraste da floresta próxima e plataforma sobre a rocha.
    for (let k = 0; k < 2; k++) {
      const nome = k ? 'trees' : 'pine';
      for (let x = 0; x < W; x += 2) {
        const dist = Math.abs(x - lx) / W;
        if (dist < (mobile ? 0.33 : 0.18) + k * 0.025) continue;
        const y = land - (dist - 0.18) * 30 + Math.sin(x / 21) * 4 + k * 7;
        pine(x, y, 8 + int(22) + dist * 26, nome);
        r(x, y - 5, 2, H - y + 6, nome);
      }
    }
    const radius = W * (mobile ? 0.49 : 0.272);
    for (let x = 0; x < W; x++) {
      const dx = Math.abs(lx - x) / radius,
        diff = Math.max(0, dx - 1);
      const y = land + Math.round(dx * dx * 3 + diff * 46);
      r(x, y, 1, H - y, 'ground-shadow');
      r(x, y, 1, 20, 'shrub');
      r(x, y, 1, 14, 'leaf');
      r(x, y, 1, 9, 'turf');
      if (int(2)) r(x, y + int(9), 1, 1, 'grass');
      if (int(3) === 0) r(x, y - int(4), 1, 4, 'grass');
      if (int(8) === 0) r(x - 1, y + 11, 2, int(13), 'moss');
    }
    for (let i = 0; i < W * 0.8; i++) {
      const x = int(W),
        y = land + 16 + int(28),
        sz = 3 + int(13);
      r(x, y, sz, 7 + int(10), ['slate', 'stone', 'ground-shadow', 'shrub'][int(4)]);
      r(x, y, sz, 1, 'tile');
      if (int(15) === 0) data(x, y + 3, 3, 0.38);
    }
    for (let i = 0; i < W * 0.35; i++) {
      const x = lx + (rnd() - 0.5) * radius * 2,
        y = land + 8 + int(10);
      r(x, y, 1 + int(6), int(7), 'leaf');
      if (int(4) === 0) r(x, y - 1, 2, 2, 'turf');
    }
    for (let i = 0; i < W * 0.14; i++) {
      const x = int(W);
      if (Math.abs(x - lx) < radius * 0.52) continue;
      const y = land + int(12);
      r(x, y - 5, 1, 6, 'shrub');
      r(x - 1, y - 7, 3, 3, int(3) ? 'petal' : 'pink');
      r(x, y - 7, 1, 1, 'sun');
    }
    for (let i = 0; i < W / 9; i++) {
      const x = int(W),
        y = land - int(51);
      if (i % 6 === 0) star(x, y, 'glint', 1);
      else data(x, y, 1 + int(3), 0.8);
    }
  }

  function desenhar(root = document) {
    const nodes = root.querySelectorAll('canvas[data-sky]');
    if (!nodes.length) return null;
    const observer = new ResizeObserver((entries) => {
      for (const { target } of entries) if (target.isConnected) paisagem(target);
    });
    nodes.forEach((canvas) => observer.observe(canvas));
    return () => observer.disconnect();
  }
  return Object.freeze({ icon, marca, desenhar });
})();
