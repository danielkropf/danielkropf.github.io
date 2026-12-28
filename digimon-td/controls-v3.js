// One intentional activation per game decision, even if a render moves a new
// button under a held key or an unfinished double tap. Do not debounce aiming.
const decisions = new Set([
  'new', 'new-confirm', 'advance', 'endless', 'card', 'egg', 'reroll', 'buy', 'equip', 'order',
  'import', 'backup-restore', 'confirm-import', 'recover-reset', 'recover-apply', 'logout-apply', 'guest-copy', 'guest-skip', 'cloud-choose-local', 'cloud-choose-remote',
]);
const critical = new Set([
  'new-confirm', 'confirm-import', 'recover-reset', 'recover-apply', 'logout-apply', 'guest-copy', 'guest-skip', 'cloud-choose-local', 'cloud-choose-remote',
]);
const sameSpotMs = 400;
const rapidTapMs = 180;

export function isRepeatedDecision(previous, current) {
  if (!decisions.has(current.act)) return false;
  if (critical.has(current.act) && current.detail > 1) return true;
  if (!previous) return false;
  const elapsed = current.at - previous.at;
  const nearby = Math.hypot(current.x - previous.x, current.y - previous.y) <= 18;
  if (!nearby || elapsed < 0) return false;
  // Some touch devices restart the click count when a dialog opens.
  if (critical.has(current.act)) return elapsed < sameSpotMs;
  if (!decisions.has(previous.act)) return false;
  if (elapsed < rapidTapMs) return true;
  if (current.detail <= 1 || elapsed >= sameSpotMs) return false;
  // A new prompt can occupy the very same pixel as its predecessor. Distinct
  // decisions are allowed once the immediate double-tap interval has passed.
  if (current.act === 'card' && previous.act === 'card' && current.card && previous.card) {
    return current.id === previous.id &&
      (current.left === previous.left || current.card === previous.card);
  }
  if (current.act === 'egg' && previous.act === 'egg' && current.egg && previous.egg) {
    return current.egg === previous.egg;
  }
  return true;
}

function cancel(event) {
  event.preventDefault();
  event.stopImmediatePropagation();
}

export function installControls() {
  // Window capture runs before the UI tracks focus or records an intention.
  window.addEventListener('keydown', (event) => {
    if (!event.repeat || !['Enter', ' '].includes(event.key)) return;
    if (event.target.closest?.('button, summary, [role="button"], input[type="checkbox"]')) cancel(event);
  }, true);
  let last = null;
  window.addEventListener('click', (event) => {
    if (event.defaultPrevented) return;
    const button = event.target.closest?.('button');
    if (!button || event.detail === 0) {
      last = null;
      return;
    }
    const { act, id, card, left, egg } = button.dataset;
    const current = { act, id, card, left, egg, at: event.timeStamp, detail: event.detail,
      x: event.clientX, y: event.clientY };
    if (isRepeatedDecision(last, current)) {
      cancel(event);
      return;
    }
    last = current;
  }, true);
}
