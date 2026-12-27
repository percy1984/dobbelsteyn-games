<?php

declare(strict_types=1);

namespace Dg\Games;

use InvalidArgumentException;

/**
 * Blufpoker: drie dobbelstenen onder een beker. Je meldt een waarde die hoger is dan de vorige, en de
 * volgende speler gelooft het of roept bluf. Zie `docs/blufpoker.md`.
 *
 * Staat:
 *  - `players` plaatsnummers; andere lijsten gebruiken de index hierin
 *  - `points`, `out`, `shown` (hoe vaak iemands melding is gecontroleerd) en `bluffed` (hoe vaak die
 *    dan niet klopte) per speler
 *  - `phase`: `open` (de beginner gooit), `respond` (geloven of bluf), `turn` (beker gekregen),
 *    `poker` (zelf een poker gooien) of `over`
 *  - `dice`, `open` en `knows` per steen; `knows` zijn de spelers die een dichte steen gezien hebben
 *  - `value` en `announcer`: de laatste melding, `previous`: de melding daarvoor, `blind`: is die zonder kijken gedaan
 *  - `looked`: heeft de speler aan de beurt onder de beker gekeken (fase `turn`)
 *  - `throws`: worpen in deze beurt, `rethrown`: stenen die deze beurt al opnieuw gegooid zijn
 */
final class BluffPoker implements EventedGame
{
    public const HIGHEST = 666;

    /** @var list<int>|null */
    private static ?array $values = null;

    public function slug(): string
    {
        return 'blufpoker';
    }

    public function minPlayers(): int
    {
        return 2;
    }

    public function maxPlayers(): int
    {
        return 8;
    }

    public function settingsSchema(): array
    {
        return [
            ['key' => 'points', 'type' => 'choice', 'default' => '7', 'choices' => ['3', '5', '7', '10']],
            ['key' => 'end', 'type' => 'choice', 'default' => 'last-standing', 'choices' => ['last-standing', 'one-loser']],
            ['key' => 'rethrow', 'type' => 'choice', 'default' => 'one-throw', 'choices' => ['one-throw', 'one-by-one']],
        ];
    }

    public function normalizeSettings(array $settings): array
    {
        $normalized = [];
        foreach ($this->settingsSchema() as $field) {
            $value = $settings[$field['key']] ?? $field['default'];
            if (!in_array($value, $field['choices'], true)) {
                throw new InvalidArgumentException("Ongeldige waarde voor {$field['key']}.");
            }
            $normalized[$field['key']] = $value;
        }

        return $normalized;
    }

    /** De waarde van drie stenen, hoogste eerst: 2, 6 en 4 is 642. */
    public static function valueOf(array $dice): int
    {
        rsort($dice);

        return $dice[0] * 100 + $dice[1] * 10 + $dice[2];
    }

    public static function isPoker(int $value): bool
    {
        return $value % 111 === 0;
    }

    /** Om waarden te vergelijken: elke poker is hoger dan alles zonder poker. */
    public static function rank(int $value): int
    {
        return self::isPoker($value) ? 1000 + $value : $value;
    }

    /** @return list<int> alle 56 waarden van laag naar hoog */
    public static function values(): array
    {
        if (self::$values === null) {
            $values = [];
            for ($a = 1; $a <= 6; $a++) {
                for ($b = 1; $b <= $a; $b++) {
                    for ($c = 1; $c <= $b; $c++) {
                        $values[] = $a * 100 + $b * 10 + $c;
                    }
                }
            }
            usort($values, static fn (int $a, int $b): int => self::rank($a) <=> self::rank($b));
            self::$values = $values;
        }

        return self::$values;
    }

    /**
     * De hogere meldingen die passen bij de open stenen. Een andere hogere melding mag ook, maar dan
     * ziet iedereen dat het niet klopt. Soms kan het niet anders: met 2 en 1 open is 654 niet te halen.
     *
     * @param list<int> $open waarden van de open stenen
     * @return list<int>
     */
    public static function announcements(?int $previous, array $open): array
    {
        return array_values(array_filter(
            self::values(),
            static fn (int $value): bool => ($previous === null || self::rank($value) > self::rank($previous)) && self::contains($value, $open)
        ));
    }

    /** @param list<int> $open */
    public static function contains(int $value, array $open): bool
    {
        $digits = [intdiv($value, 100), intdiv($value, 10) % 10, $value % 10];
        foreach ($open as $die) {
            $index = array_search($die, $digits, true);
            if ($index === false) {
                return false;
            }
            unset($digits[$index]);
        }

        return true;
    }

    public function start(array $seatNos, array $settings, Rng $rng): array
    {
        return $this->startStep($seatNos, $settings, $rng, 0)->state;
    }

    public function startStep(array $seatNos, array $settings, Rng $rng, int $nowMs): GameStep
    {
        $count = count($seatNos);
        if ($count < $this->minPlayers() || $count > $this->maxPlayers()) {
            throw new InvalidArgumentException('Blufpoker is voor 2 tot 8 spelers.');
        }
        $zeros = array_fill(0, $count, 0);
        $state = [
            'settings' => $this->normalizeSettings($settings),
            'players' => array_values($seatNos),
            'points' => $zeros,
            'out' => array_fill(0, $count, false),
            'shown' => $zeros,
            'bluffed' => $zeros,
            'round' => 0,
            'direction' => 1,
            'starter' => $rng->int(0, $count - 1),
        ];
        $events = [];

        return new GameStep($this->newRound($state, $events), $events);
    }

    /**
     * @param array<string, mixed> $state
     * @param list<array<string, mixed>> $events
     * @return array<string, mixed>
     */
    private function newRound(array $state, array &$events): array
    {
        if ($state['out'][$state['starter']]) {
            $state['starter'] = $this->next($state, $state['starter']);
        }
        $state['round']++;
        $state = [
            ...$state,
            'phase' => 'open',
            'turn' => $state['starter'],
            'dice' => [1, 1, 1],
            'open' => [false, false, false],
            'knows' => [[], [], []],
            'value' => null,
            'previous' => null,
            'announcer' => null,
            'blind' => false,
            'throws' => 0,
            'rethrown' => [],
            'looked' => false,
        ];
        $events[] = ['type' => 'roundStarted', 'round' => $state['round'], 'starter' => $state['players'][$state['starter']]];

        return $state;
    }

    /** @param array<string, mixed> $state */
    private function next(array $state, int $player): int
    {
        $count = count($state['players']);
        do {
            $player = ($player + $state['direction'] + $count) % $count;
        } while ($state['out'][$player]);

        return $player;
    }

    public function activeSeats(array $state): array
    {
        return $state['phase'] === 'over' ? [] : [$state['players'][$state['turn']]];
    }

    public function isFreeMove(array $state, array $move): bool
    {
        return false;
    }

    public function apply(array $state, int $seatNo, array $move, Rng $rng): array
    {
        return $this->applyStep($state, $seatNo, $move, $rng, 0)->state;
    }

    public function applyStep(array $state, int $seatNo, array $move, Rng $rng, int $nowMs): GameStep
    {
        if ($this->activeSeats($state) !== [$seatNo]) {
            throw new InvalidMove('Je bent niet aan de beurt.');
        }
        $events = [];
        $state = match ($move['type'] ?? null) {
            'throw' => $state['phase'] === 'poker'
                ? $this->pokerThrow($state, $move, $rng, $events)
                : $this->throwDice($state, $move, $rng, $events),
            'look' => $this->look($state, $events),
            'announce' => $this->announce($state, $move, $events),
            'believe' => $this->believe($state, $events),
            'bluff' => $this->callBluff($state, $events),
            default => throw new InvalidMove('Onbekende zet.'),
        };

        return new GameStep($state, $events);
    }

    /** Heeft de speler aan de beurt alle dichte stenen gezien? */
    private function hasLooked(array $state): bool
    {
        foreach ($state['knows'] as $i => $knows) {
            if (!$state['open'][$i] && !in_array($state['turn'], $knows, true)) {
                return false;
            }
        }

        return true;
    }

    /**
     * Welke stenen de speler aan de beurt nu mag gooien.
     *
     * @param array<string, mixed> $state
     * @return list<int>
     */
    public function throwable(array $state): array
    {
        return match ($state['phase']) {
            'open' => $state['throws'] < 3 ? [0, 1, 2] : [],
            'poker' => [0, 1, 2],
            'turn' => !$state['looked'] || ($state['settings']['rethrow'] === 'one-throw' && $state['rethrown'] !== [])
                ? []
                : array_values(array_diff([0, 1, 2], $state['rethrown'])),
            default => [],
        };
    }

    /**
     * @param array<string, mixed> $move
     * @param list<int> $allowed
     * @return list<int>
     */
    private function diceOf(array $move, string $key, array $allowed): array
    {
        $dice = $move[$key] ?? null;
        if (!is_array($dice) || !array_is_list($dice) || count($dice) > 3) {
            throw new InvalidMove('Kies welke stenen je bedoelt.');
        }
        foreach ($dice as $i => $die) {
            if (!in_array($die, $allowed, true) || array_search($die, $dice, true) !== $i) {
                throw new InvalidMove('Die steen kan niet.');
            }
        }
        sort($dice);

        return $dice;
    }

    /**
     * @param array<string, mixed> $state
     * @param array<string, mixed> $move
     * @param list<array<string, mixed>> $events
     * @return array<string, mixed>
     */
    private function throwDice(array $state, array $move, Rng $rng, array &$events): array
    {
        $dice = $this->diceOf($move, 'dice', $this->throwable($state));
        $opening = $state['phase'] === 'open';
        if ($dice === [] || ($opening && count($dice) !== 3)) {
            throw new InvalidMove($opening ? 'Je gooit nu alle stenen.' : 'Kies minstens een steen.');
        }
        if (!$opening && $state['settings']['rethrow'] === 'one-by-one' && count($dice) !== 1) {
            throw new InvalidMove('Gooi de stenen een voor een.');
        }
        if (isset($move['direction'])) {
            if (!$opening || $state['throws'] > 0 || !in_array($move['direction'], [1, -1], true)) {
                throw new InvalidMove('De richting kies je bij je eerste worp van de ronde.');
            }
            $state['direction'] = $move['direction'];
        }

        // De derde worp van de beginner is blind.
        $blind = $opening && $state['throws'] === 2;
        $wasOpen = array_values(array_filter($dice, static fn (int $i): bool => $state['open'][$i]));
        foreach ($dice as $i) {
            $state['dice'][$i] = $rng->int(1, 6);
            $state['open'][$i] = false;
            $state['knows'][$i] = $blind ? [] : [$state['turn']];
        }
        if (count($wasOpen) < count($dice)) {
            // Anderen weten niet welke dichte steen er gegooid is, dus wat zij wisten geldt niet meer.
            foreach ($state['knows'] as $i => $knows) {
                $state['knows'][$i] = array_values(array_intersect($knows, [$state['turn']]));
            }
        }
        $state['throws']++;
        if (!$opening) {
            $state['rethrown'] = [...$state['rethrown'], ...$dice];
        }
        $events[] = [
            'type' => 'thrown',
            'seat' => $state['players'][$state['turn']],
            'count' => count($dice),
            'open' => $wasOpen,
            'blind' => $blind,
            'next' => $state['players'][$this->next($state, $state['turn'])],
        ];

        return $state;
    }

    /**
     * @param array<string, mixed> $state
     * @param list<array<string, mixed>> $events
     * @return array<string, mixed>
     */
    private function look(array $state, array &$events): array
    {
        if ($state['phase'] !== 'turn' || $state['looked']) {
            throw new InvalidMove('Je kunt nu niet onder de beker kijken.');
        }
        foreach ($state['knows'] as $i => $knows) {
            $state['knows'][$i] = array_values(array_unique([...$knows, $state['turn']]));
        }
        $state['looked'] = true;
        $events[] = ['type' => 'looked', 'seat' => $state['players'][$state['turn']]];

        return $state;
    }

    /**
     * @param array<string, mixed> $state
     * @param array<string, mixed> $move
     * @param list<array<string, mixed>> $events
     * @return array<string, mixed>
     */
    private function announce(array $state, array $move, array &$events): array
    {
        if (!in_array($state['phase'], ['open', 'turn'], true) || ($state['phase'] === 'open' && $state['throws'] === 0)) {
            throw new InvalidMove('Je kunt nu niets melden.');
        }
        $me = $state['turn'];
        $known = array_values(array_filter([0, 1, 2], static fn (int $i): bool => $state['open'][$i] || in_array($me, $state['knows'][$i], true)));
        // Een steen open leggen kan alleen als je hem gezien hebt.
        foreach ($this->diceOf($move, 'open', $known) as $i) {
            $state['open'][$i] = true;
        }
        if (!in_array($move['value'] ?? null, self::announcements($state['value'], []), true)) {
            throw new InvalidMove('Meld een hogere waarde.');
        }
        $state['previous'] = $state['value'];
        $state['value'] = $move['value'];
        $state['announcer'] = $me;
        $state['blind'] = !$this->hasLooked($state);
        $state['phase'] = 'respond';
        $state['turn'] = $this->next($state, $me);
        $events[] = [
            'type' => 'announced',
            'seat' => $state['players'][$me],
            'value' => $state['value'],
            'blind' => $state['blind'],
            'dice' => $this->publicDice($state),
        ];

        return $state;
    }

    /**
     * @param array<string, mixed> $state
     * @return list<int>
     */
    public function openDice(array $state): array
    {
        return array_values(array_filter($state['dice'], static fn (int $i): bool => $state['open'][$i], ARRAY_FILTER_USE_KEY));
    }

    /**
     * @param array<string, mixed> $state
     * @return list<int|null>
     */
    private function publicDice(array $state): array
    {
        return array_map(static fn (int $die, bool $open): ?int => $open ? $die : null, $state['dice'], $state['open']);
    }

    /**
     * @param array<string, mixed> $state
     * @param list<array<string, mixed>> $events
     * @return array<string, mixed>
     */
    private function believe(array $state, array &$events): array
    {
        if ($state['phase'] !== 'respond') {
            throw new InvalidMove('Er is niets om te geloven.');
        }
        $events[] = ['type' => 'believed', 'seat' => $state['players'][$state['turn']]];
        $state['throws'] = 0;
        $state['rethrown'] = [];
        if (self::isPoker($state['value'])) {
            return [...$state, 'phase' => 'poker', 'open' => [false, false, false], 'knows' => [[], [], []], 'looked' => false];
        }
        $state['looked'] = $this->hasLooked($state);

        return [...$state, 'phase' => 'turn'];
    }

    /**
     * @param array<string, mixed> $state
     * @param list<array<string, mixed>> $events
     * @return array<string, mixed>
     */
    private function callBluff(array $state, array &$events): array
    {
        if ($state['phase'] !== 'respond') {
            throw new InvalidMove('Er is niets om te controleren.');
        }
        $announcer = $state['announcer'];
        $real = self::valueOf($state['dice']);
        $honest = self::rank($real) >= self::rank($state['value']);
        $state['shown'][$announcer]++;
        $state['bluffed'][$announcer] += $honest ? 0 : 1;
        $events[] = [
            'type' => 'revealed',
            'seat' => $state['players'][$state['turn']],
            'announcer' => $state['players'][$announcer],
            'value' => $state['value'],
            'dice' => $state['dice'],
            'real' => $real,
            'honest' => $honest,
        ];

        return $this->penalty($state, $honest ? $state['turn'] : $announcer, $events);
    }

    /**
     * @param array<string, mixed> $state
     * @param array<string, mixed> $move
     * @param list<array<string, mixed>> $events
     * @return array<string, mixed>
     */
    private function pokerThrow(array $state, array $move, Rng $rng, array &$events): array
    {
        $dice = $this->diceOf($move, 'dice', [0, 1, 2]);
        if ($dice === [] || ($state['throws'] === 0 && count($dice) !== 3)) {
            throw new InvalidMove('Je eerste worp is met alle stenen, daarna met minstens een.');
        }
        foreach ($dice as $i) {
            $state['dice'][$i] = $rng->int(1, 6);
        }
        $state['open'] = [true, true, true];
        $state['throws']++;
        $real = self::valueOf($state['dice']);
        $events[] = [
            'type' => 'pokerThrown',
            'seat' => $state['players'][$state['turn']],
            'dice' => $state['dice'],
            'thrown' => $dice,
            'left' => 3 - $state['throws'],
        ];
        if (self::isPoker($real) && $real >= $state['value']) {
            if ($real === $state['value']) {
                $events[] = ['type' => 'tied', 'value' => $real];

                return $this->newRound($state, $events);
            }

            return $this->penalty($state, $state['announcer'], $events);
        }

        return $state['throws'] < 3 ? $state : $this->penalty($state, $state['turn'], $events);
    }

    /**
     * @param array<string, mixed> $state
     * @param list<array<string, mixed>> $events
     * @return array<string, mixed>
     */
    private function penalty(array $state, int $player, array &$events): array
    {
        $state['points'][$player]++;
        $full = $state['points'][$player] >= (int) $state['settings']['points'];
        $state['out'][$player] = $full;
        $state['starter'] = $player;
        $events[] = ['type' => 'penalty', 'seat' => $state['players'][$player], 'points' => $state['points'][$player], 'out' => $full];
        $left = count(array_filter($state['out'], static fn (bool $out): bool => !$out));
        if ($full && ($left === 1 || $state['settings']['end'] === 'one-loser')) {
            return [...$state, 'phase' => 'over'];
        }

        return $this->newRound($state, $events);
    }

    public function outcome(array $state): ?array
    {
        if ($state['phase'] !== 'over') {
            return null;
        }

        return ['winners' => array_values(array_filter(
            $state['players'],
            static fn (int $player): bool => !$state['out'][$player],
            ARRAY_FILTER_USE_KEY
        ))];
    }

    public function view(array $state, int $seatNo): array
    {
        $me = array_search($seatNo, $state['players'], true);
        $over = $state['phase'] === 'over';
        $mine = !$over && $state['turn'] === $me;
        $announcing = $mine && (($state['phase'] === 'open' && $state['throws'] > 0) || $state['phase'] === 'turn');

        return [
            'round' => $state['round'],
            'phase' => $state['phase'],
            'settings' => $state['settings'],
            'turnSeat' => $over ? null : $state['players'][$state['turn']],
            'nextSeat' => $over ? null : $state['players'][$this->next($state, $state['turn'])],
            'direction' => $state['direction'],
            'chooseDirection' => $mine && $state['phase'] === 'open' && $state['throws'] === 0
                && count(array_filter($state['out'], static fn (bool $out): bool => !$out)) > 2,
            'players' => array_map(static fn (int $seat, int $points, bool $out): array => [
                'seat' => $seat,
                'points' => $points,
                'out' => $out,
            ], $state['players'], $state['points'], $state['out']),
            'value' => $state['value'],
            'announcerSeat' => $state['announcer'] === null ? null : $state['players'][$state['announcer']],
            'dice' => array_map(
                static fn (int $die, bool $open, array $knows): array => [
                    // Na afloop is de beker opgetild of is er open gegooid.
                    'value' => $open || $over || ($me !== false && in_array($me, $knows, true)) ? $die : null,
                    'open' => $open || $over,
                ],
                $state['dice'],
                $state['open'],
                $state['knows']
            ),
            'throws' => $state['throws'],
            'throwable' => $mine ? $this->throwable($state) : [],
            'canLook' => $mine && $state['phase'] === 'turn' && !$state['looked'],
            'announcements' => $announcing ? self::announcements($state['value'], []) : [],
        ];
    }

    public function botMove(array $state, int $seatNo, int $level, Rng $rng): array
    {
        return (new BluffPokerBot($this))->move($state, $level, $rng);
    }
}
