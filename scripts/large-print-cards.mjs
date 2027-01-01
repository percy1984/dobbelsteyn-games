// Maakt de kaartset met extra grote letters (public/cards/sets/large-print): geen plaatjes, alleen de rang
// en de kleur, twee keer zodat hij ook op zijn kop te lezen is. De rang tekent de app zelf, want de letters
// (J Q K of B V H) kiest de speler. Daarom is er per kleur maar een bestand nodig. Herhaalbaar:
//
//   node scripts/large-print-cards.mjs
//
// De rang staat helemaal links en de kleur rechts. In een waaier, waar van elke kaart alleen de linkerkant
// te zien is, staan daar zo de grote rang en (omgekeerd, linksonder) de grote kleur.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../public/cards/sets/large-print',
);
const COLORS = { S: '#111111', H: '#cc0000', D: '#0a3fc4', C: '#0b6b1e' };
const TWO = { D: '#cc0000', C: '#111111' };

/** De kleuren, elk in een vak van 100 bij 100. */
const SUITS = {
  S: 'M50 2C58 22 96 40 96 66c0 24-30 30-41 10 1 12 5 18 14 22H31c9-4 13-10 14-22C34 96 4 90 4 66 4 40 42 22 50 2z',
  H: 'M50 98C42 78 4 56 4 28 4 2 40-4 50 24 60-4 96 2 96 28c0 28-38 50-46 70z',
  D: 'M50 0C60 20 74 38 90 50 74 62 60 80 50 100 40 80 26 62 10 50 26 38 40 20 50 0z',
  C: 'M50 2a22 22 0 0 1 17 36 22 22 0 1 1-12 34c1 14 5 22 14 26H31c9-4 13-12 14-26a22 22 0 1 1-12-34A22 22 0 0 1 50 2z',
};

const card = (suit, color) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 250 350"><rect width="248" height="348" x="1" y="1" fill="#fff" stroke="#8a8a8a" stroke-width="2" rx="14"/>` +
  ['', 'rotate(180 125 175)']
    .map(
      (flip) =>
        `<path fill="${color}" d="${SUITS[suit]}" transform="${flip}${flip && ' '}translate(144 34)scale(.96 1)"/>`,
    )
    .join('') +
  '</svg>\n';

fs.mkdirSync(path.join(dir, 'two-colour'), { recursive: true });
for (const [suit, color] of Object.entries(COLORS)) {
  fs.writeFileSync(path.join(dir, `${suit}.svg`), card(suit, color));
}
for (const [suit, color] of Object.entries(TWO)) {
  fs.writeFileSync(path.join(dir, 'two-colour', `${suit}.svg`), card(suit, color));
}
fs.writeFileSync(
  path.join(dir, 'manifest.json'),
  JSON.stringify(
    {
      id: 'large-print',
      name: { nl: 'Extra grote letters', en: 'Extra large print' },
      credit: 'Dobbelsteyn Games',
      source: { url: 'https://www.dobbelsteyn.nl/games/' },
      colors: COLORS,
      license: 'Eigen ontwerp',
      index: { viewBox: [250, 350], centerX: 0.288, top: 0.06, height: 0.365, width: 0.45 },
      cardFile: '{suit}.svg',
      twoColour: { cardFile: 'two-colour/{suit}.svg', colors: TWO },
    },
    null,
    2,
  ) + '\n',
);
console.log('large-print: 4 kleuren en 2 tweekleurige');
