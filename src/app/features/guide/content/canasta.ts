import { GameGuide, Row, Text } from '../guide.models';
import { GOAL, OPTIONS, SCORE, SETUP, SPECIAL, TURN } from './titles';

const row = (items: string, label: Text): Row => ({ label, items: items.split(' ') });
const hand = (items: string): Row => ({
  label: ['Jouw hand', 'Your hand'],
  look: 'hand',
  items: items.split(' '),
});
const fan = (items: string, label: Text): Row => ({ label, look: 'hand', items: items.split(' ') });
const STOCK: Text = ['Stok en stapel', 'Stock and pile'];
const FIELD: Text = ['Jouw speelveld', 'Your field'];

export const GUIDE: GameGuide = {
  steps: [
    {
      title: ['Pak twee kaarten', 'Draw two cards'],
      text: [
        'Elke beurt begint met pakken: twee kaarten van de stok, of de hele aflegstapel als je de bovenste kaart kunt gebruiken.',
        'Every turn starts with drawing: two cards from the stock, or the whole pile if you can use its top card.',
      ],
      todo: ['Tik op de stok', 'Tap the stock'],
      done: ['Twee azen erbij. Dat komt goed uit!', 'Two more aces. That is handy!'],
      fx: 'card',
      before: [row('>card: card:C9', STOCK), hand('card:SA card:H5 card:DT card:CK')],
      after: [
        row('card: card:C9', STOCK),
        hand('card:SA *card:HA *card:DA card:H5 card:DT card:CK'),
      ],
    },
    {
      title: ['Kom op tafel', 'Lay down cards'],
      text: [
        'Drie of meer van dezelfde rang is een combinatie. Je eerste combinaties moeten samen minstens 60 punten zijn. Een aas is er 20 waard.',
        'Three or more of the same rank make a meld. Your first melds must be worth at least 60 points together. An ace is worth 20.',
      ],
      todo: ['Leg je drie azen neer', 'Lay down your three aces'],
      done: [
        'Drie keer 20 is precies 60. Je ligt op tafel!',
        'Three times 20 is exactly 60. You are on the table!',
      ],
      before: [hand('>card:SA card:HA card:DA card:H5 card:DT card:CK')],
      after: [row('*card:SA *card:HA *card:DA', FIELD), hand('card:H5 card:DT card:CK')],
    },
    {
      title: ['Gooi er een weg', 'Discard one'],
      text: [
        'Je beurt eindigt met een kaart op de stapel. Let op wat je weggeeft: de ander kan er misschien iets mee.',
        'Your turn ends with a card on the pile. Watch what you give away: the next player might want it.',
      ],
      todo: ['Gooi de vijf weg', 'Discard the five'],
      done: ['Klaar. Nu is de volgende.', 'Done. Next player, please.'],
      fx: 'card',
      before: [row('card: card:C9', STOCK), hand('>card:H5 card:DT card:CK')],
      after: [row('card: *card:H5', STOCK), hand('card:DT card:CK')],
    },
    {
      title: ['Canasta!', 'Canasta!'],
      text: [
        'Spaar door. Later in de ronde liggen er zes azen, en je pakt net de zevende...',
        'Keep collecting. Later in the round you have six aces down, and you just drew the seventh...',
      ],
      todo: ['Leg de zevende aas aan', 'Add the seventh ace'],
      done: [
        'Zeven stuks zonder joker of twee: een zuivere canasta, 700 punten extra!',
        'Seven cards without a joker or two: a pure canasta, 700 bonus points!',
      ],
      before: [
        fan('card:SA card:HA card:DA card:CA card:SA card:HA', FIELD),
        hand('>card:DA card:CK'),
      ],
      after: [
        fan('*card:SA *card:HA *card:DA *card:CA *card:SA *card:HA *card:DA', FIELD),
        hand('card:CK'),
      ],
    },
  ],
  rules: [
    {
      title: GOAL,
      lines: [
        [
          'Haal als eerste 5000 punten, verdeeld over meerdere rondes. Spelen jullie twee tegen twee, dan delen teamgenoten een speelveld en een score.',
          'Be the first to reach 5000 points, over several rounds. In two against two, team-mates share a field and a score.',
        ],
      ],
    },
    {
      title: SETUP,
      lines: [
        [
          'Er zijn 108 kaarten: twee pakken met vier jokers. Iedereen krijgt er 13. Tweeën en jokers zijn wild: ze vervangen elke kaart.',
          'There are 108 cards: two packs with four jokers. Everyone gets 13. Twos and jokers are wild: they stand in for any card.',
        ],
      ],
    },
    { title: TURN, lines: ['game.canasta.help.turn', 'game.canasta.help.meld'] },
    {
      title: ['De stapel pakken', 'Taking the pile'],
      lines: ['game.canasta.help.pile'],
    },
    {
      title: SPECIAL,
      lines: [
        { term: ['Rode drie', 'Red three'], text: 'game.canasta.help.red' },
        { term: ['Lege stok', 'Empty stock'], text: 'game.canasta.help.shuffled' },
        { term: ['Uitgaan', 'Going out'], text: 'game.canasta.help.out' },
      ],
    },
    { title: SCORE, lines: ['game.canasta.help.score'] },
    {
      title: OPTIONS,
      lines: [
        [
          'Spelen tot 4000 of 5000 punten. Bij twee tegen twee ook of je je teamgenoot mag vragen of je uit mag.',
          'Play to 4000 or 5000 points. In two against two, also whether you may ask your team-mate if you can go out.',
        ],
      ],
    },
  ],
};
