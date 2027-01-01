import { GameGuide, Row, Text } from '../guide.models';
import { END, GOAL, OPTIONS, SCORE, SETUP, SPECIAL, TURN } from './titles';

const TABLE: Text = ['Op tafel', 'On the table'];
const table = (items: string): Row => ({ label: TABLE, items: items.split(' ') });
const hand = (items: string): Row => ({
  label: ['Jouw hand', 'Your hand'],
  look: 'hand',
  items: items.split(' '),
});

export const GUIDE: GameGuide = {
  steps: [
    {
      title: ['Kleur bekennen', 'Follow suit'],
      text: [
        'Bram begon met schoppen. Heb je schoppen, dan moet je die spelen.',
        'Bram led a spade. If you have spades, you must play one.',
      ],
      todo: ['Speel je schoppen zeven', 'Play your seven of spades'],
      done: [
        'Veilig: de heer van Saar is het hoogst, dus Saar pakt de slag.',
        "Safe: Saar's king is highest, so Saar takes the trick.",
      ],
      fx: 'card',
      before: [table('card:S9 card:SK'), hand('>card:S7 card:SQ card:CT card:HA')],
      after: [table('card:S9 *card:SK card:S7'), hand('card:SQ card:CT card:HA')],
    },
    {
      title: ['Dumpen!', 'Dump it!'],
      text: [
        'Saar komt uit met ruiten, en die heb jij niet. Dan mag je alles spelen. Ook iets gemeens.',
        'Saar leads a diamond, and you have none. Then you may play anything. Even something mean.',
      ],
      todo: ['Geef de schoppenvrouw weg', 'Give away the queen of spades'],
      done: [
        'Vijf strafpunten voor wie de slag pakt, en dat ben jij niet.',
        'Five penalty points for whoever takes the trick, and that is not you.',
      ],
      fx: 'boom',
      before: [table('card:D9 card:DA'), hand('>card:SQ card:CT card:HA')],
      after: [table('card:D9 card:DA *card:SQ'), hand('card:CT card:HA')],
    },
    {
      title: ['Alles of niets', 'All or nothing'],
      text: [
        'Dit zijn de strafkaarten: elke harten 1, klaveren boer 2, schoppenvrouw 5. Pak je ze echt allemaal, dan heet dat een pit en krijgen de anderen er 15 bij!',
        'These are the penalty cards: every heart 1, jack of clubs 2, queen of spades 5. Take every single one and it is called a pit: the others each get 15!',
      ],
      before: [{ look: 'hand', items: 'card:H8 card:HK card:HA card:CJ card:SQ'.split(' ') }],
    },
  ],
  rules: [
    {
      title: GOAL,
      lines: [['Pak zo min mogelijk strafpunten.', 'Take as few penalty points as you can.']],
    },
    {
      title: SETUP,
      lines: [
        [
          'We spelen met 32 kaarten, zeven tot en met aas. Met vier spelers krijg je er acht. Met drie spelers gaan de ruiten zeven en acht eruit en krijg je er tien. Wie na de deler zit, begint.',
          'We play with 32 cards, seven up to ace. With four players you get eight. With three players the seven and eight of diamonds are removed and you get ten. The player after the dealer starts.',
        ],
      ],
    },
    {
      title: TURN,
      lines: ['game.klein-hartenjagen.help.trick', ['Troef bestaat niet.', 'There are no trumps.']],
    },
    { title: SCORE, lines: ['game.klein-hartenjagen.help.points'] },
    { title: SPECIAL, lines: ['game.klein-hartenjagen.help.pit.others'] },
    {
      title: END,
      lines: [
        [
          'Het spel stopt na de ronde waarin iemand 50 punten of meer heeft. De laagste score wint; een gelijke laagste score wint samen.',
          'The game ends after the round in which someone has 50 points or more. The lowest score wins; players tied for lowest win together.',
        ],
      ],
    },
    {
      title: OPTIONS,
      lines: [
        [
          'De grens: 30, 35, 40 of 50 punten. In de eerste slag wel of geen strafkaarten.',
          'The limit: 30, 35, 40 or 50 points. Penalty cards allowed in the first trick or not.',
        ],
        {
          term: ['Terugtellen', 'Counting down'],
          text: [
            'Is de grens gehaald, dan gaan strafpunten er juist weer af en wint wie het eerst op 0 komt. Je kiest of dat precies moet.',
            'Once the limit is reached, penalty points come off again and the first to reach 0 wins. You choose whether it has to be exact.',
          ],
        },
        {
          term: ['Kiezen bij een pit', 'Choosing after a pit'],
          text: 'game.klein-hartenjagen.help.pit.choose',
        },
      ],
    },
  ],
};
