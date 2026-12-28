<?php

declare(strict_types=1);

namespace Dg\Games;

use InvalidArgumentException;

/**
 * Magic: The Gathering, Commander. De spelregels draaien niet hier maar op de spelcomputer (Forge, zie
 * docs/commander.md). Deze klasse regelt de deckkeuze, bewaart per speler de kijk op het spel die de
 * spelcomputer stuurt, en zet acties van spelers in een wachtrij die de spelcomputer ophaalt.
 *
 * Verloop (`phase`): `decks` (iedereen kiest een deck), `waiting` (de spelcomputer zet het spel klaar),
 * `playing` en `over`.
 */
final class Commander implements RealTimeGame
{
    /** Zoveel acties mag een speler hooguit klaar hebben staan. */
    private const MAX_QUEUED = 20;

    /** Wat een speler bij een kaart, speler of knop kan doen. */
    private const ACTIONS = ['ok', 'cancel', 'card', 'player', 'stack', 'mana', 'attackall', 'undo', 'endturn', 'stops', 'concede'];

    public function slug(): string
    {
        return 'commander';
    }

    public function minPlayers(): int
    {
        return 2;
    }

    public function maxPlayers(): int
    {
        return 4;
    }

    public function settingsSchema(): array
    {
        return [
            ['key' => 'decks', 'type' => 'choice', 'default' => 'toernooi', 'choices' => ['toernooi', 'kant-en-klaar', 'alles']],
        ];
    }

    public function normalizeSettings(array $settings): array
    {
        $decks = $settings['decks'] ?? 'toernooi';
        if (!in_array($decks, ['toernooi', 'kant-en-klaar', 'alles'], true)) {
            throw new InvalidArgumentException('Ongeldige keuze voor de decks.');
        }

        return ['decks' => $decks];
    }

    public function start(array $seatNos, array $settings, Rng $rng): array
    {
        $key = '';
        for ($i = 0; $i < 16; $i++) {
            $key .= dechex($rng->int(0, 15));
        }

        return [
            // Herkent dit ene potje; na een rematch is het een ander.
            'key' => $key,
            'phase' => 'decks',
            'pool' => $settings['decks'],
            'seats' => array_values($seatNos),
            'decks' => [],
            'queue' => [],
            'nextId' => 1,
            'views' => [],
            'winners' => null,
            'problem' => null,
        ];
    }

    public function startStep(array $seatNos, array $settings, Rng $rng, int $nowMs): GameStep
    {
        return new GameStep($this->start($seatNos, $settings, $rng));
    }

    public function view(array $state, int $seatNo): array
    {
        return [
            'phase' => $state['phase'],
            'pool' => $state['pool'],
            'chosen' => array_values(array_filter($state['seats'], static fn (int $no): bool => isset($state['decks'][$no]))),
            'myDeck' => $state['decks'][$seatNo] ?? null,
            'problem' => $state['problem'],
            // Acties die de spelcomputer nog niet heeft opgehaald.
            'pending' => count(array_filter($state['queue'], static fn (array $item): bool => $item['seat'] === $seatNo)),
            'table' => $state['views'][$seatNo] ?? null,
        ];
    }

    public function viewAt(array $state, int $seatNo, int $nowMs): array
    {
        return $this->view($state, $seatNo);
    }

    public function activeSeats(array $state): array
    {
        return array_values(array_filter($state['seats'], static function (int $no) use ($state): bool {
            return match ($state['phase']) {
                'decks' => !isset($state['decks'][$no]),
                'playing' => isset($state['views'][$no]['ask']) || ($state['views'][$no]['input']['mine'] ?? false) === true,
                default => false,
            };
        }));
    }

    public function isFreeMove(array $state, array $move): bool
    {
        // De spelcomputer weet wie wat mag; hier kijken we alleen of de vorm klopt.
        return true;
    }

    public function apply(array $state, int $seatNo, array $move, Rng $rng): array
    {
        if (!in_array($seatNo, $state['seats'], true)) {
            throw new InvalidMove('Je speelt niet mee.');
        }

        return match ($move['type'] ?? null) {
            'deck' => $this->chooseDeck($state, $seatNo, $move['deck'] ?? null),
            'act' => $this->enqueue($state, $seatNo, $move),
            default => throw new InvalidMove('Deze zet bestaat niet.'),
        };
    }

    public function applyStep(array $state, int $seatNo, array $move, Rng $rng, int $nowMs): GameStep
    {
        return new GameStep($this->apply($state, $seatNo, $move, $rng));
    }

    public function outcome(array $state): ?array
    {
        return $state['phase'] === 'over' ? ['winners' => $state['winners'] ?? []] : null;
    }

    public function botMove(array $state, int $seatNo, int $level, Rng $rng): array
    {
        // Een bot krijgt van de spelcomputer een willekeurig deck; daarna speelt die hem zelf.
        return ['type' => 'deck', 'deck' => 0];
    }

    public function pollMs(array $state): int
    {
        // Ligt er een actie klaar, dan komt het antwoord van de spelcomputer meestal binnen een halve seconde.
        return $state['queue'] !== [] ? 350 : ($state['phase'] === 'playing' ? 700 : 1500);
    }

    public function isDue(array $state, array $bots, array $silentMs, int $nowMs): bool
    {
        return $state['phase'] === 'decks' && array_diff_key($bots, $state['decks']) !== [];
    }

    public function tick(array $state, array $bots, array $silentMs, Rng $rng, int $nowMs): GameStep
    {
        foreach (array_keys($bots) as $seatNo) {
            if ($state['phase'] === 'decks' && !isset($state['decks'][$seatNo])) {
                $state = $this->chooseDeck($state, $seatNo, 0);
            }
        }

        return new GameStep($state);
    }

    // --- Voor de spelcomputer ---------------------------------------------------------------

    /**
     * Verwerkt wat de spelcomputer meldt: nieuwe standen, opgehaalde acties, de uitslag of een storing.
     *
     * @param array<string, mixed> $state
     * @param array<string, mixed> $report
     * @return array<string, mixed>
     */
    public function report(array $state, array $report): array
    {
        if ($state['phase'] === 'over' || $state['phase'] === 'decks') {
            return $state;
        }
        $taken = is_int($report['taken'] ?? null) ? $report['taken'] : 0;
        $state['queue'] = array_values(array_filter($state['queue'], static fn (array $item): bool => $item['id'] > $taken));

        foreach (is_array($report['views'] ?? null) ? $report['views'] : [] as $seatNo => $view) {
            if (in_array((int) $seatNo, $state['seats'], true) && is_array($view)) {
                $state['views'][(int) $seatNo] = $view;
                $state['phase'] = 'playing';
            }
        }
        if (is_string($report['problem'] ?? null)) {
            $state['problem'] = mb_substr($report['problem'], 0, 200);
        }
        if (is_array($report['winners'] ?? null)) {
            $state['phase'] = 'over';
            $state['queue'] = [];
            $state['winners'] = array_values(array_intersect($state['seats'], $report['winners']));
        }

        return $state;
    }

    /**
     * @param array<string, mixed> $state
     * @return array<string, mixed>
     */
    private function chooseDeck(array $state, int $seatNo, mixed $deck): array
    {
        if ($state['phase'] !== 'decks') {
            throw new InvalidMove('Het spel is al begonnen.');
        }
        if (!is_int($deck) || $deck < 0) {
            throw new InvalidMove('Dit deck bestaat niet.');
        }
        $state['decks'][$seatNo] = $deck;
        if (count($state['decks']) === count($state['seats'])) {
            $state['phase'] = 'waiting';
        }

        return $state;
    }

    /**
     * @param array<string, mixed> $state
     * @param array<string, mixed> $move
     * @return array<string, mixed>
     */
    private function enqueue(array $state, int $seatNo, array $move): array
    {
        if ($state['phase'] !== 'playing') {
            throw new InvalidMove('Het spel is nog niet begonnen.');
        }
        $mine = array_filter($state['queue'], static fn (array $item): bool => $item['seat'] === $seatNo);
        if (count($mine) >= self::MAX_QUEUED) {
            throw new InvalidMove('De spelcomputer is nog bezig met je vorige acties.');
        }
        $state['queue'][] = ['id' => $state['nextId']++, 'seat' => $seatNo, 'act' => $this->action($move)];

        return $state;
    }

    /**
     * Neemt alleen bekende velden over, met het juiste type.
     *
     * @param array<string, mixed> $move
     * @return array<string, mixed>
     */
    private function action(array $move): array
    {
        $act = [];
        foreach (['ask', 'id', 'step', 'number'] as $key) {
            if (is_int($move[$key] ?? null)) {
                $act[$key] = $move[$key];
            }
        }
        foreach (['yes', 'full'] as $key) {
            if (is_bool($move[$key] ?? null)) {
                $act[$key] = $move[$key];
            }
        }
        if (is_string($move['name'] ?? null)) {
            $act['name'] = mb_substr(trim($move['name']), 0, 200);
        }
        foreach (['pick', 'amounts'] as $key) {
            if (is_array($move[$key] ?? null)) {
                $act[$key] = array_slice(array_values(array_filter($move[$key], 'is_int')), 0, 500);
            }
        }
        if (isset($act['ask'])) {
            return $act;
        }
        if (!in_array($move['do'] ?? null, self::ACTIONS, true)) {
            throw new InvalidMove('Deze zet bestaat niet.');
        }
        if (in_array($move['do'], ['card', 'player', 'stack', 'mana'], true) && !isset($act['id'])) {
            throw new InvalidMove('Kies eerst een kaart of speler.');
        }
        if ($move['do'] === 'stops' && !isset($act['full'])) {
            throw new InvalidMove('Deze zet bestaat niet.');
        }

        return ['do' => $move['do']] + $act;
    }
}
