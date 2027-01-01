import { GameGuide } from '../guide.models';
import { StadEnKroonScene } from '../scenes/stad-en-kroon-scene';
import { END, GOAL, OPTIONS, SETUP, TURN } from './titles';

export const GUIDE: GameGuide = {
  scene: StadEnKroonScene,
  steps: [
    {
      title: ['Kies in het geheim een rol', 'Secretly choose a role'],
      text: [
        'Elke ronde ben je iemand anders. De rollen gaan rond en jij houdt er een. Tik gerust eerst op de andere.',
        'Every round you are someone else. The roles go round and you keep one. Feel free to tap the others first.',
      ],
      todo: ['Kies de Koopman', 'Choose the Merchant'],
      done: [
        'Niemand weet het, behalve wie na jou kiest: die ziet wat er weg is. De Koopman houdt van goud en groene gebouwen.',
        'Nobody knows, though the player after you sees what is missing. The Merchant loves gold and green buildings.',
      ],
      fx: 'card',
    },
    {
      title: ['De rollen worden geroepen', 'The roles are called'],
      text: [
        'Van 1 tot 8. Wordt jouw rol geroepen, dan laat je je zien en ben jij aan de beurt.',
        'From 1 to 8. When your role is called, you reveal yourself and take your turn.',
      ],
      todo: ['Roep de rollen', 'Call the roles'],
      done: [
        'Nummer 6, de Koopman: dat ben jij! De Moordenaar en de Dief gingen gelukkig aan je voorbij.',
        'Number 6, the Merchant: that is you! Luckily the Assassin and the Thief passed you by.',
      ],
      fx: 'turn',
    },
    {
      title: ['Goud of kaarten', 'Gold or cards'],
      text: [
        'Je beurt begint met kiezen: pak 2 goud, of trek twee kaarten en houd er een.',
        'Your turn starts with a choice: take 2 gold, or draw two cards and keep one.',
      ],
      todo: ['Pak goud', 'Take gold'],
      done: [
        'Twee goud, en als Koopman nog een extra. Je hebt er nu 5.',
        'Two gold, and one extra for being the Merchant. You now have 5.',
      ],
      fx: 'coin',
    },
    {
      title: ['Bouw een gebouw', 'Build something'],
      text: [
        'De munt op de kaart is de prijs. Bouw er hooguit een per beurt. Duur is later meer punten waard.',
        'The coin on the card is its price. Build at most one per turn. Expensive ones score more later.',
      ],
      todo: ['Bouw de Markthal', 'Build the Market Hall'],
      done: [
        'Daar staat hij! Dat kostte 2 goud, dus je hebt er nog 3.',
        'There it is! That cost 2 gold, so you have 3 left.',
      ],
      fx: 'boom',
    },
    {
      title: ['Gebruik je kracht', 'Use your power'],
      text: [
        'Elke rol kan iets bijzonders. De Koopman krijgt 1 goud voor elk groen gebouw, en je hebt er nu twee.',
        'Every role has a power. The Merchant earns 1 gold for each green building, and you now have two.',
      ],
      todo: ['Haal je inkomsten op', 'Collect your income'],
      done: [
        'Twee goud erbij: je houdt 5 over voor de volgende ronde.',
        'Two more gold: you keep 5 for the next round.',
      ],
      fx: 'coin',
    },
    {
      title: ['Acht rollen, acht streken', 'Eight roles, eight tricks'],
      text: [
        'Moorden, stelen, slopen: met elke rol speel je anders. Tik ze aan om te zien wat ze kunnen.',
        'Murder, theft, demolition: every role plays differently. Tap them to see what they can do.',
      ],
    },
    {
      title: ['Je stad is vol', 'Your city is complete'],
      text: [
        'Heeft iemand zeven gebouwen, dan is dit de laatste ronde. Tijd om te tellen.',
        'When someone has seven buildings, this is the last round. Time to count.',
      ],
      todo: ['Tel de punten', 'Count the points'],
      done: [
        'De prijzen samen zijn 22. Plus 3 voor alle vijf kleuren en 4 voor de eerste volle stad: 29 punten!',
        'The prices add up to 22. Plus 3 for all five colours and 4 for the first full city: 29 points!',
      ],
    },
  ],
  rules: [
    {
      title: GOAL,
      lines: [
        [
          'Bouw de waardevolste stad. De meeste punten wint.',
          'Build the most valuable city. Most points wins.',
        ],
      ],
    },
    {
      title: SETUP,
      lines: [
        [
          'Iedereen begint met 2 goud en vier gebouwkaarten. Een speler krijgt de kroon.',
          'Everyone starts with 2 gold and four building cards. One player gets the crown.',
        ],
      ],
    },
    {
      title: ['Rollen kiezen', 'Choosing roles'],
      lines: [
        [
          'Wie de kroon heeft, kiest eerst in het geheim een rol en geeft de rest door.',
          'The player with the crown secretly picks a role first and passes on the rest.',
        ],
        'game.stad-en-kroon.help.draft',
        [
          'Met twee spelers leg je na het kiezen ook rollen weg. Met zeven spelers mag de laatste ook de dichte rol nemen.',
          'With two players you also discard roles after choosing. With seven, the last player may take the face-down role instead.',
        ],
      ],
    },
    { title: TURN, lines: ['game.stad-en-kroon.help.turn'] },
    {
      title: ['De acht rollen', 'The eight roles'],
      lines: [
        { term: 'game.stad-en-kroon.role.1', text: 'game.stad-en-kroon.role.1.effect' },
        { term: 'game.stad-en-kroon.role.2', text: 'game.stad-en-kroon.role.2.effect' },
        { term: 'game.stad-en-kroon.role.3', text: 'game.stad-en-kroon.role.3.effect' },
        { term: 'game.stad-en-kroon.role.4', text: 'game.stad-en-kroon.role.4.effect' },
        { term: 'game.stad-en-kroon.role.5', text: 'game.stad-en-kroon.role.5.effect' },
        { term: 'game.stad-en-kroon.role.6', text: 'game.stad-en-kroon.role.6.effect' },
        { term: 'game.stad-en-kroon.role.7', text: 'game.stad-en-kroon.role.7.effect' },
        { term: 'game.stad-en-kroon.role.8', text: 'game.stad-en-kroon.role.8.effect' },
        [
          'De Dief mag de Moordenaar en diens slachtoffer niet noemen. Een vermoorde Prediker is niet beschermd. Een vermoorde Koning krijgt de kroon na de ronde alsnog. Na het slopen is de beurt van de Condottiere voorbij.',
          "The Thief may not name the Assassin or the victim. A murdered Bishop is not protected. A murdered King still gets the crown after the round. Demolishing ends the Condottiere's turn.",
        ],
      ],
    },
    {
      title: ['Paarse gebouwen', 'Purple buildings'],
      lines: [
        [
          'Elk bestaat maar een keer en doet iets bijzonders.',
          'There is only one of each, and each does something special.',
        ],
        {
          term: 'game.stad-en-kroon.card.sterrenwacht',
          text: 'game.stad-en-kroon.effect.sterrenwacht',
        },
        {
          term: 'game.stad-en-kroon.card.boekenzaal',
          text: 'game.stad-en-kroon.effect.boekenzaal',
        },
        {
          term: 'game.stad-en-kroon.card.werkplaats',
          text: 'game.stad-en-kroon.effect.werkplaats',
        },
        {
          term: 'game.stad-en-kroon.card.pandjeshuis',
          text: 'game.stad-en-kroon.effect.pandjeshuis',
        },
        { term: 'game.stad-en-kroon.card.vesting', text: 'game.stad-en-kroon.effect.vesting' },
        { term: 'game.stad-en-kroon.card.doolhof', text: 'game.stad-en-kroon.effect.doolhof' },
        {
          term: 'game.stad-en-kroon.card.schatkamer',
          text: 'game.stad-en-kroon.effect.schatkamer',
        },
        {
          term: 'game.stad-en-kroon.card.stadspoort',
          text: 'game.stad-en-kroon.effect.stadspoort',
        },
      ],
    },
    {
      title: END,
      lines: [
        [
          'Een stad is vol met 7 gebouwen, of 8 met twee of drie spelers. De ronde wordt dan nog afgemaakt. In een volle stad kan niet gesloopt worden.',
          'A city is complete with 7 buildings, or 8 with two or three players. The round is still finished. Nothing can be demolished in a complete city.',
        ],
        [
          'Je punten: de prijs van al je gebouwen, 3 voor alle vijf kleuren, 4 voor de eerste volle stad en 2 voor elke andere volle stad. Bij een gelijke stand telt de waarde van de gebouwen, en daarna je goud.',
          'Your points: the price of all your buildings, 3 for all five colours, 4 for the first complete city and 2 for every other one. Ties are broken by the value of the buildings, then by gold.',
        ],
      ],
    },
    {
      title: OPTIONS,
      lines: [
        [
          'Zeven of acht gebouwen in een volle stad, en met of zonder paarse gebouwen.',
          'Seven or eight buildings in a complete city, with or without purple buildings.',
        ],
      ],
    },
  ],
};
