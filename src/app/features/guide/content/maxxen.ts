import { GameGuide, Row, Text } from '../guide.models';
import { END, GOAL, OPTIONS, SCORE, TURN } from './titles';

const row = (items: string, label?: Text): Row => ({ label, items: items.split(' ') });
const say = (text: Text, mark?: '>' | '*'): Row => ({ items: [{ text, mark }] });
const THROW: Text = ['Gooi', 'Roll'];

export const GUIDE: GameGuide = {
  steps: [
    {
      title: ['Zo hoog mogelijk', 'As high as you can'],
      text: [
        'Je gooit twee stenen. De hoogste komt vooraan: een 3 en een 5 is 53.',
        'You roll two dice. The highest comes first: a 3 and a 5 make 53.',
      ],
      todo: THROW,
      done: [
        'Dat is 53. Niet geweldig. Je mag hooguit drie keer gooien, dus nog eens!',
        'That is 53. Not great. You may roll up to three times, so try again!',
      ],
      fx: 'dice',
      before: [row('die: die:'), say(THROW, '>')],
      after: [row('die:5 die:3', ['53', '53'])],
    },
    {
      title: ['Nog een keer', 'Once more'],
      text: [
        'Let op: je laatste worp telt, ook als die slechter is. Durf je?',
        'Careful: your last roll counts, even if it is worse. Do you dare?',
      ],
      todo: THROW,
      done: [
        'Een 2 en een 1: dat is Mex! Hoger bestaat niet.',
        'A 2 and a 1: that is Mex! Nothing beats it.',
      ],
      fx: 'dice',
      before: [row('die:5 die:3'), say(THROW, '>')],
      after: [row('*die:2 *die:1', ['Mex!', 'Mex!'])],
    },
    {
      title: ['De laagste betaalt', 'The lowest pays'],
      text: [
        'De rest mag hooguit zo vaak gooien als jij. Bram blijft steken op 41.',
        'The others may roll at most as often as you did. Bram gets stuck on 41.',
      ],
      todo: ['Bekijk de schade', 'See the damage'],
      done: [
        'Bram is het laagst. Omdat er Mex gegooid is, kost dat twee levens in plaats van een!',
        'Bram is lowest. Because someone rolled Mex, it costs two lives instead of one!',
      ],
      before: [row('who:Bram die:4 die:1'), say(['Afrekenen', 'Settle up'], '>')],
      after: [row('who:Bram'), say(['2 levens kwijt', '2 lives lost'], '*')],
    },
  ],
  rules: [
    {
      title: GOAL,
      lines: [
        [
          'Gooi niet het laagst. Iedereen begint met zes levens en de laatste met levens wint.',
          'Do not roll the lowest. Everyone starts with six lives, and the last one with lives wins.',
        ],
      ],
    },
    { title: SCORE, lines: ['game.maxxen.help.score'] },
    {
      title: TURN,
      lines: [
        'game.maxxen.help.round',
        ['Na een Mex is je beurt meteen klaar.', 'After a Mex your turn ends right away.'],
      ],
    },
    {
      title: END,
      lines: [
        'game.maxxen.help.livesDouble',
        [
          'De verliezer begint de volgende ronde. Ligt die eruit, dan begint de speler erna.',
          'The loser starts the next round. If they are out, the next player starts.',
        ],
      ],
    },
    {
      title: OPTIONS,
      lines: [
        [
          'Drie of zes levens, en of een Mex dubbel telt.',
          'Three or six lives, and whether a Mex counts double.',
        ],
      ],
    },
  ],
};
