const state = {
  data: null,
  overview: [],
  audio: {},
  view: 'home',
  unit: 'all',
  category: 'all',
  deck: [],
  index: 0,
  flipped: false,
  mastered: new Set(),
  quizMode: 'all',
  quizIndex: 0,
  answered: null
};

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const unitNames = { 1: 'Hello!', 2: 'Where are you from?', 3: 'What do you do?' };
let activeAudio = null;

function toast(message) {
  const el = $('#toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove('show'), 3000);
}

function playClip(key, button, onEnd) {
  const src = state.audio[key];
  if (!src) {
    toast('Google TTS audio is not built yet. Follow the setup in README.md, then reload.');
    return;
  }
  if (activeAudio?.dataset.key === key) {
    if (!activeAudio.paused) {
      activeAudio.pause();
      if (button) button.textContent = button.dataset.label || '▶';
      return;
    }
    activeAudio.play().catch(() => toast('Audio could not start. Check your device volume and try again.'));
    return;
  }
  if (activeAudio) {
    activeAudio.pause();
    activeAudio.currentTime = 0;
  }
  const audio = new Audio(src);
  audio.dataset.key = key;
  activeAudio = audio;
  if (button) {
    button.dataset.label = button.textContent;
    button.textContent = 'Ⅱ';
  }
  audio.onended = () => {
    if (activeAudio === audio) activeAudio = null;
    if (button) button.textContent = button.dataset.label || '▶';
    onEnd?.();
  };
  audio.onerror = () => {
    if (activeAudio === audio) activeAudio = null;
    if (button) button.textContent = button.dataset.label || '▶';
    toast('Audio file could not be loaded. Reload the page and try again.');
  };
  audio.play().catch(() => {
    if (button) button.textContent = button.dataset.label || '▶';
    toast('Audio could not start. Check your device volume and try again.');
  });
}

async function init() {
  try {
    const [dataResponse, overviewResponse, audioResponse] = await Promise.all([
      fetch('./data.json'),
      fetch('./audio-overview.json'),
      fetch('./audio-generated/manifest.json').catch(() => null)
    ]);
    if (!dataResponse.ok || !overviewResponse.ok) throw new Error('Unable to load study data');
    state.data = await dataResponse.json();
    state.overview = await overviewResponse.json();
    if (audioResponse?.ok) state.audio = await audioResponse.json();
    renderHome();
    bindNav();
  } catch (error) {
    document.querySelector('.hero-copy>p').textContent = 'The study dataset could not be loaded. Please run this site through a local web server or GitHub Pages.';
    console.error(error);
  }
}

function bindNav() {
  $$('[data-view]').forEach(el => el.addEventListener('click', () => showView(el.dataset.view)));
}

function showView(view) {
  state.view = view;
  const isHome = view === 'home';
  $('#home').hidden = !isHome;
  $('#study-view').hidden = isHome;
  $$('.nav-link').forEach(el => el.classList.toggle('active', el.dataset.view === view));
  if (isHome) return;
  if (view === 'flashcards') renderFlashcards();
  if (view === 'listening') renderQuiz();
}

function renderHome() {
  const vocab = state.data.vocabulary;
  $('#vocab-count').textContent = `${vocab.length} words · 3 units`;
  $('#unit-list').innerHTML = [1, 2, 3].map(unit => {
    const entries = vocab.filter(item => item.unit === unit);
    const categoryCount = new Set(entries.map(item => item.category)).size;
    return `<div class="unit-row" role="button" tabindex="0" data-unit="${unit}">
      <span class="unit-number">0${unit}</span>
      <span class="unit-info"><strong>${unitNames[unit]}</strong><span>${entries.length} words · ${categoryCount} categories</span></span>
      <span class="unit-arrow">↗</span>
    </div>`;
  }).join('');
  $$('.unit-row').forEach(el => {
    const go = () => { state.unit = el.dataset.unit; showView('flashcards'); };
    el.addEventListener('click', go);
    el.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); go(); }
    });
  });
  $('#overview-play').addEventListener('click', toggleOverview);
}

function buildDeck() {
  return state.data.vocabulary.filter(item =>
    (state.unit === 'all' || String(item.unit) === String(state.unit)) &&
    (state.category === 'all' || item.category === state.category)
  );
}

function renderFlashcards() {
  const categories = [...new Set(state.data.vocabulary
    .filter(item => state.unit === 'all' || String(item.unit) === String(state.unit))
    .map(item => item.category))].sort();
  $('#study-kicker').textContent = '01 — WORDS THAT STICK';
  $('#study-title').textContent = 'Flashcards';
  $('#study-subtitle').textContent = 'Look, listen, remember. There’s no rush.';
  $('#study-tools').innerHTML = `<select class="select-control" id="unit-filter" aria-label="Filter by unit">
      <option value="all">All units</option>${[1, 2, 3].map(unit => `<option value="${unit}">Unit ${unit} · ${unitNames[unit]}</option>`).join('')}
    </select><select class="select-control" id="category-filter" aria-label="Filter by category">
      <option value="all">All categories</option>${categories.map(category => `<option>${category}</option>`).join('')}
    </select>`;
  $('#unit-filter').value = state.unit;
  $('#category-filter').value = state.category;
  $('#unit-filter').onchange = event => { state.unit = event.target.value; state.category = 'all'; state.index = 0; renderFlashcards(); };
  $('#category-filter').onchange = event => { state.category = event.target.value; state.index = 0; drawFlash(); };
  $('#flashcard-view').hidden = false;
  $('#listening-view').hidden = true;
  state.deck = buildDeck();
  drawFlash();
}

function drawFlash() {
  state.deck = buildDeck();
  if (state.index >= state.deck.length) state.index = 0;
  const item = state.deck[state.index];
  if (!item) { $('#flashcard-view').innerHTML = '<p>No cards match these filters.</p>'; return; }
  const id = `${item.unit}-${item.id}`;
  $('#flashcard-view').innerHTML = `<div class="flash-stage">
    <div class="flash-topline"><span>CARD ${String(state.index + 1).padStart(2, '0')} / ${String(state.deck.length).padStart(2, '0')}</span><span>${state.mastered.size} LEARNED ✳</span></div>
    <div class="progress-line"><span style="width:${(state.index + 1) / state.deck.length * 100}%"></span></div>
    <div class="flashcard" id="flashcard" role="button" tabindex="0" aria-label="Flip flashcard">
      <span class="flash-label">${state.flipped ? 'YOUR NOTES' : 'TRADITIONAL CHINESE'}</span><span class="flash-unit">UNIT 0${item.unit} · ${item.category.toUpperCase()}</span>
      ${state.flipped ? `<div class="flash-answer"><div class="pinyin">${item.pinyin}</div><div class="english">${item.english}</div><div class="simplified">Simplified · ${item.simplified}</div></div>` : `<div class="flash-main">${item.traditional}</div><div class="flash-hint">Tap the card to turn it over</div>`}
    </div>
    <div class="flash-controls"><button class="icon-button" id="prev-card">← Previous</button><span class="flip-note">Space to flip · Hear it spoken</span><button class="icon-button" id="hear-word">▶ Listen</button><button class="icon-button" id="next-card">Next →</button></div>
    <div class="flash-actions"><button class="action-button review" id="needs-review">↻ &nbsp; Needs another look</button><button class="action-button good" id="got-it">✓ &nbsp; I know this one</button></div>
  </div>`;
  const flip = () => { state.flipped = !state.flipped; drawFlash(); };
  $('#flashcard').onclick = flip;
  $('#flashcard').onkeydown = event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); flip(); } };
  $('#prev-card').onclick = () => moveCard(-1);
  $('#next-card').onclick = () => moveCard(1);
  $('#hear-word').onclick = () => playClip(`vocab-${item.unit}-${item.id}`, $('#hear-word'));
  $('#got-it').onclick = () => { state.mastered.add(id); toast('Lovely work. Marked as learned.'); moveCard(1); };
  $('#needs-review').onclick = () => { state.mastered.delete(id); toast('We’ll come back to this one.'); moveCard(1); };
  window.onkeydown = event => {
    if (state.view !== 'flashcards' || event.target.matches('select,input,textarea')) return;
    if (event.code === 'Space') { event.preventDefault(); flip(); }
    else if (event.key === 'ArrowRight') moveCard(1);
    else if (event.key === 'ArrowLeft') moveCard(-1);
  };
}

function moveCard(delta) {
  state.index = (state.index + delta + state.deck.length) % state.deck.length;
  state.flipped = false;
  drawFlash();
}

function filteredQuizzes() {
  return state.data.dialogue_quizzes.filter(quiz => state.quizMode === 'all' || quiz.type === state.quizMode);
}

function getQuizPrompt(quiz) {
  return quiz.prompt_en.replace(/^You hear(?: in English)?:?\s*/, '')
    .replace(/ How do you respond in Chinese\?/, '')
    .replace(/ Choose the correct response in Chinese\./, '')
    .replace(/ Select the appropriate Chinese response\./, '')
    .replace(/ How do you reply in Chinese\?/, '')
    .replace(/ Translate to Chinese\./, '')
    .replace(/ How do you say this in Traditional Chinese\?/, '')
    .replace(/^['“]/, '').replace(/['”]$/, '');
}

function renderQuiz() {
  state.view = 'listening';
  $('#study-kicker').textContent = '02 — HEAR IT, SAY IT';
  $('#study-title').textContent = 'Listening room';
  $('#study-subtitle').textContent = 'Listen for meaning, then choose the response that fits.';
  $('#study-tools').innerHTML = '';
  $('#flashcard-view').hidden = true;
  $('#listening-view').hidden = false;
  drawQuiz();
}

function drawQuiz() {
  const quizzes = filteredQuizzes();
  if (state.quizIndex >= quizzes.length) state.quizIndex = 0;
  const quiz = quizzes[state.quizIndex];
  const isChinese = quiz.type.includes('chinese');
  const prompt = getQuizPrompt(quiz);
  const options = [...quiz.options_zh_trad].sort((a, b) => a === quiz.correct_answer_zh_trad ? -1 : b === quiz.correct_answer_zh_trad ? 1 : 0);
  $('#listening-view').innerHTML = `<div class="quiz-wrap">
    <div class="quiz-mode-row"><button class="mode-pill ${state.quizMode === 'all' ? 'selected' : ''}" data-mode="all">All moments</button><button class="mode-pill ${state.quizMode === 'listening_chinese_respond_chinese' ? 'selected' : ''}" data-mode="listening_chinese_respond_chinese">Chinese → Chinese</button><button class="mode-pill ${state.quizMode === 'listening_english_respond_chinese' ? 'selected' : ''}" data-mode="listening_english_respond_chinese">English → Chinese</button></div>
    <article class="quiz-card"><div class="quiz-count">MOMENT ${state.quizIndex + 1} OF ${quizzes.length} · UNIT 0${quiz.unit}</div>
      <h2 class="quiz-prompt">${isChinese ? 'Listen, then choose the response that makes sense.' : prompt}</h2>
      ${isChinese ? `<div class="audio-prompt"><button id="play-prompt" class="audio-play" aria-label="Play Chinese prompt">▶</button><div><div class="audio-text">${quiz.audio_text_zh_trad}</div><div class="audio-sub">${quiz.audio_text_pinyin}</div></div></div>` : `<div class="audio-prompt"><button id="play-prompt" class="audio-play" aria-label="Play English prompt">▶</button><div><div class="audio-sub">LISTEN IN ENGLISH</div><div>${prompt}</div></div></div>`}
      <div class="answers">${options.map((option, index) => `<button class="answer-option ${state.answered ? (option === quiz.correct_answer_zh_trad ? 'correct' : option === state.answered ? 'incorrect' : '') : ''}" data-answer="${encodeURIComponent(option)}" ${state.answered ? 'disabled' : ''}>${String.fromCharCode(65 + index)}.&nbsp; ${option}</button>`).join('')}</div>
      ${state.answered ? `<div class="answer-feedback ${state.answered === quiz.correct_answer_zh_trad ? '' : 'wrong'}"><strong>${state.answered === quiz.correct_answer_zh_trad ? 'That’s right — nicely heard.' : 'Not quite. Here’s the shape of it.'}</strong>${quiz.explanation}<br><span class="audio-sub">${quiz.correct_answer_pinyin || ''} ${quiz.correct_answer_en ? `· ${quiz.correct_answer_en}` : ''}</span> <button class="answer-audio" id="play-answer" aria-label="Hear the correct Mandarin answer">▶ Hear answer</button></div>` : ''}
      <div class="quiz-bottom"><span>TRY SAYING THE ANSWER ALOUD</span>${state.answered ? '<button class="next-question" id="next-quiz">Next moment →</button>' : ''}</div>
    </article>
  </div>`;
  $$('[data-mode]').forEach(button => button.onclick = () => { state.quizMode = button.dataset.mode; state.quizIndex = 0; state.answered = null; drawQuiz(); });
  $('#play-prompt').onclick = () => playClip(`quiz-prompt-${quiz.id}`, $('#play-prompt'));
  $$('.answer-option').forEach(button => button.onclick = () => { state.answered = decodeURIComponent(button.dataset.answer); drawQuiz(); });
  if (state.answered) {
    $('#play-answer').onclick = () => playClip(`quiz-answer-${quiz.id}`, $('#play-answer'));
    $('#next-quiz').onclick = () => { state.quizIndex = (state.quizIndex + 1) % quizzes.length; state.answered = null; drawQuiz(); };
  }
}

let overviewIndex = 0;
function toggleOverview() {
  if (activeAudio && activeAudio.dataset.key.startsWith('overview-') && !activeAudio.paused) {
    activeAudio.pause();
    $('#overview-play').textContent = '▶';
    $('#overview-status').textContent = 'Paused · tap to listen again';
    return;
  }
  overviewIndex = 0;
  playOverviewPart();
}

function playOverviewPart() {
  if (overviewIndex >= state.overview.length) {
    $('#overview-play').textContent = '▶';
    $('#overview-status').textContent = 'A spoken guide, made for you';
    $('.overview-progress span').style.width = '100%';
    setTimeout(() => { $('.overview-progress span').style.width = '0'; }, 1000);
    return;
  }
  const segment = state.overview[overviewIndex];
  const clipKey = `overview-${overviewIndex + 1}`;
  if (!state.audio[clipKey]) {
    $('#overview-status').textContent = 'Google TTS clips need setup';
    playClip(clipKey, $('#overview-play'));
    return;
  }
  $('#overview-status').textContent = `${segment.host} · part ${overviewIndex + 1} of ${state.overview.length}`;
  $('.overview-progress span').style.width = `${overviewIndex / state.overview.length * 100}%`;
  playClip(clipKey, $('#overview-play'), () => { overviewIndex++; playOverviewPart(); });
}

init();
