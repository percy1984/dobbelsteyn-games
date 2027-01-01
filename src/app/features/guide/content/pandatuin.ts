import { GameGuide } from '../guide.models';
import { PandatuinScene } from '../scenes/pandatuin-scene';
import { END, GOAL, SETUP, TURN } from './titles';

export const GUIDE: GameGuide = {
  scene: PandatuinScene,
  steps: [
    {
      title: ['Je geheime opdracht', 'Your secret goal'],
      text: [
        'Iedereen begint met drie opdrachten, een van elke soort. Daar verdien je punten mee. Dit is er een van.',
        'Everyone starts with three goals, one of each kind. They earn you points. This is one of them.',
      ],
      todo: ['Draai de kaart om', 'Turn the card over'],
      done: [
        'De panda moet twee stukken groen bamboe opeten. Maar dan moet er wel bamboe zijn...',
        'The panda must eat two pieces of green bamboo. But first there has to be some bamboo...',
      ],
      fx: 'card',
    },
    {
      title: ['Actie 1: leg een perceel', 'Action 1: lay a plot'],
      text: [
        'Per beurt doe je twee verschillende acties. Onder de tuin zie je ze alle vijf. We beginnen met grond.',
        'Each turn you take two different actions. All five are below the garden. Let us start with soil.',
      ],
      todo: [
        'Tik op Perceel en dan op de lege plek naast de vijver',
        'Tap Plot, then the empty spot next to the pond',
      ],
      done: [
        'Naast de vijver is er altijd water, dus er groeit meteen een stuk bamboe.',
        'There is always water next to the pond, so a piece of bamboo grows right away.',
      ],
    },
    {
      title: ['Actie 2: de tuinier', 'Action 2: the gardener'],
      text: [
        'De tuinier loopt in een rechte lijn. Waar die stopt groeit bamboe, en op de buren met dezelfde kleur ook.',
        'The gardener walks in a straight line. Bamboo grows where he stops, and on neighbours of the same colour.',
      ],
      todo: ['Tik op Tuinier en dan op het nieuwe perceel', 'Tap Gardener, then the new plot'],
      done: [
        'Twee percelen in een klap! Dat waren je twee acties. Nu zijn de anderen.',
        'Two plots in one go! Those were your two actions. Now the others play.',
      ],
      fx: 'magic',
    },
    {
      title: ['Wat doet het weer?', 'How is the weather?'],
      text: [
        'Vanaf je tweede beurt gooi je eerst de weerdobbelsteen. Elk weer geeft een extraatje.',
        'From your second turn on, you first roll the weather die. Every kind of weather gives a bonus.',
      ],
      todo: ['Gooi de dobbelsteen', 'Roll the die'],
      done: [
        'Zon! Deze beurt mag je drie acties doen in plaats van twee.',
        'Sun! This turn you may take three actions instead of two.',
      ],
      fx: 'dice',
    },
    {
      title: ['Actie 1: de panda', 'Action 1: the panda'],
      text: [
        'De panda loopt ook in een rechte lijn en eet waar die stopt een stuk bamboe. Dat stuk krijg jij.',
        'The panda also walks in a straight line and eats one piece of bamboo where it stops. You get that piece.',
      ],
      todo: ['Tik op Panda en dan op het onderste perceel', 'Tap Panda, then the lower plot'],
      done: [
        'Hap! Een groen stuk voor jou. Nog een te gaan.',
        'Munch! One green piece for you. One to go.',
      ],
      fx: 'pop',
    },
    {
      title: ['Actie 2: water brengen', 'Action 2: bring water'],
      text: [
        'Dit gele perceel ligt te ver van de vijver: droog, dus er groeit niets. Een kanaal lost dat op.',
        'This yellow plot is too far from the pond: dry, so nothing grows. A channel fixes that.',
      ],
      todo: [
        'Tik op Kanaal en dan op de rand van het gele perceel',
        'Tap Channel, then the edge of the yellow plot',
      ],
      done: [
        'Het water stroomt en er groeit meteen bamboe. Met je derde actie kun je bijvoorbeeld een nieuwe opdracht pakken.',
        'The water flows and bamboo grows at once. Your third action could be drawing a new goal, for example.',
      ],
      fx: 'magic',
    },
    {
      title: ['Nieuwe beurt, nieuwe hap', 'New turn, new bite'],
      text: [
        'In dezelfde beurt mag je een actie niet herhalen, maar dit is een nieuwe beurt. De panda heeft weer trek.',
        'You may not repeat an action within a turn, but this is a new turn. The panda is hungry again.',
      ],
      todo: [
        'Stuur de panda naar het andere groene perceel',
        'Send the panda to the other green plot',
      ],
      done: [
        'Dat is het tweede groene stuk. Je opdracht is klaar!',
        'That is the second green piece. Your goal is complete!',
      ],
      fx: 'pop',
    },
    {
      title: ['Inleveren!', 'Cash in!'],
      text: [
        'Een gehaalde opdracht lever je in op elk moment van je beurt. Dat kost geen actie.',
        'You can hand in a completed goal at any moment of your turn. It costs no action.',
      ],
      todo: ['Lever je opdracht in', 'Hand in your goal'],
      done: [
        'Twee punten! Haal als eerste genoeg opdrachten en je krijgt er twee bij. De meeste punten wint.',
        'Two points! Be the first to complete enough goals and you get two more. Most points wins.',
      ],
    },
  ],
  rules: [
    {
      title: GOAL,
      lines: [
        [
          'Haal opdrachten met bamboe, percelen en de panda. Wie aan het eind de meeste punten heeft, wint.',
          'Complete goals with bamboo, plots and the panda. Whoever has the most points at the end wins.',
        ],
      ],
    },
    {
      title: SETUP,
      lines: [
        [
          'In het midden ligt de vijver, met daarop de tuinier en de panda. Iedereen krijgt drie geheime opdrachten, een van elke soort.',
          'The pond lies in the middle, with the gardener and the panda on it. Everyone gets three secret goals, one of each kind.',
        ],
      ],
    },
    {
      title: TURN,
      lines: [
        [
          'Eerst bepaalt een dobbelsteen het weer (vanaf je tweede beurt). Daarna doe je twee verschillende acties:',
          'First a die decides the weather (from your second turn on). Then you take two different actions:',
        ],
        { term: 'game.pandatuin.action.plots', text: 'game.pandatuin.action.plots.help' },
        { term: 'game.pandatuin.action.channel', text: 'game.pandatuin.action.channel.help' },
        { term: 'game.pandatuin.action.gardener', text: 'game.pandatuin.action.gardener.help' },
        { term: 'game.pandatuin.action.panda', text: 'game.pandatuin.action.panda.help' },
        { term: 'game.pandatuin.action.goal', text: 'game.pandatuin.action.goal.help' },
        [
          'Kanalen en verbeteringen leggen en opdrachten inleveren kost geen actie.',
          'Laying channels and improvements and handing in goals cost no action.',
        ],
      ],
    },
    {
      title: ['Het weer', 'The weather'],
      lines: [
        { term: 'game.pandatuin.weather.sun', text: 'game.pandatuin.weather.sun.help' },
        { term: 'game.pandatuin.weather.rain', text: 'game.pandatuin.weather.rain.help' },
        { term: 'game.pandatuin.weather.wind', text: 'game.pandatuin.weather.wind.help' },
        { term: 'game.pandatuin.weather.storm', text: 'game.pandatuin.weather.storm.help' },
        { term: 'game.pandatuin.weather.clouds', text: 'game.pandatuin.weather.clouds.help' },
        { term: 'game.pandatuin.weather.choice', text: 'game.pandatuin.weather.choice.help' },
      ],
    },
    {
      title: ['Water en verbeteringen', 'Water and improvements'],
      lines: [
        'game.pandatuin.help.water',
        {
          term: 'game.pandatuin.improvement.watershed',
          text: 'game.pandatuin.improvement.watershed.help',
        },
        {
          term: 'game.pandatuin.improvement.fertilizer',
          text: 'game.pandatuin.improvement.fertilizer.help',
        },
        {
          term: 'game.pandatuin.improvement.enclosure',
          text: 'game.pandatuin.improvement.enclosure.help',
        },
      ],
    },
    {
      title: ['De opdrachten', 'The goals'],
      lines: [
        'game.pandatuin.help.goals',
        {
          term: ['Percelen: 3 tot 6 punten', 'Plots: 3 to 6 points'],
          text: [
            'Een driehoek, rij, bocht of ruit in de juiste kleuren. Alle percelen moeten water hebben.',
            'A triangle, line, curve or diamond in the right colours. All plots must have water.',
          ],
        },
        {
          term: ['Tuinier: 5 tot 9 punten', 'Gardener: 5 to 9 points'],
          text: [
            'Bamboe van 4 hoog op een perceel, soms met een bepaalde verbetering. Of precies 3 hoog op vier groene, drie gele of twee roze percelen. De tuinier staat op een ervan.',
            'Bamboo 4 high on a plot, sometimes with a given improvement. Or exactly 3 high on four green, three yellow or two pink plots. The gardener stands on one of them.',
          ],
        },
        {
          term: ['Panda: 2 tot 5 punten', 'Panda: 2 to 5 points'],
          text: [
            'Twee opgegeten stukken van een kleur, of een van elke kleur. Die stukken lever je in.',
            'Two eaten pieces of one colour, or one of each colour. You hand those pieces in.',
          ],
        },
      ],
    },
    {
      title: END,
      lines: [
        [
          'Je hebt genoeg opdrachten bij 9 (twee spelers), 8 (drie) of 7 (vier). Duurt het te lang, dan stopt het spel na 40 beurten per speler.',
          'You have enough goals at 9 (two players), 8 (three) or 7 (four). If it takes too long, the game stops after 40 turns each.',
        ],
        'game.pandatuin.help.end',
      ],
    },
  ],
};
