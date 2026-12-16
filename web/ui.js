'use strict';

const $ = id => document.getElementById(id);
const number = new Intl.NumberFormat(city.locale);
const decimal = new Intl.NumberFormat(city.locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const distParts = metres => metres < 1000 ? [number.format(metres), 'm'] : [decimal.format(metres / 1000), 'km'];
const distanceText = metres => distParts(metres).join(' ');
const imageURL = photo => 'city/images/' + photo.file;
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function el(tag, className, value) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (value != null) node.textContent = value;
  return node;
}

function sourceLink(url, label) {
  const link = el('a', '', label);
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  return link;
}

function viewKey(event) {
  if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return '';
  return event.key === '=' ? '+' : event.key;
}

function locationIcon(type) {
  const icon = el('img');
  icon.alt = '';
  icon.width = icon.height = 24;
  icon.src = `location-${type}.svg`;
  return icon;
}

function appendLocationIcons(mark, type) {
  mark.setAttribute('aria-label', words.locations[type] + '.');
  for (const role of type.split('_')) mark.append(locationIcon(role));
}

function labelPage() {
  document.documentElement.lang = city.locale;
  document.title = $('about') ? words.about + ' · Skue ' + city.name : words.title;
  document.querySelector('meta[name=description]').content = $('about') ? words.aboutDescription : words.description;
  document.querySelector('meta[name=apple-mobile-web-app-title]').content = 'Skue ' + city.name;
  for (const item of document.querySelectorAll('[data-city]')) item.textContent = city.name;
  for (const item of document.querySelectorAll('[data-text]')) item.textContent = words[item.dataset.text];
  for (const item of document.querySelectorAll('[data-label]')) {
    item.setAttribute('aria-label', words[item.dataset.label]);
  }
  for (const item of document.querySelectorAll('[data-alt]')) item.alt = words[item.dataset.alt];

  const credit = city.mapCredit;
  $('map-credit').append(words.mapCredit + ': © ', sourceLink(credit.url, credit.name),
    ' (', sourceLink(credit.licenceUrl, credit.licence), ').');
  if (!$('about')) return;
  for (const role of ['motif', 'over', 'from']) {
    const row = el('li');
    row.append(locationIcon(role), el('span', '', words.locations[role]));
    $('symbols').append(row);
  }
  for (const part of words.colourKey.split(/(\{\d\})/)) {
    const i = /^\{(\d)\}$/.exec(part)?.[1];
    $('colour-key').append(i == null ? part : el('mark', 'b' + i, words.colours[i]));
  }
}

labelPage();
