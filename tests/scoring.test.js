'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { haversine, nearest, score, bandIndex, resultFor } = require('../web/scoring');
const { polygonsFor, containsPoint } = require('../web/maps');

test('distances in metres account for latitude and longitude wrap', () => {
  for (const lat of [-60, 0, 60]) {
    const expected = 111195 * Math.cos(lat * Math.PI / 180);
    const distance = haversine([lat, 179.5], [lat, -179.5]);
    assert.ok(Math.abs(distance - expected) < 1);
  }
  assert.equal(haversine([-14, 88], [-14, 88]), 0);
});

test('the nearest accepted answer determines both score and colour', () => {
  const guess = [-12, 31];
  const answers = [[-12.5, 31.7], [-12.001, 31]];
  assert.deepEqual(nearest(guess, answers).point, answers[1]);
  const result = resultFor(guess, { answers, relativeDensity: 1 });
  assert.equal(result.metres, 111);
  assert.equal(result.radii[0], 71);
  assert.equal(result.score, score(111, 71));
  assert.equal(result.band, 1);
});

test('a wider target softens a miss and the score falls to zero', () => {
  const distances = [0, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 15000];
  assert.deepEqual(distances.map(d => score(d, 100)), [1000, 998, 983, 899, 687, 520, 360, 155, 2, 0]);
  assert.ok(score(100, 300) > score(100, 100));
  for (let d = 0; d < 12000; d++) assert.ok(score(d + 1, 100) <= score(d, 100));
});

test('each exact colour boundary belongs to the next band', () => {
  const radii = [71, 218, 797, 2590];
  radii.forEach((edge, i) => {
    assert.equal(bandIndex(edge - 1, radii), i);
    assert.equal(bandIndex(edge, radii), i + 1);
  });
});

test('GeoJSON conversion preserves islands and excludes holes', () => {
  const ring = (a, b) => [[a, -2], [b, -2], [b, 2], [a, 2], [a, -2]];
  const hole = [[22, -1], [22, 1], [23, 1], [23, -1], [22, -1]];
  const mainland = [ring(20, 25), hole];
  const island = [ring(27, 28)];
  const area = polygonsFor({ geometry: { type: 'MultiPolygon', coordinates: [mainland, island] } });
  assert.ok(containsPoint(area, [0, 21]));
  assert.ok(containsPoint(area, [0, 27.5]));
  assert.ok(!containsPoint(area, [0, 22.5]));
  assert.ok(!containsPoint(area, [0, 26]));
  assert.ok(!containsPoint(area, [21, 0]));
  const single = polygonsFor({ geometry: { type: 'Polygon', coordinates: mainland } });
  assert.ok(containsPoint(single, [0, 21]));
  assert.ok(!containsPoint(single, [0, 27.5]));
});
