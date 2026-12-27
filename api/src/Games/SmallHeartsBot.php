<?php

declare(strict_types=1);

namespace Dg\Games;

/**
 * De bots van Klein Hartenjagen. Ze kennen alleen hun eigen hand en wat er aan tafel te zien was.
 *
 * Niveau 1-2: willekeurig. 3-5: vaste vuistregels (onder de slag blijven, dure kaarten weggooien). Vanaf 6
 * deelt de bot de onbekende kaarten een aantal keer uit, rekening houdend met wie een kleur niet meer heeft,
 * en speelt hij de ronde met de vuistregels uit. Daarbovenop geldt de gedeelde foutkans (`BotErrors`).
 */
final class SmallHeartsBot
{
    /** @var array<int, int> hoe vaak een niveau de kaarten van de anderen uitdeelt */
    public const SAMPLES = [6 => 4, 7 => 8, 8 => 20, 9 => 40, 10 => 80];

    public function __construct(private readonly float $budgetMs)
    {
    }

    /** @param array<string, mixed> $state */
    public function card(array $state, int $level, Rng $rng): string
    {
        $level = max(1, min(10, $level));
        $legal = SmallHearts::legalCards($state);
        if (count($legal) === 1) {
            return $legal[0];
        }
        if ($level <= 2 || BotErrors::happens($level, $rng)) {
            return $rng->pick($legal);
        }

        return isset(self::SAMPLES[$level]) ? $this->simulate($state, $legal, self::SAMPLES[$level], $rng) : self::rule($state, $legal);
    }

    /**
     * @param array<string, mixed> $state
     * @param non-empty-list<string> $legal
     */
    private function simulate(array $state, array $legal, int $samples, Rng $rng): string
    {
        $deadline = hrtime(true) / 1e6 + $this->budgetMs;
        $costs = array_fill_keys($legal, 0.0);
        for ($s = 0; $s < $samples && ($s === 0 || hrtime(true) / 1e6 < $deadline); $s++) {
            $guess = self::guessHands($state, $rng);
            foreach ($legal as $card) {
                $costs[$card] += self::cost(self::finish(SmallHearts::play($guess, $card)), $state['turn']);
            }
        }

        return (string) array_keys($costs, min($costs), true)[0];
    }

    /**
     * Verdeelt de kaarten die deze speler niet gezien heeft willekeurig over de anderen. Kijkt niet naar hun
     * echte handen, alleen naar het aantal kaarten en de kleuren die ze zichtbaar niet meer hebben.
     *
     * @param array<string, mixed> $state
     * @return array<string, mixed>
     */
    public static function guessHands(array $state, Rng $rng): array
    {
        $me = $state['turn'];
        $count = count($state['players']);
        $unseen = array_values(array_diff(SmallHearts::deck($count), $state['hands'][$me], $state['played']));
        for ($try = 0; $try < 10; $try++) {
            $room = [];
            $hands = array_fill(0, $count, []);
            $hands[$me] = $state['hands'][$me];
            foreach ($state['hands'] as $i => $hand) {
                if ($i !== $me) {
                    $room[$i] = count($hand);
                }
            }
            // Eerst de kleuren die de minste spelers nog kunnen hebben, dan lukt het bijna altijd meteen.
            $cards = $rng->shuffle($unseen);
            $options = [];
            foreach (SmallHearts::SUITS as $suit) {
                $options[$suit] = array_values(array_filter(array_keys($room), static fn (int $i): bool => !in_array($suit, $state['voids'][$i], true)));
            }
            usort($cards, static fn (string $a, string $b): int => count($options[$a[0]]) <=> count($options[$b[0]]));
            foreach ($cards as $card) {
                $open = array_values(array_filter($options[$card[0]], static fn (int $i): bool => $room[$i] > 0));
                if ($open === []) {
                    continue 2;
                }
                // Een speler met meer ruimte heeft meer kans op de kaart.
                $pick = $rng->int(1, array_sum(array_map(static fn (int $i): int => $room[$i], $open)));
                foreach ($open as $i) {
                    $pick -= $room[$i];
                    if ($pick <= 0) {
                        $hands[$i][] = $card;
                        $room[$i]--;
                        break;
                    }
                }
            }

            return [...$state, 'hands' => $hands];
        }

        // Niet gelukt binnen de bekende kleuren: dan zonder die kennis.
        return self::guessHands([...$state, 'voids' => array_fill(0, $count, [])], $rng);
    }

    /**
     * Speelt de ronde uit met de vuistregels.
     *
     * @param array<string, mixed> $state
     * @return array<string, mixed>
     */
    private static function finish(array $state): array
    {
        while ($state['hands'][$state['turn']] !== []) {
            $state = SmallHearts::play($state, self::rule($state, SmallHearts::legalCards($state)));
        }

        return $state;
    }

    /**
     * Hoe slecht de ronde afloopt voor deze speler: het eigen totaal, afgezet tegen dat van de anderen.
     *
     * @param array<string, mixed> $state
     */
    private static function cost(array $state, int $me): float
    {
        $totals = SmallHearts::totals($state['points'], $state['taken'], $state['down'], $state['settings'], 'others');
        $mine = $totals[$me];
        unset($totals[$me]);
        // Winnen op de terugweg telt extra: dan is het spel afgelopen.
        $bonus = $state['down'] ? ($mine <= 0 ? -20 : 0) + (min($totals) <= 0 ? 20 : 0) : 0;

        return $mine - 0.5 * array_sum($totals) / count($totals) + $bonus;
    }

    /**
     * De vuistregels.
     *
     * @param array<string, mixed> $state
     * @param non-empty-list<string> $legal
     */
    private static function rule(array $state, array $legal): string
    {
        if ($state['down']) {
            return self::ruleDown($state, $legal);
        }
        if ($state['trick'] === []) {
            // Uitkomen: laag, en liever geen strafkaart.
            return self::lowest($legal, static fn (string $card): int => SmallHearts::rank($card) + 3 * SmallHearts::pointsOf($card));
        }
        $winning = SmallHearts::winning($state['trick'])[1];
        if ($legal[0][0] !== $winning[0]) {
            // Niet bekennen: de duurste kaart weg, anders de hoogste.
            return self::lowest($legal, static fn (string $card): int => -10 * SmallHearts::pointsOf($card) - SmallHearts::rank($card));
        }
        $below = array_values(array_filter($legal, static fn (string $card): bool => SmallHearts::rank($card) < SmallHearts::rank($winning)));
        if ($below !== []) {
            return self::lowest($below, static fn (string $card): int => -10 * SmallHearts::pointsOf($card) - SmallHearts::rank($card));
        }
        // Eroverheen moet: als laatste in de slag meteen met de hoogste, anders zo laag mogelijk.
        $last = count($state['trick']) === count($state['players']) - 1;

        return self::lowest($legal, static fn (string $card): int => 10 * SmallHearts::pointsOf($card) + ($last ? -1 : 1) * SmallHearts::rank($card));
    }

    /**
     * Op de terugweg zijn strafpunten juist gewild.
     *
     * @param array<string, mixed> $state
     * @param non-empty-list<string> $legal
     */
    private static function ruleDown(array $state, array $legal): string
    {
        if ($state['trick'] === []) {
            return self::lowest($legal, static fn (string $card): int => -SmallHearts::rank($card));
        }
        $winning = SmallHearts::winning($state['trick'])[1];
        if ($legal[0][0] === $winning[0]) {
            $highest = self::lowest($legal, static fn (string $card): int => -SmallHearts::rank($card));
            if (SmallHearts::rank($highest) > SmallHearts::rank($winning)) {
                return $highest;
            }
        }

        // Deze slag is voor een ander: geef zo min mogelijk weg.
        return self::lowest($legal, static fn (string $card): int => 10 * SmallHearts::pointsOf($card) + SmallHearts::rank($card));
    }

    /**
     * @param non-empty-list<string> $cards
     * @param callable(string): int $cost
     */
    private static function lowest(array $cards, callable $cost): string
    {
        $best = $cards[0];
        $lowest = PHP_INT_MAX;
        foreach ($cards as $card) {
            $value = $cost($card);
            if ($value < $lowest) {
                $lowest = $value;
                $best = $card;
            }
        }

        return $best;
    }
}
