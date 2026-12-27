<?php

declare(strict_types=1);

namespace Dg\Games;

use InvalidArgumentException;

/**
 * Stad en Kroon: kies elke ronde in het geheim een rol, verdien goud en bouw als eerste een volle stad.
 * Zie `docs/stad-en-kroon.md`.
 *
 * Staat (spelers zijn indexen in `players`):
 *  - `players` per speler `seat`, `gold`, `hand`, `city`
 *  - `deck` de stapel, bovenste kaart eerst; kaarten die weggaan komen onderop
 *  - `crown` wie de kroon heeft, `round`, `first` wie als eerste een volle stad had
 *  - `draft` tijdens het kiezen: `queue` met stappen `[speler, legt daarna een rol weg]`, `cards` de rollen
 *    die rondgaan, `closed` wat dicht weggelegd is, `dropping` als er nu weggelegd wordt
 *  - `open` rollen die deze ronde open weggelegd zijn
 *  - `roles` per speler de rollen van deze ronde, `passed` wat elke speler zag en doorgaf
 *  - `called` de rol die nu geroepen is, `revealed` rollen die al geroepen zijn met hun speler (of null)
 *  - `murdered`, `robbed` de genoemde rollen, `thief` wie er steelt
 *  - `turn` de beurt van de geroepen speler
 *  - `result` na afloop de punten per speler
 */
final class CityCrown implements EventedGame
{
    public const ASSASSIN = 1;
    public const THIEF = 2;
    public const MAGICIAN = 3;
    public const KING = 4;
    public const BISHOP = 5;
    public const MERCHANT = 6;
    public const ARCHITECT = 7;
    public const CONDOTTIERE = 8;

    /** De kleur waar een rol goud voor krijgt. */
    public const INCOME = [self::KING => 'yellow', self::BISHOP => 'blue', self::MERCHANT => 'green', self::CONDOTTIERE => 'red'];

    public function slug(): string
    {
        return 'stad-en-kroon';
    }

    public function minPlayers(): int
    {
        return 2;
    }

    public function maxPlayers(): int
    {
        return 7;
    }

    public function settingsSchema(): array
    {
        return [
            ['key' => 'cityPlan', 'type' => 'choice', 'default' => 'standard', 'choices' => ['standard', '7', '8']],
            ['key' => 'purple', 'type' => 'choice', 'default' => 'on', 'choices' => ['on', 'off']],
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
        if ($count < 2 || $count > 7) {
            throw new InvalidArgumentException('Stad en Kroon is voor twee tot zeven spelers.');
        }
        $settings = $this->normalizeSettings($settings);
        $deck = $rng->shuffle(CityCards::deck($settings['purple'] === 'on'));
        $players = [];
        foreach (array_values($seatNos) as $seat) {
            $players[] = ['seat' => $seat, 'gold' => 2, 'hand' => array_splice($deck, 0, 4), 'city' => []];
        }
        $state = [
            'settings' => $settings,
            'size' => $settings['cityPlan'] === 'standard' ? ($count <= 3 ? 8 : 7) : (int) $settings['cityPlan'],
            'players' => $players,
            'deck' => $deck,
            'crown' => $rng->int(0, $count - 1),
            'round' => 0,
            'first' => null,
            'draft' => null,
            'open' => [],
            'roles' => [],
            'passed' => [],
            'called' => 0,
            'revealed' => [],
            'murdered' => null,
            'robbed' => null,
            'thief' => null,
            'turn' => null,
            'result' => null,
        ];

        return $this->startRound($state, $rng, []);
    }

    /**
     * @param array<string, mixed> $state
     * @param list<array<string, mixed>> $events
     */
    private function startRound(array $state, Rng $rng, array $events): GameStep
    {
        $count = count($state['players']);
        $cards = $rng->shuffle(range(1, 8));
        $open = [];
        // De koning gaat nooit open weg.
        for ($i = [4 => 2, 5 => 1][$count] ?? 0; $i > 0; $i--) {
            $role = array_values(array_diff($cards, [self::KING]))[0];
            $open[] = $role;
            $cards = array_values(array_diff($cards, [$role]));
        }
        $closed = array_shift($cards);
        sort($cards);
        sort($open);

        $order = array_map(static fn (int $i): int => ($state['crown'] + $i) % $count, range(0, $count - 1));
        $queue = match ($count) {
            2 => [[$order[0], false], [$order[1], true], [$order[0], true], [$order[1], true]],
            3 => array_map(static fn (int $player): array => [$player, false], [...$order, ...$order]),
            default => array_map(static fn (int $player): array => [$player, false], $order),
        };

        return new GameStep([
            ...$state,
            'round' => $state['round'] + 1,
            'draft' => ['queue' => $queue, 'cards' => $cards, 'closed' => $closed, 'dropping' => false],
            'roles' => array_fill(0, $count, []),
            'passed' => array_fill(0, $count, []),
            'called' => 0,
            'revealed' => [],
            'murdered' => null,
            'robbed' => null,
            'thief' => null,
            'turn' => null,
            'open' => $open,
        ], [...$events, ['type' => 'roundStarted', 'round' => $state['round'] + 1, 'seat' => $state['players'][$state['crown']]['seat'], 'open' => $open]]);
    }

    public function activeSeats(array $state): array
    {
        $player = $state['draft']['queue'][0][0] ?? $state['turn']['player'] ?? null;

        return $player === null ? [] : [$state['players'][$player]['seat']];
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
        $type = $move['type'] ?? null;
        if ($state['draft'] !== null) {
            return $this->choose($state, $type, $move['role'] ?? null, $rng);
        }
        $turn = $state['turn'];
        if ($turn['drawn'] !== null) {
            return $type === 'keep' ? $this->keep($state, $move['cards'] ?? null) : throw new InvalidMove('Kies eerst welke kaart je houdt.');
        }

        return match ($type) {
            'gather' => $this->gather($state, $move['what'] ?? null),
            'build' => $this->build($state, $move['card'] ?? null),
            'income' => $this->income($state),
            'murder', 'steal' => $this->name($state, $type, $move['role'] ?? null),
            'swap' => $this->swap($state, $move['seat'] ?? null),
            'exchange' => $this->exchange($state, $move['cards'] ?? null),
            'destroy' => $this->destroy($state, $move['seat'] ?? null, $move['card'] ?? null, $rng),
            'workshop' => $this->workshop($state),
            'pawn' => $this->pawn($state, $move['card'] ?? null),
            'endTurn' => $turn['gathered'] ? $this->closeTurn($state, $rng, []) : throw new InvalidMove('Neem eerst goud of kaarten.'),
            default => throw new InvalidMove('Onbekende zet.'),
        };
    }

    // Rollen kiezen

    /** @param array<string, mixed> $state */
    private function choose(array $state, mixed $type, mixed $role, Rng $rng): GameStep
    {
        $draft = $state['draft'];
        [$player, $drops] = $draft['queue'][0];
        $cards = $this->draftCards($state);
        if ($type !== ($draft['dropping'] ? 'dropRole' : 'takeRole') || !in_array($role, $cards, true)) {
            throw new InvalidMove('Kies een van de rollen.');
        }
        $left = array_values(array_diff($cards, [$role]));
        if ($draft['dropping']) {
            // Wat je weglegt gaf je niet door.
            $state['passed'][$player] = array_values(array_diff($state['passed'][$player], [$role]));
        } else {
            $state['roles'][$player][] = $role;
            sort($state['roles'][$player]);
            $state['passed'][$player] = array_values(array_diff(array_unique([...$state['passed'][$player], ...$left]), [$role]));
            if ($drops && count($left) > 1) {
                $state['draft'] = [...$draft, 'cards' => $left, 'dropping' => true];

                return new GameStep($state, [['type' => 'chose', 'seat' => $state['players'][$player]['seat']]]);
            }
            if ($drops) {
                // De laatste kaart gaat vanzelf weg.
                $left = [];
            }
        }
        $queue = array_slice($draft['queue'], 1);
        $events = $draft['dropping'] ? [] : [['type' => 'chose', 'seat' => $state['players'][$player]['seat']]];
        if ($queue !== []) {
            $state['draft'] = [...$draft, 'queue' => $queue, 'cards' => $left, 'dropping' => false];

            return new GameStep($state, $events);
        }
        $state['draft'] = null;

        return $this->nextCall($state, $rng, $events);
    }

    /**
     * De rollen waaruit nu gekozen wordt. De zevende speler mag ook de rol nemen die dicht weggelegd is.
     *
     * @param array<string, mixed> $state
     * @return list<int>
     */
    private function draftCards(array $state): array
    {
        $draft = $state['draft'];
        $cards = $draft['cards'];
        if (count($state['players']) === 7 && count($draft['queue']) === 1) {
            $cards[] = $draft['closed'];
            sort($cards);
        }

        return $cards;
    }

    // Rollen roepen

    /**
     * Roept de volgende rol. Is die vermoord of van niemand, dan gaat het meteen verder.
     *
     * @param array<string, mixed> $state
     * @param list<array<string, mixed>> $events
     */
    private function nextCall(array $state, Rng $rng, array $events): GameStep
    {
        $state['turn'] = null;
        while ($state['called'] < 8) {
            $role = ++$state['called'];
            $player = $this->owner($state, $role);
            if ($role === $state['murdered']) {
                $state['revealed'][] = ['role' => $role, 'seat' => null];
                $events[] = ['type' => 'called', 'role' => $role, 'seat' => null, 'murdered' => true];
                continue;
            }
            $seat = $player === null ? null : $state['players'][$player]['seat'];
            $state['revealed'][] = ['role' => $role, 'seat' => $seat];
            $events[] = ['type' => 'called', 'role' => $role, 'seat' => $seat, 'murdered' => false];
            if ($player === null) {
                continue;
            }
            if ($role === $state['robbed']) {
                $gold = $state['players'][$player]['gold'];
                $state['players'][$player]['gold'] = 0;
                $state['players'][$state['thief']]['gold'] += $gold;
                $events[] = ['type' => 'robbed', 'seat' => $seat, 'by' => $state['players'][$state['thief']]['seat'], 'gold' => $gold];
            }
            if ($role === self::KING) {
                [$state, $events] = $this->crown($state, $player, $events);
            }
            $state['turn'] = [
                'player' => $player, 'role' => $role, 'gathered' => false, 'drawn' => null, 'keep' => 0, 'built' => 0,
                'income' => false, 'power' => false, 'workshop' => false, 'pawn' => false,
            ];

            return new GameStep($state, $events);
        }

        // Een vermoorde koning krijgt de kroon alsnog.
        if ($state['murdered'] === self::KING && ($king = $this->owner($state, self::KING)) !== null) {
            [$state, $events] = $this->crown($state, $king, $events);
        }

        return $state['first'] === null ? $this->startRound($state, $rng, $events) : $this->finish($state, $events);
    }

    /** @param array<string, mixed> $state */
    private function owner(array $state, int $role): ?int
    {
        foreach ($state['roles'] as $player => $roles) {
            if (in_array($role, $roles, true)) {
                return $player;
            }
        }

        return null;
    }

    /**
     * @param array<string, mixed> $state
     * @param list<array<string, mixed>> $events
     * @return array{array<string, mixed>, list<array<string, mixed>>}
     */
    private function crown(array $state, int $player, array $events): array
    {
        if ($state['crown'] !== $player) {
            $state['crown'] = $player;
            $events[] = ['type' => 'crowned', 'seat' => $state['players'][$player]['seat']];
        }

        return [$state, $events];
    }

    // Een beurt

    /** @param array<string, mixed> $state */
    private function gather(array $state, mixed $what): GameStep
    {
        $turn = $state['turn'];
        $player = $turn['player'];
        if ($turn['gathered']) {
            throw new InvalidMove('Je hebt al goud of kaarten genomen.');
        }
        $city = $state['players'][$player]['city'];
        $seat = $state['players'][$player]['seat'];
        if ($what === 'gold') {
            $state['players'][$player]['gold'] += 2;

            return $this->gathered($state, [['type' => 'tookGold', 'seat' => $seat, 'gold' => 2]]);
        }
        if ($what !== 'cards' || $state['deck'] === []) {
            throw new InvalidMove($what === 'cards' ? 'De stapel is leeg.' : 'Kies goud of kaarten.');
        }
        $drawn = array_splice($state['deck'], 0, in_array('sterrenwacht', $city, true) ? 3 : 2);
        $keep = in_array('boekenzaal', $city, true) ? 2 : 1;
        if (count($drawn) <= $keep) {
            array_push($state['players'][$player]['hand'], ...$drawn);

            return $this->gathered($state, [['type' => 'drew', 'seat' => $seat, 'count' => count($drawn)]]);
        }
        $state['turn'] = [...$turn, 'drawn' => $drawn, 'keep' => $keep];

        return new GameStep($state, []);
    }

    /** @param array<string, mixed> $state */
    private function keep(array $state, mixed $cards): GameStep
    {
        $turn = $state['turn'];
        $rest = $this->without($turn['drawn'], $cards);
        if ($rest === null || count($cards) !== $turn['keep']) {
            throw new InvalidMove('Kies welke kaart je houdt.');
        }
        array_push($state['players'][$turn['player']]['hand'], ...$cards);
        array_push($state['deck'], ...$rest);
        $state['turn'] = [...$turn, 'drawn' => null, 'keep' => 0];

        return $this->gathered($state, [['type' => 'drew', 'seat' => $state['players'][$turn['player']]['seat'], 'count' => count($cards)]]);
    }

    /**
     * Na goud of kaarten: de koopman krijgt 1 goud extra, de bouwmeester twee kaarten.
     *
     * @param array<string, mixed> $state
     * @param list<array<string, mixed>> $events
     */
    private function gathered(array $state, array $events): GameStep
    {
        $turn = $state['turn'];
        $player = $turn['player'];
        $seat = $state['players'][$player]['seat'];
        if ($turn['role'] === self::MERCHANT) {
            $state['players'][$player]['gold']++;
            $events[] = ['type' => 'tookGold', 'seat' => $seat, 'gold' => 1];
        }
        if ($turn['role'] === self::ARCHITECT && $state['deck'] !== []) {
            $extra = array_splice($state['deck'], 0, 2);
            array_push($state['players'][$player]['hand'], ...$extra);
            $events[] = ['type' => 'drew', 'seat' => $seat, 'count' => count($extra)];
        }
        $state['turn']['gathered'] = true;

        return new GameStep($state, $events);
    }

    /** @param array<string, mixed> $state */
    private function build(array $state, mixed $card): GameStep
    {
        $turn = $state['turn'];
        $me = $state['players'][$turn['player']];
        $refused = is_string($card) ? $this->whyNotBuild($state, $card) : 'Kies een gebouw.';
        if ($refused !== null) {
            throw new InvalidMove($refused);
        }
        $me['gold'] -= CityCards::price($card);
        $me['hand'] = $this->without($me['hand'], [$card]);
        $me['city'][] = $card;
        $state['players'][$turn['player']] = $me;
        $state['turn']['built']++;
        $events = [['type' => 'built', 'seat' => $me['seat'], 'card' => $card]];
        if ($state['first'] === null && count($me['city']) >= $state['size']) {
            $state['first'] = $turn['player'];
            $events[] = ['type' => 'cityComplete', 'seat' => $me['seat']];
        }

        return new GameStep($state, $events);
    }

    /** @param array<string, mixed> $state */
    private function whyNotBuild(array $state, string $card): ?string
    {
        $turn = $state['turn'];
        $me = $state['players'][$turn['player']];

        return match (true) {
            !in_array($card, $me['hand'], true) => 'Die kaart heb je niet.',
            !$turn['gathered'] => 'Neem eerst goud of kaarten.',
            $turn['built'] >= ($turn['role'] === self::ARCHITECT ? 3 : 1) => 'Je mag deze beurt niets meer bouwen.',
            in_array($card, $me['city'], true) => 'Dat gebouw staat al in je stad.',
            CityCards::price($card) > $me['gold'] => 'Je hebt niet genoeg goud.',
            default => null,
        };
    }

    /**
     * Hoeveel goud de rol nu oplevert voor gebouwen, of null als de rol dat niet doet.
     *
     * @param array<string, mixed> $state
     */
    private function incomeOf(array $state): ?int
    {
        $turn = $state['turn'];
        $color = self::INCOME[$turn['role']] ?? null;

        return $color === null || $turn['income'] ? null : count(array_filter(
            $state['players'][$turn['player']]['city'],
            static fn (string $card): bool => CityCards::color($card) === $color,
        ));
    }

    /** @param array<string, mixed> $state */
    private function income(array $state): GameStep
    {
        $gold = $this->incomeOf($state);
        if ($gold === null || $gold === 0) {
            throw new InvalidMove('Je krijgt nu geen goud voor je gebouwen.');
        }
        $player = $state['turn']['player'];
        $state['players'][$player]['gold'] += $gold;
        $state['turn']['income'] = true;

        return new GameStep($state, [['type' => 'tookGold', 'seat' => $state['players'][$player]['seat'], 'gold' => $gold]]);
    }

    /**
     * Sluit de beurt af. Goud voor je gebouwen dat je nog niet pakte, krijg je alsnog.
     *
     * @param array<string, mixed> $state
     * @param list<array<string, mixed>> $events
     */
    private function closeTurn(array $state, Rng $rng, array $events): GameStep
    {
        if (($this->incomeOf($state) ?? 0) > 0) {
            $step = $this->income($state);
            [$state, $events] = [$step->state, [...$events, ...$step->events]];
        }

        return $this->nextCall($state, $rng, $events);
    }

    /** @param array<string, mixed> $state */
    private function requirePower(array $state, int $role): void
    {
        if ($state['turn']['role'] !== $role || $state['turn']['power']) {
            throw new InvalidMove('Dat kan nu niet.');
        }
    }

    /**
     * Welke rollen de moordenaar of dief mag noemen. Je eigen rollen (bij twee of drie spelers) niet.
     *
     * @param array<string, mixed> $state
     * @return list<int>
     */
    private function nameable(array $state): array
    {
        $turn = $state['turn'];
        if ($turn['power'] || !in_array($turn['role'], [self::ASSASSIN, self::THIEF], true)) {
            return [];
        }

        return array_values(array_diff(range($turn['role'] + 1, 8), $state['roles'][$turn['player']], [$state['murdered']]));
    }

    /** @param array<string, mixed> $state */
    private function name(array $state, string $type, mixed $role): GameStep
    {
        $this->requirePower($state, $type === 'murder' ? self::ASSASSIN : self::THIEF);
        if (!in_array($role, $this->nameable($state), true)) {
            throw new InvalidMove('Die rol kun je niet noemen.');
        }
        $player = $state['turn']['player'];
        $state['turn']['power'] = true;
        if ($type === 'murder') {
            $state['murdered'] = $role;
        } else {
            $state['robbed'] = $role;
            $state['thief'] = $player;
        }

        return new GameStep($state, [['type' => $type === 'murder' ? 'murder' : 'steal', 'seat' => $state['players'][$player]['seat'], 'role' => $role]]);
    }

    /** @param array<string, mixed> $state */
    private function swap(array $state, mixed $seat): GameStep
    {
        $this->requirePower($state, self::MAGICIAN);
        $player = $state['turn']['player'];
        $other = array_search($seat, array_column($state['players'], 'seat'), true);
        if ($other === false || $other === $player) {
            throw new InvalidMove('Kies een andere speler.');
        }
        [$state['players'][$player]['hand'], $state['players'][$other]['hand']] = [$state['players'][$other]['hand'], $state['players'][$player]['hand']];
        $state['turn']['power'] = true;

        return new GameStep($state, [['type' => 'swapped', 'seat' => $state['players'][$player]['seat'], 'with' => $seat]]);
    }

    /** @param array<string, mixed> $state */
    private function exchange(array $state, mixed $cards): GameStep
    {
        $this->requirePower($state, self::MAGICIAN);
        $player = $state['turn']['player'];
        $rest = $this->without($state['players'][$player]['hand'], $cards);
        if ($rest === null || $cards === []) {
            throw new InvalidMove('Kies kaarten uit je hand.');
        }
        $count = min(count($cards), count($state['deck']));
        $state['players'][$player]['hand'] = [...$rest, ...array_splice($state['deck'], 0, count($cards))];
        array_push($state['deck'], ...$cards);
        if ($count < count($cards)) {
            // Een bijna lege stapel: vul aan met wat er net onder ging.
            array_push($state['players'][$player]['hand'], ...array_splice($state['deck'], 0, count($cards) - $count));
        }
        $state['turn']['power'] = true;

        return new GameStep($state, [['type' => 'exchanged', 'seat' => $state['players'][$player]['seat'], 'count' => count($cards)]]);
    }

    /**
     * Wat de condottiere mag slopen: per plaats de gebouwen. Slopen sluit de beurt af.
     *
     * @param array<string, mixed> $state
     * @return array<int, list<string>>
     */
    private function destroyable(array $state): array
    {
        $turn = $state['turn'];
        $targets = [];
        if ($turn['role'] !== self::CONDOTTIERE || !$turn['gathered']) {
            return [];
        }
        $gold = $state['players'][$turn['player']]['gold'];
        $safe = $state['murdered'] === self::BISHOP ? null : $this->owner($state, self::BISHOP);
        foreach ($state['players'] as $i => $player) {
            if ($i === $turn['player'] || $i === $safe || count($player['city']) >= $state['size']) {
                continue;
            }
            $cards = array_values(array_filter($player['city'], static fn (string $card): bool => $card !== 'vesting' && CityCards::price($card) - 1 <= $gold));
            if ($cards !== []) {
                $targets[$player['seat']] = $cards;
            }
        }

        return $targets;
    }

    /** @param array<string, mixed> $state */
    private function destroy(array $state, mixed $seat, mixed $card, Rng $rng): GameStep
    {
        if (!is_int($seat) || !is_string($card) || !in_array($card, $this->destroyable($state)[$seat] ?? [], true)) {
            throw new InvalidMove('Dat gebouw kun je niet slopen.');
        }
        $player = $state['turn']['player'];
        $target = array_search($seat, array_column($state['players'], 'seat'), true);
        $state['players'][$player]['gold'] -= CityCards::price($card) - 1;
        $state['players'][$target]['city'] = $this->without($state['players'][$target]['city'], [$card]);
        $state['deck'][] = $card;

        return $this->closeTurn($state, $rng, [['type' => 'destroyed', 'seat' => $state['players'][$player]['seat'], 'from' => $seat, 'card' => $card]]);
    }

    /** @param array<string, mixed> $state */
    private function canUseWorkshop(array $state): bool
    {
        $me = $state['players'][$state['turn']['player']];

        return !$state['turn']['workshop'] && $me['gold'] >= 2 && $state['deck'] !== [] && in_array('werkplaats', $me['city'], true);
    }

    /** @param array<string, mixed> $state */
    private function workshop(array $state): GameStep
    {
        if (!$this->canUseWorkshop($state)) {
            throw new InvalidMove('De werkplaats kun je nu niet gebruiken.');
        }
        $player = $state['turn']['player'];
        $cards = array_splice($state['deck'], 0, 2);
        $state['players'][$player]['gold'] -= 2;
        array_push($state['players'][$player]['hand'], ...$cards);
        $state['turn']['workshop'] = true;

        return new GameStep($state, [['type' => 'workshop', 'seat' => $state['players'][$player]['seat'], 'count' => count($cards)]]);
    }

    /** @param array<string, mixed> $state */
    private function canPawn(array $state): bool
    {
        $me = $state['players'][$state['turn']['player']];

        return !$state['turn']['pawn'] && $me['hand'] !== [] && in_array('pandjeshuis', $me['city'], true);
    }

    /** @param array<string, mixed> $state */
    private function pawn(array $state, mixed $card): GameStep
    {
        $player = $state['turn']['player'];
        $rest = $this->without($state['players'][$player]['hand'], [$card]);
        if (!$this->canPawn($state) || $rest === null) {
            throw new InvalidMove('Het pandjeshuis kun je nu niet gebruiken.');
        }
        $state['players'][$player]['hand'] = $rest;
        $state['players'][$player]['gold']++;
        $state['deck'][] = $card;
        $state['turn']['pawn'] = true;

        return new GameStep($state, [['type' => 'pawned', 'seat' => $state['players'][$player]['seat']]]);
    }

    /**
     * Haalt deze kaarten uit de lijst, of null als ze er niet allemaal in zitten.
     *
     * @param list<string> $from
     * @return list<string>|null
     */
    private function without(array $from, mixed $cards): ?array
    {
        if (!is_array($cards) || !array_is_list($cards)) {
            return null;
        }
        foreach ($cards as $card) {
            $at = is_string($card) ? array_search($card, $from, true) : false;
            if ($at === false) {
                return null;
            }
            unset($from[$at]);
        }

        return array_values($from);
    }

    // Het einde

    /**
     * @param array<string, mixed> $state
     * @param list<array<string, mixed>> $events
     */
    private function finish(array $state, array $events): GameStep
    {
        $scores = [];
        foreach ($state['players'] as $i => $player) {
            $scores[] = ['seat' => $player['seat'], 'gold' => $player['gold'], ...CityCards::points($player['city'], $player['gold'], $state['size'], $state['first'] === $i)];
        }
        // Gelijk: de waarde van de gebouwen beslist, dan het goud.
        $rank = static fn (array $score): array => [$score['total'], $score['buildings'], $score['gold']];
        $best = max(array_map($rank, $scores));
        $state['result'] = [
            'scores' => $scores,
            'winners' => array_values(array_column(array_filter($scores, static fn (array $score): bool => $rank($score) === $best), 'seat')),
        ];

        return new GameStep($state, [...$events, ['type' => 'ended', ...$state['result']]]);
    }

    public function outcome(array $state): ?array
    {
        return $state['result'] === null ? null : ['winners' => $state['result']['winners']];
    }

    public function view(array $state, int $seatNo): array
    {
        $me = array_search($seatNo, array_column($state['players'], 'seat'), true);
        $active = $this->activeSeats($state)[0] ?? null;
        $mine = $me !== false && $active === $seatNo;
        $turn = $state['turn'];
        $options = null;
        if ($mine && $turn !== null) {
            $hand = array_values(array_unique($state['players'][$me]['hand']));
            $options = [
                'gather' => !$turn['gathered'] && $turn['drawn'] === null,
                'cards' => $state['deck'] !== [],
                'drawn' => $turn['drawn'],
                'keep' => $turn['keep'],
                'build' => $turn['drawn'] === null ? array_values(array_filter($hand, fn (string $card): bool => $this->whyNotBuild($state, $card) === null)) : [],
                'buildsLeft' => ($turn['role'] === self::ARCHITECT ? 3 : 1) - $turn['built'],
                'income' => $this->incomeOf($state) ?? 0,
                'name' => $this->nameable($state),
                'magic' => $turn['role'] === self::MAGICIAN && !$turn['power'],
                'destroy' => (object) ($turn['drawn'] === null ? $this->destroyable($state) : []),
                'workshop' => $this->canUseWorkshop($state),
                'pawn' => $this->canPawn($state),
                'end' => $turn['gathered'],
            ];
        }

        return [
            'settings' => $state['settings'],
            'size' => $state['size'],
            'round' => $state['round'],
            'crownSeat' => $state['players'][$state['crown']]['seat'],
            'firstSeat' => $state['first'] === null ? null : $state['players'][$state['first']]['seat'],
            'deck' => count($state['deck']),
            'activeSeat' => $active,
            'players' => array_map(fn (array $player, int $i): array => [
                'seat' => $player['seat'],
                'gold' => $player['gold'],
                'cards' => count($player['hand']),
                'city' => $player['city'],
                'points' => CityCards::points($player['city'], $player['gold'], $state['size'], $state['first'] === $i)['total'],
                // Rollen die al geroepen zijn, en hoeveel de speler er nog dicht heeft.
                'roles' => array_values(array_column(array_filter($state['revealed'], static fn (array $call): bool => $call['seat'] === $player['seat']), 'role')),
                'chosen' => count($state['roles'][$i] ?? []),
            ], $state['players'], array_keys($state['players'])),
            'hand' => $me === false ? [] : $state['players'][$me]['hand'],
            'myRoles' => $me === false ? [] : $state['roles'][$me],
            'passed' => $me === false ? [] : $state['passed'][$me],
            'draft' => $state['draft'] === null ? null : [
                'left' => count($state['draft']['cards']),
                'dropping' => $state['draft']['dropping'],
                'choices' => $mine ? $this->draftCards($state) : [],
            ],
            'open' => $state['open'],
            'called' => $state['called'],
            'role' => $turn['role'] ?? null,
            'murdered' => $state['murdered'],
            'robbed' => $state['robbed'],
            'revealed' => $state['revealed'],
            'options' => $options,
            'result' => $state['result'],
        ];
    }

    public function botMove(array $state, int $seatNo, int $level, Rng $rng): array
    {
        // De bot krijgt precies te zien wat een mens op die plaats ziet.
        return (new CityBot($level))->move($this->view($state, $seatNo), $seatNo, $rng);
    }
}
