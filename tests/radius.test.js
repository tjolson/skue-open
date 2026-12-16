'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { baseRadius, sharedRadius, targetRadii } = require('../web/radius');
const { resultFor, score } = require('../web/scoring');

const degree = Math.PI * 6371008.8 / 180;
const east = metres => [0, metres / degree];

test('a quarter of the density gives four times the target area', () => {
  assert.equal(baseRadius(1), 100);
  assert.equal(baseRadius(0.25), 200);
  assert.equal(baseRadius(1 / 9), 300);
  assert.deepEqual(targetRadii(0.25, [east(0)]), [200, 600, 1800, 5400]);
});

test('the base target is bounded before any sharing', () => {
  assert.equal(baseRadius(1.5), 100);
  assert.equal(baseRadius(0.001), 1500);
  assert.equal(baseRadius(0), 1500);
  assert.equal(baseRadius((100 / 106.5) ** 2), 106);
  assert.equal(baseRadius((100 / 107.5) ** 2), 108);
  for (const invalid of [-1, undefined, NaN, Infinity]) assert.throws(() => baseRadius(invalid), RangeError);
  assert.throws(() => targetRadii(1, []), RangeError);
});

test('two distant answers share each area and nearby answers count overlap once', () => {
  const edges = targetRadii(1, [east(0), east(8000)]);
  [100, 300, 900, 2700].forEach((radius, i) => {
    assert.ok(Math.abs(edges[i] - radius / Math.sqrt(2)) < 5);
  });
  assert.equal(sharedRadius(100, [east(0), east(0)]), 100);
  assert.equal(sharedRadius(100, [east(0), east(100)]), 75);
});

test('separate green targets can have overlapping outer bands', () => {
  const answers = [east(0), east(350)];
  assert.deepEqual(targetRadii(1, answers), [71, 218, 797, 2590]);

  // A 215 m miss is yellow. Simply tripling the 71 m radius would make it orange.
  const result = resultFor(east(565), { answers, relativeDensity: 1 });
  assert.equal(result.metres, 215);
  assert.equal(result.band, 1);
  assert.equal(result.score, score(215, 71));
});

test('a cluster of eight answers has four independently sized boundaries', () => {
  const points = Array.from({ length: 8 }, (_, i) => {
    const angle = i * Math.PI / 4;
    return [100 * Math.sin(angle) / degree, 100 * Math.cos(angle) / degree];
  });
  const edges = targetRadii(1, points);
  [35, 204, 803, 2602].forEach((expected, i) => assert.ok(Math.abs(expected - edges[i]) <= 3));
});
