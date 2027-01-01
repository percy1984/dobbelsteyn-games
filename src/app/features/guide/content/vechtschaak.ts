import { GameGuide } from '../guide.models';
import { chessRows } from './chess-rows';
import { END, GOAL, SPECIAL, TURN } from './titles';

export const GUIDE: GameGuide = {
  steps: [
    {
      title: ['Slaan is vechten', 'Capturing means fighting'],
      text: [
        'Het is gewoon schaken, maar dan met knokpartijen. Jouw dame kan die pion schuin slaan.',
        'It is ordinary chess, but with brawls. Your queen can capture that pawn diagonally.',
      ],
      todo: ['Val de pion aan', 'Attack the pawn'],
      done: [
        'K.O.! In het echte spel zie je het hele gevecht. De uitslag staat vast: wie slaat, wint.',
        'K.O.! In the real game you see the whole fight. The outcome is fixed: the attacker wins.',
      ],
      fx: 'boom',
      before: chessRows('....k/..p../...../Q..../....K', { 15: '*', 7: '>' }),
      after: chessRows('....k/..Q../...../...../....K', { 7: '*' }),
    },
    {
      title: ['Schaakmat', 'Checkmate'],
      text: [
        'Je wint als de koning van de ander wordt aangevallen en nergens meer heen kan.',
        "You win when your opponent's king is attacked and has nowhere left to go.",
      ],
      todo: ['Zet de toren bovenaan', 'Move the rook to the top'],
      done: ['Schaakmat. Jij wint!', 'Checkmate. You win!'],
      before: chessRows('....k/.R.../...../R..../....K', { 15: '*', 0: '>' }),
      after: chessRows('R...k/.R.../...../...../....K', { 0: '*' }),
    },
  ],
  rules: [
    {
      title: GOAL,
      lines: [['Zet de koning van de ander schaakmat.', "Checkmate your opponent's king."]],
    },
    {
      title: TURN,
      lines: [
        ['Wit begint. Daarna zetten jullie om de beurt.', 'White starts. Then you take turns.'],
        'game.vechtschaak.help.move',
      ],
    },
    {
      title: ['De stukken', 'The pieces'],
      lines: [
        {
          term: 'chess.piece.p',
          text: [
            'Een veld vooruit, de eerste keer mag het twee. Slaat schuin vooruit.',
            'One square forward, or two on its first move. Captures diagonally forward.',
          ],
        },
        {
          term: 'chess.piece.n',
          text: [
            'Twee velden rechtdoor en een opzij. Springt over andere stukken.',
            'Two squares straight and one to the side. Jumps over other pieces.',
          ],
        },
        {
          term: 'chess.piece.b',
          text: ['Schuin, zo ver als je wilt.', 'Diagonally, any distance.'],
        },
        { term: 'chess.piece.r', text: ['Recht, zo ver als je wilt.', 'Straight, any distance.'] },
        {
          term: 'chess.piece.q',
          text: ['Recht en schuin, zo ver als je wilt.', 'Straight or diagonally, any distance.'],
        },
        {
          term: 'chess.piece.k',
          text: ['Een veld, alle kanten op.', 'One square in any direction.'],
        },
      ],
    },
    { title: SPECIAL, lines: ['game.vechtschaak.help.special'] },
    { title: END, lines: ['game.vechtschaak.help.end'] },
  ],
};
