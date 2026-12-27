// Maakt van elke kaartset een tweekleurige variant (rood en zwart): ruiten worden rood en klaveren
// zwart. Schoppen en harten blijven gelijk en worden niet gekopieerd. De bestanden komen in
// public/cards/sets/<set>/two-colour/ en het manifest krijgt het veld `twoColour`. Herhaalbaar:
//
//   node scripts/two-colour-cards.mjs
//
// Alleen de kleur van de kleur zelf verandert. Die heeft in elke set een eigen kleurcode, dus de rest
// van de illustraties blijft zoals hij is.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  'public',
  'cards',
  'sets',
);
const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K', 'A'];
const FOLDER = 'two-colour';

/** Per set: de kleurcode van ruiten en klaveren in de SVG's, en wat ervoor in de plaats komt. */
const REPLACE = {
  heratexx: { D: ['#00f', 'red'], C: ['green', '#000'] },
  austingabriel: { D: ['#1c3fb7', '#c00'], C: ['#1b7a2b', '#111'] },
};

export function makeTwoColourCards() {
  for (const [id, suits] of Object.entries(REPLACE)) {
    const dir = path.join(root, id);
    const manifestFile = path.join(dir, 'manifest.json');
    if (!fs.existsSync(manifestFile)) continue;
    fs.mkdirSync(path.join(dir, FOLDER), { recursive: true });

    for (const [suit, [from, to]] of Object.entries(suits)) {
      // Alleen als hele waarde van fill of stroke, als attribuut of in een style.
      const pattern = new RegExp(`((?:fill|stroke)(?:="|:))${from}(?=[";])`, 'g');
      for (const rank of RANKS) {
        const source = fs.readFileSync(path.join(dir, `${suit}${rank}.svg`), 'utf8');
        const result = source.replace(pattern, `$1${to}`);
        if (result === source || result.includes(from)) {
          throw new Error(`${id}/${suit}${rank}: de kleur ${from} is niet (helemaal) vervangen.`);
        }
        fs.writeFileSync(path.join(dir, FOLDER, `${suit}${rank}.svg`), result);
      }
    }

    const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
    manifest.twoColour = {
      cardFile: `${FOLDER}/{card}.svg`,
      colors: { D: manifest.colors.H, C: manifest.colors.S },
    };
    fs.writeFileSync(manifestFile, JSON.stringify(manifest, null, 2) + '\n');
    console.log(`${id}: 26 tweekleurige kaarten`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  makeTwoColourCards();
}
