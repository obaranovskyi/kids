import topics from '../topics/index.js';
import { GRADES, schedule, formatDelay, isNew, isShortTerm } from './srs.js';
import * as store from './storage.js';

const app = document.getElementById('app');

const GRADE_UI = {
  again: { label: 'Знову', emoji: '😕' },
  hard: { label: 'Важко', emoji: '🤔' },
  good: { label: 'Добре', emoji: '🙂' },
  easy: { label: 'Легко', emoji: '😎' },
};

// ---------- DOM helper ----------
function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) node.setAttribute(k, v);
  }
  node.append(...children.flat().filter((c) => c != null && c !== false));
  return node;
}

function speak(text) {
  if (!('speechSynthesis' in window)) return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'uk-UA';
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
}

// ---------- Counts & queue ----------
function topicStats(topic, now = Date.now()) {
  let due = 0;
  let fresh = 0;
  for (const card of topic.cards) {
    const s = store.getCardState(topic.id, card.id);
    if (isNew(s)) fresh++;
    else if (s.due <= now) due++;
  }
  const newLeft = Math.max(0, store.getSettings().newPerDay - store.newSeenToday(topic.id));
  return { due, fresh, newToday: Math.min(fresh, newLeft), learned: topic.cards.length - fresh };
}

function buildQueue(topic, extraNew = 0) {
  const now = Date.now();
  const due = [];
  const fresh = [];
  for (const card of topic.cards) {
    const s = store.getCardState(topic.id, card.id);
    if (isNew(s)) fresh.push(card);
    else if (s.due <= now) due.push([s.due, card]);
  }
  due.sort((a, b) => a[0] - b[0]);
  const newLimit = extraNew || Math.max(0, store.getSettings().newPerDay - store.newSeenToday(topic.id));
  return [...due.map(([, c]) => c), ...fresh.slice(0, newLimit)];
}

// ---------- Views ----------
function renderHome() {
  document.title = 'Флешкарти для дітей';
  const settings = store.getSettings();

  app.replaceChildren(
    el('header', { class: 'top' }, el('h1', {}, '🧠 Флешкарти')),
    el(
      'main',
      { class: 'topics' },
      topics.map((t) => {
        const st = topicStats(t);
        return el(
          'a',
          { class: 'topic', href: `#/study/${t.id}` },
          el('span', { class: 'topic-icon' }, t.icon),
          el('span', { class: 'topic-title' }, t.title),
          el('span', { class: 'topic-desc' }, t.description),
          el(
            'span',
            { class: 'topic-stats' },
            el('span', { class: 'badge new', title: 'Нові на сьогодні' }, `нові ${st.newToday}`),
            el('span', { class: 'badge due', title: 'Повторити' }, `повторити ${st.due}`),
            el('span', { class: 'badge done', title: 'Вивчено' }, `${st.learned}/${t.cards.length}`),
          ),
        );
      }),
    ),
    el(
      'details',
      { class: 'settings' },
      el('summary', {}, '⚙️ Налаштування'),
      el(
        'label',
        {},
        'Нових карток на день: ',
        el('input', {
          type: 'number',
          min: 1,
          max: 100,
          value: settings.newPerDay,
          onchange: (e) => {
            store.setSettings({ newPerDay: Math.max(1, Number(e.target.value) || 1) });
            renderHome();
          },
        }),
      ),
      el(
        'div',
        { class: 'reset' },
        topics.map((t) =>
          el(
            'button',
            {
              class: 'btn ghost',
              onclick: () => {
                if (confirm(`Скинути прогрес теми «${t.title}»?`)) {
                  store.resetTopic(t.id);
                  renderHome();
                }
              },
            },
            `Скинути «${t.title}»`,
          ),
        ),
      ),
    ),
  );
}

function renderFace(face, side) {
  return el(
    'div',
    { class: `face ${side}` },
    face.text && el('div', { class: side === 'front' ? 'big-text' : 'small-text' }, face.text),
    face.pictures &&
      el(
        'div',
        { class: 'pictures' },
        face.pictures.map((p) =>
          el(
            'button',
            {
              class: 'picture',
              onclick: (e) => {
                e.stopPropagation();
                speak(p.word);
              },
            },
            el('span', { class: 'emoji' }, p.emoji),
            el('span', { class: 'word' }, highlight(p.word, face.highlight)),
          ),
        ),
      ),
  );
}

function highlight(word, letter) {
  if (!letter) return word;
  const target = letter.toLowerCase();
  return [...word].map((ch) => (ch.toLowerCase() === target ? el('mark', {}, ch) : ch));
}

function renderStudy(topicId, extraNew = 0) {
  const topic = topics.find((t) => t.id === topicId);
  if (!topic) return renderHome();
  document.title = `${topic.title} — Флешкарти`;

  const queue = buildQueue(topic, extraNew);
  let reviewed = 0;

  const next = () => {
    if (!queue.length) return renderDone(topic, reviewed);
    showCard(queue[0]);
  };

  const grade = (card, g) => {
    const prev = store.getCardState(topic.id, card.id);
    const state = schedule(prev, g);
    if (isNew(prev)) store.markNewSeen(topic.id);
    store.setCardState(topic.id, card.id, state);
    queue.shift();
    reviewed++;
    if (isShortTerm(state)) queue.splice(Math.min(3, queue.length), 0, card);
    next();
  };

  function showCard(card) {
    const prev = store.getCardState(topic.id, card.id);
    let flipped = false;

    const inner = el('div', { class: 'card-inner' }, renderFace(card.front, 'front'), renderFace(card.back, 'back'));
    const cardEl = el('div', { class: 'card', onclick: () => flip() }, inner);
    const showBtn = el('button', { class: 'btn primary show', onclick: () => flip() }, 'Показати');
    const now = Date.now();
    const grades = el(
      'div',
      { class: 'grades hidden' },
      GRADES.map((g) =>
        el(
          'button',
          { class: `btn grade ${g}`, onclick: () => grade(card, g) },
          el('span', { class: 'grade-emoji' }, GRADE_UI[g].emoji),
          el('span', {}, GRADE_UI[g].label),
          el('small', {}, formatDelay(schedule(prev, g, now).due - now)),
        ),
      ),
    );

    let selected = GRADES.indexOf('good');
    const select = (i) => {
      selected = Math.max(0, Math.min(GRADES.length - 1, i));
      [...grades.children].forEach((b, idx) => b.classList.toggle('selected', idx === selected));
    };

    function flip() {
      if (flipped) return;
      flipped = true;
      inner.classList.add('flipped');
      showBtn.classList.add('hidden');
      grades.classList.remove('hidden');
      select(selected);
    }

    keyHandler = (e) => {
      if (e.repeat) return;
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        if (flipped) grade(card, GRADES[selected]);
        else flip();
      } else if (!flipped) {
        return;
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        select(selected + (e.key === 'ArrowLeft' ? -1 : 1));
      } else if (['1', '2', '3', '4'].includes(e.key)) {
        grade(card, GRADES[Number(e.key) - 1]);
      }
    };

    app.replaceChildren(
      el(
        'header',
        { class: 'top study-top' },
        el('a', { href: '#/', class: 'back' }, '← Теми'),
        el('span', { class: 'study-title' }, `${topic.icon} ${topic.title}`),
        el('span', { class: 'left' }, `залишилось ${queue.length}`),
      ),
      el('main', { class: 'study' }, cardEl, showBtn, grades),
    );
  }

  next();
}

function renderDone(topic, reviewed) {
  keyHandler = null;
  const st = topicStats(topic);
  app.replaceChildren(
    el(
      'main',
      { class: 'done' },
      el('div', { class: 'done-emoji' }, '🎉'),
      el('h2', {}, reviewed ? 'Молодець!' : 'На сьогодні все!'),
      el('p', {}, reviewed ? `Повторено карток: ${reviewed}` : 'Немає карток для повторення.'),
      st.fresh > 0 &&
        el(
          'button',
          { class: 'btn primary', onclick: () => renderStudy(topic.id, store.getSettings().newPerDay) },
          `Вчити ще ${Math.min(st.fresh, store.getSettings().newPerDay)} нових`,
        ),
      el('a', { href: '#/', class: 'btn ghost' }, '← До тем'),
    ),
  );
}

// ---------- Router & keys ----------
let keyHandler = null;
document.addEventListener('keydown', (e) => keyHandler?.(e));

function route() {
  keyHandler = null;
  const [, view, id] = location.hash.split('/');
  if (view === 'study' && id) renderStudy(decodeURIComponent(id));
  else renderHome();
}

window.addEventListener('hashchange', route);
route();
