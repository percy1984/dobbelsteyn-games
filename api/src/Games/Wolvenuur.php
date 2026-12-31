<?php

declare(strict_types=1);

namespace Dg\Games;

use InvalidArgumentException;
use LogicException;

/**
 * Wolvenuur: een dorp met geheime wolven, voor een groep in een ruimte. Zie docs/wolvenuur.md.
 *
 * Het belangrijkste uitgangspunt: wie slaapt, krijgt niets over de nacht te weten. `viewAt()` geeft
 * zo'n speler de hele nacht precies hetzelfde antwoord. Alleen de telefoon met de stem krijgt te horen
 * wat er hardop geroepen moet worden, en dat hoort iedereen in de ruimte toch al.
 */
final class Wolvenuur implements SecretGame
{
    private const CHOICES = [
        'talk' => ['3', '2', '5', '8'],
        'tempo' => ['normal', 'calm', 'quick'],
        'reveal' => ['role', 'hidden'],
        'twilight' => ['off', 'on'],
        'curses' => ['off', 'on'],
    ];

    /** Zo lang is een rol 's nachts wakker, of er nu gekozen wordt of niet. */
    private const AWAKE_MS = ['calm' => 30_000, 'normal' => 22_000, 'quick' => 15_000];
    private const DUSK_MS = 9_000;
    private const DAWN_MS = 10_000;
    private const VERDICT_MS = 10_000;
    private const VOTE_MS = 60_000;
    /** Na zoveel stilte is de telefoon met de stem weg en staat het spel stil. */
    private const VOICE_GONE_MS = 10_000;
    /** Het vaste ritme waarmee telefoons 's nachts een nieuwe stand krijgen. */
    private const BEAT_MS = 1_500;
    /** Een oudere roep heeft geen zin meer. */
    private const CUE_MS = 8_000;

    private const ABSTAIN = -1;

    public static function team(string $role): string
    {
        return match ($role) {
            'wolf', 'shadow' => 'wolves',
            'wisp' => 'wisp',
            default => 'village',
        };
    }

    public function slug(): string
    {
        return 'wolvenuur';
    }

    public function minPlayers(): int
    {
        return 5;
    }

    public function maxPlayers(): int
    {
        return 18;
    }

    public function pollMs(array $state): int
    {
        return 1000;
    }

    public function settingsSchema(): array
    {
        $schema = [];
        foreach (self::CHOICES as $key => $choices) {
            $schema[] = ['key' => $key, 'type' => 'choice', 'default' => $choices[0], 'choices' => $choices];
        }

        return $schema;
    }

    public function normalizeSettings(array $settings): array
    {
        $normalized = [];
        foreach (self::CHOICES as $key => $choices) {
            $value = $settings[$key] ?? $choices[0];
            if (!in_array($value, $choices, true)) {
                throw new InvalidArgumentException("Ongeldige waarde voor $key.");
            }
            $normalized[$key] = $value;
        }

        return $normalized;
    }

    /**
     * De rollen voor een aantal spelers.
     *
     * @param array<string, string> $settings
     * @return list<string>
     */
    public static function deck(int $players, array $settings): array
    {
        $wolves = match (true) {
            $players <= 7 => 1,
            $players <= 11 => 2,
            $players <= 15 => 3,
            default => 4,
        };
        $deck = array_fill(0, $wolves, 'wolf');
        if ($settings['curses'] === 'on') {
            // Met een enkele wolf zou de Sterrenlezer nooit iets vinden.
            if ($wolves > 1) {
                $deck[0] = 'shadow';
            }
            if ($players >= 6) {
                $deck[] = 'wisp';
            }
        }
        array_push($deck, 'stargazer', 'herbalist');
        if ($settings['twilight'] === 'on') {
            $deck[] = 'bellringer';
            if ($players >= 7) {
                $deck[] = 'tracker';
            }
        }

        return array_pad($deck, $players, 'villager');
    }

    public function start(array $seatNos, array $settings, Rng $rng): array
    {
        return $this->startStep($seatNos, $settings, $rng, 0)->state;
    }

    public function startStep(array $seatNos, array $settings, Rng $rng, int $nowMs): GameStep
    {
        $count = count($seatNos);
        if ($count < $this->minPlayers() || $count > $this->maxPlayers()) {
            throw new InvalidArgumentException('Wolvenuur is voor 5 tot 18 spelers.');
        }
        $settings = $this->normalizeSettings($settings);

        return new GameStep([
            'settings' => $settings,
            'seats' => array_values($seatNos),
            'roles' => array_combine($seatNos, $rng->shuffle(self::deck($count, $settings))),
            'phase' => 'roles',
            'night' => 0,
            'steps' => [],
            'awake' => null,
            'until' => null,
            'paused' => null,
            'beat' => 0,
            'ready' => [],
            'picks' => [],
            'guarded' => null,
            'learned' => [],
            'votes' => [],
            'suspicion' => [],
            'dead' => [],
            'last' => null,
            'rounds' => [],
            'voice' => null,
            'cues' => [],
            'cueId' => 0,
            'winner' => null,
        ]);
    }

    /** Altijd alle levende spelers: wie er 's nachts echt iets mag doen, gaat niemand iets aan. */
    public function activeSeats(array $state): array
    {
        return $state['phase'] === 'over' ? [] : $this->alive($state);
    }

    public function isFreeMove(array $state, array $move): bool
    {
        return true;
    }

    public function isSecret(array $state): bool
    {
        return in_array($state['phase'], ['dusk', 'night'], true);
    }

    public function botMove(array $state, int $seatNo, int $level, Rng $rng): array
    {
        throw new LogicException('Bots spelen hier in tick().');
    }

    public function apply(array $state, int $seatNo, array $move, Rng $rng): array
    {
        return $this->applyStep($state, $seatNo, $move, $rng, 0)->state;
    }

    public function applyStep(array $state, int $seatNo, array $move, Rng $rng, int $nowMs): GameStep
    {
        if ($state['phase'] === 'over' || !in_array($seatNo, $state['seats'], true)) {
            throw new InvalidMove('Het spel is afgelopen.');
        }
        $target = $move['target'] ?? null;

        return new GameStep(match ($move['type'] ?? null) {
            'voice' => $this->takeVoice($state, $seatNo),
            'ready' => $this->ready($state, $seatNo),
            'pick' => $this->pick($state, $seatNo, is_int($target) ? $target : null),
            'vote' => $this->vote($state, $seatNo, is_int($target) ? $target : null),
            default => throw new InvalidMove('Onbekende zet.'),
        });
    }

    private function takeVoice(array $state, int $seat): array
    {
        if ($this->isSecret($state) && $state['paused'] === null) {
            throw new InvalidMove('Dat kan nu niet.');
        }
        $state['voice'] = $seat;

        return $state;
    }

    private function ready(array $state, int $seat): array
    {
        $allowed = $state['phase'] === 'roles' || ($state['phase'] === 'day' && $this->isAlive($state, $seat));
        if (!$allowed) {
            throw new InvalidMove('Dat kan nu niet.');
        }
        if (!in_array($seat, $state['ready'], true)) {
            $state['ready'][] = $seat;
        }

        return $state;
    }

    private function pick(array $state, int $seat, ?int $target): array
    {
        // Een melding voor alle gevallen, zodat ook de fout niets verraadt.
        if ($target === null || $state['paused'] !== null || !in_array($target, $this->targets($state, $seat), true)) {
            throw new InvalidMove('Dat kan nu niet.');
        }
        $state['picks'][$seat] = $target;
        if ($state['awake'] === 'stargazer') {
            // De schaduwwolf lijkt onschuldig.
            $state['learned'][$seat][$target] = $state['roles'][$target] === 'wolf';
        } elseif ($state['awake'] === 'tracker') {
            $state['learned'][$seat][$target] = in_array($state['roles'][$target], ['wolf', 'shadow', 'stargazer', 'herbalist'], true);
        }

        return $state;
    }

    private function vote(array $state, int $seat, ?int $target): array
    {
        if ($state['phase'] !== 'vote' || $state['paused'] !== null || !$this->isAlive($state, $seat)) {
            throw new InvalidMove('Je kunt nu niet stemmen.');
        }
        if ($target !== self::ABSTAIN && ($target === null || $target === $seat || !$this->isAlive($state, $target))) {
            throw new InvalidMove('Op deze speler kun je niet stemmen.');
        }
        $state['votes'][$seat] = $target;

        return $state;
    }

    public function isDue(array $state, array $bots, array $silentMs, int $nowMs): bool
    {
        if ($state['phase'] === 'over') {
            return false;
        }

        return $this->needsVoice($state, $silentMs)
            || $this->voiceGone($state, $silentMs) !== ($state['paused'] !== null)
            || ($state['paused'] === null && ($this->phaseDone($state, $bots, $nowMs) || ($this->isSecret($state) && $nowMs >= $state['beat'])));
    }

    public function tick(array $state, array $bots, array $silentMs, Rng $rng, int $nowMs): GameStep
    {
        if ($state['phase'] === 'over') {
            return new GameStep($state);
        }
        if ($this->needsVoice($state, $silentMs)) {
            $humans = array_keys($silentMs);
            $present = array_values(array_filter($humans, static fn (int $seat): bool => $silentMs[$seat] <= self::VOICE_GONE_MS));
            $state['voice'] = $present[0] ?? $humans[0];
        }

        $gone = $this->voiceGone($state, $silentMs);
        if ($gone && $state['paused'] === null) {
            $state['paused'] = $state['until'] === null ? 0 : max(0, $state['until'] - $nowMs);
        } elseif (!$gone && $state['paused'] !== null) {
            if ($state['until'] !== null) {
                // Ruim genoeg om de roep nog eens te horen en alsnog te kiezen.
                $state['until'] = $nowMs + max($state['paused'], 10_000);
                $last = $state['cues'][array_key_last($state['cues'])] ?? null;
                if ($last !== null) {
                    $state = $this->cue($state, $nowMs, $last['key'], $last['seat']);
                }
            }
            $state['paused'] = null;
        }

        if ($state['paused'] === null && $this->phaseDone($state, $bots, $nowMs)) {
            // Hooguit een fase per keer: na een lange stilte wordt er dus niets overgeslagen.
            $state = $this->advance($state, $bots, $rng, $nowMs);
        }
        $state['beat'] = $nowMs + self::BEAT_MS;

        return new GameStep($state);
    }

    /** @param array<int, int> $silentMs */
    private function needsVoice(array $state, array $silentMs): bool
    {
        return $silentMs !== [] && !isset($silentMs[$state['voice'] ?? -1]);
    }

    /** @param array<int, int> $silentMs */
    private function voiceGone(array $state, array $silentMs): bool
    {
        return ($silentMs[$state['voice'] ?? -1] ?? 0) > self::VOICE_GONE_MS;
    }

    /** @param array<int, int> $bots */
    private function phaseDone(array $state, array $bots, int $nowMs): bool
    {
        if ($state['until'] !== null && $nowMs >= $state['until']) {
            return true;
        }
        $humans = array_filter($state['seats'], static fn (int $seat): bool => !isset($bots[$seat]));
        $living = array_filter($humans, fn (int $seat): bool => $this->isAlive($state, $seat));

        return match ($state['phase']) {
            'roles' => array_diff($humans, $state['ready']) === [],
            'day' => array_diff($living, $state['ready']) === [],
            'vote' => array_diff($living, array_keys($state['votes'])) === [],
            default => false,
        };
    }

    /** @param array<int, int> $bots */
    private function advance(array $state, array $bots, Rng $rng, int $nowMs): array
    {
        switch ($state['phase']) {
            case 'roles':
            case 'verdict':
                return $this->nightfall($state, $nowMs);
            case 'dusk':
                $state['phase'] = 'night';

                return $this->wakeNext($state, $bots, $rng, $nowMs);
            case 'night':
                if ($state['awake'] === null) {
                    return $state['steps'] === [] ? $this->dawn($state, $nowMs) : $this->wakeNext($state, $bots, $rng, $nowMs);
                }

                return $this->sleepAgain($state, $bots, $rng, $nowMs);
            case 'dawn':
                $state['phase'] = 'day';
                $state['ready'] = [];
                $state['until'] = $nowMs + (int) $state['settings']['talk'] * 60_000;

                return $this->cue($state, $nowMs, 'day');
            case 'day':
                $state['phase'] = 'vote';
                $state['votes'] = [];
                $state['until'] = $nowMs + self::VOTE_MS;

                return $this->cue($state, $nowMs, 'vote');
            default:
                return $this->countVotes($state, $bots, $rng, $nowMs);
        }
    }

    private function nightfall(array $state, int $nowMs): array
    {
        $state['phase'] = 'dusk';
        $state['night']++;
        $state['until'] = $nowMs + self::DUSK_MS;
        $state['picks'] = [];
        // Ook rollen die er al uit liggen worden geroepen. De eerste nacht is er nog niets te beschermen
        // of te volgen, want dan leren de wolven elkaar alleen kennen.
        $order = $state['night'] === 1 ? ['stargazer', 'wolves'] : ['stargazer', 'herbalist', 'wolves', 'tracker'];
        $inPlay = array_map(self::nightGroup(...), $state['roles']);
        $state['steps'] = array_values(array_filter($order, static fn (string $step): bool => in_array($step, $inPlay, true)));

        return $this->cue($state, $nowMs, 'night');
    }

    private static function nightGroup(string $role): string
    {
        return self::team($role) === 'wolves' ? 'wolves' : $role;
    }

    /** @param array<int, int> $bots */
    private function wakeNext(array $state, array $bots, Rng $rng, int $nowMs): array
    {
        $step = array_shift($state['steps']);
        $state['awake'] = $step;
        $state['until'] = $nowMs + self::AWAKE_MS[$state['settings']['tempo']];
        if ($step !== 'wolves') {
            $state = $this->botPicks($state, $bots, $rng);
        }

        return $this->cue($state, $nowMs, "wake.$step");
    }

    /** @param array<int, int> $bots */
    private function sleepAgain(array $state, array $bots, Rng $rng, int $nowMs): array
    {
        $step = $state['awake'];
        if ($step === 'wolves' && $this->wolfPicks($state) === []) {
            // Bots volgen de keuze van de mensen en kiezen alleen zelf als niemand dat deed.
            $state = $this->botPicks($state, $bots, $rng);
        }
        $state['awake'] = null;
        $state['until'] = $nowMs + $rng->int(5_000, 8_000);

        return $this->cue($state, $nowMs, "sleep.$step");
    }

    /** @param array<int, int> $bots */
    private function botPicks(array $state, array $bots, Rng $rng): array
    {
        foreach ($bots as $seat => $level) {
            $targets = $this->targets($state, $seat);
            if ($targets !== []) {
                $state = $this->pick($state, $seat, WolvenuurBot::night($state, $seat, $level, $targets, $rng));
            }
        }

        return $state;
    }

    /** @return list<int> de keuzes van de levende wolven */
    private function wolfPicks(array $state): array
    {
        return array_values(array_filter(
            $state['picks'],
            static fn (int $seat): bool => self::team($state['roles'][$seat]) === 'wolves',
            ARRAY_FILTER_USE_KEY,
        ));
    }

    private function dawn(array $state, int $nowMs): array
    {
        $guarded = null;
        foreach ($state['picks'] as $seat => $target) {
            if ($state['roles'][$seat] === 'herbalist') {
                $guarded = $target;
            }
        }
        $state['guarded'] = $guarded;
        // Bij gelijke stemmen telt wie het eerst gekozen werd.
        $victim = null;
        $counts = array_count_values($this->wolfPicks($state));
        if ($counts !== []) {
            $victim = array_search(max($counts), $counts, true);
        }
        if ($victim === $guarded) {
            $victim = null;
        }

        $state['phase'] = 'dawn';
        $state['picks'] = [];
        $state['until'] = $nowMs + self::DAWN_MS;
        $state['last'] = ['type' => 'night', 'seat' => $victim, 'votes' => []];
        if ($victim === null) {
            return $this->cue($state, $nowMs, $state['night'] === 1 ? 'dawn.first' : 'dawn.quiet');
        }
        $state = $this->eliminate($state, $victim, 'night');

        return $this->checkWinner($this->cue($state, $nowMs, 'dawn.victim', $victim), $nowMs);
    }

    /** @param array<int, int> $bots */
    private function countVotes(array $state, array $bots, Rng $rng, int $nowMs): array
    {
        foreach ($bots as $seat => $level) {
            if ($this->isAlive($state, $seat) && !isset($state['votes'][$seat])) {
                $targets = array_values(array_diff($this->alive($state), [$seat]));
                $state['votes'][$seat] = WolvenuurBot::vote($state, $seat, $level, $targets, $rng);
            }
        }

        $counts = [];
        foreach ($state['votes'] as $seat => $target) {
            $counts[$target] = ($counts[$target] ?? 0) + ($state['roles'][$seat] === 'bellringer' ? 2 : 1);
        }
        $abstained = $counts[self::ABSTAIN] ?? 0;
        unset($counts[self::ABSTAIN]);
        $top = $counts === [] ? 0 : max($counts);
        $leaders = array_keys($counts, $top, true);
        $out = $top > $abstained && count($leaders) === 1 ? $leaders[0] : null;

        $votes = [];
        foreach ($state['votes'] as $seat => $target) {
            $votes[] = ['seat' => $seat, 'target' => $target === self::ABSTAIN ? null : $target];
        }
        $state['phase'] = 'verdict';
        $state['until'] = $nowMs + self::VERDICT_MS;
        $state['last'] = ['type' => 'vote', 'seat' => $out, 'votes' => $votes];
        $state['rounds'][] = ['day' => $state['night'], 'seat' => $out, 'votes' => $votes];
        $state['votes'] = [];
        if ($out === null) {
            return $this->cue($state, $nowMs, 'verdict.none');
        }

        if ($state['settings']['reveal'] === 'role') {
            $guilty = self::team($state['roles'][$out]) === 'wolves';
            foreach ($votes as $vote) {
                if ($vote['target'] === $out) {
                    $state['suspicion'][$vote['seat']] = ($state['suspicion'][$vote['seat']] ?? 0) + ($guilty ? -1 : 1);
                }
            }
        }
        $state = $this->cue($this->eliminate($state, $out, 'vote'), $nowMs, 'verdict.out', $out);
        if ($state['roles'][$out] === 'wisp') {
            return $this->finish($state, 'wisp', $nowMs);
        }

        return $this->checkWinner($state, $nowMs);
    }

    private function eliminate(array $state, int $seat, string $cause): array
    {
        $state['dead'][] = ['seat' => $seat, 'cause' => $cause, 'night' => $state['night']];

        return $state;
    }

    private function checkWinner(array $state, int $nowMs): array
    {
        $alive = $this->alive($state);
        $wolves = count(array_filter($alive, static fn (int $seat): bool => self::team($state['roles'][$seat]) === 'wolves'));
        if ($wolves === 0) {
            return $this->finish($state, 'village', $nowMs);
        }

        return $wolves * 2 >= count($alive) ? $this->finish($state, 'wolves', $nowMs) : $state;
    }

    private function finish(array $state, string $winner, int $nowMs): array
    {
        $state['phase'] = 'over';
        $state['winner'] = $winner;
        $state['until'] = null;

        return $this->cue($state, $nowMs, "over.$winner");
    }

    private function cue(array $state, int $nowMs, string $key, ?int $seat = null): array
    {
        $state['cues'][] = ['id' => ++$state['cueId'], 'at' => $nowMs, 'key' => $key, 'seat' => $seat];
        $state['cues'] = array_slice($state['cues'], -4);

        return $state;
    }

    private function isAlive(array $state, int $seat): bool
    {
        return in_array($seat, $this->alive($state), true);
    }

    /** @return list<int> */
    private function alive(array $state): array
    {
        return array_values(array_diff($state['seats'], array_column($state['dead'], 'seat')));
    }

    private function isAwake(array $state, int $seat): bool
    {
        return $state['phase'] === 'night'
            && $state['awake'] !== null
            && $this->isAlive($state, $seat)
            && self::nightGroup($state['roles'][$seat]) === $state['awake'];
    }

    /** @return list<int> wie deze speler nu mag kiezen; leeg voor wie slaapt */
    private function targets(array $state, int $seat): array
    {
        if (!$this->isAwake($state, $seat)) {
            return [];
        }
        $alive = $this->alive($state);
        $picked = isset($state['picks'][$seat]);

        return array_values(match ($state['awake']) {
            // Kijken en volgen kan een keer per nacht.
            'stargazer' => $picked ? [] : array_diff($alive, [$seat], array_keys($state['learned'][$seat] ?? [])),
            'tracker' => $picked ? [] : array_diff($alive, [$seat]),
            'herbalist' => array_diff($alive, [$state['guarded']]),
            default => $state['night'] === 1
                ? []
                : array_filter($alive, static fn (int $target): bool => self::team($state['roles'][$target]) !== 'wolves'),
        });
    }

    public function outcome(array $state): ?array
    {
        if ($state['phase'] !== 'over') {
            return null;
        }

        return ['winners' => array_values(array_filter(
            $state['seats'],
            static fn (int $seat): bool => self::team($state['roles'][$seat]) === $state['winner'],
        ))];
    }

    public function view(array $state, int $seatNo): array
    {
        return $this->viewAt($state, $seatNo, 0);
    }

    public function viewAt(array $state, int $seatNo, int $nowMs): array
    {
        $secret = $this->isSecret($state);
        $over = $state['phase'] === 'over';
        $alive = $this->alive($state);
        $known = $over ? $state['seats'] : ($state['settings']['reveal'] === 'role' ? array_column($state['dead'], 'seat') : []);
        $timed = in_array($state['phase'], ['day', 'vote'], true);
        $deck = array_count_values($state['roles']);
        ksort($deck);

        return [
            'phase' => $secret ? 'night' : $state['phase'],
            'night' => $state['night'],
            'settings' => $state['settings'],
            'deck' => array_map(static fn (string $role, int $count): array => ['role' => $role, 'count' => $count], array_keys($deck), $deck),
            'players' => array_map(static fn (int $seat): array => [
                'seat' => $seat,
                'alive' => in_array($seat, $alive, true),
                'role' => in_array($seat, $known, true) ? $state['roles'][$seat] : null,
            ], $state['seats']),
            'myRole' => $state['roles'][$seatNo],
            'awake' => $this->isAwake($state, $seatNo) ? $this->awakeView($state, $seatNo) : null,
            'ready' => $secret ? [] : $state['ready'],
            // Alleen wie er gestemd heeft; op wie blijft geheim tot iedereen klaar is.
            'voted' => $state['phase'] === 'vote' ? array_keys($state['votes']) : [],
            'myVote' => $state['phase'] === 'vote' ? ($state['votes'][$seatNo] ?? null) : null,
            'last' => $secret ? null : $state['last'],
            // Alle uitgetelde stemmingen, voor iedereen gelijk. Een spel van voor dit veld kent het nog niet.
            'rounds' => $state['rounds'] ?? [],
            'winner' => $state['winner'],
            'remaining' => $timed ? ($state['paused'] ?? max(0, $state['until'] - $nowMs)) : null,
            'paused' => $state['paused'] !== null,
            'voice' => $state['voice'],
            'cues' => $state['voice'] === $seatNo
                ? array_values(array_filter($state['cues'], static fn (array $cue): bool => $nowMs - $cue['at'] < self::CUE_MS))
                : [],
        ];
    }

    /** Wat een speler ziet die nu geroepen is. @return array<string, mixed> */
    private function awakeView(array $state, int $seat): array
    {
        $mates = [];
        if ($state['awake'] === 'wolves') {
            foreach ($this->alive($state) as $other) {
                if ($other !== $seat && self::team($state['roles'][$other]) === 'wolves') {
                    $mates[] = ['seat' => $other, 'pick' => $state['picks'][$other] ?? null];
                }
            }
        }
        $learned = [];
        foreach ($state['learned'][$seat] ?? [] as $target => $value) {
            $learned[] = ['seat' => $target, 'value' => $value];
        }

        return [
            'step' => $state['awake'],
            'targets' => $this->targets($state, $seat),
            'pick' => $state['picks'][$seat] ?? null,
            'mates' => $mates,
            'learned' => $learned,
        ];
    }
}
