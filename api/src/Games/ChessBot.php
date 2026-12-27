<?php

declare(strict_types=1);

namespace Dg\Games;

/** De bots van Vechtschaak: ze denken `ChessSearch` zetten vooruit, met een klein openingsboek. */
final class ChessBot
{
    /**
     * Vanaf welk niveau, en hoe die bot speelt:
     *  - `depth`: halve zetten vooruit, zolang er tijd is
     *  - `quiet`: speelt aan het eind de slagen uit; zonder dat ziet de bot een terugslag soms niet
     *  - `margin`: kiest willekeurig uit zetten die hooguit zoveel honderdsten van een pion slechter zijn
     *  - `book`: kent de openingen
     */
    private const PROFILES = [
        1 => ['depth' => 1, 'quiet' => false, 'margin' => 120, 'book' => false],
        2 => ['depth' => 1, 'quiet' => false, 'margin' => 50, 'book' => false],
        3 => ['depth' => 2, 'quiet' => false, 'margin' => 50, 'book' => false],
        4 => ['depth' => 2, 'quiet' => true, 'margin' => 20, 'book' => false],
        5 => ['depth' => 3, 'quiet' => true, 'margin' => 20, 'book' => true],
        6 => ['depth' => 3, 'quiet' => true, 'margin' => 0, 'book' => true],
        7 => ['depth' => 4, 'quiet' => true, 'margin' => 0, 'book' => true],
        8 => ['depth' => 4, 'quiet' => true, 'margin' => 0, 'book' => true],
        9 => ['depth' => 5, 'quiet' => true, 'margin' => 0, 'book' => true],
        10 => ['depth' => 30, 'quiet' => true, 'margin' => 0, 'book' => true],
    ];

    /** Bekende openingen, als zetten achter elkaar. */
    private const BOOK = [
        'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7 f1e1 b7b5 a4b3 d7d6 c2c3 e8g8',
        'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3 g8f6 d2d3 d7d6 e1g1 e8g8',
        'e2e4 e7e5 g1f3 b8c6 d2d4 e5d4 f3d4 g8f6 b1c3 f8b4 d4c6 b7c6 f1d3 d7d5',
        'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6 f1e2 e7e5 d4b3 f8e7 e1g1 e8g8',
        'e2e4 c7c5 g1f3 b8c6 d2d4 c5d4 f3d4 g7g6 b1c3 f8g7 c1e3 g8f6 f1c4 e8g8',
        'e2e4 e7e6 d2d4 d7d5 b1c3 g8f6 c1g5 f8e7 e4e5 f6d7 g5e7 d8e7 f2f4 e8g8',
        'e2e4 c7c6 d2d4 d7d5 b1c3 d5e4 c3e4 c8f5 e4g3 f5g6 h2h4 h7h6 g1f3 b8d7',
        'd2d4 d7d5 c2c4 e7e6 b1c3 g8f6 c1g5 f8e7 e2e3 e8g8 g1f3 b8d7',
        'd2d4 d7d5 c2c4 c7c6 g1f3 g8f6 b1c3 d5c4 a2a4 c8f5 e2e3 e7e6 f1c4 f8b4',
        'd2d4 g8f6 c2c4 g7g6 b1c3 f8g7 e2e4 d7d6 g1f3 e8g8 f1e2 e7e5 e1g1 b8c6',
        'd2d4 g8f6 c2c4 e7e6 b1c3 f8b4 e2e3 e8g8 f1d3 d7d5 g1f3 c7c5 e1g1 b8c6',
        'c2c4 e7e5 b1c3 g8f6 g1f3 b8c6 g2g3 d7d5 c4d5 f6d5 f1g2 d5b6 e1g1 f8e7',
        'g1f3 d7d5 g2g3 g8f6 f1g2 e7e6 e1g1 f8e7 d2d3 e8g8 b1d2 c7c5',
    ];

    public function __construct(private readonly float $budgetMs)
    {
    }

    /**
     * @param array<string, mixed> $state
     * @return array<string, mixed>
     */
    public function move(array $state, int $level, Rng $rng): array
    {
        $level = max(1, min(10, $level));
        $board = ChessBoard::fromFen($state['fen']);
        if ($state['offer'] !== null) {
            return ['type' => 'answerDraw', 'yes' => $this->acceptsDraw($board, 1 - $state['offer'], $rng)];
        }
        $profile = self::PROFILES[$level];
        if (BotErrors::happens($level, $rng)) {
            return $this->asMove($rng->pick($board->legalMoves()));
        }
        $known = $profile['book'] ? $this->fromBook($state['moves'], $rng) : null;
        if ($known !== null) {
            return $known;
        }

        $found = (new ChessSearch($board))->search($profile['depth'], $this->budgetMs, $profile['quiet'], array_keys($state['positions']), $rng, $profile['margin']);
        $best = $found['moves'][0][1];
        // Een zet die buiten de marge valt komt terug met precies de grens, dus die telt niet mee.
        $good = array_filter($found['moves'], static fn (array $scored): bool => $scored[1] > $best - $profile['margin']);

        return $this->asMove($profile['margin'] === 0 ? $found['moves'][0][0] : $rng->pick(array_values($good))[0]);
    }

    /** Remise is goed als de bot slechter staat, of als er in een lang spel niets meer gebeurt. */
    private function acceptsDraw(ChessBoard $board, int $player, Rng $rng): bool
    {
        $score = (new ChessSearch($board))->search(2, $this->budgetMs, true, [], $rng)['moves'][0][1];
        $mine = ($board->turn === 1 ? 0 : 1) === $player ? $score : -$score;

        return $mine <= -100 || ($mine <= 30 && $board->fullMoves >= 40);
    }

    /**
     * @param list<array<string, mixed>> $moves
     * @return array<string, mixed>|null
     */
    private function fromBook(array $moves, Rng $rng): ?array
    {
        $played = implode(' ', array_map(static fn (array $move): string => $move['from'] . $move['to'], $moves));
        $next = [];
        foreach (self::BOOK as $line) {
            if (strlen($line) > strlen($played) && str_starts_with($line, $played)) {
                $next[substr(ltrim(substr($line, strlen($played))), 0, 4)] = true;
            }
        }
        if ($next === []) {
            return null;
        }
        $move = (string) $rng->pick(array_keys($next));

        return ['type' => 'move', 'from' => substr($move, 0, 2), 'to' => substr($move, 2, 2)];
    }

    /** @return array<string, mixed> */
    private function asMove(int $move): array
    {
        $result = ['type' => 'move', 'from' => ChessBoard::name(ChessBoard::from($move)), 'to' => ChessBoard::name(ChessBoard::to($move))];

        return ChessBoard::promotion($move) === 0 ? $result : [...$result, 'promotion' => ChessBoard::letter(ChessBoard::promotion($move))];
    }
}
