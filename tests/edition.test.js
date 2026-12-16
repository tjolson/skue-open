'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { polygonsFor, containsPoint } = require('../web/maps');

const web = path.resolve(__dirname, '../web');
const source = ['city', 'boundary', 'photos', 'language']
  .map(name => fs.readFileSync(path.join(web, 'city', name + '.js'), 'utf8')).join('\n');
const { city, boundary, photos, words } = vm.runInNewContext(source + '\n({ city, boundary, photos, words })');

test('five distinct, numbered photographs have complete credits', () => {
  assert.equal(photos.length, 5);
  for (const field of ['id', 'file', 'sourceUrl']) {
    assert.equal(new Set(photos.map(p => p[field])).size, photos.length);
  }
  photos.forEach((photo, i) => {
    for (const field of ['id', 'title', 'place', 'year', 'photographer', 'institution', 'licence']) {
      assert.ok(photo[field], `Round ${i + 1} needs ${field}`);
    }
    for (const field of ['sourceUrl', 'licenceUrl']) assert.equal(new URL(photo[field]).protocol, 'https:');
    assert.match(photo.file, /^\d+\.jpg$/);
    assert.ok(fs.statSync(path.join(web, 'city/images', photo.file)).size > 0);
    assert.ok(photo.clueHeight > 0 && photo.clueHeight <= photo.height);
    assert.ok(words.locations[photo.locationType]);
    assert.equal(photo.decade % 10, 0);
  });
});

test('each accepted point has a target and falls inside the playable area', () => {
  const area = polygonsFor(boundary);
  photos.forEach((photo, i) => {
    assert.ok(Number.isFinite(photo.relativeDensity) && photo.relativeDensity > 0);
    assert.ok(!('radius' in photo));
    assert.ok(photo.answers.length > 0);
    for (const point of photo.answers) {
      assert.ok(point.length === 2 && point.every(Number.isFinite));
      assert.ok(containsPoint(area, point), `Round ${i + 1} is outside the boundary`);
    }
  });
});

test('shared files do not contain this edition’s name, locale or tile host', () => {
  for (const file of fs.readdirSync(web).filter(name => /\.(html|js|css)$/.test(name))) {
    const content = fs.readFileSync(path.join(web, file), 'utf8').toLowerCase();
    for (const value of [city.name, city.locale, new URL(city.tiles.url).hostname, city.mapCredit.name]) {
      assert.ok(!content.includes(value.toLowerCase()), `Check city-specific text in ${file}`);
    }
  }
});

test('both pages use defined labels from the language file', () => {
  for (const file of ['index.html', 'about.html']) {
    const html = fs.readFileSync(path.join(web, file), 'utf8');
    for (const [, key] of html.matchAll(/data-(?:label|text|alt)="(\w+)"/g)) {
      assert.equal(typeof words[key], 'string', key);
    }
  }
});
