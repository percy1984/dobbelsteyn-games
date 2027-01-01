import { GameGuide, Row, Text } from '../guide.models';
import { END, GOAL, OPTIONS, SCORE, SETUP, TURN } from './titles';

const hand = (items: string): Row => ({
  label: ['Jouw hand', 'Your hand'],
  look: 'hand',
  items: items.split(' '),
});
const pot = (items: string, label: Text = ['De pot', 'The pot']): Row => ({
  label,
  items: items.split(' '),
});

export const GUIDE: GameGuide = {
  steps: [
    {
      title: ['Tel een kleur', 'Count one suit'],
      text: [
        'Alleen kaarten van dezelfde kleur tellen samen. Hier: aas 11 plus heer 10 is 21. De ruiten zeven doet niet mee.',
        'Only cards of the same suit count together. Here: ace 11 plus king 10 is 21. The seven of diamonds does not count.',
      ],
      before: [hand('*card:SA *card:SK ~card:D7')],
    },
    {
      title: ['Wissel met de pot', 'Swap with the pot'],
      text: [
        'In je beurt mag je een kaart ruilen met een kaart uit de pot. Er ligt iets moois...',
        'On your turn you may swap one card with one from the pot. Something nice is lying there...',
      ],
      todo: ['Pak de schoppenvrouw', 'Take the queen of spades'],
      done: [
        'Aas, heer, vrouw: 31! De ronde stopt meteen.',
        'Ace, king, queen: 31! The round stops right away.',
      ],
      fx: 'win',
      before: [pot('card:H8 >card:SQ card:CT'), hand('card:SA card:SK card:D7')],
      after: [pot('card:H8 card:D7 card:CT'), hand('*card:SA *card:SK *card:SQ')],
    },
    {
      title: ['Passen maar', 'Time to pass'],
      text: [
        'Meestal is het minder duidelijk. Denk je dat 27 genoeg is? Pas dan. Alle anderen krijgen nog precies een beurt.',
        'Usually it is less clear. Do you think 27 is enough? Then pass. Everyone else gets exactly one more turn.',
      ],
      todo: ['Pas', 'Pass'],
      done: [
        'Alle kaarten open: Bram heeft maar 19 en is het laagst. Die verliest een leven. Jij bent veilig!',
        'Cards on the table: Bram only has 19, the lowest. Bram loses a life. You are safe!',
      ],
      before: [
        hand('card:HK card:HT card:H7'),
        { items: [{ text: 'game.31-en.action.pass', mark: '>' }] },
      ],
      after: [
        pot('*card:HK *card:HT *card:H7', ['Jij: 27', 'You: 27']),
        pot('card:CJ card:C9 ~card:D8', ['Bram: 19', 'Bram: 19']),
      ],
    },
  ],
  rules: [
    {
      title: GOAL,
      lines: [
        [
          'Zorg dat je niet de laagste score hebt. Wie als laatste nog levens heeft, wint.',
          'Avoid having the lowest score. The last player with lives left wins.',
        ],
      ],
    },
    {
      title: SETUP,
      lines: [
        [
          'We spelen met 32 kaarten, zeven tot en met aas. Iedereen krijgt drie kaarten en vijf levens. Drie kaarten liggen open in de pot.',
          'We play with 32 cards, seven up to ace. Everyone gets three cards and five lives. Three cards lie face up in the pot.',
        ],
      ],
    },
    {
      title: TURN,
      lines: [
        {
          term: 'game.31-en.action.swap',
          text: [
            'Ruil een kaart uit je hand met een kaart uit de pot.',
            'Swap one card from your hand with one from the pot.',
          ],
        },
        {
          term: 'game.31-en.action.swapAll',
          text: [
            'Ruil je hele hand met de pot. Dat telt ook als passen.',
            'Swap your whole hand with the pot. This also counts as passing.',
          ],
        },
        {
          term: 'game.31-en.action.pass',
          text: [
            'Je houdt wat je hebt. Alle anderen krijgen nog een beurt en daarna wordt er geteld.',
            'You keep what you have. Everyone else gets one more turn, and then you count.',
          ],
        },
      ],
    },
    {
      title: SCORE,
      lines: [
        [
          'Tel de kaarten van een kleur op: aas 11, tien, boer, vrouw en heer 10, de rest het getal op de kaart. Je beste kleur telt.',
          'Add up the cards of one suit: ace 11, ten, jack, queen and king 10, the rest their number. Your best suit counts.',
        ],
        [
          'Drie dezelfde, zoals drie negens, is altijd 30,5 punten.',
          'Three of a kind, such as three nines, is always 30.5 points.',
        ],
        ['Heb je 31, dan stopt de ronde direct.', 'If you have 31, the round stops immediately.'],
      ],
    },
    {
      title: END,
      lines: [
        [
          'De laagste score verliest een leven. Zijn er meer spelers het laagst, dan verliezen ze allemaal een leven. Zonder levens lig je eruit.',
          'The lowest score loses a life. If several players are lowest, they all lose one. Without lives you are out.',
        ],
      ],
    },
    {
      title: OPTIONS,
      lines: [
        [
          'Een tot tien levens, pas passen na een volle ronde, je beurt overslaan, en wie alles mag ruilen.',
          'One to ten lives, no passing until everyone has had a turn, skipping your turn, and who may swap everything.',
        ],
        {
          term: 'game.31-en.setting.dirtyLaundry',
          text: [
            'Liggen er bij het delen alleen lage kaarten in de pot, dan komt er een nieuwe pot. Klassiek geldt dat voor een 7, 8 en 9 samen, breed voor elke mix van zevens, achten en negens.',
            'If only low cards are dealt to the pot, it is replaced. Classic: a 7, 8 and 9 together. Broad: any mix of sevens, eights and nines.',
          ],
        },
      ],
    },
  ],
};
