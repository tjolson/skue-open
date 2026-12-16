'use strict';

// Distances are in metres. A quarter of the reference density means
// four times the target area, so the radius doubles.
const MIN_RADIUS = 100;
const MAX_RADIUS = 1500;
const BAND_FACTORS = [1, 3, 9, 27];

// Match the collection's whole-metre rounding, including exact half metres.
function roundMetres(value) {
  const lower = Math.floor(value);
  return value - lower === 0.5 && lower % 2 === 0 ? lower : Math.round(value);
}

function baseRadius(relativeDensity) {
  if (!Number.isFinite(relativeDensity) || relativeDensity < 0) {
    throw new RangeError('Expected a non-negative relative density');
  }
  if (relativeDensity === 0) return MAX_RADIUS;
  const radius = MIN_RADIUS * Math.sqrt(1 / relativeDensity);
  return roundMetres(Math.max(MIN_RADIUS, Math.min(MAX_RADIUS, radius)));
}

// Find the radius for which the union of all answer circles covers the
// same area as one circle of the original radius. Overlaps count only once.
function sharedRadius(radius, answers) {
  if (answers.length === 0) throw new RangeError('Expected at least one answer');
  if (answers.length === 1) return radius;

  // Project to a local plane around the first answer.
  const [lat0, lon0] = answers[0];
  const north = 6371008.8 * Math.PI / 180;
  const east = north * Math.cos(lat0 * Math.PI / 180);
  const points = answers.map(([lat, lon]) => [(lon - lon0) * east, (lat - lat0) * north]);

  // Sample a common grid only near answers, skipping empty stretches
  // between them. Each cell keeps its distance to the nearest answer.
  const steps = 50;
  const cell = radius / steps;
  const x0 = Math.min(...points.map(([x]) => x)) - radius;
  const y0 = Math.min(...points.map(([, y]) => y)) - radius;
  const nearest = new Map();
  for (const [x, y] of points) {
    const left = Math.floor((x - radius - x0) / cell);
    const bottom = Math.floor((y - radius - y0) / cell);
    for (let j = bottom; j <= bottom + 2 * steps; j++) {
      const dy = y0 + (j + 0.5) * cell - y;
      for (let i = left; i <= left + 2 * steps; i++) {
        const dx = x0 + (i + 0.5) * cell - x;
        const key = i + ',' + j;
        const squared = dx * dx + dy * dy;
        if (!nearest.has(key) || squared < nearest.get(key)) nearest.set(key, squared);
      }
    }
  }

  // Grow all circles together until enough cells are covered.
  const needed = Math.round(Math.PI * radius ** 2 / cell ** 2);
  const distances = [...nearest.values()].sort((a, b) => a - b);
  return Math.max(1, roundMetres(Math.sqrt(distances[needed - 1])));
}

function targetRadii(relativeDensity, answers) {
  const base = baseRadius(relativeDensity);
  // Larger circles can overlap even when the green targets are separate.
  // Match each cumulative area independently, starting with green.
  return BAND_FACTORS.map(factor => {
    const radius = base * factor;
    const shared = sharedRadius(radius, answers);
    return factor === 1 ? shared : Math.min(radius, shared);
  });
}

if (typeof module !== 'undefined') {
  module.exports = { baseRadius, sharedRadius, targetRadii };
}
