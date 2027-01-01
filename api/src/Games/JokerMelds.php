<?php

declare(strict_types=1);

namespace Dg\Games;

/**
 * De combinaties van Jokeren: setjes en straatjes, met jokers.
 *
 * Een kaart is kleur plus rang (`H7`, `ST`), een joker is `XX`. Er zijn twee pakken, dus dezelfde kaart
 * komt twee keer voor. Een combinatie is `['type' => 'set'|'run', 'cards' => [...]]`. Een straatje ligt
 * van laag naar hoog en heeft ook `suit` en `start` (1 is de lage aas, 14 de hoge), zodat vastligt waar
 * een joker voor staat.
 */
final class JokerMelds
{
    public const JOKER = 'XX';
    public const SUITS = ['S', 'H', 'D', 'C'];
    public const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K', 'A'];
    /** De rang op elke plek van een straatje; de aas is zowel de laagste als de hoogste. */
    public const LADDER = [1 => 'A', 2 => '2', 3 => '3', 4 => '4', 5 => '5', 6 => '6', 7 => '7', 8 => '8', 9 => '9', 10 => 'T', 11 => 'J', 12 => 'Q', 13 => 'K', 14 => 'A'];

    /** @return list<string> alle 108 kaarten */
    public static function deck(): array
    {
        $cards = [self::JOKER, self::JOKER, self::JOKER, self::JOKER];
        foreach (self::SUITS as $suit) {
            foreach (self::RANKS as $rank) {
                array_push($cards, $suit . $rank, $suit . $rank);
            }
        }

        return $cards;
    }

    /** De waarde op een plek in een straatje: de lage aas is 1, de hoge 11, een plaatje 10. */
    public static function ladderValue(int $position): int
    {
        return $position === 14 ? 11 : min($position, 10);
    }

    /** De waarde van een echte kaart in een setje of in je hand: een aas is daar altijd 11. */
    public static function handValue(string $card): int
    {
        return match (true) {
            $card[1] === 'A' => 11,
            ctype_digit($card[1]) => (int) $card[1],
            default => 10,
        };
    }

    /**
     * Hoeveel een combinatie waard is bij het op tafel komen. Een joker telt als de kaart waar hij voor staat.
     *
     * @param array{type: string, cards: list<string>, start?: int} $meld
     */
    public static function points(array $meld): int
    {
        if ($meld['type'] === 'set') {
            return count($meld['cards']) * self::handValue(self::naturals($meld['cards'])[0]);
        }
        $points = 0;
        foreach (array_keys($meld['cards']) as $index) {
            $points += self::ladderValue($meld['start'] + $index);
        }

        return $points;
    }

    /**
     * @param list<string> $cards
     * @return list<string>
     */
    public static function naturals(array $cards): array
    {
        return array_values(array_filter($cards, static fn (string $card): bool => $card !== self::JOKER));
    }

    /**
     * Maakt een combinatie van deze kaarten, in welke volgorde ze ook komen; null als het er geen is.
     *
     * @param list<string> $cards
     * @return array{type: string, cards: list<string>, suit?: string, start?: int}|null
     */
    public static function make(array $cards): ?array
    {
        $naturals = self::naturals($cards);
        if (count($cards) < 3 || count($naturals) < 2) {
            return null;
        }

        return $naturals[0][1] === $naturals[1][1] ? self::set($cards) : self::run($naturals[0][0], [], $cards);
    }

    /**
     * Legt kaarten bij een combinatie die er al ligt; null als ze daar niet passen.
     *
     * @param array{type: string, cards: list<string>, suit?: string, start?: int} $meld
     * @param list<string> $cards
     * @return array{type: string, cards: list<string>, suit?: string, start?: int}|null
     */
    public static function add(array $meld, array $cards): ?array
    {
        if ($cards === []) {
            return null;
        }
        if ($meld['type'] === 'set') {
            return self::set([...$meld['cards'], ...$cards]);
        }
        $fixed = [];
        foreach ($meld['cards'] as $index => $card) {
            $fixed[$meld['start'] + $index] = $card;
        }

        return self::run($meld['suit'], $fixed, $cards);
    }

    /**
     * Ruilt een joker op tafel voor de kaart waar hij voor staat; null als dat niet kan.
     *
     * @param array{type: string, cards: list<string>, suit?: string, start?: int} $meld
     * @return array{type: string, cards: list<string>, suit?: string, start?: int}|null
     */
    public static function swap(array $meld, string $card): ?array
    {
        foreach ($meld['cards'] as $index => $laid) {
            if ($laid !== self::JOKER || $card === self::JOKER) {
                continue;
            }
            $cards = $meld['cards'];
            $cards[$index] = $card;
            if ($meld['type'] === 'set' ? self::set($cards) !== null : $meld['suit'] . self::LADDER[$meld['start'] + $index] === $card) {
                return [...$meld, 'cards' => $cards];
            }
        }

        return null;
    }

    /**
     * Drie of vier kaarten van dezelfde rang, elk van een andere kleur.
     *
     * @param list<string> $cards
     * @return array{type: string, cards: list<string>}|null
     */
    private static function set(array $cards): ?array
    {
        $naturals = self::naturals($cards);
        $ranks = array_unique(array_map(static fn (string $card): string => $card[1], $naturals));
        if (count($cards) < 3 || count($cards) > 4 || count($ranks) !== 1 || count(array_unique($naturals)) !== count($naturals)
            || !self::enoughNaturals(count($naturals), count($cards))) {
            return null;
        }

        return ['type' => 'set', 'cards' => $cards];
    }

    /**
     * Een straatje van een kleur. Wat er al ligt (`$fixed`, plek naar kaart) blijft liggen. Jokers vullen
     * eerst gaten; wat overblijft komt aan de hoge kant, en anders aan de lage.
     *
     * @param array<int, string> $fixed
     * @param list<string> $cards
     * @return array{type: string, cards: list<string>, suit: string, start: int}|null
     */
    private static function run(string $suit, array $fixed, array $cards): ?array
    {
        $naturals = self::naturals($cards);
        $jokers = count($cards) - count($naturals);
        $aces = 0;
        $base = $fixed;
        foreach ($naturals as $card) {
            if ($card[0] !== $suit) {
                return null;
            }
            if ($card[1] === 'A') {
                $aces++;
                continue;
            }
            $position = (int) array_search($card[1], self::LADDER, true);
            if (isset($base[$position])) {
                return null;
            }
            $base[$position] = $card;
        }
        // Een aas past bovenaan of onderaan; met twee azen liggen ze aan allebei de kanten.
        $choices = [0 => [[]], 1 => [[14], [1]], 2 => [[1, 14]]][$aces] ?? [];
        foreach ($choices as $places) {
            $ladder = $base;
            foreach ($places as $position) {
                if (isset($ladder[$position])) {
                    continue 2;
                }
                $ladder[$position] = $suit . 'A';
            }
            if ($ladder === []) {
                continue;
            }
            $left = $jokers;
            for ($position = min(array_keys($ladder)); $position <= max(array_keys($ladder)); $position++) {
                if (!isset($ladder[$position])) {
                    $ladder[$position] = self::JOKER;
                    $left--;
                }
            }
            for (; $left > 0; $left--) {
                $next = max(array_keys($ladder)) < 14 ? max(array_keys($ladder)) + 1 : min(array_keys($ladder)) - 1;
                if ($next < 1) {
                    continue 2;
                }
                $ladder[$next] = self::JOKER;
            }
            ksort($ladder);
            if ($left === 0 && count($ladder) >= 3 && self::enoughNaturals(count(self::naturals(array_values($ladder))), count($ladder))) {
                return ['type' => 'run', 'cards' => array_values($ladder), 'suit' => $suit, 'start' => (int) array_key_first($ladder)];
            }
        }

        return null;
    }

    /** In een combinatie liggen altijd meer echte kaarten dan jokers. */
    private static function enoughNaturals(int $naturals, int $total): bool
    {
        return $naturals > $total - $naturals;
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
     * Op kleur en dan op rang, met de jokers achteraan. De kleuren wisselen rood en zwart af.
     *
     * @param list<string> $cards
     * @return list<string>
     */
    public static function sort(array $cards): array
    {
        $order = static fn (string $card): int => $card === self::JOKER
            ? 999
            : 100 * (int) strpos('SHCD', $card[0]) + (int) array_search($card[1], self::RANKS, true);
        usort($cards, static fn (string $a, string $b): int => $order($a) <=> $order($b));

        return $cards;
    }
}
