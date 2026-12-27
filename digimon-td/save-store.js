import { ENEMIES } from './data.js';
// Local snapshots keep the v1 run format. The envelope identifies who owns the slot.
import { Run, SPECIES, ITEMS, BIOMES, createProfile, validateProfile } from './engine-v3.js';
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
const cardIds = new Set([...keys, 'heal', 'global', 'navigation', 'veteran']);
export function validateSave(d) {
  valid(object(d) && (d.format === undefined || d.format === 2));
  validateProfile(d.profile);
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
  Run.restore(r);
  valid(!Object.keys(r).some((k) => k in Run.prototype));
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
        r.queue.every((q) => integer(q.type) && ENEMIES[q.type] && finite(q.x)) &&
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
  if (r.phase === 'prep')
    valid(r.team.every((a) => r.offers.filter((o) => o.uid === a.uid).length === (a.pending ? 1 : 0)));
  return d;
}
export const hasProgress = (payload) =>
  !!payload?.run || (payload != null && !sameProfile(payload.profile, createProfile()));
export const slot = (uid) => key + (uid ? ':' + uid : '');
export class SaveStore {
  constructor(uid, storage) {
    this.source = storage;
    this.uid = uid;
    this.key = slot(uid);
    this.copies = copies + (uid ? ':' + uid : '');
    this.last = null;
    this.blocked = false;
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
      return data;
    } catch (error) {
      this.blocked = true;
      throw error;
    }
  }
  write(payload) {
    if (this.blocked) throw Error('Arquivo protegido para recuperação.');
    if (this.storage.getItem(this.key) !== this.last)
      throw Error('Outra aba alterou este progresso. Exporte sua partida e recarregue.');
    // Preserve the shared v0.3.1 source before the first format change.
    if (
      this.last !== null &&
      JSON.parse(this.last).format === undefined &&
      !this.storage.getItem(this.key + ':recovery:legacy')
    ) {
      this.storage.setItem(this.key + ':recovery:legacy', this.last);
    }
    const raw = JSON.stringify({ ...payload, format: 2, owner: this.uid });
    this.storage.setItem(this.key, raw);
    this.last = raw;
  }
  quarantine() {
    if (!this.blocked || this.last === null || this.last !== this.storage.getItem(this.key))
      throw Error('Recarregue antes de restaurar.');
    const name = this.key + ':recovery:' + Date.now();
    this.storage.setItem(name, this.last);
    if (this.storage.getItem(name) !== this.last) throw Error('Falha ao guardar original.');
    this.storage.removeItem(this.key);
    this.last = null;
    this.blocked = false;
  }
  backups() {
    const data = JSON.parse(this.storage.getItem(this.copies) ?? '[]');
    valid(list(data) && data.every((b) => object(b.payload)));
    return data;
  }
  backup(payload, label) {
    if (!hasProgress(payload)) return;
    const previous = this.backups();
    if (previous.some((b) => saveFingerprint(b.payload) === saveFingerprint(payload))) return;
    this.storage.setItem(
      this.copies,
      JSON.stringify([{ label, date: Date.now(), payload }, ...previous].slice(0, 5)),
    );
  }
}
