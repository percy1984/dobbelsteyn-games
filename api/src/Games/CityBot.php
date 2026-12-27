<?php

declare(strict_types=1);

namespace Dg\Games;

/**
 * De bots van Stad en Kroon. Ze krijgen alleen de kijk van hun eigen plaats (`CityCrown::view()`), dus ze
 * weten niet meer dan een mens daar zou weten.
 */
final class CityBot
{
    /** Vanaf dit niveau kiest de bot rollen op wat ze opleveren. */
    private const PICKS_ROLES = 3;
    /** Vanaf dit niveau let de bot op welke rollen een ander waarschijnlijk heeft. */
    private const READS_OTHERS = 6;
    /** Vanaf dit niveau stemt de bot goud, bouwen en slopen fijn af. */
    private const PLANS = 8;

    /** Correctie per rol, gevonden door bots duizenden partijen tegen elkaar te laten spelen. */
    private const BONUS = [1 => -0.5, 0.9, 0.6, -0.8, 0.0, -1.2, 0.4, 2.0];

    private readonly int $level;

    public function __construct(int $level)
    {
        $this->level = max(1, min(10, $level));
    }

    /**
     * @param array<string, mixed> $view
     * @return array<string, mixed>
     */
    public function move(array $view, int $seat, Rng $rng): array
    {
        if ($view['draft'] !== null) {
            $dropping = $view['draft']['dropping'];
            $choices = $view['draft']['choices'];
            $random = $this->level < self::PICKS_ROLES || BotErrors::happens($this->level, $rng);

            return ['type' => $dropping ? 'dropRole' : 'takeRole', 'role' => $random ? $rng->pick($choices) : $this->pickRole($view, $seat, $choices, $dropping, $rng)];
        }

        return $this->turn($view, $seat, $rng);
    }

    /**
     * @param array<string, mixed> $view
     * @return array<string, mixed>
     */
    private function player(array $view, int $seat): array
    {
        return $view['players'][array_search($seat, array_column($view['players'], 'seat'), true)];
    }

    /** @param list<string> $city */
    private function count(array $city, string $color): int
    {
        return count(array_filter($city, static fn (string $card): bool => CityCards::color($card) === $color));
    }

    // Rollen

    /**
     * @param array<string, mixed> $view
     * @param list<int> $choices
     */
    private function pickRole(array $view, int $seat, array $choices, bool $dropping, Rng $rng): int
    {
        $best = $choices[0];
        $bestScore = -INF;
        foreach ($choices as $role) {
            if ($dropping) {
                // Leg weg wat de anderen het beste uitkomt.
                $score = max(array_map(fn (array $player): float => $player['seat'] === $seat ? 0.0 : $this->attraction($view, $player, $role), $view['players']));
            } else {
                $score = $this->attraction($view, $this->player($view, $seat), $role, $view['hand']);
            }
            // Een beetje onvoorspelbaar, anders weet de moordenaar wie hij moet noemen.
            if (!$dropping && $this->level >= self::PLANS) {
                // Van niveau 8 tot 10 weegt dit steeds zwaarder.
                $score += self::BONUS[$role] * ($this->level - 7) / 3;
            }
            $score += $rng->int(0, 100) / ($this->level >= self::READS_OTHERS ? 100 : 200);
            if ($score > $bestScore) {
                [$best, $bestScore] = [$role, $score];
            }
        }

        return $best;
    }

    /**
     * Hoe aantrekkelijk een rol is voor deze speler. Zonder `$hand` is het een schatting van buitenaf.
     *
     * @param array<string, mixed> $view
     * @param array<string, mixed> $player
     * @param list<string>|null $hand
     */
    private function attraction(array $view, array $player, int $role, ?array $hand = null): float
    {
        $city = $player['city'];
        $others = array_filter($view['players'], static fn (array $other): bool => $other['seat'] !== $player['seat']);
        $leftToBuild = $view['size'] - count($city);
        $danger = max(array_map(static fn (array $other): int => count($other['city']), $others)) >= $view['size'] - 2;
        $useful = $hand === null ? $player['cards'] : count($this->useful($hand, $city));

        return match ($role) {
            CityCrown::ASSASSIN => 0.9 + ($danger ? 1.2 : 0.0),
            CityCrown::THIEF => 0.35 * max(array_column($others, 'gold')),
            CityCrown::MAGICIAN => 0.2 + 0.5 * max(0, max(array_column($others, 'cards')) - $useful),
            CityCrown::KING => 0.7 + $this->count($city, 'yellow'),
            CityCrown::BISHOP => 0.4 + $this->count($city, 'blue') + ($leftToBuild <= 2 ? 1.0 : 0.0),
            CityCrown::MERCHANT => 1.1 + $this->count($city, 'green'),
            CityCrown::ARCHITECT => 1.0 + ($player['cards'] <= 1 ? 1.0 : 0.0) + ($player['gold'] >= 5 && $useful >= 2 ? 1.5 : 0.0) + ($leftToBuild <= 3 && $player['gold'] >= 6 ? 1.0 : 0.0),
            default => 0.4 + $this->count($city, 'red') + ($danger ? 0.8 : 0.0),
        };
    }

    /**
     * Welke rol de moordenaar of dief noemt.
     *
     * @param array<string, mixed> $view
     * @param list<int> $choices
     */
    private function nameRole(array $view, int $seat, array $choices, Rng $rng): int
    {
        if ($this->level < self::PICKS_ROLES || BotErrors::happens($this->level, $rng)) {
            return $rng->pick($choices);
        }
        $steals = $view['role'] === CityCrown::THIEF;
        $seats = array_column($view['players'], 'seat');
        $count = count($seats);
        $start = (int) array_search($view['crownSeat'], $seats, true);
        $turnOf = static fn (int $other): int => ((int) array_search($other, $seats, true) - $start + $count) % $count;

        $worth = array_fill_keys($choices, 0.0);
        foreach ($view['players'] as $player) {
            if ($player['seat'] === $seat) {
                continue;
            }
            // Wat ik doorgaf zit bij wie na mij koos; wat ik niet zag bij wie voor mij was, of het ligt dicht.
            $possible = array_filter($choices, fn (int $role): bool => !in_array($role, $view['open'], true)
                && ($this->level < self::READS_OTHERS || $count <= 3 || in_array($role, $view['passed'], true) === ($turnOf($player['seat']) > $turnOf($seat))));
            $weights = [];
            foreach ($possible as $role) {
                $weights[$role] = max(0.2, $this->attraction($view, $player, $role)) ** 1.5;
            }
            $total = array_sum($weights);
            $value = $steals ? $player['gold'] : $player['points'] + $player['gold'] + (count($player['city']) >= $view['size'] - 2 ? 15 : 0);
            foreach ($weights as $role => $weight) {
                $worth[$role] += $weight / $total * $value;
            }
        }
        arsort($worth);

        return (int) array_key_first($worth);
    }

    // De beurt

    /**
     * Kaarten die nog gebouwd kunnen worden: niet dubbel en niet al in de stad.
     *
     * @param list<string> $hand
     * @param list<string> $city
     * @return list<string>
     */
    private function useful(array $hand, array $city): array
    {
        return array_values(array_diff(array_unique($hand), $city));
    }

    /**
     * Hoe graag de bot dit gebouw heeft.
     *
     * @param array<string, mixed> $view
     * @param list<string> $city
     */
    private function wants(array $view, string $card, array $city, ?int $role): float
    {
        if (in_array($card, $city, true)) {
            return -5.0;
        }
        $color = CityCards::color($card);
        $score = (float) CityCards::price($card);
        if ($this->level >= self::PICKS_ROLES) {
            $score += $this->count($city, $color) === 0 ? 1.0 : 0.0;
            $score += ($role !== null && (CityCrown::INCOME[$role] ?? null) === $color) ? 0.5 : 0.0;
        }
        if ($this->level >= self::PLANS) {
            $early = $view['size'] - count($city) >= 4;
            $score += match ($card) {
                'boekenzaal', 'werkplaats', 'pandjeshuis', 'sterrenwacht' => $early ? 1.0 : -1.0,
                'stadspoort' => 2.0,
                'schatkamer', 'doolhof' => $early ? 0.0 : 1.5,
                default => 0.0,
            };
        }

        return $score;
    }

    /**
     * @param array<string, mixed> $view
     * @return array<string, mixed>
     */
    private function turn(array $view, int $seat, Rng $rng): array
    {
        $options = $view['options'];
        $me = $this->player($view, $seat);
        $city = $me['city'];
        $role = $view['role'];
        $wants = fn (string $card): float => $this->wants($view, $card, $city, $role);
        $byWants = static function (array $cards) use ($wants): array {
            usort($cards, static fn (string $a, string $b): int => $wants($b) <=> $wants($a));

            return $cards;
        };
        $careless = BotErrors::happens($this->level, $rng);

        if ($options['drawn'] !== null) {
            $cards = $careless ? $rng->shuffle($options['drawn']) : $byWants($options['drawn']);

            return ['type' => 'keep', 'cards' => array_slice($cards, 0, $options['keep'])];
        }
        if ($options['name'] !== []) {
            return ['type' => $role === CityCrown::ASSASSIN ? 'murder' : 'steal', 'role' => $this->nameRole($view, $seat, $options['name'], $rng)];
        }

        $useful = $byWants($this->useful($view['hand'], $city));
        if ($options['magic'] && !$careless) {
            $magic = $this->magic($view, $seat, $useful);
            if ($magic !== null) {
                return $magic;
            }
        }
        if ($options['gather']) {
            if ($options['income'] > 0 && $this->level < self::PLANS) {
                return ['type' => 'income'];
            }

            return ['type' => 'gather', 'what' => $options['cards'] && $this->prefersCards($me, $useful, $options, $careless, $rng) ? 'cards' : 'gold'];
        }

        $build = $byWants($options['build']);
        if ($options['income'] > 0) {
            // Eerst bouwen in de kleur van de rol levert meteen goud op.
            $same = array_values(array_filter($build, static fn (string $card): bool => CityCards::color($card) === CityCrown::INCOME[$role]));
            $richer = array_filter($useful, static fn (string $card): bool => CityCards::price($card) > $me['gold'] && CityCards::price($card) <= $me['gold'] + $options['income']);
            if ($same === [] || $richer !== [] || $this->level < self::PLANS) {
                return ['type' => 'income'];
            }

            return ['type' => 'build', 'card' => $same[0]];
        }
        if ($build !== []) {
            return ['type' => 'build', 'card' => $careless || $this->level < self::PICKS_ROLES ? $rng->pick($build) : $build[0]];
        }
        $spare = array_values(array_diff($view['hand'], $useful));
        if ($options['pawn'] && ($spare !== [] || count($useful) > 4)) {
            return ['type' => 'pawn', 'card' => $spare[0] ?? $useful[count($useful) - 1]];
        }
        if ($options['workshop'] && $useful === []) {
            return ['type' => 'workshop'];
        }
        $destroy = $careless ? null : $this->destroy($view, $me);

        return $destroy ?? ['type' => 'endTurn'];
    }

    /**
     * @param array<string, mixed> $me
     * @param list<string> $useful
     * @param array<string, mixed> $options
     */
    private function prefersCards(array $me, array $useful, array $options, bool $careless, Rng $rng): bool
    {
        if ($careless) {
            return $rng->int(0, 1) === 1;
        }
        if ($useful === []) {
            return true;
        }
        if ($this->level < self::PICKS_ROLES) {
            return false;
        }
        $gold = $me['gold'] + $options['income'];
        $dearest = max(array_map(CityCards::price(...), $useful));

        return $gold >= $dearest && count($useful) <= 2;
    }

    /**
     * @param array<string, mixed> $view
     * @param list<string> $useful
     * @return array<string, mixed>|null
     */
    private function magic(array $view, int $seat, array $useful): ?array
    {
        $most = null;
        foreach ($view['players'] as $player) {
            if ($player['seat'] !== $seat && ($most === null || $player['cards'] > $most['cards'])) {
                $most = $player;
            }
        }
        if ($most['cards'] >= count($useful) + 2) {
            return ['type' => 'swap', 'seat' => $most['seat']];
        }
        // Dubbele kaarten en gebouwen die er al staan zijn niets waard.
        $spare = $view['hand'];
        foreach ($useful as $card) {
            unset($spare[array_search($card, $spare, true)]);
        }

        return $spare === [] ? null : ['type' => 'exchange', 'cards' => array_values($spare)];
    }

    /**
     * Slopen bij wie er het beste voor staat, als dat niets kost of als die bijna klaar is.
     *
     * @param array<string, mixed> $view
     * @param array<string, mixed> $me
     * @return array<string, mixed>|null
     */
    private function destroy(array $view, array $me): ?array
    {
        $best = null;
        $bestScore = 0.0;
        foreach ((array) $view['options']['destroy'] as $seat => $cards) {
            $player = $this->player($view, (int) $seat);
            $close = count($player['city']) >= $view['size'] - 2;
            foreach ($cards as $card) {
                $cost = CityCards::price($card) - 1;
                $score = $cost === 0 ? 1.0 + $player['points'] / 20 : ($close && $this->level >= self::READS_OTHERS ? 2.0 + $player['points'] / 10 - 0.5 * $cost : 0.0);
                if ($player['points'] + 5 < $me['points']) {
                    $score -= 1.0;
                }
                if ($score > $bestScore) {
                    [$best, $bestScore] = [['type' => 'destroy', 'seat' => (int) $seat, 'card' => $card], $score];
                }
            }
        }

        return $best;
    }
}
