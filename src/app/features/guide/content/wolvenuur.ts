import { GameGuide, Row } from '../guide.models';
import { END, GOAL, OPTIONS, SETUP } from './titles';

const row = (items: string): Row => ({ items: items.split(' ') });

export const GUIDE: GameGuide = {
  steps: [
    {
      title: ['Wie ben jij?', 'Who are you?'],
      text: [
        'Ga met elkaar in een kring zitten, ieder met een telefoon. Alleen jij mag jouw rol zien.',
        'Sit in a circle together, each with a phone. Only you may see your role.',
      ],
      todo: ['Bekijk stiekem je rol', 'Secretly view your role'],
      done: [
        'Jij bent de Sterrenlezer: elke nacht zie je van een speler of het een wolf is. Houd dat voor je!',
        'You are the Stargazer: each night you learn whether one player is a wolf. Keep it to yourself!',
      ],
      fx: 'magic',
      before: [
        {
          items: [
            { text: ['Houd je hand eromheen en tik', 'Shield your screen and tap'], mark: '>' },
          ],
        },
      ],
      after: [row('*role:stargazer')],
    },
    {
      title: ['De nacht valt', 'Night falls'],
      text: [
        'Iedereen doet de ogen dicht. Een telefoon is de stem en roept: Sterrenlezer, word wakker. Dat ben jij.',
        'Everyone closes their eyes. One phone is the voice and calls: Stargazer, wake up. That is you.',
      ],
      todo: ['Kijk wie Bram is', 'Find out who Bram is'],
      done: [
        'Bram is een wolf! Nu moet je het dorp overtuigen zonder zelf op te vallen.',
        'Bram is a wolf! Now convince the village without drawing attention to yourself.',
      ],
      fx: 'magic',
      before: [row('~who:Saar >who:Bram ~who:Noor')],
      after: [row('~who:Saar *role:wolf ~who:Noor')],
    },
    {
      title: ['Overdag: praten', 'By day: talk'],
      text: [
        "Dit gebeurt gewoon aan tafel. Wie was er 's nachts wakker? Wie draait eromheen? De wolven doen net zo hard mee.",
        'This happens around the table. Who was awake at night? Who is dodging questions? The wolves join in just as loudly.',
      ],
      before: [
        row('who:Saar who:Bram who:Noor'),
        { items: [{ text: ['Ik was het echt niet!', 'It really was not me!'], mark: '*' }] },
      ],
    },
    {
      title: ['Stemmen', 'Vote'],
      text: [
        'Iedereen stemt tegelijk. Wie de meeste stemmen krijgt, moet het dorp uit.',
        'Everyone votes at the same time. Whoever gets the most votes has to leave the village.',
      ],
      todo: ['Stem op Bram', 'Vote for Bram'],
      done: ['De laatste wolf is weg. Het dorp wint!', 'The last wolf is gone. The village wins!'],
      before: [row('who:Saar >who:Bram who:Noor')],
      after: [row('who:Saar ~role:wolf who:Noor')],
    },
  ],
  rules: [
    { title: GOAL, lines: ['game.wolvenuur.help.win'] },
    {
      title: SETUP,
      lines: [
        [
          'Je speelt met 5 tot 18 spelers in een ruimte. Iedereen krijgt een geheime rol. Er is 1 wolf tot en met 7 spelers, 2 tot en met 11, 3 tot en met 15 en daarboven 4.',
          'You play with 5 to 18 people in one room. Everyone gets a secret role. There is 1 wolf with up to 7 players, 2 with up to 11, 3 with up to 15, and 4 above that.',
        ],
        [
          'Een telefoon is de stem. Zet daarvan het geluid hard en leg hem midden op tafel.',
          'One phone is the voice. Turn its sound up and put it in the middle of the table.',
        ],
      ],
    },
    {
      title: ['De nacht', 'The night'],
      lines: [
        'game.wolvenuur.help.night',
        [
          'De eerste nacht leren de wolven elkaar alleen kennen. Vanaf de tweede nacht kiezen ze een slachtoffer.',
          'On the first night the wolves only get to know each other. From the second night on they choose a victim.',
        ],
      ],
    },
    {
      title: ['De dag en de stemming', 'The day and the vote'],
      lines: [
        [
          'De stem vertelt wie eruit ligt. Dan praat je tot de tijd om is, of tot iedereen wil stemmen.',
          'The voice tells who is out. Then you talk until time is up, or until everyone wants to vote.',
        ],
        'game.wolvenuur.help.day',
        [
          'Lig je eruit, dan houd je je mond en zeg je niets over wat je weet.',
          'Once you are out, you stay quiet about what you know.',
        ],
      ],
    },
    {
      title: ['De rollen', 'The roles'],
      lines: [
        { term: 'game.wolvenuur.role.wolf', text: 'game.wolvenuur.role.wolf.text' },
        { term: 'game.wolvenuur.role.villager', text: 'game.wolvenuur.role.villager.text' },
        { term: 'game.wolvenuur.role.stargazer', text: 'game.wolvenuur.role.stargazer.text' },
        {
          term: 'game.wolvenuur.role.herbalist',
          text: [
            'Beschermt vanaf de tweede nacht elke nacht iemand tegen de wolven. Dat mag ook zelf, maar niet twee keer achter elkaar dezelfde.',
            'From the second night on, protects someone from the wolves each night. That may be themselves, but never the same player twice in a row.',
          ],
        },
      ],
    },
    {
      title: ['Extra rollen', 'Extra roles'],
      lines: [
        [
          'Deze komen uit twee pakketten die je in de lobby aanzet.',
          'These come from two packs you can switch on in the lobby.',
        ],
        { term: 'game.wolvenuur.role.bellringer', text: 'game.wolvenuur.role.bellringer.text' },
        { term: 'game.wolvenuur.role.tracker', text: 'game.wolvenuur.role.tracker.text' },
        { term: 'game.wolvenuur.role.shadow', text: 'game.wolvenuur.role.shadow.text' },
        { term: 'game.wolvenuur.role.wisp', text: 'game.wolvenuur.role.wisp.text' },
      ],
    },
    {
      title: END,
      lines: [
        [
          'Het spel stopt zodra een kant gewonnen heeft. Ook wie eruit ligt, wint mee met de eigen kant.',
          'The game stops as soon as one side has won. Players who are out still win with their side.',
        ],
      ],
    },
    {
      title: OPTIONS,
      lines: [
        [
          'De praattijd (2 tot 8 minuten), het tempo van de nacht, of een rol zichtbaar wordt als iemand eruit ligt, en de extra rollen.',
          'Talking time (2 to 8 minutes), the pace of the night, whether roles are revealed when someone is out, and the extra roles.',
        ],
      ],
    },
  ],
};
