<?php

declare(strict_types=1);

namespace Dg\Games;

use InvalidArgumentException;

/**
 * Klein Hartenjagen voor drie of vier spelers, zie docs/klein-hartenjagen.md.
 *
 * Spelers staan in de staat op volgorde (0, 1, 2, ...); `players` vertaalt die naar plaatsnummers. Een
 * kaart is een kleur en een rang, bijvoorbeeld 'SQ' (schoppenvrouw).
 *
 * Staat: ['players' => list<int>, 'settings' => array, 'round' => int, 'dealer' => int, 'down' => bool,
 *         'phase' => 'play'|'pit'|'over', 'turn' => int, 'hands' => list<list<string>>,
 *         'trick' => list<[speler, kaart]>, 'lastTrick' => null|array, 'played' => list<string>,
 *         'voids' => list<list<string>> (kleuren die een speler zichtbaar niet meer heeft),
 *         'taken' => list<int> (strafpunten deze ronde), 'points' => list<int>, 'winners' => list<int>]
 */
final class SmallHearts implements EventedGame
{
    public const SUITS = ['S', 'H', 'D', 'C'];
    public const RANKS = ['7', '8', '9', 'T', 'J', 'Q', 'K', 'A'];
    /** Alle strafpunten van een ronde samen; wie ze allemaal pakt, speelt een pit. */
    public const ALL_POINTS = 15;

    private readonly SmallHeartsBot $bot;

    /** @param float $botBudgetMs hoelang een bot over een kaart mag nadenken; er spelen er meer na elkaar */
    public function __construct(float $botBudgetMs = 150)
    {
        $this->bot = new SmallHeartsBot($botBudgetMs);
    }

    public function slug(): string
    {
        return 'klein-hartenjagen';
    }

    public function minPlayers(): int
    {
        return 3;
    }

    public function maxPlayers(): int
    {
        return 4;
    }

    public function settingsSchema(): array
    {
        return [
            ['key' => 'end', 'type' => 'choice', 'default' => '50', 'choices' => ['30', '35', '40', '50']],
            ['key' => 'countdown', 'type' => 'choice', 'default' => 'off', 'choices' => ['off', 'on']],
            ['key' => 'zero', 'type' => 'choice', 'default' => 'exact', 'choices' => ['exact', 'past']],
            ['key' => 'pit', 'type' => 'choice', 'default' => 'others-15', 'choices' => ['others-15', 'choose']],
            ['key' => 'firstTrick', 'type' => 'choice', 'default' => 'free', 'choices' => ['free', 'no-penalty-cards']],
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

    public function start(array $seatNos, array $settings, Rng $rng): array
    {
        return $this->startStep($seatNos, $settings, $rng, 0)->state;
    }

    public function startStep(array $seatNos, array $settings, Rng $rng, int $nowMs): GameStep
    {
        $count = count($seatNos);
        if ($count < $this->minPlayers() || $count > $this->maxPlayers()) {
            throw new InvalidArgumentException('Klein Hartenjagen is voor drie of vier spelers.');
        }

        return self::deal([
            'players' => array_values($seatNos),
            'settings' => $this->normalizeSettings($settings),
            'round' => 0,
            // Schuift bij het delen een plaats op.
            'dealer' => $rng->int(0, $count - 1),
            'down' => false,
            'points' => array_fill(0, $count, 0),
            'winners' => [],
        ], $rng);
    }

    public function view(array $state, int $seatNo): array
    {
        $me = array_search($seatNo, $state['players'], true);
        $players = [];
        foreach ($state['players'] as $i => $seat) {
            $players[] = [
                'seat' => $seat,
                'points' => $state['points'][$i],
                'roundPoints' => $state['taken'][$i],
                'cards' => count($state['hands'][$i]),
            ];
        }

        return [
            'round' => $state['round'],
            'phase' => $state['phase'],
            'settings' => $state['settings'],
            'down' => $state['down'],
            'dealerSeat' => $state['players'][$state['dealer']],
            'turnSeat' => $state['phase'] === 'over' ? null : $state['players'][$state['turn']],
            'players' => $players,
            'hand' => $me === false ? [] : $state['hands'][$me],
            'legal' => $me === $state['turn'] && $state['phase'] === 'play' ? self::legalCards($state) : [],
            'trick' => self::publicTrick($state, $state['trick']),
            'lastTrick' => $state['lastTrick'],
        ];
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
        if ($state['phase'] === 'over') {
            throw new InvalidMove('Het spel is afgelopen.');
        }
        if ($this->activeSeats($state) !== [$seatNo]) {
            throw new InvalidMove('Je bent niet aan de beurt.');
        }
        if ($state['phase'] === 'pit') {
            $option = $move['option'] ?? null;
            if (($move['type'] ?? null) !== 'pit' || !in_array($option, ['others', 'self'], true)) {
                throw new InvalidMove('Kies wat je met de pit doet.');
            }

            return self::endRound($state, $option, [], $rng);
        }

        $card = $move['card'] ?? null;
        if (($move['type'] ?? null) !== 'play' || !is_string($card) || !in_array($card, $state['hands'][$state['turn']], true)) {
            throw new InvalidMove('Kies een kaart uit je hand.');
        }
        if (!in_array($card, self::legalCards($state), true)) {
            throw new InvalidMove(
                $state['trick'] !== [] && self::hasSuit($state['hands'][$state['turn']], $state['trick'][0][1][0])
                    ? 'Je moet kleur bekennen.'
                    : 'In de eerste slag mag je geen strafkaart spelen.'
            );
        }

        $events = [['type' => 'played', 'seat' => $seatNo, 'card' => $card]];
        $state = self::play($state, $card);
        if ($state['trick'] !== []) {
            return new GameStep($state, $events);
        }

        $events[] = ['type' => 'trick', ...$state['lastTrick']];
        if ($state['hands'][$state['turn']] !== []) {
            return new GameStep($state, $events);
        }

        $pit = array_search(self::ALL_POINTS, $state['taken'], true);
        if ($pit !== false) {
            $events[] = ['type' => 'pit', 'seat' => $state['players'][$pit]];
            if ($state['settings']['pit'] === 'choose' && !$state['down']) {
                return new GameStep([...$state, 'phase' => 'pit', 'turn' => $pit], $events);
            }
        }

        return self::endRound($state, 'others', $events, $rng);
    }

    public function outcome(array $state): ?array
    {
        return $state['phase'] === 'over' ? ['winners' => array_map(static fn (int $i): int => $state['players'][$i], $state['winners'])] : null;
    }

    public function botMove(array $state, int $seatNo, int $level, Rng $rng): array
    {
        if ($this->activeSeats($state) !== [$seatNo]) {
            throw new InvalidMove('De bot is niet aan de beurt.');
        }
        if ($state['phase'] === 'pit') {
            $mine = $state['points'][$state['turn']];
            $others = self::totals($state['points'], $state['taken'], false, $state['settings'], 'others');
            $ends = $state['settings']['countdown'] === 'off' && max($others) >= (int) $state['settings']['end'];
            // Is het spel dan afgelopen, dan alleen als deze bot wint. Anders is 15 eraf net zo goed, als die 15 er zijn.
            $giveToOthers = $ends ? $mine === min($others) : $mine < self::ALL_POINTS;

            return ['type' => 'pit', 'option' => $giveToOthers ? 'others' : 'self'];
        }

        return ['type' => 'play', 'card' => $this->bot->card($state, $level, $rng)];
    }

    public static function pointsOf(string $card): int
    {
        return $card === 'SQ' ? 5 : ($card === 'CJ' ? 2 : ($card[0] === 'H' ? 1 : 0));
    }

    /** De waarde van een kaart binnen zijn kleur; hoger wint. */
    public static function rank(string $card): int
    {
        return (int) strpos('789TJQKA', $card[1]);
    }

    /**
     * De kaarten die de speler die aan de beurt is mag spelen.
     *
     * @param array<string, mixed> $state
     * @return list<string>
     */
    public static function legalCards(array $state): array
    {
        $hand = $state['hands'][$state['turn']];
        if ($state['trick'] !== []) {
            $suit = $state['trick'][0][1][0];
            $follow = array_values(array_filter($hand, static fn (string $card): bool => $card[0] === $suit));
            $hand = $follow === [] ? $hand : $follow;
        }
        if ($state['settings']['firstTrick'] === 'no-penalty-cards' && count($state['played']) < count($state['players'])) {
            $safe = array_values(array_filter($hand, static fn (string $card): bool => self::pointsOf($card) === 0));

            return $safe === [] ? $hand : $safe;
        }

        return $hand;
    }

    /**
     * Speelt een kaart zonder te controleren of het mag (ook voor de bot). Is de slag vol, dan is de winnaar
     * aan de beurt en is `trick` leeg.
     *
     * @param array<string, mixed> $state
     * @return array<string, mixed>
     */
    public static function play(array $state, string $card): array
    {
        $player = $state['turn'];
        $count = count($state['players']);
        if ($state['trick'] !== [] && $state['trick'][0][1][0] !== $card[0] && !in_array($state['trick'][0][1][0], $state['voids'][$player], true)) {
            $state['voids'][$player][] = $state['trick'][0][1][0];
        }
        $state['hands'][$player] = array_values(array_diff($state['hands'][$player], [$card]));
        $state['trick'][] = [$player, $card];
        $state['played'][] = $card;
        if (count($state['trick']) < $count) {
            $state['turn'] = ($player + 1) % $count;

            return $state;
        }

        $winner = self::winning($state['trick'])[0];
        $points = array_sum(array_map(static fn (array $played): int => self::pointsOf($played[1]), $state['trick']));
        $state['taken'][$winner] += $points;
        $state['turn'] = $winner;
        $state['lastTrick'] = ['seat' => $state['players'][$winner], 'points' => $points, 'cards' => self::publicTrick($state, $state['trick'])];
        $state['trick'] = [];

        return $state;
    }

    /**
     * De kaart die de slag nu wint.
     *
     * @param non-empty-list<array{int, string}> $trick
     * @return array{int, string}
     */
    public static function winning(array $trick): array
    {
        $best = $trick[0];
        foreach ($trick as $played) {
            if ($played[1][0] === $best[1][0] && self::rank($played[1]) > self::rank($best[1])) {
                $best = $played;
            }
        }

        return $best;
    }

    /**
     * De totalen na een ronde.
     *
     * @param list<int> $points
     * @param list<int> $taken
     * @param array<string, string> $settings
     * @return list<int>
     */
    public static function totals(array $points, array $taken, bool $down, array $settings, string $pitOption): array
    {
        if ($down) {
            // Op de terugweg gaat alles eraf, ook een pit: strafpunten zijn dan juist goed voor je.
            return array_map(static function (int $total, int $round) use ($settings): int {
                $next = $total - $round;

                // Precies op nul: wie er voorbij gaat, telt de rest weer op.
                return $settings['zero'] === 'exact' ? abs($next) : $next;
            }, $points, $taken);
        }

        $pit = array_search(self::ALL_POINTS, $taken, true);
        if ($pit === false) {
            return array_map(static fn (int $total, int $round): int => $total + $round, $points, $taken);
        }
        foreach ($points as $i => $total) {
            if ($pitOption === 'self') {
                $points[$i] = $i === $pit ? max(0, $total - self::ALL_POINTS) : $total;
            } else {
                $points[$i] = $i === $pit ? $total : $total + self::ALL_POINTS;
            }
        }

        return $points;
    }

    /**
     * @param array<string, mixed> $state
     * @param list<array<string, mixed>> $events
     */
    private static function endRound(array $state, string $pitOption, array $events, Rng $rng): GameStep
    {
        $before = $state['points'];
        $state['points'] = self::totals($before, $state['taken'], $state['down'], $state['settings'], $pitOption);
        $limit = (int) $state['settings']['end'];
        $turned = false;
        $done = false;
        if ($state['down']) {
            $done = min($state['points']) <= 0;
        } elseif (max($state['points']) >= $limit) {
            $turned = $state['settings']['countdown'] === 'on';
            $done = !$turned;
        }

        $events[] = [
            'type' => 'roundEnded',
            'round' => $state['round'],
            // Vanaf de volgende ronde gaan de punten eraf.
            'turned' => $turned,
            'scores' => array_map(static fn (int $seat, int $old, int $new): array => ['seat' => $seat, 'round' => $new - $old, 'total' => $new], $state['players'], $before, $state['points']),
        ];
        if ($done) {
            $state['phase'] = 'over';
            $state['winners'] = array_keys($state['points'], min($state['points']), true);

            return new GameStep($state, $events);
        }
        $next = self::deal([...$state, 'down' => $state['down'] || $turned], $rng);

        return new GameStep($next->state, [...$events, ...$next->events]);
    }

    /** @param array<string, mixed> $state */
    private static function deal(array $state, Rng $rng): GameStep
    {
        $count = count($state['players']);
        $deck = $rng->shuffle(self::deck($count));
        $size = intdiv(count($deck), $count);
        $dealer = ($state['dealer'] + 1) % $count;
        $state = [
            ...$state,
            'round' => $state['round'] + 1,
            'dealer' => $dealer,
            'phase' => 'play',
            'turn' => ($dealer + 1) % $count,
            'hands' => array_map(self::sortHand(...), array_chunk($deck, $size)),
            'trick' => [],
            'lastTrick' => null,
            'played' => [],
            'voids' => array_fill(0, $count, []),
            'taken' => array_fill(0, $count, 0),
        ];

        return new GameStep($state, [['type' => 'dealt', 'round' => $state['round'], 'dealer' => $state['players'][$dealer]]]);
    }

    /**
     * 32 kaarten, zeven tot en met aas. Met drie spelers zonder ruiten zeven en acht.
     *
     * @return list<string>
     */
    public static function deck(int $players): array
    {
        $deck = [];
        foreach (self::SUITS as $suit) {
            foreach (self::RANKS as $rank) {
                $deck[] = $suit . $rank;
            }
        }

        return $players === 3 ? array_values(array_diff($deck, ['D7', 'D8'])) : $deck;
    }

    /**
     * @param list<string> $hand
     * @return list<string>
     */
    private static function sortHand(array $hand): array
    {
        // Rood en zwart om en om, zodat de kleuren ook met een tweekleurig spel goed te zien zijn.
        usort($hand, static fn (string $a, string $b): int => [strpos('SHCD', $a[0]), self::rank($a)] <=> [strpos('SHCD', $b[0]), self::rank($b)]);

        return $hand;
    }

    /** @param list<string> $hand */
    private static function hasSuit(array $hand, string $suit): bool
    {
        return array_filter($hand, static fn (string $card): bool => $card[0] === $suit) !== [];
    }

    /**
     * @param array<string, mixed> $state
     * @param list<array{int, string}> $trick
     * @return list<array{seat: int, card: string}>
     */
    private static function publicTrick(array $state, array $trick): array
    {
        return array_map(static fn (array $played): array => ['seat' => $state['players'][$played[0]], 'card' => $played[1]], $trick);
    }
}
