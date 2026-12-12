// Спрощений SM-2, як в Anki: 4 оцінки, інтервал у днях, коефіцієнт легкості.
const MINUTE = 60_000;
const DAY = 86_400_000;
const MIN_EASE = 1.3;

export const GRADES = ['again', 'hard', 'good', 'easy'];

export const newState = () => ({ interval: 0, ease: 2.5, reps: 0, lapses: 0, due: 0 });

export const isNew = (state) => !state || state.due === 0;

export function schedule(state, grade, now = Date.now()) {
  const s = { ...(state ?? newState()) };
  const learning = s.interval === 0;

  switch (grade) {
    case 'again':
      if (!learning) s.lapses += 1;
      s.reps = 0;
      s.interval = 0;
      s.ease = Math.max(MIN_EASE, s.ease - 0.2);
      s.due = now + MINUTE;
      return s;
    case 'hard':
      s.ease = Math.max(MIN_EASE, s.ease - 0.15);
      s.interval = learning ? 0 : Math.max(1, s.interval * 1.2);
      break;
    case 'good':
      s.interval = learning ? 1 : s.interval * s.ease;
      break;
    case 'easy':
      s.ease += 0.15;
      s.interval = learning ? 4 : s.interval * s.ease * 1.3;
      break;
  }
  s.reps += 1;
  s.due = s.interval === 0 ? now + 5 * MINUTE : now + Math.round(s.interval) * DAY;
  return s;
}

export function formatDelay(ms) {
  const min = Math.round(ms / MINUTE);
  if (min < 60) return `${Math.max(1, min)} хв`;
  const days = Math.round(ms / DAY);
  if (days < 30) return `${days} д`;
  if (days < 365) return `${Math.round(days / 30)} міс`;
  return `${(days / 365).toFixed(1)} р`;
}

// Чи картка "в процесі вивчення" і має повернутися в цій же сесії.
export const isShortTerm = (state, now = Date.now()) => state.due - now < 30 * MINUTE;
