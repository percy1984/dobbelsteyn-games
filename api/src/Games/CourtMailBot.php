<?php

declare(strict_types=1);

namespace Dg\Games;

/**
 * De bots van Hofpost. Ze kennen alleen hun eigen hand, wat er open ligt en wat ze zelf gezien hebben.
 *
 * Niveau 1-2: willekeurig, maar nooit de prinses. 3-5: vuistregels op basis van wat er open ligt. Vanaf 6
 * onthoudt de bot ook wat hij zelf zag (priester, baron, koning). Niveau 9 en 10 verdelen daarbij de onbekende
 * kaarten een aantal keer en spelen de ronde uit. Daarbovenop geldt de gedeelde foutkans (`BotErrors`).
 *
 * Doelen zijn hier spelers op volgorde in de staat, geen plaatsnummers.
 */
final class CourtMailBot
{
    private const FIRST_REMEMBERING_LEVEL = 6;

    /** @var array<int, int> hoe vaak een niveau de onbekende kaarten verdeelt */
    private const SAMPLES = [9 => 60, 10 => 200];

    /** Alleen de zetten die volgens de vuistregels het best zijn, worden nagespeeld. */
    private const CANDIDATES = 8;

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
        $moves = self::moves($state);
        if ($level <= 2 || BotErrors::happens($level, $rng)) {
            $safe = array_values(array_filter($moves, static fn (array $move): bool => !self::isSuicide($state, $move)));

            return $rng->pick($safe === [] ? $moves : $safe);
        }

        $state = self::ownView($state, $level >= self::FIRST_REMEMBERING_LEVEL);
        $ranked = self::rank($state, $moves, $rng);
        if (!isset(self::SAMPLES[$level]) || count($ranked) === 1) {
            return $ranked[0];
        }

        return $this->simulate($state, array_slice($ranked, 0, self::CANDIDATES), self::SAMPLES[$level], $rng);
    }

    /**
     * De staat met alleen de kennis van deze speler: wat anderen gezien hebben, weet hij niet.
     *
     * @param array<string, mixed> $state
     * @return array<string, mixed>
     */
    private static function ownView(array $state, bool $remember): array
    {
        $nothing = array_fill(0, count($state['players']), null);
        foreach (array_keys($state['players']) as $i) {
            if ($i !== $state['turn'] || !$remember) {
                $state['known'][$i] = $nothing;
            }
        }

        return $state;
    }

    /**
     * @param array<string, mixed> $state
     * @param non-empty-list<array<string, mixed>> $moves
     * @return array<string, mixed>
     */
    private function simulate(array $state, array $moves, int $samples, Rng $rng): array
    {
        $deadline = hrtime(true) / 1e6 + $this->budgetMs;
        $me = $state['turn'];
        $score = array_fill(0, count($moves), 0.0);
        for ($s = 0; $s < $samples && ($s === 0 || hrtime(true) / 1e6 < $deadline); $s++) {
            $world = self::guessWorld($state, $rng);
            foreach ($moves as $k => $move) {
                $end = self::finish($world, $move, $rng);
                $winners = CourtMail::roundWinners($end);
                $score[$k] += (in_array($me, $winners, true) ? 1 : 0) + (CourtMail::spyBonus($end) === $me ? 1 : 0);
            }
        }

        return $moves[array_keys($score, max($score), true)[0]];
    }

    /**
     * Verdeelt alle kaarten die deze speler niet kan zien willekeurig over de stapel, de kaart opzij en de
     * anderen. Kijkt niet naar de echte kaarten, alleen naar de aantallen.
     *
     * @param array<string, mixed> $state
     * @return array<string, mixed>
     */
    public static function guessWorld(array $state, Rng $rng): array
    {
        $me = $state['turn'];
        $unseen = $rng->shuffle(self::unseen($state));
        foreach ($state['hands'] as $i => $hand) {
            if ($i !== $me && $hand !== []) {
                $state['hands'][$i] = [$state['known'][$me][$i] ?? array_pop($unseen)];
            }
        }
        if ($state['aside'] !== null) {
            $state['aside'] = array_pop($unseen);
        }
        $state['deck'] = $unseen;

        return $state;
    }

    /**
     * De kaarten waarvan deze speler niet weet waar ze zijn.
     *
     * @param array<string, mixed> $state
     * @return list<string>
     */
    private static function unseen(array $state): array
    {
        $me = $state['turn'];
        $seen = [...$state['hands'][$me], ...$state['open'], ...array_merge(...$state['discards']), ...array_filter($state['known'][$me])];
        $unseen = CourtMail::fullDeck($state['settings']['edition']);
        foreach ($seen as $card) {
            $unseen = CourtMail::without($unseen, $card);
        }

        return $unseen;
    }

    /**
     * Speelt een zet en daarna de rest van de ronde met de vuistregels.
     *
     * @param array<string, mixed> $state
     * @param array<string, mixed> $move
     * @return array<string, mixed>
     */
    private static function finish(array $state, array $move, Rng $rng): array
    {
        while (true) {
            [$state] = CourtMail::step($state, $move);
            if (CourtMail::roundIsOver($state)) {
                return $state;
            }
            $state = CourtMail::nextTurn($state);
            $move = self::rank($state, self::moves($state), $rng)[0];
        }
    }

    /**
     * Alle geldige zetten.
     *
     * @param array<string, mixed> $state
     * @return non-empty-list<array<string, mixed>>
     */
    public static function moves(array $state): array
    {
        $moves = [];
        if ($state['phase'] === 'keep') {
            $hand = $state['hands'][$state['turn']];
            foreach (array_unique($hand) as $card) {
                $rest = CourtMail::without($hand, $card);
                $moves[] = ['type' => 'keep', 'card' => $card, 'bottom' => $rest];
                if (count(array_unique($rest)) === 2) {
                    $moves[] = ['type' => 'keep', 'card' => $card, 'bottom' => array_reverse($rest)];
                }
            }

            return $moves;
        }

        $guesses = array_values(array_diff(array_keys(CourtMail::CARDS[$state['settings']['edition']]), ['guard']));
        foreach (CourtMail::playable($state) as $card) {
            $targets = CourtMail::targets($state, $card);
            foreach ($targets === [] ? [null] : $targets as $target) {
                foreach ($card === 'guard' && $target !== null ? $guesses : [null] as $guess) {
                    $moves[] = ['type' => 'play', 'card' => $card, 'target' => $target, 'guess' => $guess];
                }
            }
        }

        return $moves;
    }

    /**
     * De zetten van goed naar slecht volgens de vuistregels.
     *
     * @param array<string, mixed> $state
     * @param non-empty-list<array<string, mixed>> $moves
     * @return non-empty-list<array<string, mixed>>
     */
    private static function rank(array $state, array $moves, Rng $rng): array
    {
        $counts = array_count_values(self::unseen($state));
        $total = max(1, array_sum($counts));
        $scores = [];
        foreach ($moves as $k => $move) {
            // Een beetje toeval, zodat gelijke zetten niet altijd dezelfde speler treffen.
            $scores[$k] = self::score($state, $move, $counts, $total) + $rng->int(0, 99) / 1000;
        }
        arsort($scores);

        return array_map(static fn (int $k): array => $moves[$k], array_keys($scores));
    }

    /**
     * @param array<string, mixed> $state
     * @param array<string, mixed> $move
     * @param array<string, int> $counts hoeveel er van elke kaart nog onbekend zijn
     */
    private static function score(array $state, array $move, array $counts, int $total): float
    {
        $me = $state['turn'];
        $value = static fn (string $card): int => CourtMail::value($state, $card);
        if ($move['type'] === 'keep') {
            // Hoog is goed, maar met de prinses in de hand is er vroeg in de ronde weinig speelruimte.
            return $move['card'] === 'princess' && count($state['deck']) > 4 ? 3 : $value($move['card']);
        }
        if (self::isSuicide($state, $move)) {
            return -100;
        }

        $card = $move['card'];
        $target = $move['target'];
        $other = CourtMail::without($state['hands'][$me], $card)[0];
        // De kans dat het doel deze kaart heeft.
        $chance = static function (string $wanted) use ($state, $me, $target, $counts, $total): float {
            $known = $state['known'][$me][$target];

            return $known !== null ? ($known === $wanted ? 1 : 0) : ($counts[$wanted] ?? 0) / $total;
        };
        $cards = array_keys(CourtMail::CARDS[$state['settings']['edition']]);
        $expected = static fn (callable $gain): float => array_sum(array_map(static fn (string $c): float => $chance($c) * $gain($value($c)), $cards));

        // De hogere kaart houden is meestal beter.
        $base = -0.3 * $value($card);
        if ($target === null) {
            return $base + match ($card) {
                'handmaid' => 3.5,
                'chancellor' => 3.5,
                'spy' => 1.5,
                default => 0,
            };
        }

        return $base + match ($card) {
            'guard' => 10 * $chance($move['guess']),
            'priest' => $state['known'][$me][$target] === null ? 1.5 : 0,
            'baron' => $expected(static fn (int $theirs): int => 7 * ($value($other) <=> $theirs)),
            'king' => $expected(static fn (int $theirs): float => 0.5 * ($theirs - $value($other))),
            default => $target === $me ? 1 - 0.4 * $value($other) : 1 + 10 * $chance('princess'),
        };
    }

    /**
     * De prinses spelen, of haar met een prins zelf afleggen.
     *
     * @param array<string, mixed> $state
     * @param array<string, mixed> $move
     */
    private static function isSuicide(array $state, array $move): bool
    {
        return $move['type'] === 'play' && ($move['card'] === 'princess'
            || $move['card'] === 'prince' && $move['target'] === $state['turn'] && in_array('princess', $state['hands'][$state['turn']], true));
    }
}
