import { GameGuide, Row, Text } from '../guide.models';
import { END, GOAL, OPTIONS, SCORE, SETUP, SPECIAL, TURN } from './titles';

const row = (items: string, label: Text): Row => ({ label, items: items.split(' ') });
const fan = (items: string, label: Text): Row => ({ label, look: 'hand', items: items.split(' ') });
const hand = (items: string): Row => fan(items, ['Jouw hand', 'Your hand']);
const STOCK: Text = ['Stok en stapel', 'Stock and pile'];
const TABLE: Text = ['Op tafel', 'On the table'];

export const GUIDE: GameGuide = {
  steps: [
    {
      title: ['Pak een kaart', 'Draw a card'],
      text: [
        'Elke beurt begint met een kaart: van de dichte stok, of de bovenste van de stapel. Jij spaart harten, en kijk eens wat daar ligt.',
        'Every turn starts with a card: from the face-down stock, or the top one of the pile. You are collecting hearts, and look what is lying there.',
      ],
      todo: ['Pak de hartenvrouw van de stapel', 'Take the queen of hearts from the pile'],
      done: ['Precies de kaart die je miste.', 'Exactly the card you were missing.'],
      fx: 'card',
      before: [
        row('card: >card:HQ', STOCK),
        hand('card:HT card:HJ card:HK card:S5 card:C5 card:D9'),
      ],
      after: [
        row('card: card:C2', STOCK),
        hand('card:HT card:HJ *card:HQ card:HK card:S5 card:C5 card:D9'),
      ],
    },
    {
      title: ['40 punten in één kleur', '40 points in one suit'],
      text: [
        'Op tafel komen mag pas met 40 punten aan straatjes in één kleur. De tien en elk plaatje zijn 10 waard.',
        'You may only get on the table with 40 points in runs of one suit. The ten and every face card are worth 10.',
      ],
      todo: ['Leg het straatje neer', 'Lay down the run'],
      done: [
        'Vier keer 10 is precies 40. Je ligt op tafel!',
        'Four times 10 is exactly 40. You are on the table!',
      ],
      before: [hand('>card:HT card:HJ card:HQ card:HK card:S5 card:C5 card:D9')],
      after: [fan('*card:HT *card:HJ *card:HQ *card:HK', TABLE), hand('card:S5 card:C5 card:D9')],
    },
    {
      title: ['Ruil de joker', 'Swap the joker'],
      text: [
        'Nu je ligt, mag je ook bij anderen aan de slag. Hier ligt een joker op de plek van de ruiten negen. En die heb jij.',
        'Now that you are down, you can work on other players’ melds too. Here a joker stands in for the nine of diamonds. And you have that one.',
      ],
      todo: ['Ruil je ruiten negen voor de joker', 'Swap your nine of diamonds for the joker'],
      done: ['De joker is van jou.', 'The joker is yours.'],
      fx: 'magic',
      before: [fan('card:D8 card:XX card:DT', TABLE), hand('card:S5 card:C5 >card:D9')],
      after: [fan('card:D8 *card:D9 card:DT', TABLE), hand('card:S5 card:C5 *card:XX')],
    },
    {
      title: ['Jokers passen overal', 'Jokers fit anywhere'],
      text: [
        'Drie of vier gelijke kaarten van verschillende kleuren zijn een setje. Je hebt twee vijven en een joker.',
        'Three or four equal cards of different suits make a set. You have two fives and a joker.',
      ],
      todo: ['Leg het setje neer', 'Lay down the set'],
      done: ['Dat is een geldig setje. Nog één kaart over!', 'That is a valid set. One card left!'],
      before: [hand('>card:S5 card:C5 card:XX card:C2')],
      after: [fan('*card:S5 *card:C5 *card:XX', TABLE), hand('card:C2')],
    },
    {
      title: ['En uit!', 'And out!'],
      text: [
        'Je laatste kaart gaat op de stapel. Wat de anderen nog in hun hand hebben, zijn strafpunten.',
        'Your last card goes on the pile. Whatever the others still hold becomes penalty points.',
      ],
      todo: ['Gooi je laatste kaart weg', 'Discard your last card'],
      done: ['Nul strafpunten voor jou.', 'Zero penalty points for you.'],
      fx: 'card',
      before: [row('card: card:S8', STOCK), hand('>card:C2')],
      after: [row('card: *card:C2', STOCK)],
    },
  ],
  rules: [
    {
      title: GOAL,
      lines: [
        [
          'Raak als eerste je kaarten kwijt. Na de laatste ronde wint wie de minste strafpunten heeft.',
          'Be the first to get rid of your cards. After the last round, whoever has the fewest penalty points wins.',
        ],
      ],
    },
    {
      title: SETUP,
      lines: [
        [
          'Twee tot en met zes spelers, twee pakken kaarten met vier jokers: 108 kaarten. Iedereen krijgt er 13. Eén kaart ligt open als begin van de stapel.',
          'Two to six players, two packs with four jokers: 108 cards. Everyone gets 13. One card lies face up to start the pile.',
        ],
      ],
    },
    { title: TURN, lines: ['game.jokeren.help.turn', 'game.jokeren.help.meld'] },
    {
      title: ['Op tafel komen', 'Getting on the table'],
      lines: [
        [
          'De eerste keer moet je straatjes in één kleur neerleggen die samen minstens 40 punten zijn, allemaal in dezelfde beurt. Twee straatjes van dezelfde kleur tellen samen. Setjes tellen niet mee voor de 40, maar mogen er wel meteen bij.',
          'The first time, you must lay down runs in one suit worth at least 40 points, all in the same turn. Two runs of the same suit count together. Sets do not count towards the 40, but you may lay them down along with the runs.',
        ],
        'game.jokeren.help.points40',
      ],
    },
    {
      title: SPECIAL,
      lines: [
        { term: ['Aanleggen', 'Adding'], text: 'game.jokeren.help.add' },
        { term: ['Joker ruilen', 'Swapping a joker'], text: 'game.jokeren.help.swap' },
        {
          term: ['Lege stok', 'Empty stock'],
          text: [
            'De stapel wordt geschud en is de nieuwe stok. Heeft iedereen dan al dertig beurten gehad, dan stopt de ronde en telt iedereen zijn hand.',
            'The pile is shuffled and becomes the new stock. If everyone has had thirty turns by then, the round stops and everyone counts their hand.',
          ],
        },
      ],
    },
    { title: END, lines: ['game.jokeren.help.out'] },
    { title: SCORE, lines: ['game.jokeren.help.points'] },
    {
      title: OPTIONS,
      lines: [
        {
          term: 'game.jokeren.setting.opening',
          text: [
            '40 punten in één kleur, 40 of 30 punten in willekeurige combinaties, geen minimum, of elke ronde een andere eis.',
            '40 points in one suit, 40 or 30 points in any melds, no minimum, or a different demand every round.',
          ],
        },
        { term: 'game.jokeren.setting.opening.contract', text: 'game.jokeren.help.contract' },
        {
          term: 'game.jokeren.setting.pile',
          text: [
            'Altijd, of pas als je zelf op tafel ligt.',
            'Always, or only once you are on the table.',
          ],
        },
        {
          term: 'game.jokeren.setting.goOut',
          text: [
            'Met je laatste kaart op de stapel, of ook door alles neer te leggen.',
            'By discarding your last card, or also by laying down everything.',
          ],
        },
        {
          term: 'game.jokeren.setting.penalty',
          text: [
            'De waarde van je kaarten met 25 of 50 voor een joker, of één punt per kaart.',
            'The value of your cards with 25 or 50 for a joker, or one point per card.',
          ],
        },
        { term: 'game.jokeren.setting.double', text: 'game.jokeren.help.double' },
        {
          term: 'game.jokeren.setting.end',
          text: [
            '5 of 10 rondes, of tot iemand 250 of 500 strafpunten heeft. Jokers omruilen kun je ook uitzetten.',
            '5 or 10 rounds, or until someone has 250 or 500 penalty points. Swapping jokers can be turned off as well.',
          ],
        },
      ],
    },
  ],
};
