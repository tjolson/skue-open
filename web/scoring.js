'use strict';

// Distances are in metres. Game points are [latitude, longitude].
const MAX_SCORE = 1000;
const radiiFor = typeof module === 'undefined' ? targetRadii : require('./radius').targetRadii;
const SQUARES = ['🟩', '🟨', '🟧', '🟥', '⬛'];

function haversine(a, b) {
  const rad = Math.PI / 180;
  const dLat = (b[0] - a[0]) * rad;
  const dLon = (b[1] - a[1]) * rad;
  const h = Math.sin(dLat / 2) ** 2 +
    Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371008.8 * Math.asin(Math.min(1, Math.sqrt(h)));
}

function nearest(guess, answers) {
  let best;
  for (const point of answers) {
    const distance = haversine(guess, point);
    if (!best || distance < best.distance) best = { distance, point };
  }
  return best;
}

// A larger target reduces the effective miss. For large misses, doubling
// the adjusted distance costs about 150 points. An adjusted miss of 10 km scores zero.
function score(distance, radius) {
  const miss = Math.hypot(distance, radius) - radius;
  const penalty = metres => Math.log2(Math.hypot(metres, 100) / 100);
  return Math.round(MAX_SCORE * Math.max(0, 1 - penalty(miss) / penalty(10000)));
}

function bandIndex(distance, radii) {
  const i = radii.findIndex(edge => distance < edge);
  return i === -1 ? radii.length : i;
}

function resultFor(guess, photo) {
  const { distance, point } = nearest(guess, photo.answers);
  const metres = Math.round(distance);
  const radii = radiiFor(photo.relativeDensity, photo.answers);
  return { guess, point, metres, radii, score: score(metres, radii[0]), band: bandIndex(metres, radii) };
}

if (typeof module !== 'undefined') {
  module.exports = { MAX_SCORE, SQUARES, haversine, nearest, score, bandIndex, resultFor };
}
