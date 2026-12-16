# Skue

[Skue Oslo](https://skueoslo.no/) is a daily geography game. Players use five historical photographs from DigitaltMuseum to identify locations on a present-day map of Oslo.

This repository contains a standalone framework for Skue. The sample game uses a fixed set of five Oslo photographs from 1892 and saves progress in the browser. This version does not include Skue Oslo’s daily editions, personal statistics or cross-device sync.

![A street scene from 1892 beside a map of Oslo with a pin in the city centre](docs/preview.png)

## Play locally

Download the project and open [web/index.html](web/index.html) in a browser. The map requires an internet connection.

The interface is in Norwegian. Select **Start** to see the first photograph and **Se kart** to open the map. You can move the pin until you confirm your guess with **Bekreft**.

If your browser restricts storage for local files, run `python3 play.py` from the project folder and open [the local game](http://127.0.0.1:8149/).

## How scoring works

Each photograph is worth up to 1,000 points. The [score](web/scoring.js) depends on the distance from the pin to the nearest accepted location and the size of the target around it.

Skue estimates [photo density](density.py) at a location by giving nearby photographs more weight than distant ones. The [base radius](web/radius.js) increases as density falls, from a minimum of 100 metres to a maximum of 1,500 metres.

The [five density ratios](web/city/photos.js) in the sample were calculated from Skue Oslo’s larger photo collection on 16 December 2026. Each ratio compares the density at one of the five locations with the density at Stortinget. The browser uses these ratios to calculate the radii without needing the full collection.

For example, the first two photographs in the sample have target radii of 105 and 227 metres. A guess 500 metres from the answer would score **689 points** in the first round and **736 points** in the second.

If a photograph has several accepted locations, Skue adjusts the circles so that together they cover roughly the same area as a single target. It [calculates each colour boundary separately](tests/radius.test.js) because the outer rings can overlap even when the green targets are separate.

## Code and tests

The [photo viewer](web/photo-viewer.js), [map](web/maps.js) and [results](web/results.js) run in the browser without a build step. The [city folder](web/city) contains the photographs, accepted locations, map settings and interface text.

[Preparing a photo collection](docs/collection.md) covers the image files, metadata, density calculation and map configuration.

Run the unit tests from the project folder with Python 3 and Node.js 18 or later.

```sh
python3 -m unittest discover -s tests
node --test tests/*.test.js
```

The [GitHub Actions workflow](.github/workflows/test.yml) also runs the [browser tests](tests/browser.js) in Chromium with Playwright. They cover all five rounds, including a failed save, a page reload and a replay.

## Credits

Skue was created by Torger Olson. The original code is available under the [MIT licence](LICENSE). Questions and feedback are welcome on [GitHub Issues](https://github.com/tjolson/skue-open/issues).

- The five public domain photographs come from the [National Library of Norway’s Axel Lindahl collection on Wikimedia Commons](https://commons.wikimedia.org/wiki/Category:The_Axel_Lindahl_Collection_(Nasjonalbiblioteket)). Each round links to the original photograph.
- Map and boundary © [Kartverket](https://www.kartverket.no/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The map is shown in greyscale. The boundary has been simplified and shaded.
- [Leaflet](web/vendor/leaflet-1.9.4), [Source Serif 4](web/vendor/source-serif-4.004) and [Schibsted Grotesk](web/vendor/schibsted-grotesk) are bundled with their licences.
