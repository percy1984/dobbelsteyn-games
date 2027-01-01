import { GameGuide, Row, Text } from '../guide.models';
import { END, GOAL, OPTIONS, SCORE, SPECIAL, TURN } from './titles';

const row = (items: string, label?: Text): Row => ({ label, items: items.split(' ') });
const say = (text: Text, mark?: '>' | '*'): Row => ({ items: [{ text, mark }] });

export const GUIDE: GameGuide = {
  steps: [
    {
      title: ['Lees de stenen', 'Read the dice'],
      text: [
        'De hoogste steen komt vooraan. Een 2, een 6 en een 4 is dus 642. Drie dezelfde heet een poker en gaat boven alles.',
        'The highest die comes first. A 2, a 6 and a 4 make 642. Three of a kind is called a poker and beats everything.',
      ],
      before: [
        row('die:6 die:4 die:2', ['642', '642']),
        row('*die:3 *die:3 *die:3', ['Poker!', 'Poker!']),
      ],
    },
    {
      title: ['Kijk stiekem', 'Take a secret look'],
      text: [
        'Bram meldde 521 en jij gelooft het. De beker is nu van jou. Je gooit, en alleen jij mag kijken.',
        'Bram called 521 and you believe it. The cup is yours now. You roll, and only you may look.',
      ],
      todo: ['Til de beker op', 'Lift the cup'],
      done: [
        'Oei, 431. Dat is lager dan 521, en je moet erboven melden...',
        'Oh dear, 431. That is lower than 521, and you have to call something higher...',
      ],
      fx: 'dice',
      before: [row('>cup:')],
      after: [row('die:4 die:3 die:1', ['Alleen jij ziet dit', 'Only you can see this'])],
    },
    {
      title: ['Bluffen dan maar', 'So you bluff'],
      text: [
        'Je moet hoger dan 521 melden. De waarheid helpt je niet, dus kijk onschuldig.',
        'You must call higher than 521. The truth will not help, so look innocent.',
      ],
      todo: ['Meld 531', 'Call 531'],
      done: [
        'Saar gelooft je! De beker gaat door en nu moet Saar boven de 531.',
        'Saar believes you! The cup moves on, and now Saar has to beat 531.',
      ],
      fx: 'pop',
      before: [row('cup:'), say(['531!', '531!'], '>')],
      after: [row('who:Saar'), say(['Ik geloof het', 'I believe it'], '*')],
    },
    {
      title: ['Bluf!', 'Bluff!'],
      text: [
        'De beker is weer bij jou. Bram meldt nu 665, het hoogste zonder poker. Geloof jij het?',
        'The cup is back with you. Bram now calls 665, the highest without a poker. Do you believe it?',
      ],
      todo: ['Roep bluf', 'Call bluff'],
      done: [
        'Betrapt! Er lag maar 532. Bram krijgt een strafpunt.',
        'Caught! It was only 532. Bram gets a penalty point.',
      ],
      before: [row('who:Bram cup:'), say(['Bluf!', 'Bluff!'], '>')],
      after: [row('who:Bram'), row('die:5 die:3 die:2', ['Het was 532', 'It was 532'])],
    },
  ],
  rules: [
    {
      title: GOAL,
      lines: [
        [
          'Krijg zo min mogelijk strafpunten. Met zeven lig je eruit, de laatste die overblijft wint.',
          'Get as few penalty points as you can. Seven and you are out, the last one left wins.',
        ],
      ],
    },
    { title: SCORE, lines: ['game.blufpoker.help.values'] },
    {
      title: TURN,
      lines: [
        {
          term: ['Beginnen', 'Starting'],
          text: [
            'Gooi alle stenen, hooguit drie keer. De derde worp is blind: je mag niet meer kijken. Meld daarna een waarde, waar of niet. Met drie of meer spelers kies je bij de eerste worp ook welke kant het op gaat.',
            'Roll all dice, at most three times. The third roll is blind: no more looking. Then call a value, true or not. With three or more players, your first roll also sets the direction of play.',
          ],
        },
        {
          term: ['Geloven', 'Believing'],
          text: [
            'Je krijgt de beker en moet iets hogers melden. Dat mag blind, of na een blik en eventueel een nieuwe worp met een of meer stenen. Stenen die je gezien hebt, mag je open leggen.',
            'You get the cup and must call something higher. You may do that blind, or after a look and, if you like, a new roll with one or more dice. Dice you have seen may be laid open.',
          ],
        },
        {
          term: ['Bluf roepen', 'Calling bluff'],
          text: [
            'De beker gaat omhoog. Was de worp lager dan gemeld, dan krijgt de melder een strafpunt. Anders krijg jij het.',
            'The cup is lifted. If the roll is lower than called, the caller gets a penalty point. Otherwise you do.',
          ],
        },
      ],
    },
    {
      title: SPECIAL,
      lines: [
        {
          term: ['Poker', 'Poker'],
          text: [
            'Geloof je een poker, dan krijg je drie open worpen om er zelf een te gooien. Hoger: de melder krijgt een strafpunt. Even hoog: niemand. Lager of geen poker: jij.',
            'If you believe a poker, you get three open rolls to make one yourself. Higher: the caller gets a penalty point. Equal: nobody. Lower or no poker: you.',
          ],
        },
      ],
    },
    {
      title: END,
      lines: [
        [
          'Wie het laatste strafpunt kreeg, begint de volgende ronde.',
          'Whoever got the last penalty point starts the next round.',
        ],
      ],
    },
    {
      title: OPTIONS,
      lines: [
        [
          'Eruit bij 3, 5, 7 of 10 strafpunten; spelen tot er een over is, of tot de eerste verliezer; en een keer opnieuw gooien of steen voor steen.',
          'Out at 3, 5, 7 or 10 penalty points; play until one is left, or until the first loser; and reroll once or die by die.',
        ],
      ],
    },
  ],
};
