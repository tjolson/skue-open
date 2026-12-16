'use strict';

const area = polygonsFor(boundary);
// The density-based edition has its own progress so earlier scores stay intact.
const gameKey = 'skue.open.' + city.id + '.v2';
const draftKey = gameKey + '.draft';
const split = matchMedia('(min-width: 900px) and (min-height: 540px)');
const wide = matchMedia('(min-width: 960px)');
const screenName = () => document.body.dataset.screen;
const complete = () => results.length === photos.length;
const validPoint = point => Array.isArray(point) && point.length === 2 && point.every(Number.isFinite);

function read(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}

function loadResults() {
  const saved = read(gameKey);
  if (!Array.isArray(saved) || saved.length > photos.length || !saved.every((item, i) =>
    item?.id === photos[i]?.id && validPoint(item?.guess) && containsPoint(area, item.guess))) return [];
  return saved.map((item, i) => resultFor(item.guess, photos[i]));
}

const results = loadResults();
let draft = read(draftKey);
if (!draft || draft.id !== photos[results.length]?.id) draft = {};
if (!validPoint(draft.pin) || !containsPoint(area, draft.pin)) delete draft.pin;
if (!validPoint(draft.camera?.center) || !Number.isFinite(draft.camera.zoom)) delete draft.camera;
if (![draft.view?.z, draft.view?.cx, draft.view?.cy].every(Number.isFinite)) delete draft.view;

function saveDraft() {
  // Drafts are optional. Only the confirmed guess unlocks the result.
  try { localStorage.setItem(draftKey, JSON.stringify(draft)); } catch {}
}

let index = 0;
let inspecting = false;
let small = false;
let guessMap;
let mapState = 'loading';
let pinReady = false;
let warning = '';
let warningTimer;
let revealAt = 0;

const viewer = createPhotoViewer({
  splitOn: () => split.matches,
  sharedScreen: () => split.matches && screenName() === 'map-mode',
  smallPrint: () => small,
  inspecting: () => inspecting,
  roundIndex: () => index,
  switchRoundView,
});
viewer.onChange = view => {
  if (inspecting || index !== results.length) return;
  draft.view = view;
  saveDraft();
};
viewer.onState = updateControls;

function updateControls() {
  const photoReady = viewer.state === 'ok';
  const failed = mapState === 'failed';
  const partial = mapState === 'partial';
  $('to-map').disabled = !photoReady;
  $('map-retry').hidden = !failed && !partial;
  $('confirm').hidden = failed;
  $('confirm').disabled = !photoReady || !draft.pin || !pinReady || index !== results.length;
  let status = draft.pin ? words.movePin : words.placePin;
  if (failed) status = words.mapError;
  if (partial) status = words.partialMap;
  if (mapState === 'loading') status = words.loadingMap;
  const hint = $('map-hint');
  hint.parentNode.hidden = split.matches && mapState === 'ready' && !warning;
  hint.textContent = warning || status;
  hint.classList.toggle('warn', !!warning || failed || partial);
}

function showGuessMap() {
  guessMap ??= createGuessMap(area, {
    onPin(pin) {
      warning = '';
      draft.pin = pin;
      saveDraft();
      updateControls();
    },
    onMove(camera) {
      draft.camera = camera;
      saveDraft();
    },
    onState(state, covered) {
      mapState = state;
      pinReady = covered;
      updateControls();
    },
    onOutside() {
      warning = words.outside;
      updateControls();
      clearTimeout(warningTimer);
      warningTimer = setTimeout(() => {
        if (warning === words.outside) warning = '';
        updateControls();
      }, 3000);
    },
  });
  const inset = split.matches ? $('photo-mode').getBoundingClientRect().right : 0;
  guessMap.show(draft.pin, draft.camera, inset);
  updateControls();
}

function confirmGuess() {
  if (screenName() !== 'map-mode' || index !== results.length || $('confirm').disabled) return;
  viewer.flush();
  const guesses = results.map((r, i) => ({ id: photos[i].id, guess: r.guess }));
  guesses.push({ id: photos[index].id, guess: draft.pin });
  try {
    localStorage.setItem(gameKey, JSON.stringify(guesses));
  } catch {
    warning = words.saveError;
    updateControls();
    return;
  }

  results.push(resultFor(draft.pin, photos[index]));
  draft = {};
  saveDraft();
  // Close the map. The saved guess turns the underlying photo into its reveal.
  closeMap();
}

function replay() {
  try {
    localStorage.removeItem(draftKey);
    localStorage.removeItem(gameKey);
  } catch {
    $('summary-note').classList.remove('silent');
    $('summary-note').textContent = words.replayError;
    return;
  }
  // Start with a clean document, including the archive and all result maps.
  history.replaceState({ screen: 'photo-mode', index: 0 }, '');
  location.reload();
}

function home() {
  $('home-fresh').hidden = complete();
  $('home-finished').hidden = !complete();
  if (complete()) {
    const cover = el('img');
    cover.src = imageURL(photos[0]);
    cover.alt = '';
    $('home-cover-photo').replaceChildren(cover);
    renderTotal('home-', results);
    renderSquares($('home-squares'), results);
    return;
  }
  const photo = photos[results.length];
  const image = $('home-photo');
  image.width = photo.width;
  image.height = photo.clueHeight;
  image.style.aspectRatio = photo.width + ' / ' + photo.clueHeight;
  image.onerror = () => { image.hidden = true; };
  image.src = imageURL(photo);
  image.hidden = false;
  $('start-btn').firstElementChild.textContent = results.length || draft.id
    ? words.resume(results.length, photos.length) : words.start;
}

function showPhoto(screen, photo) {
  $('to-map').hidden = inspecting;
  $('inspect-back').hidden = !inspecting;
  if (inspecting) {
    viewer.show(imageURL(photo), photo.width, photo.height);
    return;
  }
  draft.id = photo.id;
  draft.screen = screen;
  saveDraft();
  const thumb = $('thumb-img');
  const ratio = 92 / Math.max(photo.width, photo.clueHeight);
  thumb.width = Math.round(photo.width * ratio);
  thumb.height = Math.round(photo.clueHeight * ratio);
  thumb.src = imageURL(photo);
  viewer.show(imageURL(photo), photo.width, photo.clueHeight, draft.view, photo.locationType);
  if (screen === 'map-mode') showGuessMap();
  updateControls();
}

function header(screen) {
  const back = inspecting || screen === 'summary' || screen === 'revisit';
  document.body.dataset.bar = back ? 'back' : 'round';
  $('back-nav').hidden = screen !== 'revisit';
  $('back-pos').textContent = screen === 'revisit' ? words.review(index + 1, photos.length) : '';
  $('back').textContent = inspecting ? words.back : screen === 'revisit' ? words.backToResult : words.home;
  if (!back && screen !== 'start') {
    $('decade').textContent = words.decade(photos[index].decade);
    $('bar-squares').setAttribute('aria-label', words.progress(index + 1, photos.length));
    renderSquares($('bar-squares'), results, index);
  }
  $('revisit-prev').disabled = index === 0;
  $('revisit-next').disabled = index === photos.length - 1;
}

function review(i) {
  if (i >= 0 && i < photos.length) navigate('revisit', i, screenName() === 'revisit');
}

function inspect() {
  const pane = screenName() === 'reveal' ? $('reveal-scroll') : $('revisit');
  history.replaceState({ ...history.state, scroll: pane.scrollTop }, '');
  navigate('inspect', index);
}

function render(state) {
  viewer.flush();
  let screen = state?.screen || 'start';
  index = Number.isInteger(state?.index) ? state.index : 0;
  // Browser history can point to an earlier game after a replay.
  if (!photos[index] || (['summary', 'revisit'].includes(screen) && !complete()) ||
      (['inspect', 'reveal'].includes(screen) && !results[index])) screen = 'start';
  if (screen === 'photo-mode' || screen === 'map-mode') {
    if (results[index]) {
      screen = 'reveal';
      history.replaceState({ screen, index }, '');
    } else if (index !== results.length) screen = 'start';
  }
  const animate = screenName() === 'map-mode' && !reducedMotion();
  inspecting = screen === 'inspect';
  if (inspecting) screen = 'photo-mode';
  warning = '';
  document.body.dataset.screen = screen;
  const pane = screen === 'reveal' ? $('reveal-scroll') : $(screen);
  pane.querySelector('.foot-slot')?.append($('foot'));
  header(screen);

  const photo = photos[index];
  if (screen === 'start') home();
  if (screen === 'photo-mode' || screen === 'map-mode') showPhoto(screen, photo);
  if (screen === 'reveal') {
    revealAt = performance.now();
    revealRound(results[index], photo, index === photos.length - 1, inspect, animate);
  }
  if (screen === 'summary') renderSummary(results, review);
  if (screen === 'revisit') reviewRound(results[index], photo, inspect);
  pane.scrollTop = state?.scroll || 0;
  $(screen).tabIndex = -1;
  $(screen).focus({ preventScroll: true });
}

function navigate(screen, i = 0, replace = false) {
  const state = { screen, index: i };
  if (replace) history.replaceState(state, '');
  else history.pushState(state, '');
  render(state);
}

// Keep one map entry above the photo, even when resuming from home.
function openMap(i) {
  if (screenName() !== 'photo-mode') history.pushState({ screen: 'photo-mode', index: i }, '');
  history.pushState({ screen: 'map-mode', index: i, overPhoto: true }, '');
  render(history.state);
}

function closeMap() {
  if (history.state?.overPhoto) history.back();
  else navigate('photo-mode', index, true);
}

function switchRoundView() {
  if (inspecting) return;
  if (screenName() === 'map-mode') closeMap();
  else if (screenName() === 'photo-mode' && viewer.state === 'ok') openMap(index);
}

function layout() {
  document.body.dataset.split = split.matches ? 'beside' : '';
  const parent = wide.matches ? $('reveal-body') : $('reveal');
  if ($('reveal-actions').parentNode !== parent) parent.append($('reveal-actions'));
  viewer.layout();
  const screen = screenName();
  if (screen === 'map-mode') showGuessMap();
  if (screen === 'summary') summaryMap(results, review);
  if (screen === 'reveal' || screen === 'revisit') resultMap(screen, results[index], photos[index]);
}

$('start-btn').onclick = () => {
  if (draft.screen === 'map-mode') openMap(results.length);
  else navigate('photo-mode', results.length);
};
$('instructions').onclick = () => location.assign('about.html');
$('round-home').onclick = () => navigate('start');
$('home-result').onclick = () => navigate('summary');
$('back').onclick = () => {
  if (inspecting) history.back();
  else navigate(screenName() === 'revisit' ? 'summary' : 'start', 0, true);
};
$('to-map').onclick = $('thumb').onclick = switchRoundView;
$('inspect-back').onclick = () => history.back();
$('print-toggle').dataset.size = 'M';
$('print-toggle').onclick = event => {
  small = !small;
  const button = $('print-toggle');
  button.dataset.size = small ? 'S' : 'M';
  button.title = small ? words.larger : words.smaller;
  button.setAttribute('aria-label', button.title);
  viewer.layout();
  if (event.detail) $('viewport').focus({ preventScroll: true });
};
$('confirm').onclick = confirmGuess;
$('next').onclick = () => {
  if (index === photos.length - 1) navigate('summary', 0, true);
  else navigate('photo-mode', index + 1, true);
};
$('next-game').onclick = replay;
$('revisit-prev').onclick = () => review(index - 1);
$('revisit-next').onclick = () => review(index + 1);
window.addEventListener('keydown', event => {
  if (event.defaultPrevented || event.repeat) return;
  const key = viewKey(event);
  if (key === 'Escape' && inspecting) history.back();
  if (screenName() === 'revisit' && !event.target.closest('.leaflet-container')) {
    if (key === 'ArrowLeft') review(index - 1);
    if (key === 'ArrowRight') review(index + 1);
  }
  if (inspecting || event.target.closest('button,a')) return;
  if (key === 'Enter') {
    if (screenName() === 'map-mode') confirmGuess();
    // A quick second Enter must not skip the result.
    else if (screenName() === 'reveal' && performance.now() - revealAt > 500) $('next').click();
  }
  if (key === ' ' && ['photo-mode', 'map-mode'].includes(screenName())) {
    event.preventDefault();
    switchRoundView();
  }
});
window.addEventListener('resize', layout);
window.addEventListener('popstate', event => render(event.state));
window.addEventListener('storage', event => {
  if (event.key === gameKey) location.reload();
});

layout();
render(history.state);
