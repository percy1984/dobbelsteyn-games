import { GameGuide, Row, Text } from '../guide.models';
import { END, GOAL, OPTIONS, SETUP, TURN } from './titles';

const MINE: Text = ['Jouw kuiltjes', 'Your pits'];
const THEIRS: Text = ['Kuiltjes van de ander', "Your opponent's pits"];
const STORE: Text = ['Jouw bak', 'Your store'];
const pits = (label: Text, counts: string): Row => ({
  label,
  items: counts.split(' ').map((count) => count.replace(/(\d+)/, 'pit:$1')),
});

export const GUIDE: GameGuide = {
  steps: [
    {
      title: ['Zaaien', 'Sowing'],
      text: [
        'Pak alle stenen uit een kuiltje en leg ze een voor een in de volgende kuiltjes. Jouw eigen bak doet ook mee.',
        'Take all stones from one pit and drop them one by one in the next pits. Your own store counts too.',
      ],
      todo: ['Zaai het derde kuiltje', 'Sow the third pit'],
      done: [
        'Je laatste steen viel precies in je eigen bak. Dan mag je nog een keer!',
        'Your last stone landed exactly in your own store. That means another turn!',
      ],
      before: [pits(STORE, '0'), pits(MINE, '4 4 >4 4 4 4')],
      after: [pits(STORE, '*1'), pits(MINE, '4 4 0 5 5 5')],
    },
    {
      title: ['Slaan', 'Capturing'],
      text: [
        'Eindig je in een leeg kuiltje van jezelf? Dan pak je die steen en alles wat ertegenover ligt.',
        'Do you end in an empty pit of your own? Then you take that stone and everything opposite.',
      ],
      todo: ['Zaai het kuiltje met een steen', 'Sow the pit with one stone'],
      done: [
        'Vijf stenen van de ander plus die van jou: zes erbij in je bak.',
        "Five of your opponent's stones plus yours: six more in your store.",
      ],
      fx: 'coin',
      before: [pits(THEIRS, '3 5 2 1 0 4'), pits(MINE, '>1 0 3 0 2 1'), pits(STORE, '9')],
      after: [pits(THEIRS, '3 0 2 1 0 4'), pits(MINE, '0 0 3 0 2 1'), pits(STORE, '*15')],
    },
  ],
  rules: [
    {
      title: GOAL,
      lines: [
        ['Verzamel de meeste stenen in je eigen bak.', 'Collect the most stones in your store.'],
      ],
    },
    {
      title: SETUP,
      lines: [
        [
          'Jullie hebben elk zes kuiltjes met vier stenen, en een lege bak.',
          'Each of you has six pits with four stones, and an empty store.',
        ],
      ],
    },
    {
      title: TURN,
      lines: [
        'game.mancala.help.text',
        ['De bak van de ander sla je over.', "You skip your opponent's store."],
        {
          term: ['Slaan', 'Capturing'],
          text: [
            'Komt je laatste steen in een leeg kuiltje van jezelf en ligt er iets tegenover, dan gaan die stenen en je laatste steen naar je bak.',
            'If your last stone lands in an empty pit of your own and there are stones opposite, those stones and your last stone go to your store.',
          ],
        },
      ],
    },
    { title: END, lines: ['game.mancala.help.end'] },
    {
      title: OPTIONS,
      lines: [
        [
          'Drie tot zes stenen per kuiltje, slaan aan of uit, en wie begint.',
          'Three to six stones per pit, capturing on or off, and who starts.',
        ],
      ],
    },
  ],
};
