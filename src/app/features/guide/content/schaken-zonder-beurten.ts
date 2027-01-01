import { GameGuide } from '../guide.models';
import { chessRows } from './chess-rows';
import { END, GOAL, OPTIONS, SPECIAL, TURN } from './titles';

export const GUIDE: GameGuide = {
  steps: [
    {
      title: ['Wachten hoeft niet', 'No waiting'],
      text: [
        'Er zijn geen beurten. Zie je een kans, dan zet je. De ander doet dat ook, tegelijk.',
        'There are no turns. If you see a chance, you move. Your opponent does too, at the same time.',
      ],
      todo: ['Stuur je toren naar boven', 'Send your rook up'],
      done: [
        'De toren schuift er echt heen, een seconde per veld. Daarna moet hij drie seconden uitrusten.',
        'The rook really slides there, one second per square. Then it has to rest for three seconds.',
      ],
      before: chessRows('....k/...p./...../...../R...K', { 20: '*', 0: '>' }),
      after: chessRows('R...k/...p./...../...../....K', { 0: '*' }),
    },
    {
      title: ['Wie eerst vertrekt, slaat', 'First to leave captures'],
      text: [
        'Botsen twee stukken onderweg, dan slaat het stuk dat het eerst vertrok. Twijfelen is dus gevaarlijk.',
        'If two pieces collide on the way, the one that left first captures the other. So hesitating is dangerous.',
      ],
      before: chessRows('...../...../R...r/...../.....', { 10: '*' }),
    },
    {
      title: ['Sla de koning', 'Capture the king'],
      text: [
        'Schaak bestaat hier niet en niemand waarschuwt. De koning staat open en je toren is uitgerust...',
        'There is no check here and nobody warns you. The king is exposed and your rook is rested...',
      ],
      todo: ['Sla de koning', 'Capture the king'],
      done: ['Koning geslagen, spel gewonnen!', 'King captured, game won!'],
      before: chessRows('R...k/...p./...../...../....K', { 0: '*', 4: '>' }),
      after: chessRows('....R/...p./...../...../....K', { 4: '*' }),
    },
  ],
  rules: [
    {
      title: GOAL,
      lines: [
        [
          'Sla de koning van de ander. Schaak en schaakmat bestaan niet, dus let zelf goed op.',
          "Capture your opponent's king. There is no check or checkmate, so watch out for yourself.",
        ],
      ],
    },
    {
      title: TURN,
      lines: [
        [
          'De stukken lopen zoals bij gewoon schaken, maar jullie zetten allebei wanneer je wilt, ook met meer stukken tegelijk.',
          'Pieces move as in ordinary chess, but you both move whenever you like, even with several pieces at once.',
        ],
        [
          'Op normale snelheid schuift een stuk een seconde per veld en springt een paard in twee seconden. Daarna wacht het drie seconden; de ring om het stuk loopt dan vol.',
          'At normal speed a piece slides one second per square and a knight jumps in two seconds. It then waits three seconds while the ring around it fills.',
        ],
      ],
    },
    {
      title: ['Slaan en botsen', 'Captures and collisions'],
      lines: ['game.schaken-zonder-beurten.help.capture'],
    },
    {
      title: SPECIAL,
      lines: [
        [
          'Rokeren mag met een koning en toren die nog niet bewogen hebben en niets ertussen. Een pion aan de overkant wordt een dame. En passant bestaat niet.',
          'You may castle with a king and rook that have not moved, with nothing in between. A pawn on the far side becomes a queen. There is no en passant.',
        ],
      ],
    },
    {
      title: END,
      lines: [
        [
          'Wordt er twee minuten niets geslagen (op langzaam vijf), of zijn alleen de koningen over, dan is het remise. Opgeven kan altijd.',
          'If nothing is captured for two minutes (five on slow), or only the kings are left, it is a draw. You can resign at any time.',
        ],
      ],
    },
    {
      title: OPTIONS,
      lines: [['De snelheid: langzaam, normaal of snel.', 'The speed: slow, normal or fast.']],
    },
  ],
};
