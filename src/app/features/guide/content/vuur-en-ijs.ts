import { GameGuide, Row } from '../guide.models';
import { GOAL, OPTIONS, SETUP, SPECIAL, TURN } from './titles';

const isle = (spots: string): readonly Row[] => [
  {
    look: 'isle',
    items: spots.split(' ').map((spot) => spot.replace('.', '').replace(/(\w*)$/, 'peg:$1')),
  },
];

export const GUIDE: GameGuide = {
  steps: [
    {
      title: ['Verzet een pion', 'Move a peg'],
      text: [
        'Jij speelt vuur. Dit is een van de zeven eilanden. Je hebt al twee pionnen aan de linkerkant en een in het midden.',
        'You play fire. This is one of the seven islands. You have two pegs on the left side and one in the middle.',
      ],
      todo: ['Zet de middelste pion linksonder', 'Move the middle peg to the bottom left'],
      done: [
        'Drie op een lijn: dit eiland is van jou! Maar zie je het midden? Waar je weggaat, komt een pion van de ander.',
        'Three in a line: this island is yours! But look at the middle: the spot you leave gets a peg of your opponent.',
      ],
      before: isle('fire fire ice > fire . .'),
      after: isle('*fire *fire ice *fire ice . .'),
    },
    {
      title: ['Spring naar een ander eiland', 'Hop to another island'],
      text: [
        'Je mag ook naar een ander eiland, als je daar op precies dezelfde plek landt. Van de top dus naar een andere top.',
        'You may also go to another island, if you land on exactly the same spot. So from one top to another top.',
      ],
      todo: ['Land op de top', 'Land on the top'],
      done: [
        'Geland. Op het eiland dat je verliet, staat nu ijs op die plek. Kies dus slim!',
        'Landed. On the island you left, that spot now holds ice. So choose wisely!',
      ],
      before: isle('> . ice . . . fire'),
      after: isle('*fire . ice . . . fire'),
    },
    {
      title: ['Verover de archipel', 'Conquer the islands'],
      text: [
        'De zeven eilanden liggen in hetzelfde patroon als de plekken. Elke plek hier is nu een heel eiland. Je mist er nog een.',
        'The seven islands lie in the same pattern as the spots. Every spot here is now a whole island. You need one more.',
      ],
      todo: ['Verover het eiland rechtsonder', 'Take the island at the bottom right'],
      done: ['Drie eilanden op een lijn: gewonnen!', 'Three islands in a line: you win!'],
      before: isle('ice . . fire ice > fire'),
      after: isle('ice . . *fire ice *fire *fire'),
    },
  ],
  rules: [
    { title: GOAL, lines: ['game.vuur-en-ijs.help.goal'] },
    {
      title: SETUP,
      lines: [
        [
          'Er zijn zeven eilanden met elk zeven plekken. Vuur begint, met een pion in het midden van het middelste eiland.',
          'There are seven islands with seven spots each. Fire starts, with one peg in the middle of the middle island.',
        ],
      ],
    },
    { title: TURN, lines: ['game.vuur-en-ijs.help.move', 'game.vuur-en-ijs.help.swap'] },
    {
      title: SPECIAL,
      lines: [
        [
          'De lijnen zijn de drie zijden, de drie lijnen door het midden en de ring van de drie plekken rond het midden.',
          'The lines are the three sides, the three lines through the middle, and the ring of three spots around the middle.',
        ],
        [
          'Je kunt ook winnen door een zet van de ander. Kun je niets, dan sla je een beurt over. Gelijkspel bestaat niet.',
          "You can also win through your opponent's move. If you cannot move, you skip a turn. There are no draws.",
        ],
      ],
    },
    {
      title: OPTIONS,
      lines: [['Wie begint en dus vuur speelt.', 'Who starts, and so plays fire.']],
    },
  ],
};
