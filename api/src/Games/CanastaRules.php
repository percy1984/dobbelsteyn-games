<?php

declare(strict_types=1);

namespace Dg\Games;

/**
 * De losse regels van Canasta: kaartwaarden en wat een geldige combinatie is.
 *
 * Een kaart is kleur plus rang (`H7`, `ST`), een joker is `XX`. Er zijn twee pakken, dus dezelfde kaart
 * komt twee keer voor (jokers vier keer); welke van de twee maakt nooit uit.
 */
final class CanastaRules
{
    public const JOKER = 'XX';
    public const RANKS = ['4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K', 'A'];
    /** Zwarte drieën mogen alleen op tafel als je uitgaat. */
    public const BLACK_THREE = '3';
    public const CANASTA = 7;
    public const MAX_WILD = 3;

    /** @return list<string> alle 108 kaarten */
    public static function deck(): array
    {
        $cards = [self::JOKER, self::JOKER, self::JOKER, self::JOKER];
        foreach (['S', 'H', 'D', 'C'] as $suit) {
            foreach (['2', '3', ...self::RANKS] as $rank) {
                array_push($cards, $suit . $rank, $suit . $rank);
            }
        }

        return $cards;
    }

    public static function isWild(string $card): bool
    {
        return $card === self::JOKER || $card[1] === '2';
    }

    public static function isRedThree(string $card): bool
    {
        return $card === 'H3' || $card === 'D3';
    }

    public static function isBlackThree(string $card): bool
    {
        return $card === 'S3' || $card === 'C3';
    }

    public static function value(string $card): int
    {
        return match (true) {
            $card === self::JOKER => 50,
            str_contains('A2', $card[1]) => 20,
            str_contains('89TJQK', $card[1]) => 10,
            default => 5,
        };
    }

    /** @param list<string> $cards */
    public static function valueOf(array $cards): int
    {
        return array_sum(array_map(self::value(...), $cards));
    }

    /** Hoeveel punten je eerste combinaties van een ronde samen moeten zijn, bij deze totaalscore. */
    public static function minimum(int $total): int
    {
        return match (true) {
            $total < 0 => 15,
            $total < 1500 => 60,
            $total < 3000 => 90,
            default => 120,
        };
    }

    /**
     * Hoeveel wilde kaarten er nog bij deze combinatie mogen: er liggen altijd meer echte kaarten dan
     * wilde, en nooit meer dan drie wilde.
     *
     * @param list<string> $cards
     */
    public static function wildRoom(array $cards): int
    {
        $wild = count(array_filter($cards, self::isWild(...)));

        return max(0, min(self::MAX_WILD, count($cards) - $wild - 1) - $wild);
    }

    /**
     * Is dit een geldige combinatie van deze rang? Minstens drie kaarten, met meer echte dan wilde, en
     * hooguit drie wilde. Zwarte drieën alleen zonder wilde kaarten, tenzij drieën gewone kaarten zijn (`$plainThrees`,
     * na het schudden van de stapel).
     *
     * @param list<string> $cards
     */
    public static function isMeld(string $rank, array $cards, bool $plainThrees = false): bool
    {
        $wild = count(array_filter($cards, self::isWild(...)));
        $natural = 0;
        foreach ($cards as $card) {
            if (!self::isWild($card)) {
                if ($card[1] !== $rank || (!$plainThrees && self::isRedThree($card))) {
                    return false;
                }
                $natural++;
            }
        }
        if ($rank === self::BLACK_THREE && !$plainThrees) {
            return $wild === 0 && $natural >= 3;
        }

        return ($rank === self::BLACK_THREE || in_array($rank, self::RANKS, true)) && $natural > $wild && $wild <= self::MAX_WILD && $natural + $wild >= 3;
    }

    /**
     * Bonus voor een combinatie: 700 voor een canasta zonder wilde kaarten, 300 met.
     *
     * @param list<string> $cards
     */
    public static function bonus(array $cards): int
    {
        if (count($cards) < self::CANASTA) {
            return 0;
        }

        return array_filter($cards, self::isWild(...)) === [] ? 700 : 300;
    }

    /**
     * Haalt kaarten uit een hand; null als ze er niet allemaal in zitten.
     *
     * @param list<string> $hand
     * @param list<string> $cards
     * @return list<string>|null
     */
    public static function without(array $hand, array $cards): ?array
    {
        foreach ($cards as $card) {
            $index = array_search($card, $hand, true);
            if ($index === false) {
                return null;
            }
            unset($hand[$index]);
        }

        return array_values($hand);
    }

    /**
     * Op rang, met rode en zwarte drieën voorop en wilde kaarten achteraan.
     *
     * @param list<string> $cards
     * @return list<string>
     */
    public static function sort(array $cards): array
    {
        $order = array_flip(['3', ...self::RANKS, '2', 'X']);
        usort($cards, static fn (string $a, string $b): int => [$order[$a[1]], !self::isRedThree($a), $a] <=> [$order[$b[1]], !self::isRedThree($b), $b]);

        return $cards;
    }
}
