'use strict';

const city = {
  id: 'oslo',
  name: 'Oslo',
  locale: 'nb-NO',
  view: [[59.895, 10.69], [59.945, 10.81]],
  bounds: [[59.78, 10.40], [60.16, 11.04]],
  tiles: {
    url: 'https://cache.kartverket.no/v1/wmts/1.0.0/topograatone/default/webmercator/{z}/{y}/{x}.png',
    minZoom: 10,
    maxZoom: 18,
    attribution: '© <a href="https://www.kartverket.no/">Kartverket</a> · ' +
      '<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>',
  },
  mapCredit: {
    name: 'Kartverket',
    url: 'https://www.kartverket.no/',
    licence: 'CC BY 4.0',
    licenceUrl: 'https://creativecommons.org/licenses/by/4.0/',
  },
};
