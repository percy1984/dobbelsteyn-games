import { GameGuide, Row, Text } from '../guide.models';
import { END, GOAL, SETUP, TURN } from './titles';

const texts = (items: readonly (readonly [Text, ('>' | '*')?])[], label?: Text): Row => ({
  label,
  items: items.map(([text, mark]) => ({ text, mark })),
});
const LAND: Text = ['Land', 'Land'];

export const GUIDE: GameGuide = {
  steps: [
    {
      title: ['Kies je aanvoerder', 'Choose your leader'],
      text: [
        'Je speelt met een deck van honderd kaarten. Een daarvan is je commander, die altijd klaarstaat. Iedereen begint met 40 levens.',
        'You play with a deck of one hundred cards. One of them is your commander, always ready. Everyone starts with 40 life.',
      ],
      before: [
        texts([[['Jouw commander', 'Your commander'], '*']]),
        texts([[['40 levens', '40 life']], [['99 andere kaarten', '99 other cards']]]),
      ],
    },
    {
      title: ['Landen geven mana', 'Lands give mana'],
      text: [
        'Elke beurt mag je een land neerleggen. Landen betalen voor je spreuken en wezens. Drie landen, dus drie mana.',
        'Each turn you may play one land. Lands pay for your spells and creatures. Three lands, so three mana.',
      ],
      todo: ['Speel een wezen van drie mana', 'Cast a creature for three mana'],
      done: [
        'Je landen zijn gebruikt en het wezen staat op tafel. Aanvallen mag het pas in je volgende beurt.',
        'Your lands are used and the creature is on the table. It can attack from your next turn on.',
      ],
      fx: 'magic',
      before: [texts([[LAND], [LAND], [LAND]]), texts([[['Wezen 3/3', 'Creature 3/3'], '>']])],
      after: [texts([[['Wezen 3/3', 'Creature 3/3'], '*']])],
    },
    {
      title: ['Aanvallen!', 'Attack!'],
      text: [
        'In je gevechtsfase kies je wie aanvalt en welke speler. De ander mag blokkeren.',
        'In combat you choose who attacks and which player. The defender may block.',
      ],
      todo: ['Val Bram aan', 'Attack Bram'],
      done: [
        'Niet geblokkeerd: Bram zakt van 3 naar 0 levens en ligt eruit. Jij bent als laatste over!',
        'Not blocked: Bram drops from 3 to 0 life and is out. You are the last one standing!',
      ],
      before: [
        texts([[['Wezen 3/3', 'Creature 3/3'], '*']]),
        texts([[['Bram: 3 levens', 'Bram: 3 life'], '>']]),
      ],
      after: [texts([[['Bram: 0 levens', 'Bram: 0 life']]])],
    },
  ],
  rules: [
    {
      title: GOAL,
      lines: [
        [
          'Schakel de anderen uit en blijf als laatste over. Je ligt eruit met 0 levens, na 21 schade van dezelfde commander, met tien gifpunten, of als je een kaart moet trekken uit een leeg deck.',
          'Eliminate the others and be the last one standing. You are out at 0 life, after 21 damage from the same commander, with ten poison counters, or when you must draw from an empty deck.',
        ],
      ],
    },
    {
      title: SETUP,
      lines: [
        [
          'Kies een deck in het scherm na de lobby. Iedereen heeft 40 levens en zeven kaarten. Je commander ligt apart klaar.',
          'Choose a deck on the screen after the lobby. Everyone has 40 life and seven cards. Your commander waits in its own zone.',
        ],
      ],
    },
    {
      title: TURN,
      lines: [
        {
          term: ['Begin', 'Beginning'],
          text: [
            'Je landen en kaarten draaien weer recht en je trekt een kaart.',
            'You untap your lands and cards, and draw a card.',
          ],
        },
        {
          term: ['Hoofdfase', 'Main phase'],
          text: [
            'Leg hooguit een land neer en speel kaarten die je kunt betalen.',
            'Play at most one land, and cast anything you can pay for.',
          ],
        },
        {
          term: ['Gevecht', 'Combat'],
          text: [
            'Kies aanvallers en wie ze aanvallen. Een wezen dat deze beurt kwam, mag meestal nog niet. De verdediger kiest blokkeerders.',
            'Choose attackers and whom they attack. A creature that arrived this turn usually cannot attack yet. The defender chooses blockers.',
          ],
        },
        {
          term: ['Tweede hoofdfase', 'Second main phase'],
          text: [
            'Nog een kans om kaarten te spelen. Daarna is de volgende speler.',
            'Another chance to cast cards. Then the next player goes.',
          ],
        },
      ],
    },
    {
      title: ['Je commander', 'Your commander'],
      lines: [
        [
          'Die speel je vanuit de eigen plek. Gaat je commander dood, dan mag die terug naar die plek. Elke volgende keer kost het spelen twee mana meer.',
          'You cast it from its own zone. If your commander dies, it may return there. Each time you cast it again from there costs two more mana.',
        ],
      ],
    },
    { title: ['Het scherm', 'The screen'], lines: ['game.commander.help.text'] },
    {
      title: END,
      lines: [
        [
          'De spelcomputer kent de regels van alle kaarten en bewaakt ze. De teksten op de kaarten zijn in het Engels.',
          'The game computer knows and enforces the rules of every card. Card texts are in English.',
        ],
      ],
    },
  ],
};
