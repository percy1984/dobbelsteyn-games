<?php

declare(strict_types=1);

namespace Dg\Games;

/**
 * De tuin van Pandatuin: zeshoekige percelen rond een vijver, kanalen, bamboe en de twee figuren.
 *
 * Een plek is "q,r" (axiale coordinaten); de vijver ligt op "0,0". Een kanaal ligt tussen twee percelen
 * en heet "plek|plek", in vaste volgorde. De klasse kent geen beurten of spelers.
 */
final class PandaMap
{
    public const POND = '0,0';
    public const COLORS = ['green', 'yellow', 'pink'];
    public const IMPROVEMENTS = ['watershed', 'fertilizer', 'enclosure'];
    public const MAX_HEIGHT = 4;

    /** Zes richtingen, met de klok mee. */
    public const DIRECTIONS = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]];

    /** @var array<string, list<string>> */
    private static array $neighbours = [];

    /**
     * @param array<string, array{color: string, bamboo: int, improvement: string|null, wet: bool}> $plots
     *        `wet`: heeft ooit water gehad, want dan groeit er eenmalig een stuk bamboe
     * @param list<string> $channels
     * @param array<string, int> $stock stukken bamboe die er nog zijn, per kleur
     */
    public function __construct(
        public array $plots = [],
        public array $channels = [],
        public string $gardener = self::POND,
        public string $panda = self::POND,
        public array $stock = ['green' => 28, 'yellow' => 26, 'pink' => 24],
    ) {
    }

    /** @param array<string, mixed> $data */
    public static function from(array $data): self
    {
        return new self($data['plots'], $data['channels'], $data['gardener'], $data['panda'], $data['stock']);
    }

    /** @return array<string, mixed> */
    public function toArray(): array
    {
        return get_object_vars($this);
    }

    /** @return list<string> de zes buurplekken, met de klok mee */
    public static function neighbours(string $spot): array
    {
        return self::$neighbours[$spot] ??= array_map(static fn (array $step): string => self::shift($spot, $step), self::DIRECTIONS);
    }

    /** @param array{int, int} $step */
    public static function shift(string $spot, array $step, int $times = 1): string
    {
        [$q, $r] = array_map(intval(...), explode(',', $spot));

        return ($q + $step[0] * $times) . ',' . ($r + $step[1] * $times);
    }

    public static function edge(string $a, string $b): string
    {
        return strcmp($a, $b) < 0 ? "$a|$b" : "$b|$a";
    }

    /** @return list<string> plekken waar een nieuw perceel mag: naast de vijver of naast twee percelen */
    public function openSpots(): array
    {
        $touching = [];
        foreach (array_keys($this->plots) as $plot) {
            foreach (self::neighbours($plot) as $spot) {
                $touching[$spot] = ($touching[$spot] ?? 0) + 1;
            }
        }
        foreach (self::neighbours(self::POND) as $spot) {
            $touching[$spot] = 2;
        }

        return array_values(array_filter(
            array_map(strval(...), array_keys($touching)),
            fn (string $spot): bool => $touching[$spot] >= 2 && $spot !== self::POND && !isset($this->plots[$spot]),
        ));
    }

    public function irrigated(string $plot): bool
    {
        if (!isset($this->plots[$plot])) {
            return false;
        }
        if ($this->plots[$plot]['improvement'] === 'watershed') {
            return true;
        }
        foreach (self::neighbours($plot) as $next) {
            if ($next === self::POND || in_array(self::edge($plot, $next), $this->channels, true)) {
                return true;
            }
        }

        return false;
    }

    /** @return array<string, true> de twee hoekpunten van een kanaal; elk hoekpunt is het raakpunt van drie plekken */
    private static function corners(string $a, string $b): array
    {
        $corners = [];
        foreach (array_intersect(self::neighbours($a), self::neighbours($b)) as $c) {
            $corner = [$a, $b, $c];
            sort($corner);
            $corners[implode('|', $corner)] = true;
        }

        return $corners;
    }

    /** @return list<string> waar een kanaal mag: tussen twee percelen, aansluitend op de vijver of een ander kanaal */
    public function openEdges(): array
    {
        $network = [];
        foreach ($this->channels as $channel) {
            $network += self::corners(...explode('|', $channel));
        }
        $edges = [];
        foreach (array_keys($this->plots) as $a) {
            foreach (self::neighbours($a) as $b) {
                $edge = self::edge($a, $b);
                if (strcmp($a, $b) > 0 || !isset($this->plots[$b]) || in_array($edge, $this->channels, true)) {
                    continue;
                }
                foreach (array_keys(self::corners($a, $b)) as $corner) {
                    if (isset($network[$corner]) || in_array(self::POND, explode('|', $corner), true)) {
                        $edges[] = $edge;
                        break;
                    }
                }
            }
        }

        return $edges;
    }

    /** @return list<string> waar een figuur in een rechte lijn heen kan, zonder over een gat te gaan */
    public function reach(string $from): array
    {
        $spots = [];
        foreach (self::DIRECTIONS as $step) {
            for ($spot = self::shift($from, $step); $spot === self::POND || isset($this->plots[$spot]); $spot = self::shift($spot, $step)) {
                $spots[] = $spot;
            }
        }

        return $spots;
    }

    /** @return list<string> percelen waar een verbetering op mag: nog zonder bamboe en zonder verbetering */
    public function improvable(): array
    {
        return array_keys(array_filter($this->plots, static fn (array $plot): bool => $plot['bamboo'] === 0 && $plot['improvement'] === null));
    }

    public function place(string $spot, string $color, ?string $improvement): void
    {
        $this->plots[$spot] = ['color' => $color, 'bamboo' => 0, 'improvement' => $improvement, 'wet' => false];
        $this->water();
    }

    public function dig(string $edge): void
    {
        $this->channels[] = $edge;
        $this->water();
    }

    public function improve(string $plot, string $improvement): void
    {
        $this->plots[$plot]['improvement'] = $improvement;
        $this->water();
    }

    /** Percelen die voor het eerst water krijgen, laten meteen een stuk bamboe groeien. */
    private function water(): void
    {
        foreach ($this->plots as $spot => $plot) {
            if (!$plot['wet'] && $this->irrigated($spot)) {
                $this->plots[$spot]['wet'] = true;
                $this->grow($spot);
            }
        }
    }

    public function grow(string $plot): void
    {
        ['color' => $color, 'bamboo' => $bamboo, 'improvement' => $improvement] = $this->plots[$plot];
        $more = min($improvement === 'fertilizer' ? 2 : 1, self::MAX_HEIGHT - $bamboo, $this->stock[$color]);
        $this->plots[$plot]['bamboo'] += $more;
        $this->stock[$color] -= $more;
    }

    /** De tuinier laat bamboe groeien op zijn perceel en de buren met dezelfde kleur, als er water is. */
    public function moveGardener(string $to): void
    {
        $this->gardener = $to;
        if ($to === self::POND) {
            return;
        }
        foreach ([$to, ...self::neighbours($to)] as $plot) {
            if (($this->plots[$plot]['color'] ?? null) === $this->plots[$to]['color'] && $this->irrigated($plot)) {
                $this->grow($plot);
            }
        }
    }

    /** De panda eet een stuk bamboe; geeft de kleur, of null als er niets te eten is. */
    public function movePanda(string $to): ?string
    {
        $this->panda = $to;
        if ($to === self::POND || $this->plots[$to]['bamboo'] === 0 || $this->plots[$to]['improvement'] === 'enclosure') {
            return null;
        }
        $this->plots[$to]['bamboo']--;

        return $this->plots[$to]['color'];
    }

    /** @return array<string, int> de hoogte van de bamboe per perceel */
    public function heights(): array
    {
        return array_map(static fn (array $plot): int => $plot['bamboo'], $this->plots);
    }
}
