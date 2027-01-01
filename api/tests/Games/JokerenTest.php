<?php

declare(strict_types=1);

namespace Dg\Tests\Games;

use Dg\Games\Game;
use Dg\Games\GameStep;
use Dg\Games\InvalidMove;
use Dg\Games\Jokeren;
use Dg\Games\JokerMelds;

final class JokerenTest extends GameContractTestCase
{
    protected function game(): Game
    {
        return new Jokeren();
    }

    /**
     * Een ronde waarin speler 0 moet neerleggen of weggooien, met de opgegeven velden.
     *
     * @param array<string, mixed> $changes
     * @param array<string, string> $settings
     * @return array<string, mixed>
     */
    private function state(array $changes = [], array $settings = []): array
    {
        $game = new Jokeren();
        $state = $game->start([0, 1], $game->normalizeSettings($settings), $this->rng());

        return [...$state, 'turn' => 0, 'starter' => 0, 'phase' => 'play', 'pile' => ['C9'], ...$changes];
    }

    /** @param array<string, mixed> $state */
    private function step(array $state, array $move): GameStep
    {
        return (new Jokeren())->applyStep($state, 0, $move, $this->rng(), 0);
    }

    /** @param array<string, mixed> $state */
    private function assertRefused(array $state, array $move, string $text = ''): void
    {
        try {
            $this->step($state, $move);
        } catch (InvalidMove $error) {
            $this->assertStringContainsString($text, $error->getMessage());

            return;
        }
        $this->fail('Deze zet had geweigerd moeten worden: ' . json_encode($move));
    }

    /** @return array<string, mixed> een combinatie op tafel */
    private function laid(int $id, string ...$cards): array
    {
        return ['id' => $id, 'seat' => 1, ...JokerMelds::make($cards) ?? []];
    }

    public function testDealsThirteenCardsAndOneOpenCard(): void
    {
        $step = (new Jokeren())->startStep([1, 3, 5], (new Jokeren())->normalizeSettings([]), $this->rng(), 0);
        $this->assertSame([13, 13, 13], array_map(count(...), $step->state['hands']));
        $this->assertCount(1, $step->state['pile']);
        $this->assertCount(108 - 40, $step->state['stock']);
        $this->assertSame('dealt', $step->events[0]['type']);
        $this->assertStringNotContainsString('hands', json_encode($step->events) ?: '');
    }

    public function testSets(): void
    {
        $this->assertSame('set', JokerMelds::make(['S7', 'H7', 'D7'])['type'] ?? null);
        $this->assertSame('set', JokerMelds::make(['S7', 'H7', 'XX'])['type'] ?? null);
        $this->assertNull(JokerMelds::make(['S7', 'S7', 'D7']), 'Elke kleur hooguit een keer.');
        $this->assertNull(JokerMelds::make(['S7', 'H7']));
        $this->assertNull(JokerMelds::make(['S7', 'XX', 'XX']));
        $this->assertNull(JokerMelds::make(['S7', 'H7', 'XX', 'XX']), 'Altijd meer echte kaarten dan jokers.');
        $this->assertNull(JokerMelds::make(['S7', 'H7', 'D7', 'C7', 'XX']));
        $this->assertNull(JokerMelds::make(['S7', 'H7', 'D8']));
    }

    public function testRunsPutJokersInTheirPlace(): void
    {
        $this->assertSame(['type' => 'run', 'cards' => ['H5', 'H6', 'H7'], 'suit' => 'H', 'start' => 5], JokerMelds::make(['H7', 'H5', 'H6']));
        $this->assertSame(['H5', 'XX', 'H7'], JokerMelds::make(['H7', 'H5', 'XX'])['cards'] ?? null);
        $this->assertSame(['H5', 'H6', 'XX'], JokerMelds::make(['XX', 'H5', 'H6'])['cards'] ?? null);
        $this->assertSame(['XX', 'HK', 'HA'], JokerMelds::make(['HA', 'HK', 'XX'])['cards'] ?? null);
        $this->assertSame(1, JokerMelds::make(['HA', 'H2', 'H3'])['start'] ?? null);
        $this->assertSame(12, JokerMelds::make(['HA', 'HK', 'HQ'])['start'] ?? null);
        $this->assertNull(JokerMelds::make(['HK', 'HA', 'H2']), 'Een straatje loopt niet rond.');
        $this->assertNull(JokerMelds::make(['H5', 'H6', 'S7']));
        $this->assertNull(JokerMelds::make(['H5', 'H5', 'H6']));
        $this->assertNull(JokerMelds::make(['H5', 'H8', 'XX']));
    }

    public function testPoints(): void
    {
        $points = static fn (string ...$cards): int => JokerMelds::points(JokerMelds::make($cards) ?? []);
        $this->assertSame(40, $points('HT', 'HJ', 'HQ', 'HK'));
        $this->assertSame(40, $points('HT', 'XX', 'HQ', 'HK'), 'Een joker telt als de kaart waar hij voor staat.');
        $this->assertSame(31, $points('HQ', 'HK', 'HA'));
        $this->assertSame(6, $points('HA', 'H2', 'H3'));
        $this->assertSame(33, $points('HA', 'SA', 'XX'));
    }

    public function testAddingAndSwapping(): void
    {
        $run = JokerMelds::make(['H5', 'XX', 'H7']) ?? [];
        $this->assertSame(['H5', 'XX', 'H7', 'H8'], JokerMelds::add($run, ['H8'])['cards'] ?? null);
        $this->assertSame(['H3', 'H4', 'H5', 'XX', 'H7'], JokerMelds::add($run, ['H3', 'H4'])['cards'] ?? null);
        $this->assertNull(JokerMelds::add($run, ['H6']), 'Daar ligt de joker al.');
        $this->assertNull(JokerMelds::add($run, ['H9']));
        $this->assertNull(JokerMelds::add($run, ['XX']), 'Twee echte en twee jokers.');
        $this->assertSame(['H5', 'H6', 'H7'], JokerMelds::swap($run, 'H6')['cards'] ?? null);
        $this->assertNull(JokerMelds::swap($run, 'S6'));
        $this->assertSame(['HJ', 'HQ', 'HK', 'HA'], JokerMelds::add(JokerMelds::make(['HJ', 'HQ', 'HK']) ?? [], ['HA'])['cards'] ?? null);

        $set = JokerMelds::make(['H5', 'S5', 'XX']) ?? [];
        $this->assertSame(['H5', 'S5', 'C5'], JokerMelds::swap($set, 'C5')['cards'] ?? null);
        $this->assertNull(JokerMelds::swap($set, 'H5'), 'Die kleur ligt er al.');
        $this->assertNotNull(JokerMelds::add($set, ['D5']));
    }

    public function testOpeningNeedsFortyPointsInOneSuit(): void
    {
        $state = $this->state(['hands' => [['HT', 'HJ', 'HQ', 'HK', 'S5', 'H5', 'D5', 'C2', 'C3'], ['S9']]]);
        // 30 in harten plus een setje is niet genoeg, ook al is het samen meer dan 40.
        $this->assertRefused($state, ['type' => 'meld', 'groups' => [['HT', 'HJ', 'HQ'], ['S5', 'H5', 'D5']]], 'van een kleur');
        $step = $this->step($state, ['type' => 'meld', 'groups' => [['HT', 'HJ', 'HQ', 'HK'], ['S5', 'H5', 'D5']]]);
        $this->assertTrue($step->state['opened'][0]);
        $this->assertSame([0, 1], array_column($step->state['melds'], 'id'));
        $this->assertSame(['C2', 'C3'], $step->state['hands'][0]);

        // Twee straatjes van dezelfde kleur tellen samen; van twee kleuren niet.
        $this->assertTrue(Jokeren::meets('suit40', [JokerMelds::make(['H5', 'H6', 'H7']), JokerMelds::make(['HT', 'HJ', 'HQ'])], 3));
        $this->assertFalse(Jokeren::meets('suit40', [JokerMelds::make(['S5', 'S6', 'S7']), JokerMelds::make(['HT', 'HJ', 'HQ'])], 3));
        $this->assertFalse(Jokeren::meets('suit40', [JokerMelds::make(['SA', 'HA', 'DA', 'CA'])], 3));
    }

    public function testOtherOpenings(): void
    {
        $aces = JokerMelds::make(['SA', 'HA', 'DA', 'CA']);
        $low = JokerMelds::make(['H2', 'H3', 'H4', 'H5']);
        $this->assertTrue(Jokeren::meets('any40', [$aces], 3));
        $this->assertFalse(Jokeren::meets('any40', [$low], 3));
        $this->assertTrue(Jokeren::meets('any30', [$low, JokerMelds::make(['S6', 'H6', 'D6'])], 3));
        $this->assertTrue(Jokeren::meets('free', [$low], 3));
        $this->assertTrue(Jokeren::meets('run4', [$low], 3));
        $this->assertFalse(Jokeren::meets('run4', [$aces], 3));
        $this->assertFalse(Jokeren::meets('run5', [$low], 3));
        $this->assertTrue(Jokeren::meets('all', [$low], 1));
        $this->assertFalse(Jokeren::meets('all', [$low], 2));
        $contract = static fn (int $round): string => Jokeren::requirement(['settings' => ['opening' => 'contract'], 'round' => $round]);
        $this->assertSame(['free', 'any40', 'run4', 'run5', 'all', 'free'], array_map($contract, range(1, 6)));
    }

    public function testLayingOnOthersAndSwappingOnlyAfterOpening(): void
    {
        $state = $this->state([
            'hands' => [['H6', 'H8', 'C2', 'C3'], ['S9']],
            'melds' => [$this->laid(0, 'H5', 'XX', 'H7')],
        ]);
        $add = ['type' => 'add', 'meld' => 0, 'cards' => ['H8']];
        $swap = ['type' => 'swap', 'meld' => 0, 'card' => 'H6'];
        $this->assertRefused($state, $add, 'nog niet op tafel');
        $this->assertRefused($state, $swap, 'nog niet op tafel');

        $open = [...$state, 'opened' => [true, true]];
        $this->assertSame(['H5', 'XX', 'H7', 'H8'], $this->step($open, $add)->state['melds'][0]['cards']);
        $swapped = $this->step($open, $swap)->state;
        $this->assertSame(['H5', 'H6', 'H7'], $swapped['melds'][0]['cards']);
        $this->assertSame(1, $swapped['melds'][0]['seat'], 'De combinatie blijft van wie hem legde.');
        $this->assertSame(['H8', 'C2', 'C3', 'XX'], $swapped['hands'][0]);
        $this->assertRefused([...$open, 'settings' => [...$open['settings'], 'swap' => 'off']], $swap, 'staat uit');
        $this->assertRefused($open, ['type' => 'add', 'meld' => 3, 'cards' => ['H8']], 'Kies een combinatie');
        $this->assertRefused($open, ['type' => 'add', 'meld' => 0, 'cards' => ['C2']], 'passen daar niet');
        $this->assertRefused($open, ['type' => 'add', 'meld' => 0, 'cards' => ['S8']], 'heb je niet');
    }

    public function testTakingFromThePile(): void
    {
        $state = $this->state(['phase' => 'draw', 'pile' => ['S2', 'C9'], 'hands' => [['H2', 'H3'], ['S9']]]);
        $taken = $this->step($state, ['type' => 'takePile'])->state;
        $this->assertSame(['S2'], $taken['pile'], 'Alleen de bovenste kaart.');
        $this->assertSame(['H2', 'H3', 'C9'], $taken['hands'][0]);
        $this->assertRefused($taken, ['type' => 'discard', 'card' => 'C9'], 'niet meteen weer');
        $this->assertSame('draw', $this->step($taken, ['type' => 'discard', 'card' => 'H2'])->state['phase']);
        // Heb je er nog een, of is het je laatste kaart, dan mag het wel.
        $this->step([...$taken, 'hands' => [['H2', 'C9', 'C9'], ['S9']]], ['type' => 'discard', 'card' => 'C9']);
        $this->step([...$taken, 'hands' => [['C9'], ['S9']]], ['type' => 'discard', 'card' => 'C9']);

        $strict = [...$state, 'settings' => [...$state['settings'], 'pile' => 'opened']];
        $this->assertRefused($strict, ['type' => 'takePile'], 'op tafel ligt');
        $this->step([...$strict, 'opened' => [true, false]], ['type' => 'takePile']);
    }

    public function testEmptyStockIsReshuffledFromThePile(): void
    {
        $state = $this->state(['phase' => 'draw', 'stock' => [], 'pile' => ['S2', 'S3', 'S4', 'C9']]);
        $step = $this->step($state, ['type' => 'draw']);
        $this->assertSame(['reshuffled', 'drew'], array_column($step->events, 'type'));
        $this->assertSame(['C9'], $step->state['pile']);
        $this->assertCount(2, $step->state['stock']);

        $late = $this->step([...$state, 'turns' => 2 * Jokeren::MAX_TURNS], ['type' => 'draw']);
        $this->assertNull($late->events[0]['out']);
        $this->assertSame(2, $late->state['round']);
    }

    public function testGoingOutScoresTheOthersHands(): void
    {
        $state = $this->state(['hands' => [['C2'], ['SA', 'HK', 'D7', 'XX']], 'opened' => [true, false]]);
        $score = fn (array $settings, bool $now = false): int => $this->step([...$state, 'openedNow' => $now, 'settings' => [...$state['settings'], ...$settings]], ['type' => 'discard', 'card' => 'C2'])->events[1]['scores'][1]['round'];
        $this->assertSame(11 + 10 + 7 + 25, $score([]));
        $this->assertSame(11 + 10 + 7 + 50, $score(['penalty' => 'points50']));
        $this->assertSame(4, $score(['penalty' => 'cards']));
        $this->assertSame(53, $score(['double' => 'on']));
        $this->assertSame(106, $score(['double' => 'on'], true));
        $this->assertSame(53, $score([], true));
    }

    public function testTheLastCardGoesOnThePileUnlessAgreedOtherwise(): void
    {
        $state = $this->state(['hands' => [['H2', 'H3', 'H4'], ['S9']], 'opened' => [true, false]]);
        $all = ['type' => 'meld', 'groups' => [['H2', 'H3', 'H4']]];
        $this->assertRefused($state, $all, 'Houd een kaart over');
        $free = $this->step([...$state, 'settings' => [...$state['settings'], 'goOut' => 'free']], $all);
        $this->assertSame(['melded', 'roundEnded', 'dealt'], array_column($free->events, 'type'));
    }

    public function testTheLastCardGoesByItselfIfNothingElseIsPossible(): void
    {
        $laid = ['id' => 0, 'seat' => 1, ...(JokerMelds::make(['S5', 'XX', 'S7']) ?? [])];
        $state = $this->state(['hands' => [['H2', 'H3', 'H4', 'C9'], ['S9']], 'opened' => [true, false], 'melds' => [$laid]]);
        $meld = ['type' => 'meld', 'groups' => [['H2', 'H3', 'H4']]];
        $out = $this->step($state, $meld);
        $this->assertSame(['melded', 'discarded', 'roundEnded', 'dealt'], array_column($out->events, 'type'));
        $this->assertSame(0, $out->events[2]['out']);

        // Met deze kaart kan hij nog een joker ruilen: dan kiest de speler. Zonder ruilen is er geen keus.
        $swap = [...$state, 'hands' => [['H2', 'H3', 'H4', 'S6'], ['S9']]];
        $this->assertSame(['S6'], $this->step($swap, $meld)->state['hands'][0]);
        $this->assertCount(4, $this->step([...$swap, 'settings' => [...$state['settings'], 'swap' => 'off']], $meld)->events);
        // Aanleggen kan alleen als je ook zonder weggooien uit mag.
        $add = [...$state, 'hands' => [['H2', 'H3', 'H4', 'S8'], ['S9']]];
        $this->assertCount(4, $this->step($add, $meld)->events);
        $this->assertSame(['S8'], $this->step([...$add, 'settings' => [...$state['settings'], 'goOut' => 'free']], $meld)->state['hands'][0]);
    }

    public function testTheGameEndsAfterTheChosenRoundsOrPoints(): void
    {
        $game = new Jokeren();
        $state = $this->state(['hands' => [['C2'], ['S9']], 'opened' => [true, true], 'round' => 5, 'totals' => [20, 30]]);
        $over = $this->step($state, ['type' => 'discard', 'card' => 'C2'])->state;
        $this->assertSame(['winners' => [0]], $game->outcome($over), 'De minste strafpunten wint.');
        $this->assertSame([], $game->activeSeats($over));
        $this->assertNull($game->outcome($this->step([...$state, 'round' => 4], ['type' => 'discard', 'card' => 'C2'])->state));
        $points = [...$state, 'round' => 1, 'settings' => [...$state['settings'], 'end' => 'points250']];
        $this->assertNull($game->outcome($this->step($points, ['type' => 'discard', 'card' => 'C2'])->state));
        $this->assertSame(['winners' => [0]], $game->outcome($this->step([...$points, 'totals' => [20, 245]], ['type' => 'discard', 'card' => 'C2'])->state));
    }

    public function testViewHidesOtherHandsAndTheStock(): void
    {
        $state = $this->state(['hands' => [['C2'], ['XX', 'H7']], 'stock' => ['D8', 'D9'], 'taken' => 'C2']);
        $mine = (new Jokeren())->view($state, 0);
        $theirs = (new Jokeren())->view($state, 1);
        $this->assertSame(['C2'], $mine['hand']);
        $this->assertSame('C2', $mine['taken']);
        $this->assertNull($theirs['taken']);
        $this->assertSame(2, $mine['players'][1]['cards']);
        foreach (['"XX"', '"H7"', '"D8"', '"D9"'] as $secret) {
            $this->assertStringNotContainsString($secret, json_encode($mine) ?: '');
        }
    }

    public function testBotsFinishWithEverySettingAndNeverLoseACard(): void
    {
        $game = new Jokeren();
        $variants = [[]];
        foreach ($game->settingsSchema() as $field) {
            foreach (array_slice($field['choices'], 1) as $choice) {
                $variants[] = [$field['key'] => $choice];
            }
        }
        foreach ($variants as $index => $settings) {
            $rng = $this->rng($index);
            $state = $game->start(range(0, 2 + $index % 4), $game->normalizeSettings($settings), $rng);
            for ($move = 0; $game->outcome($state) === null && $move < 30000; $move++) {
                $seat = $game->activeSeats($state)[0];
                $state = $game->apply($state, $seat, $game->botMove($state, $seat, 1 + ($seat * 3 + $index) % 10, $rng), $rng);
                $count = count($state['stock']) + count($state['pile']) + array_sum(array_map(count(...), $state['hands']))
                    + array_sum(array_map(static fn (array $meld): int => count($meld['cards']), $state['melds']));
                $this->assertSame(108, $count);
            }
            $this->assertNotNull($game->outcome($state), json_encode($settings) ?: '');
        }
    }

    public function testStrongerBotsWinMoreOften(): void
    {
        $game = new Jokeren();
        $rng = $this->rng(3);
        $wins = 0;
        for ($i = 0; $i < 60; $i++) {
            $state = $game->start([0, 1], $game->normalizeSettings([]), $rng);
            while (($outcome = $game->outcome($state)) === null) {
                $seat = $game->activeSeats($state)[0];
                $state = $game->apply($state, $seat, $game->botMove($state, $seat, $seat === $i % 2 ? 8 : 3, $rng), $rng);
            }
            $wins += in_array($i % 2, $outcome['winners'], true) ? 1 : 0;
        }
        $this->assertGreaterThanOrEqual(36, $wins);
    }
}
