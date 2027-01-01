import { GameGuide } from '../guide.models';
import { GOAL, OPTIONS, SPECIAL, TURN } from './titles';

const row = (items: string) => ({ items: items.split(' ') });

export const GUIDE: GameGuide = {
  steps: [
    {
      title: ['Pak uit een rij', 'Take from one row'],
      text: [
        'In je beurt pak je een, twee of drie lucifers, maar wel allemaal uit dezelfde rij.',
        'On your turn you take one, two or three matches, all from the same row.',
      ],
      todo: [
        'Tik op een lucifer: die en alles rechts ervan gaat weg',
        'Tap a match: it goes, and so does everything to its right',
      ],
      done: ['Twee stuks opgebrand. Nu is de ander.', 'Two burnt. Your opponent is next.'],
      fx: 'magic',
      before: [
        row('match:1 match:1 match:1 match:1 match:1 >match:1 match:1'),
        row('match:1 match:1 match:1 match:1 match:1'),
        row('match:1 match:1 match:1'),
      ],
      after: [
        row('match:1 match:1 match:1 match:1 match:1 match:0 match:0'),
        row('match:1 match:1 match:1 match:1 match:1'),
        row('match:1 match:1 match:1'),
      ],
    },
    {
      title: ['Laat de ander de laatste', 'Leave them the last one'],
      text: [
        'Wie de laatste lucifer pakt, verliest. Er liggen er nog vier. Hoeveel pak je?',
        'Whoever takes the last match loses. Four are left. How many do you take?',
      ],
      todo: ['Pak er drie', 'Take three'],
      done: [
        'Er ligt er nog een, en die is voor de ander. Jij wint!',
        'One is left, and your opponent has to take it. You win!',
      ],
      before: [row('match:1 >match:1 match:1 match:1')],
      after: [row('*match:1 match:0 match:0 match:0')],
    },
  ],
  rules: [
    {
      title: GOAL,
      lines: [
        [
          'Zorg dat de ander de laatste lucifer moet pakken.',
          'Make sure your opponent has to take the last match.',
        ],
      ],
    },
    {
      title: TURN,
      lines: [
        [
          'Er liggen drie rijen, van zeven, vijf en drie lucifers. Neem er een tot drie, altijd uit een en dezelfde rij. Overslaan mag niet.',
          'There are three rows, of seven, five and three matches. Take one to three, always from a single row. You may not pass.',
        ],
        'game.nim.help.text',
      ],
    },
    {
      title: SPECIAL,
      lines: [
        [
          'Gelijkspel bestaat niet. Er is op elk moment een speler die kan winnen door steeds goed te spelen. Ben jij dat?',
          'There are no draws. At any moment one of you can force a win by playing perfectly. Is it you?',
        ],
      ],
    },
    {
      title: OPTIONS,
      lines: [
        [
          'Een rij van vijftien in plaats van drie rijen, zoveel pakken als je wilt uit een rij (alleen met drie rijen), de laatste lucifer laten winnen, en wie begint.',
          'One row of fifteen instead of three rows, no limit per turn (with three rows only), the last match wins, and who starts.',
        ],
      ],
    },
  ],
};
