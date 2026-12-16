'use strict';

// GeoJSON uses longitude first. Leaflet and the game use latitude first.
function polygonsFor(feature) {
  const { type, coordinates } = feature.geometry;
  if (type !== 'Polygon' && type !== 'MultiPolygon') throw new Error('Expected a polygon boundary');
  const shapes = type === 'Polygon' ? [coordinates] : coordinates;
  return shapes.map(shape => shape.map(ring => ring.map(([x, y]) => [y, x])));
}

function containsPoint(polygons, [lat, lon]) {
  function inside(ring) {
    let hit = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [y, x] = ring[i], [v, u] = ring[j];
      if ((y > lat) !== (v > lat) && lon < x + (u - x) * (lat - y) / (v - y)) hit = !hit;
    }
    return hit;
  }
  return polygons.some(([outline, ...holes]) => inside(outline) && !holes.some(inside));
}

if (typeof module !== 'undefined') module.exports = { polygonsFor, containsPoint };

const pinIcon = () => L.divIcon({
  className: 'mk mk-guess', iconSize: [30, 40], iconAnchor: [15, 39],
  html: '<svg viewBox="0 0 30 40" width="30" height="40" aria-hidden="true">' +
        '<path d="M15 1.5C7.5 1.5 1.5 7.4 1.5 14.8c0 9.6 13.5 23.7 13.5 23.7s13.5-14.1 13.5-23.7C28.5 7.4 22.5 1.5 15 1.5z"/>' +
        '<circle cx="15" cy="14.8" r="4.6"/></svg>',
});
const truthIcon = () => L.divIcon({
  className: 'mk mk-truth', iconSize: [30, 30], iconAnchor: [15, 15],
  html: '<svg viewBox="0 0 30 30" width="30" height="30" aria-hidden="true">' +
        '<circle class="halo" cx="15" cy="15" r="13.5"/><circle class="ring" cx="15" cy="15" r="10"/>' +
        '<circle class="dot" cx="15" cy="15" r="4"/></svg>',
});

function baseMap(id, area, options = {}) {
  const map = L.map(id, {
    zoomControl: false, minZoom: city.tiles.minZoom, maxZoom: city.tiles.maxZoom,
    zoomAnimation: !reducedMotion(), ...options,
  });
  map.attributionControl.setPrefix(false);
  const world = [[-85.0511, -180], [85.0511, -180], [85.0511, 180], [-85.0511, 180]];
  L.polygon([world, ...area.flat()], {
    className: 'boundary-mask', interactive: false, stroke: false, fillRule: 'evenodd',
  }).addTo(map);
  L.polygon(area, { className: 'boundary-edge', fill: false, interactive: false }).addTo(map);
  L.control.zoom({
    position: 'topright', zoomInTitle: words.zoomIn, zoomOutTitle: words.zoomOut,
  }).addTo(map);
  map.getContainer().addEventListener('keydown', event => {
    if (event.target !== map.getContainer()) return;
    const key = viewKey(event);
    if (key === '+') map.zoomIn();
    else if (key === '-') map.zoomOut();
    else return;
    event.preventDefault();
    event.stopPropagation();
  });
  return map;
}

function addRoundTiles(map, getPin, onState) {
  let current, pinReady;
  const tiles = L.tileLayer(city.tiles.url, city.tiles);
  const requests = new Map();
  function check() {
    if (document.body.dataset.screen !== 'map-mode' || map.getZoom() == null) return;
    const { min, max } = map.getPixelBounds();
    const size = tiles.getTileSize();
    // A pin can be restored or moved while only part of the map is loaded.
    const pin = getPin();
    const target = pin && map.project(pin).round().unscaleBy(size).floor();
    let pending = false, failed = false, ready = false, covered = false;
    for (const {coords: {x, y, z}, state} of requests.values()) {
      // Leaflet retains tiles beyond the viewport and at the previous zoom.
      if (z !== map.getZoom() || x * size.x >= max.x || (x + 1) * size.x <= min.x ||
          y * size.y >= max.y || (y + 1) * size.y <= min.y) continue;
      if (state === 'ready') {
        ready = true;
        if (target && x === target.x && y === target.y) covered = true;
      }
      if (state === 'loading') pending = true;
      if (state === 'failed') failed = true;
    }
    let state = 'loading';
    if (ready) state = failed ? 'partial' : 'ready';
    else if (failed && !pending) state = 'failed';
    if (current !== state || pinReady !== covered) {
      current = state;
      pinReady = covered;
      onState(state, covered);
    }
  }
  tiles.on('tileloadstart', event => {
    requests.set(event.tile, { coords: event.coords, state: 'loading' });
    check();
  });
  tiles.on('tileload tileerror', e => {
    const request = requests.get(e.tile);
    if (request) { request.state = e.type === 'tileload' ? 'ready' : 'failed'; check(); }
  });
  tiles.on('tileunload', e => { requests.delete(e.tile); check(); });
  tiles.addTo(map);
  map.on('moveend resize', check);
  $('map-retry').onclick = () => tiles.redraw();
  window.addEventListener('online', () => {
    if (current === 'failed' || current === 'partial') tiles.redraw();
  });
  return check;
}

function createGuessMap(area, { onPin, onMove, onState, onOutside }) {
  const map = baseMap('map', area, {
    maxBounds: city.bounds, maxBoundsViscosity: 1, doubleClickZoom: false,
  });
  let pin = null;
  let ready = false;
  const checkTiles = addRoundTiles(map, () => pin, (state, pinReady) => {
    ready = state === 'ready' || state === 'partial';
    onState(state, pinReady);
  });
  const marker = L.marker([0, 0], {
    icon: pinIcon(), title: words.guess, alt: words.guess, interactive: false, keyboard: false,
  });
  function setPin(point) {
    pin = point;
    if (point) marker.setLatLng(point).addTo(map);
    else marker.remove();
    checkTiles();
  }
  function place(point) {
    if (!ready) return;
    if (point && !containsPoint(area, point)) return onOutside();
    setPin(point);
    onPin(point);
  }

  // A single click places the pin immediately. A double-click zooms
  // without moving the guess that was there before the first click.
  const box = map.getContainer();
  let firstClick = null;
  map.on('click', event => {
    if (event.originalEvent?.detail !== 2) firstClick = { pin };
    place([event.latlng.lat, event.latlng.lng]);
  });
  function zoom(point, previousPin) {
    setPin(previousPin);
    onPin(previousPin);
    map.setZoomAround(point, map.getZoom() + 1);
    firstClick = null;
  }
  map.on('dblclick', event => {
    if (firstClick) zoom(event.containerPoint, firstClick.pin);
  });

  // Touch browsers can deliver two independent clicks. Ignore drags,
  // long presses and pinches, and consume the second tap before it clicks.
  let finger, tap;
  function clearTouches() { finger = tap = null; }
  const distance = (a, b) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  box.addEventListener('touchstart', event => {
    if (event.touches.length !== 1 || event.target.closest('.leaflet-control')) return clearTouches();
    finger = { start: event.touches[0], time: event.timeStamp, pin };
  }, { passive: true });
  box.addEventListener('touchmove', event => {
    if (finger && distance(finger.start, event.touches[0]) > 12) clearTouches();
  }, { passive: true });
  box.addEventListener('touchcancel', clearTouches);
  box.addEventListener('touchend', event => {
    const end = event.changedTouches[0];
    if (!finger || event.touches.length || event.timeStamp - finger.time > 300 ||
        distance(finger.start, end) > 12) return clearTouches();
    if (tap && finger.time - tap.time <= 500 && distance(tap.end, end) <= 32) {
      event.preventDefault();
      zoom(map.mouseEventToContainerPoint(end), tap.pin);
      clearTouches();
    } else {
      tap = { end, time: event.timeStamp, pin: finger.pin };
      finger = null;
    }
  }, { passive: false });

  // Enter confirms an existing pin. Shift+Enter repositions it by keyboard.
  box.addEventListener('keydown', event => {
    if (event.target !== box || viewKey(event) !== 'Enter' || event.repeat || (pin && !event.shiftKey)) return;
    const center = map.getCenter();
    place([center.lat, center.lng]);
    event.preventDefault();
  });
  map.on('moveend', () => {
    if (document.body.dataset.screen !== 'map-mode') return;
    const c = map.getCenter();
    onMove({ center: [c.lat, c.lng], zoom: map.getZoom() });
  });

  return {
    show(point, camera, inset) {
      firstClick = null;
      clearTouches();
      map.invalidateSize({ pan: false });
      if (camera) map.setView(camera.center, camera.zoom, { animate: false });
      else map.fitBounds(city.view, { paddingTopLeft: [inset, 0], animate: false });
      setPin(point);
    },
  };
}
