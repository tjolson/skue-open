'use strict';

// Archive information is rendered only for rounds with saved guesses.
function archive(box, photo, inspect, extra) {
  const entry = el('div', 'archive-entry');
  const sameTitle = photo.title.toLocaleLowerCase(city.locale) === photo.place.toLocaleLowerCase(city.locale);
  const where = sameTitle ? photo.year : [photo.place, photo.year].join(' · ');
  const open = el('button', 'archive-photo');
  open.setAttribute('aria-label', words.fullSize);
  open.onclick = inspect;
  const image = el('img');
  image.alt = photo.title;
  image.width = photo.width;
  image.height = photo.height;
  image.src = imageURL(photo);
  open.append(image);
  entry.append(el('h2', 'archive-title', photo.title), el('p', 'archive-where', where), open);

  const card = el('section', 'archive-credit');
  const credit = el('p', 'credit-photographer');
  credit.append(el('span', 'label', words.photographer), photo.photographer);
  const links = el('p', 'credit-links');
  links.append(sourceLink(photo.licenceUrl, photo.licence), ' · ', sourceLink(photo.sourceUrl, words.original));
  card.append(el('h3', '', photo.institution), credit, links);
  box.replaceChildren(entry);
  if (extra) box.append(extra);
  box.append(card);
}

const ringsIcon = '<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">' +
  '<circle cx="10" cy="10" r="8"/><circle cx="10" cy="10" r="4"/></svg>';

function resultLegend(legend, photo) {
  const items = el('span', 'legend-items');
  function addSymbol(className, svg, label, extra = '') {
    const item = el('span', 'item ' + extra);
    const icon = el('span', className);
    icon.innerHTML = svg;
    item.append(icon, label);
    items.append(item);
  }
  addSymbol('mk-guess', pinIcon().options.html, words.guess);
  addSymbol('mk-truth', truthIcon().options.html, photo.answers.length > 1 ? words.answers : words.answer);
  addSymbol('rings-icon', ringsIcon, words.rings, 'legend-rings');
  const mark = el('span', 'result-location-mark');
  mark.setAttribute('role', 'img');
  appendLocationIcons(mark, photo.locationType);
  legend.replaceChildren(items, mark);
}

function ringToggle(map, legend) {
  const control = new L.Control({ position: 'topright' });
  const bar = el('div', 'leaflet-bar ring-toggle');
  const button = el('button');
  button.innerHTML = ringsIcon;
  bar.append(button);
  L.DomEvent.disableClickPropagation(bar);
  control.onAdd = () => bar;
  control.addTo(map);
  function show(visible) {
    legend.classList.toggle('rings-shown', visible);
    map.getContainer().classList.toggle('rings-off', !visible);
    button.title = visible ? words.hideRings : words.showRings;
    button.setAttribute('aria-label', button.title);
    button.setAttribute('aria-pressed', String(visible));
  }
  show(false);
  button.onclick = () => show(!legend.classList.contains('rings-shown'));
}

// Draw each colour as an annulus so transparent bands never overlap.
function drawBands(layer, [lat, lon], radii) {
  let inner;
  radii.forEach((metres, index) => {
    const outer = Array.from({ length: 90 }, (_, i) => {
      const t = 2 * Math.PI * i / 90;
      return [lat + metres * Math.cos(t) / 111320,
        lon + metres * Math.sin(t) / (111320 * Math.cos(lat * Math.PI / 180))];
    });
    L.polygon(inner ? [outer, inner] : outer, {
      interactive: false, stroke: false, className: 'ring-fill b' + index,
    }).addTo(layer);
    L.circle([lat, lon], {
      interactive: false, radius: metres, fill: false, className: 'ring b' + index,
    }).addTo(layer);
    inner = outer;
  });
}

const resultMaps = new Map();

function mapFor(screen) {
  if (!resultMaps.has(screen)) {
    const map = baseMap(screen + '-map', area, { dragging: !L.Browser.mobile });
    L.tileLayer(city.tiles.url, city.tiles).addTo(map);
    if (screen !== 'summary') ringToggle(map, $(screen + '-legend'));
    resultMaps.set(screen, { map, layer: L.layerGroup().addTo(map) });
  }
  const view = resultMaps.get(screen);
  view.layer.clearLayers();
  view.map.invalidateSize({ pan: false });
  return view;
}

function resultMap(screen, result, photo) {
  resultLegend($(screen + '-legend'), photo);
  const { map, layer } = mapFor(screen);
  drawBands(layer, result.point, result.radii);
  const line = [result.guess, result.point];
  L.polyline(line, { className: 'guess-line', interactive: false }).addTo(layer);
  for (const point of photo.answers) {
    L.marker(point, { icon: truthIcon(), title: words.answer, alt: words.answer }).addTo(layer);
  }
  L.marker(result.guess, {
    icon: pinIcon(), title: words.guess, alt: words.guess, zIndexOffset: 100,
  }).addTo(layer);
  // Keep the pin and answer clear of the zoom and colour controls.
  const buttons = map.getContainer().querySelector('.leaflet-top.leaflet-right');
  const right = Math.max(56, buttons.offsetWidth + 15 + 8);
  map.fitBounds(line, {
    paddingTopLeft: [56, 56], paddingBottomRight: [right, 56], maxZoom: 16, animate: false,
  });
}

function summaryMap(results, review) {
  $('summary-where').hidden = !matchMedia('(min-width: 960px)').matches;
  if ($('summary-where').hidden) return;
  const { map, layer } = mapFor('summary');
  const points = [];
  results.forEach(({ point, guess, band, metres }, i) => {
    points.push(point, guess);
    L.polyline([guess, point], { className: 'guess-line', interactive: false }).addTo(layer);
    L.marker(guess, {
      interactive: false, keyboard: false, icon: L.divIcon({ className: 'mk-dot', iconSize: [12, 12] }),
    }).addTo(layer);
    const icon = L.divIcon({ className: 'mk-round b' + band, html: String(i + 1), iconSize: [26, 26] });
    const marker = L.marker(point, { icon, title: words.round(i + 1), zIndexOffset: 100 });
    marker.on('add', () => {
      marker.getElement().setAttribute('aria-label', words.markerLabel(i + 1, distanceText(metres)));
    });
    marker.on('click', () => review(i)).addTo(layer);
  });
  map.fitBounds(points, { padding: [48, 48], maxZoom: 16, animate: false });
}

function revealRound(result, photo, last, inspect, animate) {
  archive($('reveal-archive'), photo, inspect);
  const [value, unit] = distParts(result.metres);
  $('cell-distance').className = 'beat sq b' + result.band;
  $('cell-distance').setAttribute('aria-label', words.bands[result.band]);
  $('reveal-distance').replaceChildren(value, ' ', el('span', 'unit', unit));
  $('cell-score').classList.toggle('close', result.band === 0);
  $('reveal-score').textContent = number.format(result.score);
  $('reveal-max').textContent = ' / ' + number.format(MAX_SCORE);
  $('next-label').textContent = last ? words.result : words.next;
  resultMap('reveal', result, photo);
  const beats = document.querySelectorAll('#reveal .beat');
  for (const beat of beats) beat.classList.remove('on');
  document.body.classList.toggle('instant', !animate);
  void $('reveal').offsetHeight;
  for (const beat of beats) beat.classList.add('on');
}

function reviewRound(result, photo, inspect) {
  archive($('revisit-archive'), photo, inspect, $('revisit-where'));
  $('revisit-band').className = 'sq b' + result.band;
  $('revisit-band').hidden = false;
  $('revisit-band').setAttribute('aria-label', words.bands[result.band]);
  $('revisit-result').textContent = [distanceText(result.metres), words.score(number.format(result.score))].join(' · ');
  resultMap('revisit', result, photo);
}

function renderSquares(list, results, active = -1) {
  list.replaceChildren();
  photos.forEach((_, i) => {
    const result = results[i];
    const style = result ? 'b' + result.band : i === active ? 'slot now' : 'slot';
    const square = el('li', 'sq ' + style);
    const band = result ? ': ' + words.bands[result.band] : '';
    square.title = words.round(i + 1) + band;
    square.setAttribute('aria-label', square.title);
    list.append(square);
  });
}

function renderTotal(prefix, results) {
  const total = results.reduce((sum, r) => sum + r.score, 0);
  const max = results.length * MAX_SCORE;
  document.body.classList.toggle('perfect-score', total === max);
  $('score-cover').classList.toggle('gold', total === max);
  $(prefix + 'total').replaceChildren(el('span', 'hero-n', number.format(total)),
    el('span', 'hero-of', ' / ' + number.format(max)));
  enableSharing(prefix, results);
}

function renderSummary(results, review) {
  renderTotal('summary-', results);
  $('summary-rows').replaceChildren();
  results.forEach((result, i) => {
    const row = el('button', 'row');
    const thumb = el('img', 'row-thumb');
    thumb.src = imageURL(photos[i]);
    thumb.alt = '';
    const description = el('span', 'row-text');
    description.append(el('span', 'row-place', photos[i].place), el('span', 'row-dist', distanceText(result.metres)));
    const points = el('span', 'row-score');
    points.append(el('span', 'sq b' + result.band), number.format(result.score));
    row.append(el('span', 'row-n', i + 1), thumb, description, points);
    row.setAttribute('aria-label', words.reviewLabel(i + 1, photos[i].place,
      distanceText(result.metres), number.format(result.score)));
    row.title = words.reviewHint;
    row.onclick = () => review(i);
    const item = el('li');
    item.append(row);
    $('summary-rows').append(item);
  });
  summaryMap(results, review);
}
