// node browser-v3.mjs --journeys. A separate engine run supplies the player's
// choices. Chrome must match each RNG boundary, encounter, roster and ending.
import assert from 'node:assert/strict';
import { fixture } from './browser-playback.mjs';
import { simulate } from './balance-v3.mjs';
import { FINAL_WAVE, BIOMES, BOSSES, PROGRESSION } from './engine-v3.js';

export async function journeys({ cdp, js, fresh, reload, shot }) {
  await fixture(cdp);
  const read = () => js('state()');
  const check = async (where) => {
    const [overflow, ...clipped] = await js('overflow()');
    assert(overflow <= 1, where + ' page overflow ' + overflow);
    assert.deepEqual(clipped, [], where + ' clipped ' + JSON.stringify(clipped));
  };
  const reopen = async () => {
    const before = await read();
    await reload();
    assert.deepEqual(await read(), before, 'F5 changed a saved decision');
    await js("action('resume')");
    assert.deepEqual(await read(), before, 'Resume changed a saved decision');
    return before;
  };
  const endings = new Set(), paths = new Set();
  let compared = 0;
  const seenBossMoves = new Set();
  for (const [w, h, seed, starter, outcome, opts] of [
    [390, 844, 2, 'botamon', 'victory', {}],
    [1280, 900, 1, 'botamon', 'defeat', {}],
    [320, 568, 1, 'nyokimon', 'victory', {}],
    [1366, 660, 1126909542, 'punimon', 'defeat', { aim: 2 }],
    [1024, 768, 10, 'botamon', 'victory', { route: 'ruins' }],
    [390, 844, 40, 'punimon', 'defeat', {}],
  ]) {
    const trace = [];
    const expected = simulate(seed, starter, 'baseline', { ...opts, trace });
    assert.equal(expected.win ? 'victory' : 'defeat', outcome);
    await fresh(w, h);
    await js(`start(${seed},'${starter}'); for(let k=0;k<${opts.aim || 0};k++)action('cycle')`);
    for (const turn of trace) {
      const before = (await read()).run;
      assert.equal(before.phase, 'prep');
      assert.equal(before.rngState, turn.rngBefore, 'offered choices on wave ' + turn.from);
      assert.equal(before.rulesVersion, turn.rulesVersion);
      await check('prep ' + w + '/' + turn.from);
      const decision = await js(`(() => {
        const turn = ${JSON.stringify({ ...turn, queue: undefined, team: undefined })};
        if(turn.from)for(const id of turn.eggs)action('egg','[data-egg="'+id+'"]');
        for(const [uid,id] of turn.cards)action('card','[data-id="'+uid+'"][data-card="'+id+'"]');
        for(const item of turn.purchases)action('buy','[data-item="'+item+'"]');
        if(q("#shop"))stage("decisions");
        const buttons=all('[data-act=advance]').map(b=>b.dataset.route || null);
        const rng=run().rngState;
        advance(turn.button);
        const r=run();
        return { buttons, rng, wave:r.wave, biome:r.biome, rngAfter:r.rngState,
          queue:r.queue.map(e=>[e.type,e.x]),team:r.team.map(a=>[a.uid,a.species,a.hp,a.target]) };
      })()`);
      assert.deepEqual(decision.buttons, turn.button ? BIOMES[before.biome].next : [null]);
      assert.equal(decision.rng, turn.rngAtAdvance);
      assert.equal(decision.wave, turn.wave);
      assert.equal(decision.biome, turn.destination);
      assert.equal(decision.rngAfter, turn.rngAfter);
      assert.deepEqual(decision.queue, turn.queue);
      assert.deepEqual(decision.team, turn.team);
      compared++;
      if (seed === 10 && turn.button) {
        assert.equal(turn.button, 'ruins');
        assert(!turn.purchases.includes('route'));
        await reopen();
      }
      const [bottom, aim, count] = await js(`[q('#arena').getBoundingClientRect().bottom,
        all('.ally-aim').at(-1).getBoundingClientRect().bottom,all('.ally-aim').length]`);
      assert(bottom <= h + 1, 'Arena below the viewport ' + [w, h, bottom]);
      assert(aim <= h + 1, 'Targeting below the viewport ' + [w, h, aim]);
      assert.equal(count, turn.team.length);
      await check('battle ' + w + '/' + turn.wave);
      if (count === 5 && turn.wave === FINAL_WAVE) await shot('five-' + w + '-' + seed);
      await js('endBattle()');
      const move = await js("run().lastWave?.bossMove");
      if (move) {
        const label = BOSSES[turn.destination].action;
        const report = await js(`(() => {
          if(q('[data-act=prep-menu]')) {
            action('prep-menu');
            const text=q('#modal').innerText;
            click('#closeModal');
            return text;
          }
          q('.result details')?.querySelector('summary')?.click();
          return q('#main').textContent;
        })()`);
        assert(report.includes(label), 'Missing boss move ' + label);
        seenBossMoves.add(turn.destination);
      }
    }
    const { run, profile } = await read();
    assert.equal(run.phase, outcome);
    assert.equal(run.wave, expected.wave);
    assert.equal(run.rngState, expected.rng);
    assert.equal(run.coins, expected.coins);
    assert.equal(run.fallen.length, expected.falls);
    assert.equal(profile.records.runs, 1);
    assert.equal(profile.records.wins, Number(expected.win));
    assert.equal(profile.firstBiomeClears, Number(run.wave > 3));
    if (run.wave === 1) assert(!profile.unlocked.includes('pabumon'));
    assert.equal(profile.history.length, 1);
    assert.deepEqual(profile, run.profile);
    await check('result ' + w);
    await shot(run.phase + '-' + seed + '-' + w);
    await reopen();
    endings.add(run.phase);
    if (run.route[1]) paths.add(run.route[1]);
    await js("action('collection')");
    await check('collection ' + w);
    await js("action('back-to-run')");
    assert.deepEqual(await read().then((s) => s.run), run);

    if (expected.win) {
      assert.equal(run.wave, FINAL_WAVE);
      assert.equal(run.endlessPrepPending, true);
      assert.equal(profile.currency, Math.floor(FINAL_WAVE / PROGRESSION.wavesPerCurrency) + PROGRESSION.victoryCurrency);
      assert.equal(run.team.reduce((n, a) => n + a.pending, 0), expected.reserved);
      assert(expected.reserved > 0 && run.offers.length > 0);
      assert(!await js("q('[data-act=card]')!==null"));
      await js("click('#home');action('new')");
      assert(await js("q('dialog').open && document.activeElement.dataset.act==='new-cancel'"));
      await js("action('new-cancel');action('resume');action('endless')");
      const pending = await reopen();
      assert.equal(pending.run.phase, 'prep');
      assert.equal(pending.run.wave, FINAL_WAVE);
      assert.equal(pending.run.endless, true);
      assert.deepEqual(pending.run.offers, run.offers);
      assert.deepEqual(pending.profile, profile);
      assert(await js("!q('[data-act=advance]:enabled') && !!q('[data-act=card]:disabled')"));
      await check('endless preparation ' + w);
      await shot('endless-' + w + '-' + seed);
      await js("while(run().eggOffers)action('egg');action('card')");
      const partial = await reopen();
      assert.equal(partial.run.team.reduce((n, a) => n + a.pending, 0), expected.reserved - 1);
      await js("settle();advance()");
      const next = await reopen();
      assert.equal(next.run.wave, FINAL_WAVE + 1);
      assert.equal(next.run.phase, 'battle');
      assert.equal(next.profile.records.wins, 1);
      assert.equal(next.profile.currency, profile.currency);
      assert.deepEqual(next.profile.species, profile.species);
    }

    if (expected.win) await js("action('pause')");
    await js("click('#home');action('new');if(q('dialog').open)action('new-confirm')");
    const started = await read();
    assert.equal(started.run.phase, 'egg');
    assert.deepEqual(started.profile.records, profile.records);
    assert.equal(started.profile.currency, profile.currency);
    assert.equal(started.profile.firstBiomeClears, profile.firstBiomeClears);
    assert.deepEqual(started.profile.species, profile.species);
    await js("for(let i=0;i<5;i++){click('#home');action('new');action('new-confirm')}");
    assert.deepEqual((await read()).profile, started.profile, 'Unplayed eggs must not unlock anything');
    console.log('PASS', w, h, starter, seed, run.route, run.wave, run.phase, 'reserved', expected.reserved);
  }
  assert.equal(endings.size, 2);
  assert.deepEqual([...paths].sort(), ['ice', 'ruins']);
  assert.deepEqual([...seenBossMoves].sort(), Object.keys(BOSSES).sort());
  console.log('PASS', compared, 'encounters aligned with the simulator, both paths, both endings, endless and reload');
}
