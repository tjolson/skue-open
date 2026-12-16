/* Photo gestures, keyboard zoom and layout. The viewer receives the image,
 * dimensions and location type. Credits and map targets stay in results.js. */
'use strict';

function createPhotoViewer({
  splitOn, sharedScreen, smallPrint, inspecting, roundIndex, switchRoundView,
}) {
  const vp = $('viewport'), img = $('photo'), frame = $('photo-frame');
  const sheet = $('photo-sheet'), photoSwitch = $('photo-switch');
  const mark = $('location-mark');
  const MARK_SPACE = 40;   // 7 px matte + 5 px gap + 24 px icon + 4 px clearance
  const meanings = new Map(Object.entries(words.locations));
  let meaning = '', moving = false, returnTimer = 0;
  const MATTE = 7, MAX = 4;
  // Paper around the photo: less when it shares the screen with the map.
  const pad = () => sharedScreen() ? 5 : 22;
  const belowPhoto = () => !splitOn() && meaning && !inspecting() ? MARK_SPACE : pad();
  const pane = $('photo-mode'), panes = $('round-panes');
  function sizePrint() {
    if (!sharedScreen() || !natural[0]) { pane.style.width = pane.style.height = ''; return; }
    const W = panes.clientWidth, H = panes.clientHeight, border = 2 * pad();
    // Leave room below the print for confirmation and the map hint.
    const width = smallPrint() ? 180 : W * 0.5;
    const height = smallPrint() ? 150 : Math.min(H * 0.66, H - 204);
    const fit = Math.min(1, (width - border) / natural[0], (height - border) / natural[1]);
    pane.style.width = Math.ceil(natural[0] * fit + border) + 'px';
    pane.style.height = Math.ceil(natural[1] * fit + border) + 'px';
  }
  let scale = 1, tx = 0, ty = 0, natural = [0, 0];
  // The view is kept relative — zoom as a multiple of "fit", and the image
  // point under the viewport centre — so it survives mode switches, resizes,
  // rotation and reloads without drifting.
  let rel = null, token = 0, state = 'idle', onChange = () => {}, onState = () => {};

  // Fit shows the whole photo and never enlarges it past its own pixels.
  const fitScale = () => Math.min(1,
    (vp.clientWidth - 2 * pad()) / natural[0],
    (vp.clientHeight - pad() - belowPhoto()) / natural[1]);
  const axis = (size, view, t) => size <= view - 2 * pad()
    ? (view - size) / 2 : Math.min(pad(), Math.max(view - pad() - size, t));

  function updateMark() {
    mark.hidden = !meaning || state !== 'ok' || inspecting();
    mark.classList.toggle('faded', moving || scale > fitScale() * 1.00001);
  }
  function moveMark() {
    clearTimeout(returnTimer);
    if (!moving) { moving = true; updateMark(); }
  }
  function restMark() {
    if (!moving || pts.size) return;
    clearTimeout(returnTimer);
    returnTimer = setTimeout(() => { moving = false; updateMark(); }, 220);
  }

  function apply() {
    const w = natural[0] * scale, h = natural[1] * scale;
    tx = axis(w, vp.clientWidth, tx); ty = axis(h, vp.clientHeight, ty);
    if (!splitOn() && meaning && !inspecting() && scale <= fitScale() * 1.00001) {
      ty = Math.min(ty, vp.clientHeight - h - MARK_SPACE);
    }
    sheet.style.transform = `translate(${tx}px,${ty}px) scale(${scale})`;
    frame.style.cssText =
      `left:${tx - MATTE}px;top:${ty - MATTE}px;width:${w + 2 * MATTE}px;height:${h + 2 * MATTE}px`;
    if (meaning) {
      const inset = splitOn() ? 3 : 0;
      // On a shallow panorama the two corners meet. Leave the resize button clear.
      const clearance = sharedScreen() && h < 70 ? 40 : 0;
      mark.style.maxWidth = splitOn() ? Math.max(0, w - 2 * inset - clearance) + 'px' : '';
      mark.style.right = (vp.clientWidth - tx - w + inset + clearance) + 'px';
      mark.style.top = (ty + h + (splitOn() ? -inset : MATTE + 5)) + 'px';
    }
    updateMark();
  }
  function remember() {
    rel = { z: scale / fitScale(),
            cx: (vp.clientWidth / 2 - tx) / scale, cy: (vp.clientHeight / 2 - ty) / scale };
  }
  function layout() {
    clearTimeout(clickTimer);
    photoSwitch.hidden = !splitOn() || inspecting() || state !== 'ok';
    const label = sharedScreen() ? words.fullSize : words.showMap;
    photoSwitch.setAttribute('aria-label', label);
    photoSwitch.title = label;
    sizePrint();
    if (!natural[0] || !vp.clientWidth) return;       // hidden: nothing to measure
    const fit = fitScale();
    if (rel) {
      scale = Math.min(Math.max(rel.z * fit, fit), Math.max(MAX, fit));
      tx = vp.clientWidth / 2 - rel.cx * scale; ty = vp.clientHeight / 2 - rel.cy * scale;
    } else { scale = fit; tx = ty = 0; }
    apply();
  }
  function zoomAt(factor, cx, cy) {
    // Limit zoom to four times the original image resolution.
    const fit = fitScale();
    const next = Math.min(Math.max(scale * factor, fit), Math.max(MAX, fit));
    if (next === scale) return;
    const r = vp.getBoundingClientRect(), px = cx - r.left, py = cy - r.top;
    tx = px - (px - tx) * (next / scale);
    ty = py - (py - ty) * (next / scale);
    scale = next; apply(); remember();
  }
  function panBy(dx, dy) { tx += dx; ty += dy; apply(); remember(); }
  function reset() { rel = null; layout(); }
  // Double-tap (touch) or double-click: in to a close look at that point, and
  // from any zoom straight back to the whole photo.
  function toggleZoom(cx, cy) {
    if (!reducedMotion()) {
      vp.classList.add('glide');
      setTimeout(() => vp.classList.remove('glide'), 240);
    }
    const fit = fitScale();
    if (scale > fit * 1.05) reset();
    else zoomAt(Math.min(Math.max(1, fit * 2.5), Math.max(MAX, fit)) / scale, cx, cy);
  }

  let settle = 0;
  function flush() {
    if (!settle) return;
    clearTimeout(settle); settle = 0; onChange(rel);
  }
  const changed = () => { clearTimeout(settle); settle = setTimeout(flush, 180); };
  window.addEventListener('pagehide', flush);

  vp.addEventListener('wheel', e => {
    e.preventDefault();
    clearTimeout(clickTimer);
    moveMark();
    // Trackpad pinch arrives as ctrl+wheel with small deltas; give it more bite.
    zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? 0.012 : 0.0016)), e.clientX, e.clientY);
    restMark(); changed();
  }, { passive: false });

  // Give a second click/tap time to zoom before a single click switches views.
  let clickTimer = 0, photoClick = false;
  photoSwitch.onclick = e => {
    if (photoSwitch.hidden) return;
    if (!e.detail) { switchRoundView(); return; }  // keyboard or assistive activation
    if (photoClick && e.detail === 1 && performance.now() - doubleAt > 330) {
      const screen = document.body.dataset.screen, round = roundIndex();
      clickTimer = setTimeout(() => {
        if (splitOn() && !inspecting() && screen === document.body.dataset.screen && roundIndex() === round) switchRoundView();
      }, 330);
    }
  };
  let drag = null, pinch = null, downAt = null;
  // iOS does not send dblclick for touch, so a double-tap is recognised here.
  let tapDown = null, lastTap = null, doubleAt = -Infinity;
  const pts = new Map();
  vp.addEventListener('pointerdown', e => {
    clearTimeout(clickTimer);
    const onPhoto = e.target === photoSwitch;
    if (!onPhoto && e.target.closest('button')) return;
    photoClick = onPhoto && pts.size === 0 && e.button === 0;
    try { (onPhoto ? photoSwitch : vp).setPointerCapture(e.pointerId); } catch {}   // not worth losing the gesture over
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    downAt = [e.clientX, e.clientY];
    tapDown = pts.size === 1 && e.pointerType !== 'mouse'
      ? { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() } : null;
    if (pts.size === 1) { drag = [e.clientX - tx, e.clientY - ty]; vp.classList.add('dragging'); }
    else if (pts.size === 2) {
      moveMark();
      const [a, b] = [...pts.values()];
      pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); drag = null;
    }
  });
  vp.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 4) {
      photoClick = false; moveMark();
    }
    if (pinch && pts.size === 2) {
      const [a, b] = [...pts.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      zoomAt(d / pinch, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      pinch = d;
    } else if (drag) {
      tx = e.clientX - drag[0]; ty = e.clientY - drag[1]; apply(); remember();
    }
  });
  const end = e => {
    if (!pts.delete(e.pointerId)) return;
    if (e.type !== 'pointerup') photoClick = false;
    const now = performance.now();
    const tapped = e.type === 'pointerup' && tapDown && tapDown.id === e.pointerId &&
      now - tapDown.t < 300 && Math.hypot(e.clientX - tapDown.x, e.clientY - tapDown.y) < 10;
    if (tapped && lastTap && now - lastTap.t < 330 &&
        Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 34) {
      lastTap = null; doubleAt = now; moveMark();
      toggleZoom(e.clientX, e.clientY);
    } else lastTap = tapped ? { x: e.clientX, y: e.clientY, t: now } : null;
    tapDown = null;
    if (pts.size < 2) pinch = null;
    if (pts.size === 1) { const [p] = [...pts.values()]; drag = [p[0] - tx, p[1] - ty]; }
    if (pts.size === 0) { drag = null; vp.classList.remove('dragging'); restMark(); }
    changed();
  };
  vp.addEventListener('pointerup', end);
  vp.addEventListener('pointercancel', end);
  vp.addEventListener('lostpointercapture', end);
  vp.addEventListener('dblclick', e => {
    if ((e.target !== photoSwitch && e.target.closest('button')) || performance.now() - doubleAt < 700) return;       // already handled as a touch double-tap
    moveMark(); toggleZoom(e.clientX, e.clientY); restMark(); changed();
  });
  vp.addEventListener('keydown', e => {
    if ((e.target !== vp && e.target !== photoSwitch) || state !== 'ok') return;
    const key = viewKey(e);
    const c = [vp.clientWidth / 2, vp.clientHeight / 2], r = vp.getBoundingClientRect();
    const at = f => zoomAt(f, r.left + c[0], r.top + c[1]);
    const keys = {
      '+': () => at(1.5), '-': () => at(1 / 1.5), '0': reset,
      ArrowLeft: () => panBy(60, 0), ArrowRight: () => panBy(-60, 0),
      ArrowUp: () => panBy(0, 60), ArrowDown: () => panBy(0, -60),
    };
    if (typeof keys[key] !== 'function') return;
    e.preventDefault(); moveMark(); keys[key](); restMark(); changed();
  });
  window.addEventListener('resize', layout);

  function setState(s) {
    state = s;
    vp.dataset.state = s;
    if (s !== 'ok') photoSwitch.hidden = true;
    updateMark();
    $('photo-status-text').textContent =
      s === 'loading' ? words.loadingPhoto : s === 'error' ? words.photoError : '';
    $('photo-retry').hidden = s !== 'error';
    onState(s);
  }
  function load(src, attempt) {
    const mine = ++token;
    setState('loading');
    img.onload = () => {
      if (mine !== token) return;
      if (attempt && !inspecting()) $('thumb-img').src = img.src;
      setState('ok'); layout();
    };
    img.onerror = () => { if (mine === token) setState('error'); };
    img.src = attempt ? `${src}?retry=${attempt}` : src;
  }
  let current = null, attempts = 0;
  $('photo-retry').onclick = () => { if (current) load(current, ++attempts); };

  return {
    show(src, w, h, restore, locationType) {
      clearTimeout(returnTimer); moving = false;
      meaning = meanings.get(locationType) || '';
      mark.hidden = true;
      mark.replaceChildren();
      mark.removeAttribute('aria-label');
      if (meaning) {
        appendLocationIcons(mark, locationType);
      }
      clearTimeout(settle); settle = 0;
      natural = [w, h]; rel = restore || null; attempts = 0;
      // Width/height up front: the frame holds the photo's shape while it loads.
      img.width = w; img.height = h;
      if (src !== current || state !== 'ok') { current = src; load(src, 0); }
      layout();
    },
    layout, flush,
    get view() { return rel; },
    get state() { return state; },
    set onChange(f) { onChange = f; },
    set onState(f) { onState = f; },
  };
}
