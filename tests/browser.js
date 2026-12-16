'use strict';

// Serve the same web files in memory and intercept every tile request. The
// second run changes only responses for files under city/.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const web = path.resolve(__dirname, '../web');
const origin = 'https://game.test';
const blank = '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>';

function fixture(file, source) {
  switch (file) {
    case 'city/city.js':
      return `const city = {
        id: 'test', name: 'Test Harbour', locale: 'en-AU',
        view: [[-34.02, 17.98], [-33.98, 18.02]],
        bounds: [[-34.3, 17.7], [-33.7, 18.3]],
        tiles: { url: 'https://tiles.test/{z}/{x}/{y}.png', minZoom: 9, maxZoom: 17,
          attribution: 'Test maps' },
        mapCredit: { name: 'Test maps', url: 'https://tiles.test/', licence: 'Test', licenceUrl: '#' },
      };`;
    case 'city/boundary.js':
      return `const boundary = { type: 'Feature', geometry: { type: 'Polygon',
        coordinates: [[[17.96,-34.04],[18.04,-34.04],[18.04,-33.96],[17.96,-33.96],[17.96,-34.04]]] } };`;
    case 'city/photos.js':
      return source + `
        photos.forEach((photo, i) => {
          photo.answers = [[-34, 18 + i / 1000]];
          photo.relativeDensity = 0.25;
          if (i === 0) photo.answers.push([-34, 18.004]);
          photo.place = 'Point ' + i;
          // Different photographs can share the same archive caption.
          photo.title = 'Archive ' + Math.floor(i / 2);
        });`;
    case 'city/language.js':
      return source + `
        words.confirm = 'Test confirmation';
        words.collection = 'Test collection';
        words.mapCredit = 'Test area';`;
    default:
      return source;
  }
}

async function localFonts(browser) {
  const page = await browser.newPage();
  const failures = [];
  page.on('requestfailed', request => {
    if (request.resourceType() === 'font') failures.push(request.url());
  });
  try {
    for (const file of ['index.html', 'about.html']) {
      await page.goto(pathToFileURL(path.join(web, file)).href);
      const loaded = await page.evaluate(async () => {
        await document.fonts.ready;
        return [...document.fonts].filter(font => font.status === 'loaded').map(font => font.family);
      });
      assert.deepEqual(failures, [], file + ' should load without font request errors');
      assert.ok(loaded.includes('Source Serif 4') && loaded.includes('Schibsted Grotesk'), file);
    }
  } finally {
    await page.close();
  }
}

async function game(browser, synthetic) {
  const width = synthetic ? 1440 : 375;
  const page = await browser.newPage({
    viewport: { width, height: synthetic ? 900 : 812 }, hasTouch: !synthetic, reducedMotion: 'reduce',
  });
  page.setDefaultTimeout(6000);
  const errors = [];
  const tileHosts = new Set();
  let allowTile = () => false;
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) {
      tileHosts.add(url.hostname);
      if (!allowTile(url.href)) return route.abort();
      return route.fulfill({ contentType: 'image/svg+xml', body: blank });
    }
    const file = url.pathname.substring(1) || 'index.html';
    const local = path.join(web, file);
    if (!local.startsWith(web + path.sep) || !fs.existsSync(local)) return route.fulfill({ status: 404 });
    if (synthetic && file.startsWith('city/') && file.endsWith('.js')) {
      const body = fixture(file, fs.readFileSync(local, 'utf8'));
      return route.fulfill({ contentType: 'text/javascript', body });
    }
    return route.fulfill({ path: local });
  });
  await page.addInitScript(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (window.blockSave) throw new DOMException('Storage full', 'QuotaExceededError');
      write.call(this, key, value);
    };
    Object.defineProperty(navigator, 'share', { value: async data => { window.sent = data; } });
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async text => { window.copied = text; } },
    });
  });
  const click = selector => page.locator(selector).click();
  const screen = name => page.waitForSelector(`body[data-screen="${name}"]`, { state: 'attached' });
  const clueOnly = async i => {
    assert.ok(await page.evaluate(round => {
      const p = photos[round];
      const text = document.body.innerText;
      // Hidden results can still contain the previous photograph's title.
      const roundMarkup = $('bar').innerHTML + $('round-panes').innerHTML;
      const markup = document.body.innerHTML;
      return ![p.title, p.place, p.photographer, p.sourceUrl].some(value => text.includes(value)) &&
        !roundMarkup.includes(p.title) && !markup.includes(p.sourceUrl) &&
        !markup.includes(JSON.stringify(p.answers)) &&
        !document.querySelector('#map .mk-truth, #map .guess-line, #map .ring-fill, [data-density], [data-radius]') &&
        $('photo').height === p.clueHeight && $('photo').naturalHeight === p.height &&
        $('decade').textContent === words.decade(p.decade) &&
        $('location-mark').getAttribute('aria-label') === words.locations[p.locationType] + '.';
    }, i), `Unexpected clues in round ${i + 1}`);
  };

  try {
    await page.goto(origin);
    await screen('start');
    assert.equal(tileHosts.size, 0);
    if (synthetic) {
      assert.match(await page.title(), /Test Harbour/);
      assert.equal(await page.locator('html').getAttribute('lang'), 'en-AU');
      assert.equal(await page.locator('#confirm').textContent(), 'Test confirmation');
    }
    await click('#start-btn');
    for (let i = 0; i < 5; i++) {
      await screen('photo-mode');
      await page.waitForSelector('#viewport[data-state=ok]');
      await clueOnly(i);
      if (i === 0) {
        await page.locator('#viewport').focus();
        await page.keyboard.press('+');
        assert.ok(await page.evaluate(() => viewer.view.z > 1));
      }
      await click('#to-map');
      await screen('map-mode');
      if (i === 0) {
        await page.waitForSelector('#map-retry');
        allowTile = () => true;
        await click('#map-retry');
      }
      await page.waitForFunction(() => mapState === 'ready');
      await clueOnly(i);
      assert.ok(await page.locator('#confirm').isDisabled());
      const rect = await page.locator('#map').boundingBox();
      const x = rect.x + rect.width * (synthetic ? 0.75 : 0.5);
      const y = rect.y + rect.height / 2;
      if (synthetic) await page.mouse.click(x, y);
      else await page.touchscreen.tap(x, y);
      await page.waitForSelector('#confirm:enabled');
      if (i === 0) {
        // Restore the pin with only its own tile loaded, then with that tile missing.
        const pinTile = await page.evaluate(({ x, y }) => {
          const tile = [...document.querySelectorAll('#map .leaflet-tile')].find(img => {
            const box = img.getBoundingClientRect();
            return x >= box.left && x < box.right && y >= box.top && y < box.bottom;
          });
          return tile.src;
        }, { x, y });
        allowTile = url => url === pinTile;
        await page.reload();
        await page.waitForSelector('#map-retry');
        await page.waitForSelector('#confirm:enabled');
        allowTile = url => url !== pinTile;
        await click('#map-retry');
        await page.waitForFunction(() => mapState === 'partial' && $('confirm').disabled);
        await page.locator('#map').focus();
        await page.keyboard.press('Enter');
        assert.ok(await page.evaluate(() => !read(gameKey) && !!draft.pin));
        allowTile = () => true;
        await click('#map-retry');
        await page.waitForSelector('#map-retry', { state: 'hidden' });
        await page.waitForSelector('#confirm:enabled');
        assert.ok(await page.evaluate(() => draft.view.z > 1 && !!draft.pin));
        const before = await page.evaluate(() => draft);
        await page.goBack();
        await screen('photo-mode');
        assert.ok(await page.evaluate(() => viewer.view.z > 1));
        await click('#to-map');
        await page.waitForSelector('#confirm:enabled');
        assert.deepEqual(await page.evaluate(() => draft.pin), before.pin);
        assert.equal(await page.locator('#map-hint').isVisible(), !synthetic);
        if (synthetic) await page.mouse.dblclick(x + 36, y);
        else {
          // Fingers can land slightly apart. Zoom without moving the guess.
          await page.touchscreen.tap(x + 36, y);
          await page.touchscreen.tap(x + 62, y);
        }
        await page.waitForFunction(zoom => draft.camera.zoom > zoom, before.camera.zoom);
        assert.deepEqual(await page.evaluate(() => draft.pin), before.pin);
        await page.waitForSelector('#confirm:enabled');
        await page.evaluate(() => { window.blockSave = true; });
        await click('#confirm');
        await screen('map-mode');
        assert.ok(await page.evaluate(() => $('map-hint').textContent === words.saveError && !read(gameKey)));
        await clueOnly(i);
        assert.ok(await page.locator('#map-hint').isVisible());
        await page.evaluate(() => { window.blockSave = false; });
        await page.locator('#map').focus();
        await page.keyboard.press('Enter');
        await screen('reveal');
        assert.deepEqual(await page.evaluate(() => results[0].guess), before.pin);
        await page.keyboard.press('Enter');
        assert.equal(await page.evaluate(() => document.body.dataset.screen), 'reveal');
      } else {
        await click('#confirm');
        await screen('reveal');
      }
      assert.equal(await page.evaluate(() => read(gameKey).length), i + 1);
      await page.waitForSelector('#reveal-map .mk-truth');
      assert.ok(await page.evaluate(round => {
        const result = results[round];
        const rings = [];
        resultMaps.get('reveal').layer.eachLayer(item => {
          if (item instanceof L.Circle) rings.push(item.getRadius());
        });
        return rings.length === 4 && rings.every((r, i) => r === result.radii[i]) &&
          result.score === score(result.metres, rings[0]) && result.band === bandIndex(result.metres, rings);
      }, i), 'Displayed boundaries agree with the awarded points and colour');
      if (synthetic && i === 0) {
        const radii = await page.evaluate(() => results[0].radii);
        assert.ok(radii[0] < 200 && radii[1] > 3 * radii[0]);
      }
      assert.ok(await page.evaluate(round => {
        const image = document.querySelector('#reveal-archive img');
        const frame = image.closest('button').getBoundingClientRect();
        const bounds = image.getBoundingClientRect();
        return image.alt === photos[round].title && bounds.left >= frame.left && bounds.right <= frame.right &&
          $('reveal-scroll').scrollWidth <= innerWidth && $('reveal-archive').querySelector('a').href === photos[round].licenceUrl;
      }, i), 'The credited image must fit its column');
      if (i === 0) {
        assert.equal(await page.locator('#reveal-map .boundary-edge').count(), 1);
        await click('#reveal-map .ring-toggle button');
        await page.waitForSelector('#reveal-legend.rings-shown');
        await click('#reveal-archive .archive-photo');
        await screen('photo-mode');
        assert.ok(await page.evaluate(() => $('photo').height === photos[0].height));
        await click('#inspect-back');
        await screen('reveal');
      }
      await click('#next');
      if (i === 1) {
        await click('#round-home');
        await screen('start');
        await click('#start-btn');
        assert.equal(await page.evaluate(() => index), 2);
      }
    }

    await screen('summary');
    assert.equal(await page.locator('#summary-rows .row').count(), 5);
    if (synthetic) {
      assert.equal(await page.locator('#summary-map .mk-round[aria-label]').count(), 5);
      assert.equal(await page.locator('#summary-map .boundary-edge').count(), 1);
    }
    await click('#summary-share');
    await click('#summary-copy');
    assert.ok(await page.evaluate(() => {
      const text = window.sent.text;
      return text === window.copied && text.split('\n').length === 4 && !text.includes('://') &&
        !photos.some(photo => text.includes(photo.title) || text.includes(photo.place));
    }));
    await click('#summary-rows li:first-child .row');
    assert.equal(await page.locator('#revisit-map .boundary-edge').count(), 1);
    await click('#revisit-next');
    assert.equal(await page.evaluate(() => index), 1);
    await click('#back');
    await screen('summary');
    const awards = () => page.evaluate(() => results.map(({ radii, score, band }) => ({ radii, score, band })));
    const beforeReload = await awards();
    await page.reload();
    await screen('summary');
    assert.deepEqual(await awards(), beforeReload);
    await click('#next-game');
    await screen('photo-mode');
    await page.waitForSelector('#viewport[data-state=ok]');
    await clueOnly(0);
    assert.ok(await page.evaluate(() => !read(gameKey) && !$('summary-rows').children.length));
    if (synthetic) assert.deepEqual([...tileHosts], ['tiles.test']);
    assert.deepEqual(errors, []);
    console.log(`Passed five rounds at ${width}px (${synthetic ? 'test fixture' : 'bundled edition'})`);
  } finally {
    await page.close();
  }
}

async function main() {
  const browser = await chromium.launch();
  try {
    await localFonts(browser);
    await game(browser, false);
    await game(browser, true);
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
