import { GameGuide } from '../guide.models';
import { END, GOAL, OPTIONS, TURN } from './titles';

const board = (items: string) => [{ look: 'board', cols: 3, items: items.split(' ') }] as const;

export const GUIDE: GameGuide = {
  steps: [
    {
      title: ['Je zet stuurt de ander', 'Your move steers your opponent'],
      text: [
        'Dit is een van de negen kleine borden. Het vakje dat je kiest, bepaalt in welk bord de ander moet spelen.',
        'This is one of the nine small boards. The square you choose decides which board your opponent must play in.',
      ],
      todo: ['Speel rechtsboven', 'Play top right'],
      done: [
        'Rechtsboven gespeeld, dus de ander moet nu in het kleine bord rechtsboven.',
        'You played top right, so your opponent now has to play in the top right board.',
      ],
      before: board('mark:X mark:O >mark: mark: mark: mark: mark: mark: mark:'),
      after: board('mark:X mark:O *mark:X mark: mark: mark: mark: mark: mark:'),
    },
    {
      title: ['Win een klein bord', 'Win a small board'],
      text: [
        'Drie op een rij in een klein bord en dat hele bord is van jou.',
        'Get three in a row in a small board and that whole board is yours.',
      ],
      todo: ['Maak de rij af', 'Complete the row'],
      done: [
        'Dit bord is van jou. Wordt iemand hierheen gestuurd, dan mag die zelf een open bord kiezen.',
        'This board is yours. Anyone sent here may now pick any open board.',
      ],
      before: board('mark:X mark:O mark: mark:O mark:X mark: mark: mark: >mark:'),
      after: board('*mark:X mark:O mark: mark:O *mark:X mark: mark: mark: *mark:X'),
    },
    {
      title: ['En nu in het groot', 'Now think big'],
      text: [
        'Dit is het grote bord: elk vakje is een heel klein bord. Je hebt er al twee op een rij gewonnen.',
        'This is the big board: every square is a whole small board. You have already won two in a row.',
      ],
      todo: ['Win het derde bord', 'Win the third board'],
      done: ['Drie borden op een rij: gewonnen!', 'Three boards in a row: you win!'],
      before: board('mark:O mark: mark: mark:X mark:X >mark: mark:O mark: mark:'),
      after: board('mark:O mark: mark: *mark:X *mark:X *mark:X mark:O mark: mark:'),
    },
  ],
  rules: [
    {
      title: GOAL,
      lines: [
        [
          'Negen kleine borden vormen samen een groot bord. Win drie kleine borden op een rij: horizontaal, verticaal of schuin.',
          'Nine small boards make one big board. Win three small boards in a row: across, down or diagonally.',
        ],
      ],
    },
    {
      title: TURN,
      lines: [
        'game.super-tic-tac-toe.help.text',
        [
          'In een gewonnen bord wordt niet verder gespeeld.',
          'Nobody plays on in a board that has been won.',
        ],
      ],
    },
    { title: END, lines: ['game.super-tic-tac-toe.help.draw'] },
    {
      title: OPTIONS,
      lines: [
        [
          'In plaats van gelijkspel kan ook de speler met de meeste kleine borden winnen. Je kiest ook wie begint.',
          'Instead of a draw, the player with the most small boards can win. You also choose who starts.',
        ],
      ],
    },
  ],
};
