// Local snapshots keep the v1 run format. The envelope identifies who owns the slot.
import {
  Run, SPECIES, ITEMS, BIOMES, CARDS, RULES_VERSION, createProfile, validateProfile, migrateProfile, enemyIdFor,
} from './engine-v3.js';
import { saveFingerprint } from './save-reconcile.js';
const key = 'digitd-gdd-v1';
const copies = 'digitd-save-backups-v1';
const valid = (condition) => {
  if (!condition) throw Error('Dados incompletos ou de outra versão.');
};
const known = (id) => Object.hasOwn(SPECIES, id);
const list = Array.isArray;
const finite = Number.isFinite;
const real = (v) => finite(v) && v >= 0;
const integer = (v) => real(v) && Number.isSafeInteger(v);
const object = (v) => v && typeof v === 'object' && !list(v);
const sameProfile = (a, b) => saveFingerprint({ profile: a }) === saveFingerprint({ profile: b });
const keys = ['attack', 'cd', 'range', 'def', 'talent', 'hp'];
const cardIds = new Set(CARDS.map((card) => card.id));
export function validateSave(d) {
  valid(object(d) && (d.format === undefined || d.format === 2));
  validateProfile(d.profile);
  valid(d.profile.firstBiomeClears === undefined || integer(d.profile.firstBiomeClears));
  valid(
    d.profile.unlocked.some((id) => SPECIES[id].stage === 0) &&
      d.profile.settled.every((x) => typeof x === 'string'),
  );
  valid(
    object(d.profile.species) &&
      Object.values(d.profile.species).every((e) => integer(e.level) && e.level > 0 && real(e.xp)),
  );
  const routes = (route) => list(route) && route.every((id) => Object.hasOwn(BIOMES, id));
  if (d.profile.history !== undefined)
    valid(
      list(d.profile.history) &&
        d.profile.history.every(
          (v) =>
            integer(v.wave) &&
            integer(v.seconds) &&
            integer(v.kills) &&
            routes(v.route) &&
            ['abandon', 'defeat', 'victory'].includes(v.reason),
        ),
    );
  const r = d.run;
  if (r === null) return d;
  valid(object(r) && sameProfile(d.profile, r.profile));
  valid(!Object.keys(r).some((k) => k in Run.prototype));
  valid(r.rulesVersion === undefined || r.rulesVersion === 1 || r.rulesVersion === RULES_VERSION);
  if (r.rulesVersion === RULES_VERSION)
    valid(typeof r.firstBiomeCredited === 'boolean' && typeof r.endlessPrepPending === 'boolean');
  Run.restore(r);
  const marks = (x) =>
    object(x) &&
    Object.entries(x).every(
      ([id, values]) => known(id) && list(values) && values.every((m) => typeof m === 'string'),
    );
  if (r.newMarks !== undefined) valid(marks(r.newMarks));
  if (r.newUnlocks !== undefined) valid(list(r.newUnlocks) && r.newUnlocks.every(known));
  if (r.results != null) {
    const x = r.results;
    valid(
      object(x.xp) &&
        Object.entries(x.xp).every(([id, n]) => known(id) && real(n)) &&
        marks(x.marks) &&
        list(x.unlocked) &&
        x.unlocked.every(known) &&
        real(x.currency),
    );
  }
  if (r.lastWave != null)
    valid(
      list(r.lastWave.losses) &&
        r.lastWave.losses.every(known) &&
        (r.lastWave.eggUnlocked === undefined ||
          (typeof r.lastWave.eggUnlocked === 'string' && known(r.lastWave.eggUnlocked) &&
            SPECIES[r.lastWave.eggUnlocked].stage === 0)) &&
        (r.lastWave.bossMove === undefined ||
          (integer(r.lastWave.bossMove?.uses) && r.lastWave.bossMove.uses > 0 && integer(r.lastWave.bossMove.healed))) &&
        integer(r.lastWave.kills) &&
        integer(r.lastWave.coins),
    );
  valid(
    integer(r.coins) &&
      integer(r.kills) &&
      integer(r.nextId) &&
      integer(r.biomeWave) &&
      integer(r.normalEggs) &&
      integer(r.replacements),
  );
  valid(
    typeof r.id === 'string' &&
      integer(r.seed) &&
      integer(r.wave) &&
      integer(r.rev) &&
      [1, 2, 4].includes(r.speed),
  );
  valid(
    list(r.history) &&
      r.history.every((x) => typeof x === 'string') &&
      (!r.eggOffers || (list(r.eggOffers) && r.eggOffers.length > 0)),
  );
  valid(r.phase !== 'egg' || r.eggOffers?.length);
  valid(!['battle', 'prep', 'victory'].includes(r.phase) || r.team.length > 0);
  if (r.phase === 'battle')
    valid(
      list(r.queue) &&
        r.queue.length > 0 &&
        r.queue.length === r.total &&
        r.queue.every((q) => integer(q.type) && enemyIdFor(q.type) && finite(q.x) &&
          ((q.enemyId === undefined && r.rulesVersion !== RULES_VERSION) || q.enemyId === enemyIdFor(q.type))) &&
        list(r.enemies) &&
        !r.enemies.length &&
        finite(r.nextSpawn) &&
        finite(r.spawnInterval),
    );
  valid(r.team.every((a) => a.alive === true && a.hp > 0 && integer(a.formKills)));
  const ids = new Set();
  for (const a of [...r.team, ...r.fallen]) {
    valid(
      integer(a.uid) &&
        !ids.has(a.uid) &&
        known(a.species) &&
        list(a.forms) &&
        a.forms.every(known) &&
        a.forms.includes(a.species),
    );
    ids.add(a.uid);
    valid(integer(a.maturity) && a.maturity >= 1 && integer(a.pending) && integer(a.target) && real(a.xp));
    valid(
      object(a.perm) &&
        finite(a.perm.attack) &&
        finite(a.perm.def) &&
        object(a.affinity) &&
        Object.values(a.affinity).every(finite),
    );
    valid(
      keys.every((k) => real(a.formUp?.[k]) && real(a.bonus?.[k])) &&
        list(a.cardHistory) &&
        a.cardHistory.every((k) => keys.includes(k)),
    );
    valid(
      object(a.ledger) &&
        a.forms.every((id) =>
          ['seconds', 'damage', 'kills', 'healing', 'joinedWave'].every((k) => real(a.ledger[id]?.[k])),
        ),
    );
    valid(!a.equipment || Object.hasOwn(ITEMS, a.equipment));
  }
  valid(
    r.offers.every(
      (o) =>
        r.team.some((a) => a.uid === o.uid && a.pending) &&
        list(o.cards) &&
        o.cards.length > 0 &&
        o.cards.every(
          (c) =>
            cardIds.has(c.id) &&
            typeof c.name === 'string' &&
            typeof c.desc === 'string' &&
            typeof c.inherit === 'string' &&
            object(c.add) &&
            Object.entries(c.add).every(([k, v]) => keys.includes(k) && real(v)) &&
            (list(c.aff) || object(c.aff)) &&
            Object.values(c.aff).every(finite),
        ),
    ),
  );
  if (r.phase === 'prep' || (r.phase === 'victory' && r.endlessPrepPending))
    valid(r.team.every((a) => r.offers.filter((o) => o.uid === a.uid).length === (a.pending ? 1 : 0)));
  return d;
}
// Conversion is local and deterministic. Keep the input untouched until its
// owner and a durable recovery copy have been established by the caller.
export function prepareSave(source) {
  validateSave(source);
  const game = source.run ? Run.restore(source.run) : null;
  if (game?.phase === 'prep' || (game?.phase === 'victory' && game.endlessPrepPending))
    game.refreshOffers();
  const run = game?.snapshot() ?? null;
  const profile = run?.profile ?? migrateProfile(source.profile);
  const payload = { profile, run, updatedAt: source.updatedAt ?? 0 };
  const migrated = saveFingerprint(source) !== saveFingerprint(payload);
  if (migrated) validateSave(payload);
  return { game, payload, migrated };
}
export const hasProgress = (payload) =>
  !!payload?.run || (payload != null && !sameProfile(migrateProfile(payload.profile), createProfile()));
export const slot = (uid) => key + (uid ? ':' + uid : '');
export class SaveStore {
  constructor(uid, storage, active = () => true) {
    this.source = storage;
    this.uid = uid;
    this.active = active;
    this.key = slot(uid);
    this.copies = copies + (uid ? ':' + uid : '');
    this.last = null;
    this.blocked = false;
    this.retainOriginal = false;
  }
  get storage() {
    return this.source ?? localStorage;
  }
  read() {
    try {
      this.last = this.storage.getItem(this.key);
      if (this.last === null) return null;
      const data = validateSave(JSON.parse(this.last));
      valid(data.owner === undefined || data.owner === this.uid);
      this.retainOriginal = data.format === undefined ||
        (data.run ? data.run.rulesVersion !== RULES_VERSION : data.profile.firstBiomeClears === undefined);
      return data;
    } catch (error) {
      this.blocked = true;
      throw error;
    }
  }
  current() {
    return this.active() && this.storage.getItem(this.key) === this.last;
  }
  check() {
    if (!this.current()) throw Error('Sessão ou progresso alterado em outra aba. Exporte e recarregue.');
  }
  put(key, value) {
    this.check();
    this.storage.setItem(key, value);
    if (this.storage.getItem(key) !== value)
      throw Error('O navegador não confirmou a gravação. Exporte antes de sair.');
  }
  // Recovery originals are immutable, outside the five rolling backups.
  preserve(raw, source) {
    const prefix = this.key + ':recovery:' + source;
    for (let n = 1; ; n++) {
      const name = n === 1 ? prefix : prefix + '-' + n;
      const saved = this.storage.getItem(name);
      if (saved === raw) return;
      if (saved === null) {
        this.put(name, raw);
        return;
      }
    }
  }
  write(payload) {
    if (this.blocked) throw Error('Arquivo protegido para recuperação.');
    this.check();
    if (this.retainOriginal && this.last !== null)
      this.preserve(this.last, JSON.parse(this.last).format === undefined ? 'legacy' : 'local');
    const raw = JSON.stringify({ ...payload, format: 2, owner: this.uid });
    this.put(this.key, raw);
    this.last = raw;
    this.retainOriginal = false;
  }
  quarantine() {
    if (!this.blocked || this.last === null) throw Error('Recarregue antes de restaurar.');
    this.preserve(this.last, Date.now());
    this.check();
    this.storage.removeItem(this.key);
    if (this.storage.getItem(this.key) !== null) throw Error('Não foi possível reiniciar. Recarregue.');
    this.last = null;
    this.blocked = false;
    this.retainOriginal = false;
  }
  backups() {
    const data = JSON.parse(this.storage.getItem(this.copies) ?? '[]');
    valid(list(data) && data.every((b) => object(b.payload)));
    return data;
  }
  backup(payload, label) {
    if (hasProgress(payload)) this.backupVersions([{ payload, label }]);
  }
  backupVersions(entries) {
    // Pin all current branches first. Deduplication must move a match to the
    // front, otherwise the next insertion may immediately evict that branch.
    const seen = new Set(), next = [];
    const incoming = entries.map(({ payload, label }) => ({ label, payload, date: Date.now() }));
    for (const item of [...incoming, ...this.backups()]) {
      const key = saveFingerprint(item.payload);
      if (seen.has(key)) continue;
      seen.add(key);
      next.push(item);
      if (next.length === 5) break;
    }
    this.put(this.copies, JSON.stringify(next));
  }
}
