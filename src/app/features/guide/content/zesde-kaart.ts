import { GameGuide, Text } from '../guide.models';
import { END, GOAL, OPTIONS, SCORE, SETUP, TURN } from './titles';

const LAST: Text = ['De laatste kaart van elke rij', 'The last card of each row'];
const HAND: Text = ['Jouw kaarten', 'Your cards'];
const ROW: Text = ['Een rij met al vijf kaarten', 'A row that already has five cards'];
const row = (label: Text, items: string) => ({ label, items: items.split(' ') });

export const GUIDE: GameGuide = {
  steps: [
    {
      title: ['Allemaal tegelijk', 'All at once'],
      text: [
        'Iedereen kiest stiekem een kaart. Jouw kaart komt achter de laatste kaart die er het dichtst onder zit.',
        'Everyone secretly picks a card. Yours goes behind the last card that is closest below it.',
      ],
      todo: ['Speel de 57', 'Play the 57'],
      done: [
        'De 57 schuift netjes achter de 55. Geen strafpunten!',
        'The 57 slides in neatly behind the 55. No penalty points!',
      ],
      fx: 'card',
      before: [row(LAST, 'num:18 num:31 num:55 num:71'), row(HAND, 'num:8 num:40 >num:57 num:93')],
      after: [row(LAST, 'num:18 num:31 *num:57 num:71'), row(HAND, 'num:8 num:40 num:93')],
    },
    {
      title: ['De zesde is de pineut', 'Number six gets stuck'],
      text: [
        'In deze rij liggen er al vijf, en jouw 40 hoort erachter. Dat wordt de zesde...',
        'This row already has five cards, and your 40 belongs behind them. That makes six...',
      ],
      todo: ['Speel de 40 en kijk wat er gebeurt', 'Play the 40 and see what happens'],
      done: [
        'Au. Jij pakt alle vijf de kaarten: 11 strafpunten. Jouw 40 begint de rij opnieuw.',
        'Ouch. You take all five cards: 11 penalty points. Your 40 starts the row again.',
      ],
      fx: 'bad',
      before: [row(ROW, 'num:21 num:24 num:30 num:33 num:38'), row(HAND, 'num:8 >num:40 num:93')],
      after: [
        row(ROW, '*num:40'),
        row(['Voor jou', 'For you'], 'num:21 num:24 num:30 num:33 num:38'),
      ],
    },
    {
      title: ['Zo min mogelijk punten', 'As few points as possible'],
      text: [
        'Na tien kaarten tel je de strafpunten. De 55 is de ergste, met zeven. Wie de minste heeft, wint.',
        'After ten cards you count penalty points. The 55 is the worst, with seven. The lowest score wins.',
      ],
      before: [{ items: 'num:12 num:25 num:60 num:88 *num:55'.split(' ') }],
    },
  ],
  rules: [
    {
      title: GOAL,
      lines: [
        ['Verzamel zo min mogelijk strafpunten.', 'Collect as few penalty points as you can.'],
      ],
    },
    {
      title: SETUP,
      lines: [
        [
          'Er zijn 104 kaarten. Iedereen krijgt er tien en vier kaarten beginnen elk een rij.',
          'There are 104 cards. Everyone gets ten, and four cards each start a row.',
        ],
      ],
    },
    { title: TURN, lines: ['game.zesde-kaart.help.place', 'game.zesde-kaart.help.take'] },
    {
      title: SCORE,
      lines: [
        'game.zesde-kaart.help.points',
        [
          'De 55 is 7 punten, andere veelvouden van 11 zijn 5, veelvouden van 10 zijn 3, getallen die op een 5 eindigen 2, en de rest is 1.',
          'The 55 is 7 points, other multiples of 11 are 5, multiples of 10 are 3, other numbers ending in 5 are 2, and the rest are 1.',
        ],
      ],
    },
    {
      title: END,
      lines: [
        [
          'Na tien beurten is de ronde klaar. Het spel stopt na de ronde waarin iemand 66 strafpunten of meer heeft. Bij een gelijke laagste score winnen die spelers samen.',
          'A round lasts ten turns. The game ends after the round in which someone reaches 66 penalty points or more. Players tied for the lowest score win together.',
        ],
      ],
    },
    {
      title: OPTIONS,
      lines: [
        [
          'Stoppen bij 33, 66 of 100 punten, of na een of drie rondes. Met het tactische deck doen alleen de laagste kaarten mee, zodat je kunt uitrekenen wat er nog komt.',
          'Stop at 33, 66 or 100 points, or after one or three rounds. The tactical deck uses only the lowest cards, so you can work out what is still to come.',
        ],
      ],
    },
  ],
};
