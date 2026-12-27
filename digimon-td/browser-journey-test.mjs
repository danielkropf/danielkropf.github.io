// Run with node browser-v3.mjs --journeys. Only test clocks change.
import assert from 'node:assert/strict';
export async function journeys({ cdp, js, url, sleep }) {
  const results = new Set(),
    paths = new Set();
  await cdp('Page.addScriptToEvaluateOnNewDocument', {
    source: `
let now=performance.now();window.requestAnimationFrame=fn=>window.nextFrame=fn;
window.tick=()=>nextFrame(now+=100);
window.action=(id,i=0)=>document.querySelectorAll('[data-act="'+id+'"]')[i].click();
window.state=()=>JSON.parse(localStorage.getItem("digitd-gdd-v1"));
window.check=()=>[document.documentElement.scrollWidth,...Array.from(document.querySelectorAll('.card,.ally,button,.card strong,.ally small')).filter(x=>x.scrollWidth>x.clientWidth+2).map(x=>x.innerText.slice(0,18))];
`,
  });
  for (const [width, height, seed, starter] of [
    [390, 844, 2, 'Botamon'],
    [1280, 900, 1, 'Botamon'],
    [320, 568, 1, 'Nyokimon'],
  ]) {
    await cdp('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: width < 600,
    });
    await cdp('Page.navigate', { url: 'about:blank' });
    await sleep(300);
    await cdp('Storage.clearDataForOrigin', { origin: url, storageTypes: 'all' });
    await cdp('Page.navigate', { url });
    await sleep(350);
    const bounds = await js(
      `let clock=${seed};Date.now=()=>clock++;action('new');action('egg',[...document.querySelectorAll('.card strong')].findIndex(x=>x.textContent==='${starter}'));action('advance');action('speed');action('speed');tick();[arena.getBoundingClientRect().bottom,innerHeight]`,
    );
    assert(bounds[0] <= height + 1, JSON.stringify(bounds));
    for (let n = 1; n <= 9; n++) {
      const result = await js(`(()=>{
let combat=check(); for(let j=0;j<1000&&document.querySelector('canvas');j++)tick();
const s=state().run,prep=check();if(s.phase!=='prep')return [s.phase,combat];
while(document.querySelector('[data-act=egg]'))action('egg');
let tries=0;while(document.querySelector('[data-act=card]')){ if(++tries>100)throw Error("blocked cards");
const r=state().run,a=r.team.find(x=>x.pending),o=r.offers.find(x=>x.uid===a.uid);
let i=o.cards.findIndex(x=>(x.id==='heal'&&a.hp/a.maxHp<.6)||x.id==='attack'||x.id==='global');
document.querySelectorAll('[data-act=card][data-id="'+a.uid+'"]')[Math.max(i,0)].click()}
const r=state().run;
if(r.shop&&r.team.reduce((v,a)=>v+a.hp-.8*a.maxHp,0)<0)document.querySelector('[data-item=heal]').click();
let choices=[...document.querySelectorAll('[data-act=advance]')];
if(choices.length>1){action('advance',${seed === 2 ? 0 : 1})}else action('advance');
tick();return [s.biome,state().run.phase,combat.slice(0,4),prep.slice(0,4),r.team.length]})()`);
      assert(result);
      if (result.length > 2) {
        assert(result[2][0] <= width);
        assert(result[3][0] <= width);
      }
      if (await js('state().run.phase!=="battle"')) break;
    }
    const { run } = await js('state()');
    assert(['defeat', 'victory'].includes(run.phase));
    console.log(
      'PASS',
      width,
      height,
      starter,
      seed,
      run.route,
      run.wave,
      run.phase,
      await js('new Blob([localStorage.getItem("digitd-gdd-v1")]).size'),
      'bytes',
    );
    results.add(run.phase);
    paths.add(run.route[1]);
    const summary = await js(
      `(()=>{if(document.querySelector('[data-act=endless]'))action('endless');let wave=state().run.wave;document.querySelector('#collection').click();let col=check();document.querySelector('#home').click();action('new');if(document.querySelector('dialog').open)action('new-confirm');let start=state().profile;for(let i=0;i<5;i++){document.querySelector('#home').click();action('new');action('new-confirm')}return [wave,col.slice(0,5),start.records,state().profile.records,state().profile.unlocked.length]})()`,
    );
    assert.deepEqual(summary[2], summary[3]);
    assert(summary[1][0] <= width);
    if (run.phase === 'victory') assert.equal(summary[0], 10);
  }

  assert.equal(results.size, 2);
  assert.equal(paths.size, 2);
  console.log('PASS both endings, alternate routes, endless and no reward for cancelled egg choices');
}
