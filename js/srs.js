// Wiederholungsplan für Karteikarten (vereinfachtes SM-2).
// Bewertung: 0 = Nochmal, 1 = Schwer, 2 = Gut, 3 = Leicht
export const DAY = 86400000;
const MIN = 60000;

export function newState() {
  return { due: Date.now(), interval: 0, ease: 2.5, reps: 0, lapses: 0 };
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function schedule(card, grade, now = Date.now()) {
  const c = { ...card };
  c.ease = c.ease || 2.5;
  c.reps = c.reps || 0;
  c.interval = c.interval || 0;

  if (grade === 0) {
    if (c.reps > 0) c.lapses = (c.lapses || 0) + 1;
    c.reps = 0;
    c.interval = 0;
    c.ease = clamp(c.ease - 0.2, 1.3, 3);
    c.due = now + MIN;
    return c;
  }

  if (c.reps === 0) {
    c.interval = [0, 0.5, 1, 3][grade];
  } else if (c.reps === 1) {
    c.interval = [0, 2, 3, 6][grade];
  } else {
    const factor = grade === 1 ? 1.2 : grade === 2 ? c.ease : c.ease * 1.3;
    c.interval = Math.max(c.interval + 1, c.interval * factor);
  }
  c.interval = Math.round(c.interval * 10) / 10;
  c.ease = clamp(c.ease + (grade === 1 ? -0.15 : grade === 3 ? 0.15 : 0), 1.3, 3);
  c.reps += 1;
  c.due = now + c.interval * DAY;
  return c;
}

export function formatInterval(card, grade) {
  const next = schedule(card, grade, 0);
  const ms = next.due;
  if (ms < 60 * MIN) return `${Math.max(1, Math.round(ms / MIN))} Min`;
  if (ms < DAY) return `${Math.round(ms / (60 * MIN))} Std`;
  const days = ms / DAY;
  if (days < 30) return `${Math.round(days)} T`;
  if (days < 365) return `${Math.round(days / 30)} Mon`;
  return `${(days / 365).toFixed(1)} J`;
}

export function endOfToday() {
  const d = new Date();
  d.setHours(23, 59, 59, 999);
  return d.getTime();
}

export const isDue = (card) => (card.due || 0) <= endOfToday();
