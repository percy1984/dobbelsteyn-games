import { GameGuide, RuleBlock } from '../guide.models';
import { HofpostScene } from '../scenes/hofpost-scene';
import { END, GOAL, OPTIONS, SETUP, TURN } from './titles';

const CARDS = [
  'guard',
  'priest',
  'baron',
  'handmaid',
  'prince',
  'king',
  'countess',
  'princess',
] as const;
const cards: RuleBlock = {
  title: ['De kaarten', 'The cards'],
  lines: CARDS.map((card) => ({
    term: `game.hofpost.card.${card}` as const,
    text: `game.hofpost.effect.${card}` as const,
  })),
};

export const GUIDE: GameGuide = {
  scene: HofpostScene,
  steps: [
    {
      title: ['Je hebt maar één kaart', 'You have just one card'],
      text: [
        'Jij hebt de Priester. Saar en Bram hebben ook een kaart, maar welke? Blijf als laatste over, of eindig met de hoogste.',
        'You have the Priest. Saar and Bram each have a card too, but which? Be the last one left, or end with the highest.',
      ],
    },
    {
      title: ['Trek er een bij', 'Draw another'],
      text: [
        'Elke beurt is hetzelfde: een kaart erbij, en dan speel je een van de twee.',
        'Every turn is the same: draw a card, then play one of the two.',
      ],
      todo: ['Tik op de stapel', 'Tap the deck'],
      done: [
        'De Wachter! Daarmee mag je raden wat een ander heeft.',
        'The Guard! With it you may guess what someone else has.',
      ],
      fx: 'card',
    },
    {
      title: ['Speel de Wachter', 'Play the Guard'],
      text: [
        'Saar keek net stiekem bij Bram en trok bleek weg. Een gemene kaart dus. De Prins misschien?',
        "Saar just peeked at Bram's card and turned pale. A nasty one, then. The Prince, perhaps?",
      ],
      todo: [
        'Tik op de Wachter, dan op Bram en raad de kaart',
        'Tap the Guard, then Bram, and guess the card',
      ],
      done: [
        'Raak! Bram had de Prins en ligt eruit voor deze ronde.',
        'Got it! Bram had the Prince and is out for this round.',
      ],
      fx: 'boom',
    },
    {
      title: ['Zorg dat je veilig bent', 'Stay safe'],
      text: [
        'Volgende beurt. Je trok de Hofdame. Die beschermt je tot je weer aan de beurt bent.',
        'Next turn. You drew the Handmaid. She protects you until your next turn.',
      ],
      todo: ['Speel de Hofdame', 'Play the Handmaid'],
      done: [
        'Saar speelt de Koning om met je te ruilen, maar dat ketst af op je schild.',
        'Saar plays the King to swap with you, but it bounces off your shield.',
      ],
      fx: 'magic',
    },
    {
      title: ['De stapel is op', 'The deck is empty'],
      text: [
        'Jij speelde de Priester en hield de Gravin over. Nu gaan de laatste kaarten open. De hoogste wint de ronde.',
        'You played the Priest and kept the Countess. Now the last cards are revealed. The highest wins the round.',
      ],
      todo: ['Draai de kaart van Saar om', "Turn over Saar's card"],
      done: [
        'Jouw 7 tegen de 3 van Saar: het zegel is voor jou. Met drie spelers heb je er vijf nodig om te winnen.',
        "Your 7 against Saar's 3: the seal is yours. With three players you need five to win.",
      ],
      fx: 'win',
    },
    {
      title: ['Leer het hof kennen', 'Meet the court'],
      text: [
        'Elke kaart doet iets anders. Tik ze aan om te zien wat. Tijdens het spel staat het ook op je kaart.',
        'Every card does something different. Tap them to find out. It is also printed on your cards during the game.',
      ],
    },
  ],
  rules: [
    {
      title: GOAL,
      lines: [
        [
          'Win zegels. Je krijgt er een als je als laatste overblijft, of als je de hoogste kaart hebt wanneer de stapel op is.',
          'Win seals. You get one for being the last player left, or for having the highest card when the deck runs out.',
        ],
      ],
    },
    {
      title: SETUP,
      lines: [
        [
          'Iedereen krijgt een kaart. Er gaat een kaart dicht opzij, en met twee spelers ook nog drie open. Zo weet je nooit alles zeker.',
          'Everyone gets one card. One card is set aside face down, and with two players three more face up. So you never know everything.',
        ],
      ],
    },
    {
      title: TURN,
      lines: [
        'game.hofpost.help.turn',
        [
          'Is iedereen beschermd, dan heeft je kaart geen effect. Alleen de Prins moet je dan op jezelf spelen.',
          'If everyone is protected, your card has no effect. Only the Prince must then be played on yourself.',
        ],
      ],
    },
    cards,
    {
      title: END,
      lines: [
        [
          'Bij een gelijke hoogste kaart krijgen beiden een zegel. Wie een zegel wint, begint de volgende ronde.',
          'If the highest cards are equal, both get a seal. Whoever wins a seal starts the next round.',
        ],
        [
          'Met het gewone deck win je met 7 zegels (twee spelers), 5 (drie) of 4 (vier).',
          'With the standard deck you win with 7 seals (two players), 5 (three) or 4 (four).',
        ],
      ],
    },
    {
      title: OPTIONS,
      lines: [
        [
          'Een korter spel (twee zegels minder), of het grote deck met 21 kaarten voor twee tot zes spelers. Dan win je met 6, 5, 4, 3 of 3 zegels en doen er twee kaarten extra mee:',
          'A shorter game (two seals fewer), or the large deck with 21 cards for two to six players. Then you win with 6, 5, 4, 3 or 3 seals, and two more cards join in:',
        ],
        { term: 'game.hofpost.card.spy', text: 'game.hofpost.effect.spy' },
        { term: 'game.hofpost.card.chancellor', text: 'game.hofpost.effect.chancellor' },
      ],
    },
  ],
};
