<?php

declare(strict_types=1);

namespace Dg\Tests\Games;

use Dg\Games\Canasta;
use Dg\Games\CanastaRules;
use Dg\Games\Game;
use Dg\Games\GameStep;
use Dg\Games\InvalidMove;

final class CanastaTest extends GameContractTestCase
{
    protected function game(): Game
    {
        return new Canasta('1v1');
    }

    /**
     * Een ronde waarin speler 0 aan de beurt is, met de opgegeven velden.
     *
     * @param array<string, mixed> $changes
     * @param array<string, mixed> $settings
     * @return array<string, mixed>
     */
    private function state(array $changes = [], string $variant = '1v1', array $settings = []): array
    {
        $game = new Canasta($variant);
        $state = $game->start(range(0, $game->minPlayers() - 1), $settings, $this->rng());

        return [...$state, 'turn' => 0, 'starter' => 0, 'phase' => 'play', 'pile' => ['C9'], ...$changes];
    }

    /** @param array<string, mixed> $state */
    private function step(array $state, array $move, int $seat = 0): GameStep
    {
        return (new Canasta($state['variant']))->applyStep($state, $seat, $move, $this->rng(), 0);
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

    /** @return array{rank: string, cards: list<string>} */
    private function group(string $rank, string ...$cards): array
    {
        return ['rank' => $rank, 'cards' => $cards];
    }

    /** @return list<string> een gewone canasta van vieren */
    private function canasta(): array
    {
        return ['S4', 'H4', 'D4', 'C4', 'S4', 'H4', 'D4'];
    }

    /** @return list<string> */
    private function types(GameStep $step): array
    {
        return array_column($step->events, 'type');
    }

    public function testDeckAndValues(): void
    {
        $deck = CanastaRules::deck();
        $this->assertCount(108, $deck);
        $counts = array_count_values($deck);
        $this->assertSame(4, $counts['XX']);
        unset($counts['XX']);
        $this->assertSame([2], array_values(array_unique($counts)));
        $this->assertSame([50, 20, 20, 10, 10, 10, 5, 5, 5, 5], array_map(CanastaRules::value(...), ['XX', 'HA', 'S2', 'DK', 'HT', 'S8', 'S7', 'C4', 'S3', 'H3']));
    }

    public function testMinimumPerScore(): void
    {
        $this->assertSame([15, 60, 60, 90, 90, 120], array_map(CanastaRules::minimum(...), [-5, 0, 1495, 1500, 2995, 3000]));
    }

    public function testMeldRules(): void
    {
        $this->assertTrue(CanastaRules::isMeld('K', ['SK', 'HK', 'XX']));
        // Altijd meer echte kaarten dan wilde, en nooit meer dan drie wilde.
        $this->assertFalse(CanastaRules::isMeld('K', ['SK', 'HK', 'XX', 'S2']));
        $this->assertTrue(CanastaRules::isMeld('7', ['S7', 'H7', 'D7', 'XX', 'S2']));
        $this->assertFalse(CanastaRules::isMeld('7', ['S7', 'H7', 'D7', 'XX', 'S2', 'H2']));
        $this->assertTrue(CanastaRules::isMeld('7', ['S7', 'H7', 'D7', 'C7', 'XX', 'S2', 'H2']));
        $this->assertFalse(CanastaRules::isMeld('7', ['S7', 'H7', 'D7', 'C7', 'S7', 'XX', 'XX', 'S2', 'H2']));
        $this->assertSame([1, 2, 1, 3, 0], array_map(CanastaRules::wildRoom(...), [['S7', 'H7'], ['S7', 'H7', 'D7'], ['S7', 'H7', 'D7', 'XX'], ['S7', 'H7', 'D7', 'C7', 'S7'], ['S7', 'H7', 'XX', 'S2']]));
        $this->assertFalse(CanastaRules::isMeld('K', ['SK', 'HK']));
        $this->assertFalse(CanastaRules::isMeld('K', ['SK', 'S2', 'XX']));
        $this->assertFalse(CanastaRules::isMeld('K', ['SK', 'HK', 'XX', 'XX', 'S2', 'S2']));
        $this->assertFalse(CanastaRules::isMeld('K', ['SK', 'HK', 'HQ']));
        $this->assertFalse(CanastaRules::isMeld('2', ['S2', 'H2', 'D2']));
        $this->assertTrue(CanastaRules::isMeld('3', ['S3', 'S3', 'C3']));
        $this->assertFalse(CanastaRules::isMeld('3', ['S3', 'S3', 'S2']));
        $this->assertFalse(CanastaRules::isMeld('3', ['H3', 'D3', 'H3']));
        $this->assertSame([0, 700, 300], [
            CanastaRules::bonus(['SK', 'HK', 'DK']), CanastaRules::bonus($this->canasta()), CanastaRules::bonus(['S4', 'H4', 'D4', 'C4', 'S4', 'H4', 'S2']),
        ]);
    }

    public function testEveryVariantDealsThirteenCards(): void
    {
        foreach (['1v1' => [0, 1], '1v1v1' => [0, 1, 2], '2v2' => [0, 1, 0, 1]] as $variant => $sides) {
            $game = new Canasta($variant);
            for ($seed = 1; $seed <= 40; $seed++) {
                $state = $game->start(range(1, count($sides)), [], $this->rng($seed));
                $this->assertSame($sides, $state['side']);
                $this->assertSame([13], array_values(array_unique(array_map(count(...), $state['hands']))));
                $all = [...array_merge(...$state['hands']), ...$state['stock'], ...$state['pile']];
                sort($all);
                $deck = CanastaRules::deck();
                sort($deck);
                $this->assertSame($deck, $all);
                // De bovenste kaart is nooit een drie of een wilde kaart.
                $top = $state['pile'][count($state['pile']) - 1];
                $this->assertFalse(CanastaRules::isWild($top) || $top[1] === '3');
            }
        }
    }

    public function testOnlyTheTwoVersusTwoVariantAsksThePartner(): void
    {
        $this->assertSame(['target' => '5000'], (new Canasta('1v1'))->normalizeSettings(['askPartner' => 'on']));
        $this->assertSame(['target' => '4000', 'askPartner' => 'off'], (new Canasta('2v2'))->normalizeSettings(['target' => '4000']));
        $this->expectException(\InvalidArgumentException::class);
        new Canasta('3v3');
    }

    public function testDrawTwoThenDiscardOne(): void
    {
        $state = $this->state(['phase' => 'draw']);
        $this->assertRefused($state, ['type' => 'discard', 'card' => $state['hands'][0][0]]);
        $step = $this->step($state, ['type' => 'draw']);
        $this->assertCount(15, $step->state['hands'][0]);
        $this->assertSame([['type' => 'drew', 'seat' => 0, 'count' => 2]], $step->events);
        $card = array_values(array_filter($step->state['hands'][0], static fn (string $c): bool => $c[1] !== '3'))[0];
        $next = $this->step($step->state, ['type' => 'discard', 'card' => $card]);
        $this->assertSame([1, 'draw', ['C9', $card]], [$next->state['turn'], $next->state['phase'], $next->state['pile']]);
        $this->assertCount(14, $next->state['hands'][0]);
    }

    public function testFirstMeldNeedsTheMinimum(): void
    {
        $hand = ['SK', 'HK', 'DK', 'SQ', 'HQ', 'DQ', 'S5', 'S6', 'S7'];
        $kings = $this->group('K', 'SK', 'HK', 'DK');
        $queens = $this->group('Q', 'SQ', 'HQ', 'DQ');
        $state = $this->state(['hands' => [$hand, ['S9']]]);
        $this->assertRefused($state, ['type' => 'meld', 'groups' => [$kings]], '60');

        // Samen 60 in een zet is wel goed.
        $step = $this->step($state, ['type' => 'meld', 'groups' => [$kings, $queens]]);
        $this->assertSame(['K' => ['SK', 'HK', 'DK'], 'Q' => ['SQ', 'HQ', 'DQ']], $step->state['melds'][0]);
        // Daarna geldt er geen minimum meer.
        $more = [...$step->state, 'hands' => [['S5', 'H5', 'D5', 'S6', 'S7'], ['S9']]];
        $this->assertCount(2, $this->step($more, ['type' => 'meld', 'groups' => [$this->group('5', 'S5', 'H5', 'D5')]])->state['hands'][0]);

        $this->assertRefused([...$state, 'totals' => [1500, 0]], ['type' => 'meld', 'groups' => [$kings, $queens]], '90');
        $this->step([...$state, 'totals' => [-5, 0]], ['type' => 'meld', 'groups' => [$kings]]);
    }

    public function testMeldKeepsCardsToDiscard(): void
    {
        $state = $this->state(['hands' => [['SK', 'HK', 'DK', 'S5'], ['S9']], 'melds' => [['Q' => ['SQ', 'HQ', 'DQ']], []]]);
        $kings = [$this->group('K', 'SK', 'HK', 'DK')];
        // Zonder canasta: twee kaarten over.
        $this->assertRefused($state, ['type' => 'meld', 'groups' => $kings], 'twee kaarten');
        $with = [...$state, 'melds' => [['4' => $this->canasta()], []]];
        // De laatste kaart is dan het enige wat nog weg kan, dus dat gaat vanzelf.
        $out = $this->step($with, ['type' => 'meld', 'groups' => $kings]);
        $this->assertSame(['melded', 'discarded', 'roundEnded', 'dealt'], $this->types($out));
        $this->assertSame(['S5', 0], [$out->events[1]['card'], $out->events[2]['out']]);
        // Met twee kaarten over kiest de speler zelf, en een rode drie levert nog kaarten op.
        $this->assertSame(['S5', 'S6'], $this->step([...$with, 'hands' => [['SK', 'HK', 'DK', 'S5', 'S6'], ['S9']]], ['type' => 'meld', 'groups' => $kings])->state['hands'][0]);
        $this->assertSame(['H3'], $this->step([...$with, 'hands' => [['SK', 'HK', 'DK', 'H3'], ['S9']]], ['type' => 'meld', 'groups' => $kings])->state['hands'][0]);
        // Ook met canasta nooit alles neerleggen.
        $this->assertRefused([...$with, 'hands' => [['SK', 'HK', 'DK'], ['S9']]], ['type' => 'meld', 'groups' => $kings], 'Houd een kaart');
    }

    public function testMeldRefusesCardsYouDoNotHave(): void
    {
        $state = $this->state(['hands' => [['SK', 'HK', 'S5', 'S6'], ['S9']], 'melds' => [['Q' => ['SQ', 'HQ', 'DQ']], []]]);
        $this->assertRefused($state, ['type' => 'meld', 'groups' => [$this->group('K', 'SK', 'HK', 'HK')]], 'heb je niet');
        foreach ([null, [], [['rank' => 'K']], [['rank' => 5, 'cards' => ['SK']]], [$this->group('K')], 'x', [['rank' => 'K', 'cards' => [['SK']]]]] as $groups) {
            $this->assertRefused($state, ['type' => 'meld', 'groups' => $groups]);
        }
    }

    public function testTakePileWithNaturalPairWhenNotOpened(): void
    {
        $state = $this->state([
            'phase' => 'draw',
            'pile' => ['S5', 'H8', 'CA'],
            'hands' => [['SA', 'HA', 'S6', 'H7', 'H8'], ['S9']],
            'totals' => [-5, 0],
        ]);
        $this->assertSame([['SA', 'HA']], Canasta::takeOptions($state));
        $step = $this->step($state, ['type' => 'takePile', 'cards' => ['SA', 'HA']]);
        $this->assertSame(['tookPile', 'melded'], $this->types($step));
        $this->assertSame(['S5', 'S6', 'H7', 'H8', 'H8'], $step->state['hands'][0]);
        $this->assertSame([], $step->state['pile']);
        $this->assertSame(['S5', 'H8'], $step->state['taken'][0]);
        $this->assertSame('play', $step->state['phase']);
        $this->assertCount(3, $step->state['melds'][0]['A']);

        // Een wilde kaart erbij mag niet zolang er niets ligt.
        $this->assertRefused([...$state, 'hands' => [['SA', 'S2', 'S6', 'H7'], ['S9']]], ['type' => 'takePile', 'cards' => ['SA', 'S2']]);
    }

    public function testTakePileCanReachTheMinimumWithMoreGroups(): void
    {
        $state = $this->state([
            'phase' => 'draw',
            'pile' => ['H8', 'CK'],
            'hands' => [['SK', 'HK', 'SQ', 'HQ', 'DQ', 'CQ', 'S6', 'H7'], ['S9']],
        ]);
        $this->assertRefused($state, ['type' => 'takePile', 'cards' => ['SK', 'HK']], '60');
        $step = $this->step($state, ['type' => 'takePile', 'cards' => ['SK', 'HK'], 'groups' => [$this->group('Q', 'SQ', 'HQ', 'DQ', 'CQ')]]);
        $this->assertSame(['K', 'Q'], array_keys($step->state['melds'][0]));
        // Zwarte drieën tellen niet mee: die leg je alleen neer als je uitgaat.
        $threes = [...$state, 'hands' => [['SK', 'HK', 'S3', 'S3', 'C3', 'S9', 'H9'], ['S9']], 'totals' => [-5, 0]];
        $this->assertRefused($threes, ['type' => 'takePile', 'cards' => ['SK', 'HK'], 'groups' => [$this->group('3', 'S3', 'S3', 'C3')]], 'uitgaat');
        // Extra kaarten van dezelfde rang horen bij de combinatie met de bovenste kaart.
        $wild = [...$state, 'hands' => [['SK', 'HK', 'XX', 'S6', 'H7'], ['S9']]];
        $step = $this->step($wild, ['type' => 'takePile', 'cards' => ['SK', 'HK'], 'groups' => [$this->group('K', 'XX')]]);
        $this->assertCount(4, $step->state['melds'][0]['K']);
    }

    public function testTheCardFromThePileDoesNotCountForTheMinimum(): void
    {
        // 110 punten in de hand, 120 nodig: met de vier van de stapel erbij blijft dat te weinig.
        $state = $this->state([
            'phase' => 'draw',
            'pile' => ['H8', 'C4'],
            'totals' => [3000, 0],
            'hands' => [['S4', 'H4', 'SA', 'HA', 'DA', 'SK', 'HK', 'DK', 'CK', 'S6', 'H7'], ['S9']],
        ]);
        $groups = [$this->group('A', 'SA', 'HA', 'DA'), $this->group('K', 'SK', 'HK', 'DK', 'CK')];
        $take = ['type' => 'takePile', 'cards' => ['S4', 'H4'], 'groups' => $groups];
        $this->assertRefused($state, $take, 'telt niet mee');
        for ($i = 0; $i < 20; $i++) {
            $this->assertSame('draw', (new Canasta('1v1'))->botMove($state, 0, 3, $this->rng($i))['type']);
        }
        // Zelfs 115 met 5 van de stapel is nog geen 120; met een tien erbij uit de hand wel.
        $more = [...$state, 'hands' => [['S4', 'H4', 'D4', 'SA', 'HA', 'DA', 'SK', 'HK', 'DK', 'CK', 'S6', 'H7'], ['S9']]];
        $this->assertRefused($more, [...$take, 'groups' => [...$groups, $this->group('4', 'D4')]], '120');
        $enough = [...$state, 'hands' => [[...$state['hands'][0], 'SK'], ['S9']]];
        $step = $this->step($enough, [...$take, 'groups' => [$groups[0], $this->group('K', 'SK', 'SK', 'HK', 'DK', 'CK')]]);
        $this->assertCount(3, $step->state['melds'][0]['4']);
        // Ligt er al iets, dan geldt er geen minimum.
        $this->step([...$state, 'melds' => [['Q' => ['SQ', 'HQ', 'DQ']], []]], ['type' => 'takePile', 'cards' => ['S4', 'H4']]);
    }

    public function testBotsCopeWithAnOldMeldWithTooManyWildCards(): void
    {
        // Een spel van voor de regel kan nog zo'n combinatie hebben liggen.
        $old = ['phase' => 'draw', 'pile' => ['C9', 'CK'], 'melds' => [['K' => ['SK', 'HK', 'XX', 'S2', 'H2'], '4' => $this->canasta()], []], 'hands' => [['DK', 'D2', 'S6', 'H7'], ['S9']]];
        $state = $this->state($old);
        $this->assertSame([], Canasta::takeOptions($state));
        foreach (range(1, 10) as $level) {
            foreach ([['DK', 'D2', 'S6', 'H7'], ['DK', 'S6'], ['DK', 'DK', 'S6']] as $hand) {
                $play = [...$state, 'phase' => 'play', 'hands' => [$hand, ['S9']]];
                $this->assertInstanceOf(GameStep::class, $this->step($play, (new Canasta('1v1'))->botMove($play, 0, $level, $this->rng($level))));
            }
        }
    }

    public function testTakePileWhenOpened(): void
    {
        $state = $this->state([
            'phase' => 'draw',
            'pile' => ['H8', 'CK'],
            'hands' => [['SK', 'S2', 'XX', 'S6', 'H7'], ['S9']],
            'melds' => [['Q' => ['SQ', 'HQ', 'DQ']], []],
        ]);
        // Een echte kaart met een wilde kaart is niet genoeg, ook niet als er al iets ligt.
        $this->assertSame([], Canasta::takeOptions($state));
        $this->assertRefused($state, ['type' => 'takePile', 'cards' => ['SK', 'XX']]);
        $this->assertRefused($state, ['type' => 'takePile', 'cards' => ['SK', 'S2']]);
        $pair = [...$state, 'hands' => [['SK', 'HK', 'S2', 'S6', 'H7'], ['S9']]];
        $this->assertSame([['SK', 'HK']], Canasta::takeOptions($pair));
        $this->step($pair, ['type' => 'takePile', 'cards' => ['SK', 'HK']]);
        // Aanleggen bij een combinatie die er al ligt.
        $laid = [...$state, 'melds' => [['K' => ['SK', 'HK', 'DK']], []]];
        $this->assertSame([[]], Canasta::takeOptions($laid));
        $this->assertCount(4, $this->step($laid, ['type' => 'takePile', 'cards' => []])->state['melds'][0]['K']);
        // Vast door een wilde kaart: alleen met twee echte kaarten uit je hand.
        $frozen = [...$laid, 'pile' => ['S2', 'CK']];
        $this->assertSame([], Canasta::takeOptions($frozen));
        $this->assertSame([['SK', 'HK']], Canasta::takeOptions([...$frozen, 'hands' => [['SK', 'HK', 'S6', 'H7'], ['S9']]]));
    }

    public function testPileOfOneCardGivesOneMoreFromTheStock(): void
    {
        $state = $this->state(['phase' => 'draw', 'pile' => ['CA'], 'hands' => [['SA', 'HA', 'S6', 'H7'], ['S9']], 'stock' => ['S5', 'DT'], 'totals' => [-5, 0]]);
        $step = $this->step($state, ['type' => 'takePile', 'cards' => ['SA', 'HA']]);
        $this->assertSame(['S6', 'H7', 'DT'], $step->state['hands'][0]);
        $this->assertSame(['tookPile', 'melded', 'drew'], $this->types($step));
    }

    public function testTakingThePileMayLeaveOneCardWithACanasta(): void
    {
        $state = $this->state(['phase' => 'draw', 'pile' => ['CK'], 'hands' => [['SK', 'HK'], ['S9']], 'stock' => ['DT'], 'melds' => [['4' => $this->canasta()], []]]);
        $step = $this->step($state, ['type' => 'takePile', 'cards' => ['SK', 'HK']]);
        $this->assertSame(['tookPile', 'melded', 'drew', 'discarded', 'roundEnded', 'dealt'], $this->types($step));
        $this->assertSame('DT', $step->events[3]['card']);
        $this->assertRefused([...$state, 'stock' => []], ['type' => 'takePile', 'cards' => ['SK', 'HK']]);
    }

    public function testGoingOutInTheLastTurnStillScores(): void
    {
        $state = $this->state(['hands' => [['S6'], ['S9']], 'last' => true, 'melds' => [['4' => $this->canasta()], []]]);
        $this->assertSame(100, $this->step($state, ['type' => 'discard', 'card' => 'S6'])->events[1]['scores'][0]['out']);
    }

    public function testThreesAndWildCardsOnTopBlockThePile(): void
    {
        $base = ['phase' => 'draw', 'hands' => [['SA', 'HA', 'S3', 'C3', 'S2', 'H2'], ['S9']]];
        foreach ([['CA', 'S3'], ['CA', 'H3'], ['CA', 'D2'], ['CA', 'XX'], []] as $pile) {
            $this->assertSame([], Canasta::takeOptions($this->state([...$base, 'pile' => $pile])));
        }
    }

    public function testADiscardedWildCardGivesThePileIfYouUseItAtOnce(): void
    {
        $state = $this->state([
            'phase' => 'draw',
            'pile' => ['S9', 'S3', 'S7', 'C8', 'XX'],
            'hands' => [['S6', 'SA', 'HA', 'HJ'], ['S9']],
            'melds' => [['4' => ['S4', 'H4', 'D4'], 'Q' => ['SQ', 'HQ', 'DQ', 'CQ'], 'K' => ['SK', 'HK', 'XX', 'S2', 'H2']], []],
        ]);
        // Bij de heren is geen plaats meer voor een wilde kaart; van de zes is er maar een.
        $options = Canasta::wildOptions($state);
        $this->assertSame([['rank' => 'Q', 'cards' => []], ['rank' => '4', 'cards' => []], ['rank' => 'A', 'cards' => ['SA', 'HA']]], $options);
        $view = (new Canasta('1v1'))->view($state, 0);
        $this->assertSame([$options, [], false], [$view['wildOptions'], $view['takeOptions'], $view['pile']['frozen']]);
        $this->assertSame([], (new Canasta('1v1'))->view($state, 1)['wildOptions'], 'De opties verraden je hand niet.');

        $step = $this->step($state, ['type' => 'takePile', 'rank' => '4', 'cards' => []]);
        $this->assertSame(['tookPile', 'melded'], $this->types($step));
        $this->assertSame(['S4', 'H4', 'D4', 'XX'], $step->state['melds'][0]['4']);
        $this->assertSame(['S6', 'S7', 'C8', 'HJ', 'HA', 'SA'], $step->state['hands'][0]);
        $this->assertSame(['S9', 'S3'], $step->state['pile'], 'Een drie houdt de rest nog steeds vast.');
        $this->assertSame('play', $step->state['phase']);

        $new = $this->step($state, ['type' => 'takePile', 'rank' => 'A', 'cards' => ['HA', 'SA']]);
        $this->assertSame(['XX', 'HA', 'SA'], $new->state['melds'][0]['A']);

        foreach ([['cards' => []], ['rank' => 'K', 'cards' => []], ['rank' => '6', 'cards' => ['S6']], ['rank' => 'A', 'cards' => []], ['rank' => ['Q'], 'cards' => []]] as $move) {
            $this->assertRefused($state, ['type' => 'takePile', ...$move], 'stapel nu niet pakken');
        }
        $this->assertSame([], Canasta::wildOptions([...$state, 'shuffled' => true]));
    }

    public function testADiscardedWildCardDoesNotCountForTheMinimumAndGivesAStockCardWhenAlone(): void
    {
        $state = $this->state(['phase' => 'draw', 'pile' => ['H3', 'S2'], 'stock' => ['DT'], 'hands' => [['S6', 'S9', 'H9', 'SA', 'HA', 'DA'], ['S9']]]);
        // Twee azen zijn 40; de twee van de stapel telt niet mee, dus de derde aas moet erbij.
        $aces = ['type' => 'takePile', 'rank' => 'A', 'cards' => ['SA', 'HA']];
        $this->assertRefused($state, $aces, 'telt niet mee');
        $step = $this->step($state, [...$aces, 'groups' => [$this->group('A', 'DA')]]);
        $this->assertSame(['tookPile', 'melded', 'drew'], $this->types($step));
        $this->assertContains('DT', $step->state['hands'][0]);
        $nines = ['type' => 'takePile', 'rank' => '9', 'cards' => ['S9', 'H9']];
        $this->assertRefused($state, $nines, 'minstens 60 punten');
        $both = $this->step($state, [...$nines, 'groups' => [$this->group('A', 'SA', 'HA', 'DA')]]);
        $this->assertSame(['S2', 'H9', 'S9'], $both->state['melds'][0]['9']);
        // Een joker en een kaart is geen combinatie.
        $this->assertSame([], Canasta::wildOptions([...$state, 'hands' => [['S6', 'S9', 'S3', 'C3', 'XX', 'D2'], ['S9']]]));
    }

    public function testBotsUseADiscardedWildCard(): void
    {
        foreach (['1v1' => 10, '2v2' => 7] as $variant => $level) {
            $hands = array_fill(0, $variant === '1v1' ? 2 : 4, ['S9', 'S8', 'H7', 'H6']);
            $state = $this->state([
                'phase' => 'draw', 'pile' => ['S7', 'C8', 'DJ', 'CT', 'XX'],
                'hands' => $hands, 'melds' => [['Q' => ['SQ', 'HQ', 'DQ', 'CQ']], []],
            ], $variant);
            $taken = 0;
            for ($i = 0; $i < 20; $i++) {
                $move = (new Canasta($variant))->botMove($state, 0, $level, $this->rng($i));
                if ($move['type'] === 'takePile') {
                    $taken++;
                    $this->assertSame('Q', $move['rank']);
                    $this->step($state, $move);
                }
            }
            $this->assertGreaterThan(10, $taken);
        }
    }

    public function testABlackThreeLocksEverythingUnderneathJustLikeARedOne(): void
    {
        foreach (['S3', 'C3', 'H3', 'D3'] as $three) {
            $state = $this->state([
                'phase' => 'draw',
                'pile' => ['S9', 'DK', $three, 'S7', 'C8'],
                'hands' => [['S8', 'H8', 'S6', 'HJ'], ['S9']],
                'melds' => [['Q' => ['SQ', 'HQ', 'DQ']], []],
            ]);
            $pile = (new Canasta('1v1'))->view($state, 0)['pile'];
            $this->assertSame(['C8', 2, 3, $three], [$pile['top'], $pile['reachable'], $pile['blocked'], $pile['barrier']]);

            $step = $this->step($state, ['type' => 'takePile', 'cards' => ['S8', 'H8']]);
            $this->assertSame(['S6', 'S7', 'HJ'], $step->state['hands'][0]);
            $this->assertSame(['S9', 'DK', $three], $step->state['pile'], 'De drie en alles eronder blijven liggen.');

            // Alleen de 8 boven de drie: die kaart, en een van de stok.
            $one = $this->step([...$state, 'pile' => ['S9', $three, 'C8'], 'stock' => ['DT']], ['type' => 'takePile', 'cards' => ['S8', 'H8']]);
            $this->assertSame(['S6', 'DT', 'HJ'], $one->state['hands'][0]);
            $this->assertSame(['S9', $three], $one->state['pile']);

            // Een wilde kaart onder de drie doet niet meer mee.
            $this->assertFalse(Canasta::isFrozen([...$state, 'pile' => ['XX', $three, 'C8']], 0));
        }
    }

    public function testRedThreeIsABarrierInThePile(): void
    {
        $state = $this->state([
            'phase' => 'draw',
            'pile' => ['S9', 'H3', 'ST', 'D3', 'S7', 'CA'],
            'hands' => [['SA', 'HA', 'S6', 'H8'], ['S9']],
            'totals' => [-5, 0],
        ]);
        $step = $this->step($state, ['type' => 'takePile', 'cards' => ['SA', 'HA']]);
        $this->assertSame(['S6', 'S7', 'H8'], $step->state['hands'][0]);
        $this->assertSame(['S9', 'H3', 'ST', 'D3'], $step->state['pile']);

        // Precies een kaart op de drie: die kaart en een van de stok.
        $one = $this->step([...$state, 'pile' => ['S9', 'H3', 'CA'], 'stock' => ['DT']], ['type' => 'takePile', 'cards' => ['SA', 'HA']]);
        $this->assertSame(['S6', 'H8', 'DT'], $one->state['hands'][0]);
        $this->assertSame(['S9', 'H3'], $one->state['pile']);
        // Is de stok leeg, dan wordt wat eronder ligt geschud.
        $empty = $this->step([...$state, 'pile' => ['S9', 'H3', 'CA'], 'stock' => []], ['type' => 'takePile', 'cards' => ['SA', 'HA']]);
        $this->assertSame(['tookPile', 'melded', 'reshuffled', 'drew'], $this->types($empty));
        $this->assertCount(1, $empty->state['stock']);
        $this->assertSame([], $empty->state['pile']);

        $view = (new Canasta('1v1'))->view($state, 0);
        $this->assertSame(['CA', 2, 4, 'D3', true], [$view['pile']['top'], $view['pile']['reachable'], $view['pile']['blocked'], $view['pile']['barrier'], $view['pile']['frozen']]);
    }

    public function testRedThreeScoresAndDrawsTwo(): void
    {
        $state = $this->state(['hands' => [['H3', 'D3', 'SK', 'HK', 'DK', 'S6'], ['S9']], 'stock' => ['S5', 'H5', 'D5', 'C5', 'S8'], 'melds' => [['Q' => ['SQ', 'HQ', 'DQ']], []]]);
        $this->assertRefused($state, ['type' => 'discard', 'card' => 'H3'], 'rode drie');
        $this->assertRefused($state, ['type' => 'playRedThree', 'card' => 'S6']);
        $this->assertRefused($state, ['type' => 'endTurn']);

        $one = $this->step($state, ['type' => 'playRedThree', 'card' => 'H3']);
        $this->assertSame(['redThree', 'drew'], $this->types($one));
        $this->assertSame([100, 7, ['C9', 'H3']], [$one->state['redPoints'][0], count($one->state['hands'][0]), $one->state['pile']]);
        // Combinaties en nog een rode drie mogen, wegleggen niet.
        $this->assertRefused($one->state, ['type' => 'discard', 'card' => 'S6'], 'rode drie');
        $two = $this->step($one->state, ['type' => 'playRedThree', 'card' => 'D3']);
        $this->assertSame([200, ['C9', 'H3', 'D3']], [$two->state['redPoints'][0], $two->state['pile']]);
        $meld = $this->step($two->state, ['type' => 'meld', 'groups' => [$this->group('K', 'SK', 'HK', 'DK')]]);
        $end = $this->step($meld->state, ['type' => 'endTurn']);
        $this->assertSame([1, 'draw', 0], [$end->state['turn'], $end->state['phase'], $end->state['redPlayed']]);
    }

    public function testFourthRedThreeOfASideScoresFiveHundred(): void
    {
        $state = $this->state(['hands' => [['H3', 'H3', 'D3', 'D3', 'S6'], ['S9'], ['S9'], ['S9']]], '2v2');
        $points = [];
        foreach (['H3', 'D3', 'H3', 'D3'] as $i => $card) {
            if ($i === 2) {
                // De partner speelt de andere twee.
                $state = [...$state, 'turn' => 2, 'redPlayed' => 0, 'hands' => [['S6'], ['S9'], ['H3', 'D3', 'S6'], ['S9']]];
            }
            $step = $this->step($state, ['type' => 'playRedThree', 'card' => $card], $i < 2 ? 0 : 2);
            $points[] = $step->events[0]['points'];
            $state = $step->state;
        }
        $this->assertSame([[100, 100, 100, 500], [800, 0]], [$points, $state['redPoints']]);
    }

    public function testRedThreesOfThisTurnStayOutOfTheReshuffle(): void
    {
        $state = $this->state(['hands' => [['H3', 'D3', 'S6'], ['S9']], 'stock' => ['S5', 'S8'], 'pile' => ['C9']]);
        $one = $this->step($state, ['type' => 'playRedThree', 'card' => 'H3']);
        $two = $this->step($one->state, ['type' => 'playRedThree', 'card' => 'D3']);
        $this->assertSame(['redThree', 'reshuffled', 'drew'], $this->types($two));
        $this->assertSame([['H3', 'D3'], [], true], [$two->state['pile'], $two->state['stock'], $two->state['last']]);
        // Er waren te weinig kaarten: na deze beurt is de ronde klaar, zonder bonus voor uitgaan.
        $end = $this->step($two->state, ['type' => 'endTurn']);
        $this->assertSame(['turnEnded', 'roundEnded', 'dealt'], $this->types($end));
        $this->assertNull($end->events[1]['out']);
        $this->assertSame(0, $end->events[1]['scores'][0]['out']);
    }

    public function testRedThreeAsLastCardWithoutCardsLeftEndsTheRound(): void
    {
        $state = $this->state(['hands' => [['H3'], ['S9']], 'stock' => [], 'pile' => [], 'melds' => [['4' => $this->canasta()], []]]);
        $this->assertSame(['redThree', 'drew', 'roundEnded', 'dealt'], $this->types($this->step($state, ['type' => 'playRedThree', 'card' => 'H3'])));
    }

    public function testEmptyStockReshufflesTheWholePile(): void
    {
        $state = $this->state(['phase' => 'draw', 'stock' => [], 'pile' => ['S9', 'H3', 'CA'], 'hands' => [['SA', 'HA', 'S6', 'H8'], ['S9']]]);
        $step = $this->step($state, ['type' => 'draw']);
        $this->assertSame(['reshuffled', 'drew'], $this->types($step));
        $this->assertSame([1, []], [count($step->state['stock']), $step->state['pile']]);
        // Kiezen voor de stapel mag dan nog steeds.
        $this->assertCount(1, Canasta::takeOptions($state));
        $none = $this->step([...$state, 'pile' => []], ['type' => 'draw']);
        $this->assertSame(['drew', 'roundEnded', 'dealt'], $this->types($none));
    }

    public function testThePileIsShuffledOnlyOncePerRound(): void
    {
        $state = $this->state(['shuffled' => true, 'phase' => 'draw', 'stock' => ['S5', 'S8', 'C8'], 'pile' => ['S9', 'H3', 'CA'], 'hands' => [['S6', 'H8'], ['S9', 'D9']]]);
        $first = $this->step($state, ['type' => 'draw']);
        $this->assertSame([['drew'], false], [$this->types($first), $first->state['last']]);
        // De volgende krijgt de laatste kaart; de stapel blijft liggen en na die beurt is de ronde klaar.
        $turn = $this->step($first->state, ['type' => 'discard', 'card' => 'S6']);
        $second = $this->step($turn->state, ['type' => 'draw'], 1);
        $this->assertSame([['drew'], 1, 4, true], [$this->types($second), $second->events[0]['count'], count($second->state['pile']), $second->state['last']]);
        $end = $this->step($second->state, ['type' => 'discard', 'card' => 'S9'], 1);
        $this->assertSame(['discarded', 'roundEnded', 'dealt'], $this->types($end));
        // Gaat de stok precies op, dan is dat ook de laatste beurt.
        $exact = $this->step([...$state, 'stock' => ['S5', 'S8']], ['type' => 'draw']);
        $this->assertSame([2, true], [$exact->events[0]['count'], $exact->state['last']]);
    }

    public function testAfterTheReshuffleThreesAreOrdinaryCards(): void
    {
        $state = $this->state([
            'shuffled' => true,
            'hands' => [['H3', 'S3', 'D3', 'S2', 'S6', 'S7'], ['S9']],
            'melds' => [['Q' => ['SQ', 'HQ', 'DQ']], []],
        ]);
        // Geen punten of kaarten meer voor een rode drie; weggooien mag gewoon.
        $this->assertRefused($state, ['type' => 'playRedThree', 'card' => 'H3'], 'gewone kaart');
        $discard = $this->step($state, ['type' => 'discard', 'card' => 'H3']);
        $this->assertSame([['discarded'], 1, [0, 0]], [$this->types($discard), $discard->state['turn'], $discard->state['redPoints']]);
        // Rode en zwarte drieën samen, ook met een wilde kaart en zonder uit te gaan.
        $meld = $this->step($state, ['type' => 'meld', 'groups' => [$this->group('3', 'H3', 'S3', 'D3', 'S2')]]);
        $this->assertSame(['H3', 'S3', 'D3', 'S2'], $meld->state['melds'][0]['3']);
        // Als eerste combinatie tellen ze 5 per stuk.
        $first = [...$state, 'melds' => [[], []]];
        $this->assertRefused($first, ['type' => 'meld', 'groups' => [$this->group('3', 'H3', 'S3', 'D3', 'S2')]], '60');
        $this->assertSame([300, 700], [
            CanastaRules::bonus(['H3', 'S3', 'D3', 'C3', 'H3', 'S3', 'S2']), CanastaRules::bonus(['H3', 'S3', 'D3', 'C3', 'H3', 'S3', 'D3']),
        ]);
    }

    public function testAfterTheReshuffleThePileCannotBeTaken(): void
    {
        $state = $this->state(['phase' => 'draw', 'stock' => [], 'pile' => ['S9', 'H3', 'CA'], 'hands' => [['SA', 'HA', 'S6', 'H8'], ['SA', 'HA', 'S6']]]);
        $this->assertFalse((new Canasta('1v1'))->view($state, 0)['shuffled']);
        $step = $this->step($state, ['type' => 'draw']);
        $this->assertTrue($step->state['shuffled']);
        $next = [...$step->state, 'pile' => ['H3', 'CA'], 'turn' => 1, 'phase' => 'draw'];
        $this->assertSame([], Canasta::takeOptions($next));
        try {
            $this->step($next, ['type' => 'takePile', 'cards' => ['SA', 'HA']], 1);
            $this->fail('De stapel is na het schudden niet meer te pakken.');
        } catch (InvalidMove) {
        }
        $view = (new Canasta('1v1'))->view($next, 1);
        $this->assertSame([true, 2, 0, null, false], [$view['shuffled'], $view['pile']['reachable'], $view['pile']['blocked'], $view['pile']['barrier'], $view['pile']['frozen']]);
        // In een nieuwe ronde gelden de gewone regels weer.
        $end = $this->step([...$next, 'phase' => 'play', 'hands' => [['S5'], ['S6']], 'melds' => [[], ['4' => $this->canasta()]]], ['type' => 'discard', 'card' => 'S6'], 1);
        $this->assertFalse($end->state['shuffled']);
    }

    public function testGoingOutNeedsACanastaAndADiscard(): void
    {
        $state = $this->state(['hands' => [['S6'], ['S9', 'XX']], 'melds' => [['Q' => ['SQ', 'HQ', 'DQ']], []]]);
        $this->assertRefused($state, ['type' => 'discard', 'card' => 'S6'], 'niet uit');
        $canasta = [...$state, 'melds' => [['4' => $this->canasta(), 'Q' => ['SQ', 'HQ', 'S2']], ['7' => ['S7', 'H7', 'D7']]], 'redPoints' => [100, 0], 'totals' => [200, 300]];
        $step = $this->step($canasta, ['type' => 'discard', 'card' => 'S6']);
        $this->assertSame(['discarded', 'roundEnded', 'dealt'], $this->types($step));
        [$mine, $theirs] = $step->events[1]['scores'];
        // 7 x 5 + 10 + 10 + 20 = 75.
        $this->assertSame(['seats' => [0], 'cards' => 75, 'canastas' => 700, 'redThrees' => 100, 'out' => 100, 'hand' => 0, 'round' => 975, 'total' => 1175], $mine);
        $this->assertSame(['seats' => [1], 'cards' => 15, 'canastas' => 0, 'redThrees' => 0, 'out' => 0, 'hand' => -60, 'round' => -45, 'total' => 255], $theirs);
        $this->assertSame([2, 1, [1175, 255]], [$step->state['round'], $step->state['turn'], $step->state['totals']]);
    }

    public function testGoingOutIsAlwaysAHundredUntilTheReshuffle(): void
    {
        $state = $this->state(['hands' => [[...$this->canasta(), 'SA', 'HA', 'DA', 'S6'], ['S9']]]);
        $all = ['type' => 'meld', 'groups' => [$this->group('4', ...$this->canasta()), $this->group('A', 'SA', 'HA', 'DA')]];
        // Ook wie alles in een keer neerlegt krijgt 100.
        foreach ([[false, 100], [true, 0]] as [$shuffled, $points]) {
            $out = $this->step([...$state, 'shuffled' => $shuffled], $all)->events[2];
            $this->assertSame([0, $points], [$out['out'], $out['scores'][0]['out']]);
        }
    }

    public function testRedThreeInHandCountsFive(): void
    {
        $state = $this->state(['hands' => [['S6'], ['H3', 'D3']], 'melds' => [['4' => $this->canasta()], []]]);
        $this->assertSame(-10, $this->step($state, ['type' => 'discard', 'card' => 'S6'])->events[1]['scores'][1]['hand']);
    }

    public function testNoGoingOutInATurnWithARedThree(): void
    {
        $state = $this->state(['hands' => [['S6'], ['S9']], 'redPlayed' => 1, 'melds' => [['4' => $this->canasta(), '6' => ['S6', 'H6', 'D6']], []]]);
        $this->assertRefused($state, ['type' => 'discard', 'card' => 'S6']);
        $this->assertRefused($state, ['type' => 'meld', 'groups' => [$this->group('6', 'S6')]], 'Houd een kaart');
        $this->step($state, ['type' => 'endTurn']);
    }

    public function testBlackThreesOnlyWhenGoingOut(): void
    {
        $threes = ['type' => 'meld', 'groups' => [$this->group('3', 'S3', 'S3', 'C3')]];
        $state = $this->state(['hands' => [['S3', 'S3', 'C3', 'S6', 'S7'], ['S9']], 'melds' => [['4' => $this->canasta()], []]]);
        $this->assertRefused($state, $threes, 'uitgaat');
        $this->assertRefused([...$state, 'hands' => [['S3', 'S3', 'C3', 'H3'], ['S9']]], $threes, 'uitgaat');
        $this->step([...$state, 'hands' => [['S3', 'S3', 'C3', 'S6'], ['S9']]], $threes);
    }

    public function testAskingThePartner(): void
    {
        $state = $this->state(['hands' => [['SK', 'HK', 'DK', 'S6'], ['S9'], ['S9'], ['S9']], 'melds' => [['4' => $this->canasta()], []]], '2v2', ['askPartner' => 'on']);
        $kings = ['type' => 'meld', 'groups' => [$this->group('K', 'SK', 'HK', 'DK')]];
        $asked = $this->step($state, ['type' => 'askOut'])->state;
        $game = new Canasta('2v2');
        $this->assertSame([2], $game->activeSeats($asked));
        $this->assertSame(2, $game->view($asked, 0)['turnSeat']);
        $this->assertRefused($asked, $kings);

        $no = $this->step($asked, ['type' => 'answerOut', 'yes' => false], 2)->state;
        $this->assertSame([0], $game->activeSeats($no));
        $this->assertRefused($no, $kings, 'twee kaarten');
        $this->assertRefused($no, ['type' => 'askOut']);
        // Het antwoord geldt alleen deze beurt.
        $this->assertNull($this->step($no, ['type' => 'discard', 'card' => 'S6'])->state['answer']);

        $yes = $this->step($asked, ['type' => 'answerOut', 'yes' => true], 2)->state;
        $out = $this->step($yes, $kings);
        $this->assertSame([[0, 2], [1, 3]], array_column($out->events[2]['scores'], 'seats'));

        // Standaard staat vragen uit.
        $this->assertRefused($this->state([], '2v2'), ['type' => 'askOut']);
        $this->assertRefused($this->state(), ['type' => 'askOut']);
    }

    public function testGameEndsAtTheTargetAndPartnersWinTogether(): void
    {
        $state = $this->state(['hands' => [['S6'], ['S9'], ['S9'], ['S9']], 'melds' => [['4' => $this->canasta()], []], 'totals' => [3500, 3900]], '2v2', ['target' => '4000']);
        $end = $this->step($state, ['type' => 'discard', 'card' => 'S6']);
        $game = new Canasta('2v2');
        $this->assertSame(['winners' => [0, 2]], $game->outcome($end->state));
        $this->assertSame([], $game->activeSeats($end->state));
        $this->assertSame(['discarded', 'roundEnded'], $this->types($end));
        // Bij een gelijke stand winnen beide partijen.
        $this->assertSame(['winners' => [0, 1, 2, 3]], $game->outcome([...$end->state, 'totals' => [4000, 4000]]));
    }

    public function testViewHidesHandsAndStock(): void
    {
        $game = new Canasta('1v1v1');
        $state = $this->state(['hands' => [['SA'], ['XX', 'XX'], ['H7']], 'stock' => ['D8', 'D9']], '1v1v1');
        $view = $game->view($state, 0);
        $json = json_encode($view, JSON_THROW_ON_ERROR);
        foreach (['XX', 'H7', 'D8', 'D9'] as $secret) {
            $this->assertStringNotContainsString('"' . $secret . '"', $json);
        }
        $this->assertSame([['SA'], 2, [1, 2, 1]], [$view['hand'], $view['stock'], array_column($view['players'], 'cards')]);
        $other = $game->view($state, 1);
        $this->assertSame([[], false, false], [$other['takeOptions'], $other['redPlayed'], $other['canAsk']]);

        // Ook de zetlog verraadt niet welke kaarten er gepakt zijn.
        $draw = $this->step([...$state, 'phase' => 'draw'], ['type' => 'draw']);
        $this->assertStringNotContainsString('D9', json_encode($draw->events, JSON_THROW_ON_ERROR));
    }

    public function testBotsPlayWholeGamesInEveryVariant(): void
    {
        foreach (['1v1v1', '2v2'] as $variant) {
            $game = new Canasta($variant);
            foreach ([1, 4, 7, 10] as $level) {
                $rng = $this->rng($level);
                $state = $game->start(range(0, $game->minPlayers() - 1), $game->normalizeSettings([]), $rng);
                for ($move = 0; $move < 4000 && $game->outcome($state) === null; $move++) {
                    $seat = $game->activeSeats($state)[0];
                    // Via JSON, zoals de database de staat bewaart.
                    $state = json_decode(json_encode($game->apply($state, $seat, $game->botMove($state, $seat, $level, $rng), $rng), JSON_THROW_ON_ERROR), true);
                    $count = array_sum(array_map(count(...), $state['hands'])) + count($state['stock']) + count($state['pile'])
                        + array_sum(array_map(static fn (array $melds): int => array_sum(array_map(count(...), $melds)), $state['melds']));
                    $this->assertSame(108, $count);
                }
                $this->assertNotNull($game->outcome($state), "$variant niveau $level eindigt niet");
            }
        }
    }

    public function testBotsPlayOnCorrectlyAfterTheReshuffle(): void
    {
        $threes = 0;
        foreach (['1v1', '1v1v1', '2v2'] as $variant) {
            $game = new Canasta($variant);
            foreach ([1, 5, 10] as $level) {
                $rng = $this->rng($level + 20);
                $state = [...$game->start(range(0, $game->minPlayers() - 1), $game->normalizeSettings([]), $rng), 'shuffled' => true];
                for ($move = 0; $move < 2000 && $state['round'] === 1 && $game->outcome($state) === null; $move++) {
                    $seat = $game->activeSeats($state)[0];
                    // Een ongeldige zet, zoals de stapel pakken of een rode drie spelen, geeft hier een fout.
                    $state = $game->apply($state, $seat, $game->botMove($state, $seat, $level, $rng), $rng);
                    if ($state['round'] === 1) {
                        $threes += count(array_filter($state['melds'], static fn (array $melds): bool => isset($melds['3'])));
                    }
                }
                $this->assertLessThan(2000, $move, "$variant niveau $level eindigt niet");
            }
        }
        $this->assertGreaterThan(0, $threes, 'Bots leggen na het schudden ook drieën neer.');
    }

    public function testStrongerBotsWinMoreOften(): void
    {
        foreach ([['1v1', 1, 6, 30, 22], ['1v1', 4, 9, 200, 115], ['2v2', 1, 6, 20, 16]] as [$variant, $low, $high, $games, $needed]) {
            $game = new Canasta($variant);
            $rng = $this->rng(7);
            $wins = 0;
            for ($i = 0; $i < $games; $i++) {
                $state = $game->start(range(0, $game->minPlayers() - 1), ['target' => '4000'], $rng);
                while (($outcome = $game->outcome($state)) === null) {
                    $seat = $game->activeSeats($state)[0];
                    $state = $game->apply($state, $seat, $game->botMove($state, $seat, $seat % 2 === $i % 2 ? $high : $low, $rng), $rng);
                }
                $wins += in_array($i % 2, $outcome['winners'], true) ? 1 : 0;
            }
            $this->assertGreaterThanOrEqual($needed, $wins, "$variant: niveau $high tegen $low");
        }
    }
}
