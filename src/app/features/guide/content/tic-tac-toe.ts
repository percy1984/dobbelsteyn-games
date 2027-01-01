import { GameGuide } from '../guide.models';
import { END, GOAL, OPTIONS, TURN } from './titles';

export const GUIDE: GameGuide = {
  steps: [
    {
      title: ['Blokkeren!', 'Block!'],
      text: [
        'Jij bent het kruisje. De ander heeft twee rondjes op een rij en dreigt te winnen.',
        'You are the cross. Your opponent has two noughts in a row and is about to win.',
      ],
      todo: ['Zet je kruisje ertussen', 'Put your cross in the way'],
      done: [
        'Net op tijd. En kijk eens schuin: daar ontstaat iets moois voor jou.',
        'Just in time. And look diagonally: something nice is building up for you.',
      ],
      before: [
        {
          look: 'board',
          cols: 3,
          items: 'mark:O mark:O >mark: mark: mark:X mark: mark: mark: mark:'.split(' '),
        },
      ],
      after: [
        {
          look: 'board',
          cols: 3,
          items: 'mark:O mark:O *mark:X mark: mark:X mark: mark: mark: mark:'.split(' '),
        },
      ],
    },
    {
      title: ['Drie op een rij', 'Three in a row'],
      text: [
        'De ander zette een rondje links. Jij hebt er schuin al twee.',
        'Your opponent played on the left. You already have two on the diagonal.',
      ],
      todo: ['Maak het af', 'Finish it'],
      done: ['Drie op een rij: jij wint!', 'Three in a row: you win!'],
      before: [
        {
          look: 'board',
          cols: 3,
          items: 'mark:O mark:O mark:X mark:O mark:X mark: >mark: mark: mark:'.split(' '),
        },
      ],
      after: [
        {
          look: 'board',
          cols: 3,
          items: 'mark:O mark:O *mark:X mark:O *mark:X mark: *mark:X mark: mark:'.split(' '),
        },
      ],
    },
  ],
  rules: [
    {
      title: GOAL,
      lines: [
        [
          'Krijg als eerste drie van je tekens op een rij: horizontaal, verticaal of schuin.',
          'Be the first to get three of your marks in a row: across, down or diagonally.',
        ],
      ],
    },
    {
      title: TURN,
      lines: [
        [
          'Zet om de beurt je teken in een leeg vakje. Wat er staat, blijft staan.',
          'Take turns putting your mark in an empty square. Marks never move.',
        ],
      ],
    },
    {
      title: END,
      lines: [
        [
          'Zijn alle negen vakjes vol en heeft niemand er drie op een rij, dan is het gelijkspel.',
          'If all nine squares are full and nobody has three in a row, it is a draw.',
        ],
      ],
    },
    {
      title: OPTIONS,
      lines: [
        [
          'Wie begint: willekeurig, de eerste of de tweede speler in de lijst.',
          'Who starts: random, or the first or second player in the list.',
        ],
      ],
    },
  ],
};
