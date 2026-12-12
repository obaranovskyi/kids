const KEY = 'kids-flashcards:v1';

const today = () => new Date().toLocaleDateString('sv'); // YYYY-MM-DD

function load() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) ?? {};
  } catch {
    return {};
  }
}

const data = Object.assign({ progress: {}, daily: {}, settings: { newPerDay: 10 } }, load());

const save = () => localStorage.setItem(KEY, JSON.stringify(data));

export const getSettings = () => data.settings;

export function setSettings(patch) {
  Object.assign(data.settings, patch);
  save();
}

export const getCardState = (topicId, cardId) => data.progress[topicId]?.[cardId];

export function setCardState(topicId, cardId, state) {
  (data.progress[topicId] ??= {})[cardId] = state;
  save();
}

export function newSeenToday(topicId) {
  const d = data.daily[topicId];
  return d?.date === today() ? d.newSeen : 0;
}

export function markNewSeen(topicId) {
  data.daily[topicId] = { date: today(), newSeen: newSeenToday(topicId) + 1 };
  save();
}

export function resetTopic(topicId) {
  delete data.progress[topicId];
  delete data.daily[topicId];
  save();
}
