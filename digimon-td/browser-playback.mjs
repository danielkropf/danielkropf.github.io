// Temporary page context only. Never fabricate a save or call an internal game method.
export async function fixture(cdp) {
  await cdp('Page.addScriptToEvaluateOnNewDocument', { source: '(' + pageTools.toString() + ')()' });
}

function pageTools() {
  const frames = [];
  let t = performance.now() + 500;
  window.requestAnimationFrame = (fn) => frames.push(fn);
  const tick = (count = 1) => {
    for (let i = 0; i < count; ++i) {
      t += 100;
      frames.splice(0).forEach((fn) => fn(t));
    }
  };
  const q = (s) => document.querySelector(s);
  const all = (s) => Array.from(document.querySelectorAll(s));
  const state = () => JSON.parse(localStorage.getItem('digitd-gdd-v1'));
  const run = () => state().run;
  const fail = (message) => { throw Error(message); };
  const click = (selector) => {
    const b = q(selector);
    if (!b || b.disabled) fail('Missing or disabled ' + selector);
    b.click();
  };
  const action = (id, attrs = '') => {
    const selector = '[data-act="' + id + '"]' + attrs;
    if (id === 'card' && !q(selector)) {
      const who = attrs.match(/\[data-id="\d+"\]/)?.[0];
      if (who) click('[data-act="select-offer"]' + who);
    }
    click(selector);
  };
  const start = (seed, id) => {
    const real = Date.now;
    Date.now = () => seed;
    try { action('new'); } finally { Date.now = real; }
    if (run().seed !== seed || all('[data-act=egg]').length !== 3) fail('Wrong seed or starter count');
    action('egg', '[data-egg="' + id + '"]');
  };
  const advance = (route) => {
    action('advance', route ? '[data-route="' + route + '"]' : '');
    if (!q('#arena')) fail('Failed to start combat');
    if (run().speed === 1) action('speed');
    if (run().speed === 2) action('speed');
  };
  const endBattle = () => {
    for (let i = 0; i < 1500 && q('#arena'); ++i) tick();
    if (q('#arena')) fail('Battle failed to end');
    return run().phase;
  };
  const settle = () => {
    let n = 0;
    while (q('[data-act=egg]') && ++n < 10) action('egg');
    n = 0;
    while (q('[data-act=card]') && ++n < 100) {
      const r = run(), a = r.team.find((x) => x.pending);
      const o = r.offers.find((x) => x.uid === a.uid);
      const index = o.cards.findIndex((x) => (x.id === 'heal' && a.hp / a.maxHp < .6)
        || x.id === 'attack' || x.id === 'global');
      action('card', '[data-id="' + a.uid + '"][data-index="' + Math.max(0, index) + '"]');
    }
    if (q('[data-act=egg],[data-act=card]')) fail('Pending choices');
  };
  const prep = (seed, id, wave) => {
    start(seed, id);
    for (let i = 1; i <= wave; i++) {
      settle();
      advance();
      if (endBattle() !== 'prep') fail('Expected preparation ' + i);
    }
    return run().wave;
  };
  const overflow = () => [
    document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ...all('button, select, .card, .ally, .offer, h1, h2:not(.sr-only)').filter((x) => x.clientWidth &&
      x.scrollWidth > x.clientWidth + 2).map((x) => [x.tagName, x.className, x.innerText.slice(0, 48)]),
  ];
  Object.assign(window, { tick, q, all, state, run, click, action, start, advance, endBattle, settle, prep, overflow });
}

// Deterministic browser path shared by the UI tests and local screenshot runner.
export function jornada(){
  // Roteiro determinístico pela página. Nenhum save é escrito pelo roteiro.
  window.prepararUI=()=>{
    while(q('[data-act=egg]'))action('egg',q('[data-egg=botamon]')?'[data-egg=botamon]':'');
    for(let i=0;i<80&&q('[data-act=card]');i++){
      const r=run(),a=r.team.find(x=>x.pending),o=r.offers.find(x=>x.uid===a.uid);
      let index=o.cards.findIndex(c=>(c.id==='heal'&&a.hp/a.maxHp<0.6)||c.id==='attack'||c.id==='global');
      action('card','[data-id="'+a.uid+'"][data-index="'+Math.max(0,index)+'"]');
    }
    const g=run();
    if(g.shop&&g.team.reduce((s,a)=>s+a.hp-a.maxHp*.8,0)<0&&q('[data-item=heal]:enabled'))click('[data-item=heal]');
  };
  window.ateFim=wave=>{
    if(q('[data-act=egg]'))action('egg','[data-egg=botamon]');
    for(let n=run().wave;n<wave;n++){
      prepararUI();
      advance();
      if(endBattle()!=='prep')throw Error('Perfil não atingiu a onda '+wave);
    }
  };
}
