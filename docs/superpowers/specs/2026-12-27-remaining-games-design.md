# Remaining games: rules, design and work per game

Date: 2026-12-27. Status: approved by Percy on 2026-12-27, including the order and working through automatically with a pull request per phase.

Covers all 16 open game issues: #19, #20, #21, #22, #24, #25, #26, #27, #28, #30, #31, #32, #33, #34, #68 and #69.
The three Canasta issues share one rule engine, so there are 14 rule sets.

How to read the rules:

- **[S]** taken from a source listed at the bottom.
- **[P]** decided by Percy in an issue or in the platform design.
- **[C]** Claude's proposal or knowledge, to be corrected by Percy.

## Intent and why

A website with card and board games to play with colleagues and family, in the same room, each on their own phone [P]. The platform works and three games are playable (Tic-Tac-Toe, 31-en, Drie op een rij). Of the open issues only #69 contains real rules and #68 a direction. The other issues all say "rules and design follow from Percy". This document fills that gap, so that each game can be approved, corrected and then built one at a time.

**Goals:** playable on an Android phone and on desktop, humans and bots mixed, bot levels 1 to 10, Dutch and English, WCAG AA.

**Non-goals:** accounts, rankings, spectators, expansions of commercial games.

**Anti-goals:** hidden cards leaking to another player's browser; a hand of cards that cannot be read on a phone; copied artwork, sound or rulebook text of a commercial game.

## Overview

| Issue | Game | Players | Hidden info | Rules status | Relative size | Waits for |
| --- | --- | --- | --- | --- | --- | --- |
| #20 | Nim | 2 | no | complete | S | - |
| #21 | Super-Tic-Tac-Toe | 2 | no | complete | S | - |
| #19 | Mancala | 2 | no | complete, variant to confirm | S | - |
| #33 | Fire-and-Ice | 2 | no | complete | S/M | - |
| #22 | Take-5 | 2-10 | yes, simultaneous | complete | M | - |
| #25 | Klein Hartenjagen | 3-4 | yes | proposal | M | - |
| #30 | Love Letters | 2-6 | yes | complete | M | - |
| #24 | Blufpoker | 2-8 | yes | proposal | M | - |
| #34 | Maxxen (Mexen) | 2-10 | no | complete | S/M | - |
| #26 | Canasta 1v1 | 2 | yes | complete (house rules) | L (the engine) | - |
| #27 | Canasta 2v2 | 4 | yes | complete (house rules) | M on top of #26 | - |
| #28 | Canasta 1v1v1 | 3 | yes | complete (house rules) | S on top of #26 | - |
| #68 | Battle Chess | 2 | no | complete (chess) | L, mostly art | - |
| #69 | ICQ-chess | 2 | no, real-time | nearly complete [P] | L, technical risk | - |
| #31 | Machiavelli | 2-7 | yes | complete, own building list | L | - |
| #32 | Takenoko | 2-4 | yes | complete, own objective cards | XL | - |

## Approaches

1. **One issue at a time, in issue order.** Simple, but shared parts (jokers, search for bots, teams) are reinvented or retrofitted.
2. **Build all shared parts first, then the games.** Clean, but nothing new is playable for a long time and shared code is designed before its users exist.
3. **In families, where the first game of a family delivers the shared part (recommended).** Each step gives a playable game, and the second game in the family proves that the shared part is really shared.

Proposed order for approach 3:

| Step | Games | Delivers for later |
| --- | --- | --- |
| 0 | Platform fixes (see below) | several winners, several active players |
| 1 | Nim, Super-Tic-Tac-Toe, Mancala, Fire-and-Ice | one shared game-tree search for bots |
| 2 | Take-5, Klein Hartenjagen, Love Letters | card hand component, private information in the UI |
| 3 | Blufpoker, Maxxen | dice and cup component |
| 4 | Canasta 1v1, then 1v1v1, then 2v2 | jokers, double deck, teams |
| 5 | Battle Chess, then ICQ-chess (after a spike) | chess pieces and board; real-time |
| 6 | Machiavelli, Takenoko | - |

## What the platform needs first

Found by reading the code; each item names the game that needs it.

| # | Gap | Where | Needed by | Work |
| --- | --- | --- | --- | --- |
| P1 | With several winners only the first is named, and a co-winner is told that somebody else won | `game-stage.ts`, `statusText` | Take-5, Hartenjagen, Canasta 2v2, Love Letters | "You win together with ..." and team text |
| P2 | With several active seats only the first is named | `game-stage.ts`, `statusText` | Take-5 | "Waiting for 3 players" |
| P3 | No jokers in the card sets; `parseCard` accepts exactly two characters | `card.models.ts`, `import-cards.mjs`, `public/cards/sets/` | Canasta | two jokers per set, card label in NL/EN |
| P4 | Card ids are unique per card; a double deck has every card twice | `card.models.ts` | Canasta | physical id with a copy number (`HA.1`, `HA.2`); face derived from it |
| P5 | No teams, and players cannot choose a seat; the seat is the first free number | `LobbyService::freeSeatNo` | Canasta 2v2 | managers can swap two seats in the lobby; team shown next to the name |
| P6 | Bots and time only advance on a request, and polling is every 2 s | `GameRunner`, `LobbyPoller` | ICQ-chess | see ICQ-chess |
| P7 | `battle-chess` and `icq-chess` are not in the catalog | `game-catalog.ts`, `nl.ts`, `en.ts` | #68, #69 | two tiles, "Binnenkort" until built |
| P9 | The cards only come in four colours | card sets, `CardPreferences` | all card games | own choice per player: four colours or red and black [P] |
| P8 | README still says 17 games with two playable | `README.md` | - | update with the first game |

What already fits and needs no work: hidden information (`view`), simultaneous turns (`activeSeats`), the event log and free moves (`EventedGame`), lobby settings, per-player card preferences, bot replacement and reconnecting.

**Private results.** The event log goes to everybody. Anything one player may see (the card seen with the Priest, the dice under the cup) goes in `view()`, never in an event.

**Bots and secrets.** `botMove()` receives the full state. Every bot must therefore first reduce it to what a human in that seat knows. Each game gets a test for this: change the hidden part of the state, keep the rest, and the bot must make the same move with the same random numbers. 31-en already works this way.

## The same for every game (definition of done)

1. `api/src/Games/<Name>.php`, registered in `GameRegistry::default()`; `EventedGame` unless noted otherwise.
2. A subclass of `GameContractTestCase`, plus the rule tests listed per game.
3. Bots 1 to 10 in `<Name>Bot.php` with a `PROFILES` table, as in 31-en.
4. Component in `src/app/games/<slug>/`, registered in `GAME_COMPONENTS`; `playable: true` in the catalog.
5. Portrait phone (from 360 px wide), landscape, tablet and desktop, without scrolling during a turn. Touch targets of at least 44 px. Select and then confirm, as in 31-en.
6. Keyboard and screen reader: every cell or card is a button with a full label, moves are announced through a calm live region, colour is never the only signal.
7. `prefers-reduced-motion` gets a short, quiet variant.
8. Texts in `nl.ts` and `en.ts`, a "How does it work?" panel in our own words, a tile image drawn by us.
9. `docs/<slug>.md` with rules, settings, moves, events and the bot table.

### Bot levels: shared scale

All games use the error chance that 31-en already uses. An "error" is a random but legal move. Each game adds its own knowledge or search depth, in the tables below.

| Level | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Error chance | 60% | 45% | 35% | 25% | 18% | 12% | 8% | 4% | 2% | 0% |

A bot computes inside the request that holds the lobby lock. Budget: at most about 1 second per move [C], with iterative deepening that stops at the budget. To be measured on Hostinger, because that server is slower than a developer machine.

---

## Step 1: open two-player board games

Shared part: `api/src/Games/Search/`, a small alpha-beta search used by Mancala, Super-Tic-Tac-Toe, Fire-and-Ice and later chess.

### #20 Nim

**Rules [C].** Rows of matches. In your turn you pick one row and take one or more matches from it. Then it is the other player's turn. With a single row you may take at most three per turn [C]; without a maximum the first player could always win in one move.

**Settings**

| Key | Choices | Default |
| --- | --- | --- |
| `rows` [P] | `15` (one row), `7-5-3` | `7-5-3` |
| `max` (per turn) [P, added after playing] | `3`, `free` (three rows only) | `3` |
| `last` (whoever takes the last match) [P] | `loses`, `wins` | `loses` |
| `starter` [P] | `random`, `first`, `second` | `random` |

**Moves:** `{type: 'take', row, count}`. **End:** no matches left; the winner depends on `last`. No draws.

**Bots.** Nim is mathematically solved, so level 10 never makes a mistake: it plays the winning move whenever there is one. Levels 1 to 9 play the same strategy with the shared error chance; levels 1 to 3 additionally never look at the strategy but only take an immediate win.

**UI.** Matches in rows. Tap a match to select it and everything to the right of it, confirm with "Take 3". Taken matches slide away and stay visible for a moment, so the other player sees what happened.

**Tests:** taking from an empty row, zero or too many; both endings; level 10 wins from every winning position (small boards, exhaustive).

### #21 Super-Tic-Tac-Toe

**Rules [C].** Nine small boards form one large board. The cell you play in decides which small board your opponent must play in. Three in a row on a small board wins that board. Three won boards in a row wins the game. If you are sent to a board that is already won or full, you may choose any open board.

**Settings**

| Key | Choices | Default |
| --- | --- | --- |
| `tie` (nobody has three boards in a row) | `draw`, `most-boards` | `draw` |
| `starter` | `random`, `first`, `second` | `random` |

**Moves:** `{type: 'place', board, cell}`.

**Bots.** Levels 1-2: wins or blocks a small board only. Levels 3-5: search depth 2. Levels 6-7: depth 3-4. Levels 8-9: depth 5-6. Level 10: as deep as the time budget allows. The evaluation counts won boards, open twos, centre boards and whether the move gives the opponent a free choice.

**UI.** The hard part is the phone: 81 cells at 360 px is about 38 px per cell, below the 44 px target. Solution: the board that must be played is highlighted; tapping it enlarges it to a 3x3 with large cells, with the overview kept small above it. On desktop you play directly. Won boards get a large X or O on top.

**Tests:** forced board, free choice for a won or full board, winning a small and the large board, draw and `most-boards`.

### #19 Mancala

**Rules [C], variant Kalah.** Each player has 6 pits and a store. You take all seeds from one of your pits and sow them one by one counter-clockwise, including your own store and skipping your opponent's store. If the last seed lands in your store, you play again. If it lands in an empty pit on your side, you capture that seed and everything in the pit opposite, provided there is something in that pit. When one side is empty the game ends and the other player adds the seeds still on their side to their own store. Most seeds wins; equal is a draw.

**Settings**

| Key | Choices | Default |
| --- | --- | --- |
| `seeds` per pit | `3`, `4`, `5`, `6` | `4` |
| `capture` | `on`, `off` | `on` |
| `starter` | `random`, `first`, `second` | `random` |

**Moves:** `{type: 'sow', pit}`. **Events:** the path of every seed, so the client can animate the sowing.

**Bots.** Levels 1-2: looks only at an extra turn. Levels 3-5: depth 2. Levels 6-7: depth 4. Levels 8-9: depth 6-8. Level 10: time budget. Evaluation: difference between the stores, plus seeds on your own side near the end.

**UI.** On a portrait phone the board stands upright, with your own pits on the left and your store at the bottom (so sowing still runs counter-clockwise). The number is always next to the seeds. Seeds move one at a time; the speed goes up for long moves.

**Tests:** skipping the opponent's store, more than 13 seeds (all the way round), extra turn, capture with and without seeds opposite, capture off, sweeping up at the end, draw.

### #33 Fire-and-Ice

**Rules [S].** The board has 7 islands with 7 holes each. The islands lie in the same pattern as the holes on an island. Fire starts with one peg on the centre of the centre island and moves first. A turn has two parts:

1. Move one of your own pegs to an empty hole: anywhere on the same island, or to the **same position** on another island.
2. The hole you left gets a peg of your **opponent**.

You control an island with three of your own pegs on a line or on the ring. Whoever first controls three islands that together form a line or the ring wins. Passing is not allowed.

**The seven lines.** The sources show these only as a diagram. Written out [C], with corners T, L, R, ring positions TL, TR, B and centre C: `T-TL-L`, `T-TR-R`, `L-B-R`, `T-C-B`, `L-C-TR`, `R-C-TL` and the ring `TL-TR-B`.

**What the sources leave open, and my answer [C]**

- *Do the pegs run out?* No. Every turn adds one peg, and the board is full after 48 turns with 25 fire and 24 ice pegs. That matches the 25 pegs per player in the box.
- *Can it be a draw?* No (reasoned, and checked with 5,000 random games). In this pattern a completely filled island always has exactly one owner, and the same holds for the seven islands together. A full board therefore always has a winner.
- *Can both control the same island?* No, because two lines always share a hole.
- *Can control change?* Yes. It is recalculated after every turn.
- *Your move makes your opponent win?* Then your opponent wins.
- *You cannot move at all?* Then your turn is skipped. This is very unlikely.

**Settings:** `starter` (`random`, `first`, `second`; the starter is Fire). **Moves:** `{type: 'move', from: [island, hole], to: [island, hole]}`.

**Bots.** Levels 1-2: takes a win, otherwise random. Levels 3-5: depth 1-2. Levels 6-8: depth 3. Levels 9-10: depth 4 or the time budget. Evaluation: controlled islands, lines with two islands, islands with two pegs on an open line.

**UI.** Seven triangular islands; tap a peg and the legal holes light up. 49 holes on a 360 px screen are small, so tapping an island enlarges it, using the same component idea as Super-Tic-Tac-Toe. Fire and ice also differ in shape (flame and crystal), not only in colour.

**Tests:** all seven lines, both kinds of moves, illegal jump to another position on another island, control gained and lost, win for the opponent through your own move, and 1,000 random games that all end with exactly one winner.

---

## Step 2: card games with a hand

Shared part: a `CardHand` component (fan that always fits the width, select, reorder, keyboard) and trick display.

### #22 Take-5

**Rules [S].** 104 cards, 1 to 104. Everybody gets 10 cards; four cards start four rows. All players choose a card at the same time. The cards are revealed and placed from low to high, each in the row whose last card is the closest lower one. If yours is the sixth card in a row, you take the five cards and your card starts the row again. If your card is lower than all row ends, you choose a row, take it, and your card starts it. After 10 turns the round ends and the penalty points are added up. The game ends when somebody has 66 points or more; the lowest total wins.

Penalty points: 55 = 7; other multiples of 11 = 5; multiples of 10 = 3; other multiples of 5 = 2; the rest 1.

**Settings**

| Key | Choices | Default |
| --- | --- | --- |
| `end` | `66`, `33`, `100`, `one-round`, `three-rounds` | `66` |
| `deck` | `all`, `tactical` (only cards 1 to 10n + 4) | `all` |

**Players:** 2 to 10. **Moves:** `{type: 'choose', card}` (simultaneous) and `{type: 'takeRow', row}` (only the player with the low card). A chosen card is final. Others only see that you have chosen, not what.

**Equal lowest total:** shared win (needs P1).

**Bots.** Levels 1-2: random. Levels 3-5: smallest gap to a row that is not full. Levels 6-8: also counts how many unseen cards can come in between. Levels 9-10: simulates the turn with random hands for the others (30 and 100 samples) and picks the lowest expected penalty. For `takeRow`: the cheapest row; from level 7 it also looks at who benefits.

**UI.** Four rows of at most five cards plus your hand of ten in two rows of five on a phone. Revealing and placing is played one card at a time with a pause, because that is the fun of the game. Up to nine opponents become a compact strip with name, points and a tick for "has chosen".

**Card design:** our own, number large, penalty points as dots with a figure. No bull heads.

**Tests:** points for all 104 cards (total 171), placement, sixth card, low card, the order when several cards land in the same row, tactical deck per player count, end and shared win, no leak of chosen cards.

### #25 Klein Hartenjagen

**Rules [S for the Dutch version; C that this is what "klein" means].** The Dutch Wikipedia has no variant called "klein hartenjagen". I assume the Dutch version with the small deck (32 cards, 7 up to ace):

- You must follow suit; if you cannot, you may play anything. There is no trump. The highest card of the suit that was led takes the trick and leads the next one.
- Penalty points: each heart 1, jack of clubs 2, queen of spades 5. Together 15.
- No passing of cards. Any card may be led, including penalty cards.
- If you take all 15 points (a "pit"), you score 0 and everybody else gets 15. In the original you may also choose to have 15 taken off your own score; that is a setting.
- 4 players: 8 cards each. 3 players: remove the 7 and 8 of diamonds, 10 cards each.

**The end [P].** The game ends when somebody reaches the limit; the lowest total wins. With `countdown` on, reaching the limit is the turning point: from the next round on, penalty points are subtracted, and the first player at 0 wins. With `zero: exact` you must land on exactly 0; if you go past it, the rest is counted up again (3 minus 5 becomes 2) [C]. With `zero: past` going below 0 is also enough. If several players finish in the same round, the lowest total wins, and equal totals share the win [C]. On the way down penalty points are good for you, so a pit then simply takes 15 off your own score, whatever the `pit` setting says [C, added while building].

**Settings**

| Key | Choices | Default |
| --- | --- | --- |
| `end` [P] | `30`, `35`, `40`, `50` | `50` |
| `countdown` [P] | `off`, `on` | `off` |
| `zero` (only with countdown) [P] | `exact`, `past` | `exact` |
| `pit` | `others-15`, `choose` | `others-15` |
| `firstTrick` | `free`, `no-penalty-cards` | `free` |

**Moves:** `{type: 'play', card}`, and with `choose` also `{type: 'pit', option}`.

**Dealer and leading:** random dealer in round 1, then clockwise; the player after the dealer leads [C].

**Bots.** Levels 1-2: random legal card. Levels 3-5: stays below the trick, throws off the highest penalty card. Levels 6-10: remember played cards and who is out of a suit, and sample possible hands (4, 8, 20, 40 and 80) [C, changed while building]. Deliberately going for a pit was tried for level 10 and dropped: it did not lower the bot's score.

**UI.** Reuses the 31-en table, card sets, backs and letters. Illegal cards are dimmed with an explanation. The last trick can be looked at again.

**Tests:** following suit, points add up to 15, pit in both variants, 3-player deck, end and shared win, countdown with exactly 0 and past 0, no leak of hands.

### #30 Love Letters

**Rules [S].** The table shows the 21-card edition (2019). The default is the classic edition with 16 cards for 2 to 4 players [P]; 21 cards is an option. You hold one card. In your turn you draw one and play one of the two. The last player left, or the highest card when the deck is empty, wins the round and gets a token.

| Value | Count | Role | Effect |
| --- | --- | --- | --- |
| 0 | 2 | Spy | Bonus token if you are the only survivor who played or discarded one |
| 1 | 6 | Guard | Name a card (not Guard); if the other player has it, they are out |
| 2 | 2 | Priest | Look at somebody's card |
| 3 | 2 | Baron | Compare secretly; the lower card is out |
| 4 | 2 | Handmaid | Nobody can target you until your next turn |
| 5 | 2 | Prince | Somebody (or you) discards their card and draws a new one |
| 6 | 2 | Chancellor | Draw two, keep one, put two at the bottom |
| 7 | 1 | King | Swap hands |
| 8 | 1 | Countess | Must be played if you also have the King or a Prince |
| 9 | 1 | Princess | If you play or discard her, you are out |

One card is set aside face down each round; with 2 players another three face up. Tokens needed to win with 21 cards for 2/3/4/5/6 players: 6/5/4/3/3; with 16 cards for 2/3/4 players: 7/5/4.

**Details [C]:** if everybody else is protected, the card has no effect (the Prince then has to target yourself). With an empty deck the Prince's target takes the card that was set aside. The round winner starts the next round. An equal highest card gives both a token.

**Settings:** `edition` (`16-cards`, `21-cards`; default `16-cards` [P], for 2-4 players, with 5 Guards, no Spy and no Chancellor, and each of the top three cards one value lower), `tokens` (`standard`, `short` = two fewer). The maximum number of players follows the edition (`PlayerLimits`): the lobby holds at most 4 players with `16-cards`, and switching back to it with more players is refused with a clear message.

**Moves:** `{type: 'play', card, target?, guess?}`, `{type: 'keep', card, bottom: [a, b]}`.

**Private information:** the result of Priest, Baron and King goes in `view()` as `knownCards`, and stays there as long as the player can still know it.

**Bots.** Levels 1-2: random legal, never the Princess. Levels 3-5: Guard guesses the card with the most unseen copies. Levels 6-8: remembers what it has seen, removes impossible cards. Levels 9-10: deal the unknown cards at random 60 and 200 times (within a time limit) and play the round out [C, changed while building].

**UI.** Two large cards at the bottom with the effect written on them. Played cards remain visible per player, because that is how you deduce. Choose a card, then a player, then possibly a guess, then confirm.

**Tests:** each card, protection, forced Countess, Prince with an empty deck and on the Princess, Spy bonus, equal highest, tokens per player count, nothing private in the event log.

---

## Step 3: dice and bluffing

Shared part: dice component (rolling, cup, open and hidden dice) and one input for announcing a value.

### #24 Blufpoker

The platform design mentions this game as an example of simultaneous turns. In the rules below, players act one after the other, so that is not needed.

**Rules [S].** Three dice and a cup. The value is read with the highest die first, so 6-4-2 is 642. Three of a kind ("poker") beats everything else; the highest value without a poker is 665. Known names: 655 "grensje", 654 "snuifje".

1. The player who starts throws all dice, may throw everything again up to two more times (the third throw must be blind), and announces a value.
2. The next player **believes** it, or calls **bluff**.
3. *Bluff:* the cup is lifted. If the real value is lower than announced, the announcer gets a penalty point; otherwise the caller does.
4. *Believe:* they get the cup. They either pass it on blind with a higher announcement, or look, throw one or more dice again in **one** throw, and announce something higher. Dice may be placed open or stay under the cup.
5. *Believed poker:* the receiver gets three open throws to get a poker themselves. No poker or a lower one: a penalty point. Equal: nobody. Higher: the previous player gets one.
6. Whoever has 7 penalty points has lost the game. The player with the last penalty point starts and chooses the direction.

**Adjustments [C]:** the platform needs a winner. My default: 7 penalty points means out, and the last player left wins. The original ending (one loser) is a setting, and then everybody else wins. 2 to 8 players instead of 3 to 6. After 666 has been announced, only believing or calling bluff is possible.

**Settings:** `points` (`3`, `5`, `7`, `10`; default `7`), `end` (`last-standing`, `one-loser`), `rethrow` (`one-throw`, `one-by-one`; the sources disagree, default `one-throw`).

**Moves:** `throw {dice}`, `announce {value, open: [dice]}`, `believe`, `bluff`, `look`, `pokerThrow`.

**Hidden:** dice under the cup are only in the `view()` of somebody who has looked. After passing blind, nobody knows them except the earlier thrower, whose knowledge lapses as soon as dice are thrown again.

**Bots.** Levels 1-2: believes at random. Levels 3-5: compares the announcement with the chance of throwing it. Levels 6-8: takes open dice and the number of dice thrown again into account; bluffs 10-20% of the time. Levels 9-10: also keeps track of how often each player bluffed this game, and chooses the smallest credible increase.

**UI.** Cup in the middle; you lift it with a button. The announcement is chosen from a list that only shows higher values. Large "I believe it" and "Bluff!" buttons. The lifting of the cup is the climax and gets the animation.

**Tests:** complete ranking of the 56 values, both outcomes of a bluff, equal value, blind passing, rethrowing, poker round in three outcomes, elimination and both endings, no leak of dice.

### #34 Maxxen

Maxxen is **Mexen** (also called Mexicanen), with two dice [P].

**Rules [S].**

- Two dice are thrown openly. The highest die comes first: 3 and 5 is 53. A double counts as a hundred times the die: 4-4 is 400. 2-1 is "Mex", the highest throw (1000).
- Everybody has a life die that starts at 6.
- The starter throws at most three times and may stop earlier. The last throw counts. The others get at most as many throws as the starter used.
- The lowest score of the round loses one life. If a Mex was thrown that round, it loses two lives per Mex instead.
- If several players share the lowest score, they throw again among themselves.
- Whoever loses a life while their die shows 1 is out.

**Adjustments [C]:** 1-1 counts as 100, like the other doubles. In a tie-break everybody throws once. The last player left wins; the loser of a round starts the next one, or the next player if the loser is out.

**Players:** 2 to 10. **Settings:** `lives` (`3`, `6`; default `6`), `mex` (`double`, `normal`; default `double`).

**Moves:** `throw`, `stop`. No hidden information.

**Bots.** Level 10 calculates exactly whether throwing again gives a lower chance of ending last, given the scores so far and the number of players still to come. Lower levels use the shared error chance; levels 1 to 3 stop at a fixed limit.

**UI.** The dice component of Blufpoker without the cup. Life dice next to the names, the lowest score so far clearly marked, and a big moment for a Mex.

**Tests:** ranking of all 21 throws, number of throws per player, Mex with double loss, several Mexes, ties, elimination and the last player.

---

## Step 4: Canasta (#26, #27, #28)

**One engine, three registrations.** `Canasta.php` gets a variant in its constructor (`1v1`, `2v2`, `1v1v1`) and is registered three times under the three existing slugs. The frontend is one component. Three issues, one rulebook, no copied code.

**Rules: Classic Canasta [S] with Percy's house rules [P] (2026-12-27).** Where they differ, the house rules win.

- Two decks of 52 plus 4 jokers: 108 cards. Jokers and twos are wild.
- Values: joker 50; ace and two 20; king to eight 10; seven to four and black three 5.
- Melds of at least three cards of the same rank, at least two of them natural and at most three wild. Seven or more cards is a canasta.
- First meld of a round, by total score: negative 15, 0 to 1495 **60 [P]** (Classic: 50), 1500 to 2995 90, from 3000 120.
- **Every turn brings at least two new cards [P].** You draw two cards, or you take the discard pile. If that pile is only one card, you also draw one card from the stock.
- **Red threes are ordinary cards in your hand [P].** You may keep one as long as you like. During your own turn you can play one or more:
  1. it goes on top of the discard pile and scores 100 points for your side at once;
  2. you draw two extra cards;
  3. you continue your turn and may still meld;
  4. you do not discard at the end, because the red three was your discard. The only exception is another red three.
- **All four red threes by one side [P]:** the fourth scores 500 instead of 100. Together that is 800 points and 8 extra cards.
- **A red three is a permanent barrier in the discard pile [P].** Everything underneath stays blocked until the stock is empty and the pile is reshuffled. The next players can only take the cards that were discarded on top of it, down to the three. If the three is on top, there is nothing to take. If exactly one card lies on it, you take that one and draw one from the stock.
- A black three blocks only the next player, while it is on top [S]. It can only be melded when going out.
- **You can only go out by discarding your last card [P].** A meld that would leave you without a card to discard is not allowed. Going out needs one canasta, in all variants [P].
- Consequences [C]:
  - without a canasta you must have at least one card left after your discard;
  - in a turn in which you play a red three you cannot go out, because the red three was your discard. You must therefore keep at least one card in your hand;
  - points for red threes do not count toward the minimum of the first meld;
  - after a reshuffle red threes can come back. The fourth one a side plays in a round scores 500, a fifth or later one 100 again.
- A red three still in your hand at the end of the round just counts as a card of 5 points [P].
- If the first open card is a three or a wild card, another card is turned over on top of it [C].
- The discard pile may be taken if you can immediately meld the top card. A pile is frozen by a wild card among the cards that can be taken, and for a side that has not melded yet; then you need two natural matching cards from your hand.
- Bonuses: natural canasta 500, mixed 300, going out 100, going out concealed another 100. Cards left in your hand count against you.
- **Empty stock [P].** The discard pile, including everything under a barrier, is shuffled and becomes the new stock. This only happens when somebody has to draw. Until then the player whose turn it is may still choose to take the discard pile. If only one card can be taken, they may take it; the rest of the pile is then shuffled for the second card.
- If the stock and the discard pile are both empty, you get what is left. If a player cannot get any card at all, the round ends without the bonus for going out [C].

| | 1v1 | 2v2 | 1v1v1 |
| --- | --- | --- | --- |
| Cards dealt [P] | 13 | 13 | 13 |
| Draw per turn [P] | 2, discard 1 | 2, discard 1 | 2, discard 1 |
| Canastas to go out [P] | 1 | 1 | 1 |
| Playing to [P] | 4000 or 5000 | 4000 or 5000 | 4000 or 5000 |
| Sides | individual | first and third seat against second and fourth | individual [P] |

**Settings:** `target` (`4000`, `5000`; default `5000` [C]), and for 2v2 `askPartner` (`on`, `off`; default `on`).

**Moves:** `draw`, `takePile {cards}`, `meld {groups}`, `add {rank, cards}`, `playRedThree {card}`, `discard {card}`, `endTurn` (only after a red three, with at least one card left), `askOut`, `answerOut {yes}`. Melding is validated per turn as a whole: the client builds the melds locally and sends them in one move, so the minimum for the first meld can be checked and mistakes can be undone.

**Bots.** Levels 1-2: melds what is possible, discards at random. Levels 3-5: keeps pairs, discards singles, uses black threes to block, plays a red three as soon as it has one. Levels 6-8: remembers the discard pile and what opponents pick up; freezes the pile on purpose; saves a red three until blocking a large pile matters, but plays it before the round is likely to end. Levels 9-10: weighs taking a large pile against going out, and in 2v2 plays towards the partner's melds.

**UI.** The most difficult card screen on a phone: a hand of 13 that keeps growing, through two cards per turn, red threes and taken piles. Solution: the hand is grouped by rank, with a stack and a number per rank (at most 13 groups), and a group opens when you tap it. Melds of both sides are compact strips with rank, number and canasta mark. A running counter shows "first meld: 40 of 60". A red three has its own button, "Play: draw 2 extra cards"; after that the discard button becomes "End turn". The red three lies crosswise in the pile as a visible barrier: the blocked cards below it are dimmed with a lock, and the cards above it show how many you can take. The meld button explains why a meld is refused when no card would be left to discard.

**Platform:** P1, P3, P4 and for 2v2 P5.

**Tests:** all three variants; meld validation (naturals, wilds, threes); first meld at each score limit; taking the pile normally, frozen and blocked; a pile of one card gives one extra card from the stock; red three: 100 points, two extra cards, melding still allowed, no other discard, several in one turn, fourth one 500 (800 and 8 cards in total, also when partners share them), nearly empty stock; barrier: nothing to take, one card, several cards, two barriers, cards below not available until a reshuffle; black three blocks one player; no going out without a discard, without a canasta or in a red three turn; going out open and concealed; empty stock: taking the pile first, one card and then a reshuffle, reshuffle including blocked cards and red threes, nothing left; scoring of a complete example round; no leak of hands or stock.

---

## Step 5: chess

Shared by both games: board geometry, movement patterns per piece, one set of piece drawings and the board component. **Not** shared: the rules engine. Regular chess checks legality (check, mate); ICQ-chess deliberately does not.

### #68 Battle Chess

**Status of the original.** The issue says: see whether it is abandonware and copy it exactly; otherwise rebuild it. It is **not** abandonware: Battle Chess is still sold on GOG and Steam, with Interplay named as publisher. Being old would not have made it free to copy anyway. So the graphics, animations, sounds and name cannot be copied, especially because this repository and site are public. The *idea* of chess in which pieces come to life and fight each other can be used.

**Proposal.** Our own fighting chess with the same feeling: pieces walk to their square, every capture is a short comic fight, and the humour is in the combinations.

**Rules [C]: ordinary chess.** All legal moves, castling, en passant, promotion with a choice of piece, check, checkmate and stalemate. Draw by threefold repetition, the fifty-move rule and insufficient material (automatic, so nobody has to claim), or by agreement. Resigning is possible.

**Settings:** `color` (`random`, `creator-white`, `creator-black`), `fights` (`full`, `short`, `off`; each player can always skip an animation). No chess clock in the first version.

**Moves:** `move {from, to, promotion?}`, `resign`, `offerDraw`, `answerDraw`. The last three are free moves.

**Animations.** There are 6 attackers and 5 possible victims (the king is never captured), so 30 combinations. Drawing 30 separate scenes is by far the most work in this whole document. Proposal: build each fight from an attack per attacker (6) and a defeat per victim (5), so 11 animations give 30 combinations, plus one scene for checkmate. Later a few combinations can get a special scene. 2D drawings in SVG with CSS animations, from a script, as in Drie op een rij.

**Bots.** Search in PHP on the shared alpha-beta. Levels 1-2: depth 1. Levels 3-4: depth 2. Levels 5-6: depth 3 plus finishing captures. Levels 7-8: depth 4. Levels 9-10: time budget, piece-square tables, small opening book. Be realistic: PHP within 1 second will be a decent club opponent at most, not a chess computer. A strong existing engine (Stockfish) is possible in the browser, but it is GPL and would move bot thinking to a player's phone, against the platform design. I advise against it.

**UI.** On a phone the board takes the full width (45 px per square at 360 px). Fights are played on the board itself, enlarged. Captured pieces are next to the names.

**Tests:** move generator against known counts from standard positions ("perft"), castling rights, en passant that exposes the king, all ways to draw, promotion.

### #69 ICQ-chess

The rules in the issue are the specification [P] and are not repeated here. Below is only what is missing, and the technical approach.

**The main risk: real time on a host without push.** The platform polls every 2 seconds, and bots only act when a request comes in. At normal speed a piece moves one square per second. With the current interval you would see an opponent's one-square move only after it has finished.

Approach [C]:

1. **State as orders with a start time**, not as positions: piece, from, to, `startMs`. From these, server and browser calculate the same positions at any moment.
2. **Catch up on every request.** The server first plays everything that has happened up to now, in order of time (arrivals, collisions, captures, bot moves), and then handles the request. No background process is needed. The poll endpoint gets a hook for this; it only writes if something has actually happened.
3. **Poll faster only for this game:** every 500 ms. That is 4 requests per second for two players. If a request takes about 30 ms (an assumption, to be measured), that is about an eighth of one PHP worker, of the 20 to 60 the plan is said to have.
4. **The client runs along** at 60 frames per second with the same calculation, using the server clock, and corrects itself gently on a new answer.
5. **Bots** get a next moment to think in the state, and act during the catching up.

What remains: you see an opponent's move on average about 0.3 to 0.6 seconds late. Slow and normal remain good to play. On **fast** (0.4 s per square) a one-square move has often finished before you see it. The alternative is a direct connection between the browsers (WebRTC), which is faster, but then the server no longer decides, contrary to the issue. Therefore first a **spike**: two pieces, two phones, on Hostinger, all three speeds. Only then decide whether "fast" stays as it is.

**Leaving.** The platform waits without a limit for somebody who is gone, but time goes on here. Proposal: if a player has not been heard from for 4 seconds, the server stops the game clock. After returning: 3-2-1 and continue.

**Gaps in the rules, with my answer [C]**

| Situation | Proposal |
| --- | --- |
| On which square is a moving piece? | On the square nearest to its centre; halfway it changes. This decides collisions and whether a knight hits it |
| Two enemy pieces swap adjacent squares | They meet halfway: a collision, so the one that left first captures |
| Both left in the same millisecond | The order that the server handled first counts as earlier |
| A straight-moving pawn meets a *moving* enemy piece | The general rule: whoever left first captures. The exception in the issue is only about stationary pieces |
| Pawn moves diagonally | Only if an enemy piece is on that square when the order is given [P]. If it has left on arrival, the pawn still finishes its move |
| Own moving pieces cross without the same destination | They pass through each other |
| Knight lands on its own king | Allowed, and you lose |
| Both kings captured at the same moment | Draw |
| Promotion | On arrival; the queen starts with the normal waiting time |
| Two-minute draw | The time stands still during a pause. On slow (10 s waiting time) 2 minutes is short; I propose 5 minutes there |
| Cancelling an order | Not possible |

**Lobby settings:** `speed` (`slow`, `normal`, `fast`), as in the issue. **Moves:** `order {piece, to}`, `resign`; all are free moves.

**Bot table** (the issue asks to approve this first). Reaction time is on normal speed; slow x2, fast x0.6.

| Level | Reaction time | Pieces at once | Error chance | Sees threats | Tactics |
| --- | --- | --- | --- | --- | --- |
| 1 | 6.0 s | 1 | 60% | no | random moves |
| 2 | 5.0 s | 1 | 45% | no | captures when possible |
| 3 | 4.0 s | 1 | 35% | king only, 30% | captures the most valuable piece |
| 4 | 3.2 s | 2 | 25% | king only, 60% | same |
| 5 | 2.6 s | 2 | 18% | king always, others 30% | moves away or covers |
| 6 | 2.1 s | 2 | 12% | 50% | attacks pieces in their waiting time |
| 7 | 1.7 s | 3 | 8% | 70% | same, plus castling |
| 8 | 1.3 s | 3 | 4% | 85% | calculates whether it arrives in time |
| 9 | 1.0 s | 4 | 2% | 95% | combined attack on the king |
| 10 | 0.8 s | 5 | 0% | 100% | same, plus dodging on purpose to lure |

Bots see a human's order at least 300 ms late, so they have no advantage over somebody with a normal connection.

**Tests:** each sentence under "Slaan en botsingen" and "Rokade" is one test; the same series of orders gives the same result however many polls come in between; the PHP and TypeScript calculations agree on a shared file of examples; pause and resume; both draws.

---

## Step 6: large board games

For both, I read the rules in the publisher's rulebook. Those books do not list every card. The missing lists below are our own design, which fits the choice for our own artwork, as approved by Percy.

### #31 Machiavelli

**Which game:** the city-building game known internationally as *Citadels*, confirmed by Percy through the role names. The Dutch names Moordenaar, Dief, Koopman and Condottiere come from Percy; the other four are my proposal [C].

**Rules [S], classic with 8 roles.** Each round has two phases.

1. *Choosing roles:* the player with the crown starts. Everybody secretly takes one role and passes on the rest. Beforehand, roles are removed: with 4 players two open and one closed, with 5 one open and one closed, with 6 or 7 one closed (the seventh player may choose it). The King is never put aside open.
2. *Playing:* the roles are called in order. You take 2 gold **or** draw two buildings and keep one, build at most one building, and use your role.

| No. | Role (EN) | Role (NL) | Ability |
| --- | --- | --- | --- |
| 1 | Assassin | Moordenaar | Names a role; it skips its turn |
| 2 | Thief | Dief | Names a role; takes all its gold when it is called. Not the Assassin or the Assassin's target |
| 3 | Magician | Magier | Swaps hands with a player, or puts cards under the deck and draws as many |
| 4 | King | Koning | 1 gold per yellow building; gets the crown, also (after the round) when murdered |
| 5 | Bishop | Prediker | 1 gold per blue building; protected from the Condottiere |
| 6 | Merchant | Koopman | 1 gold per green building; 1 extra gold |
| 7 | Architect | Bouwmeester | 2 extra cards; builds up to 3 |
| 8 | Condottiere | Condottiere | 1 gold per red building; at the end of the turn may destroy a building for its price minus 1, not in a completed city |

*Start [S]:* 4 building cards and 2 gold each. You may not have two identical buildings.

*2 players [S]:* two roles each, one shared city and treasury per player. One role is put aside closed. A picks one; B picks one and puts one aside; A picks one and puts one aside; B picks one and puts the last one aside. Each player has two turns per round.

*3 players [S]:* two roles each. One role is put aside closed, then the rest goes round twice; the last card is put aside.

*End [S]:* the round in which somebody completes their city is finished. The editions differ: 8 buildings in the 2010 edition; in the 2016 edition 7, or 8 with 2 or 3 players. Default: as in 2016.

*Points [S]:* the price of each building; 3 for all five colours; 4 for the first complete city, 2 for the others. On a tie the value of the buildings decides, then gold.

**Buildings.** The rulebook gives the numbers: 12 yellow, 11 blue, 20 green and 11 red. It does not list the prices. Own division [C], with our own names and drawings:

| Colour | Number | Prices (number x price) | Total |
| --- | --- | --- | --- |
| Yellow | 12 | 5x3, 4x4, 3x5 | 46 |
| Blue | 11 | 3x1, 3x2, 3x3, 2x5 | 28 |
| Green | 20 | 5x1, 7x2, 3x3, 3x4, 2x5 | 50 |
| Red | 11 | 3x1, 3x2, 3x3, 2x5 | 28 |

Plus 8 purple buildings of our own [C], one of each, with only effects during your own turn or at the end, so nobody ever has to react during another player's turn:

| Building (NL) | Price | Effect |
| --- | --- | --- |
| Sterrenwacht | 5 | When drawing, you see three cards and keep one |
| Boekenzaal | 6 | When drawing, you keep both cards |
| Werkplaats | 5 | Once per turn: pay 2 gold, draw two cards |
| Pandjeshuis | 5 | Once per turn: hand in a card for 1 gold |
| Vesting | 3 | Cannot be destroyed |
| Doolhof | 2 | Counts as a colour of your choice for the colour bonus |
| Schatkamer | 5 | At the end: 1 point per gold coin |
| Stadspoort | 6 | At the end: worth 8 points |

**Settings:** `cityPlan` (`standard`, `7`, `8`), `purple` (`on`, `off`). **Phases for the contract:** always exactly one active seat. During the draft others only see how many roles are left.

**Bots.** Levels 1-2: random. Levels 3-5: role that gives the most gold. Levels 6-8: considers what others are likely to take. Levels 9-10: estimates probabilities for each role from draft position and cities, and uses Assassin and Thief on the leader.

**UI.** Per opponent a compact card with city, gold, number of cards and crown; tap for details. Your own hand and city at the bottom. The calling of roles is a clear moment for everybody.

**Tests:** draft for 2, 3, 4, 5, 6 and 7 players, each role, no stealing from the murdered role, the assassinated King, protection of the Bishop, end and points, no leak of roles before they are called.

### #32 Takenoko

**Rules [S].** 2 to 4 players build a bamboo garden from hexagonal plots in three colours around a pond.

- A turn: roll the weather die (not in your first turn), then two **different** actions.
- *Actions:* draw three plots, place one next to the pond or next to two plots, and put the others under the deck; take an irrigation channel and place it (connected to the pond through the network, not along the edge of the pond); move the gardener in a straight line (bamboo grows on that plot and on irrigated neighbours of the same colour); move the panda in a straight line (eats one section); take an objective card (at most five in your hand).
- *Weather:* sun, a third action; rain, one bamboo on an irrigated plot; wind, two identical actions allowed; storm, the panda goes anywhere; clouds, an improvement; question mark, free choice.
- Plots next to the pond are irrigated; others through a channel along a side, or a watershed. Bamboo grows to a maximum of 4.
- *Improvements:* watershed; fertilizer (grows 2 at a time); enclosure (the panda does not eat there).
- *Objectives:* irrigated plots in a pattern, bamboo heights (the gardener must be on one of those plots), or eaten bamboo.
- The gardener and the panda move at least one plot, may cross the pond and never cross a gap. The first irrigation of a plot immediately grows one bamboo, once per plot.
- *Start:* one objective of each kind, closed.
- *End:* with 2/3/4 players at 9/8/7 completed objectives. That player gets 2 bonus points and everybody else has one more turn. Most points wins; on a tie the panda objectives decide.

**Components.** From the 2020 rulebook [S]: pond plus 27 plots; 28 green, 26 yellow and 24 pink bamboo sections; 20 channels; 9 improvements; 46 objective cards including the Emperor card. The rulebook does not say how the plots are divided or what is on each objective. Own division [C]:

- *Plots:* 11 green, 9 yellow, 7 pink; per colour one plot with each improvement printed on it.
- *Improvement tokens:* 3 of each kind.
- *Objectives:* 45, plus the bonus card.

| Kind | Cards | Points |
| --- | --- | --- |
| Plots | triangle, line and curve of three in each colour (9); diamond of four in each colour (3); diamond in two colours (3) | 2-5 |
| Gardener | height 4 per colour, with no improvement or with each of the three (12); four green, three yellow or two pink of height 3 (3) | 4-8 |
| Panda | two green (5), two yellow (4), two pink (3), one of each (3) | 3-6 |

Pink is the rarest and scores highest. The points are a first estimate: play a few thousand games between bots and adjust them until the three kinds yield about the same.

**Moves:** `action {type, ...}`, `weather {...}`, `improve {...}`, `complete {objective}`, `endTurn`. Completing an objective is allowed at any time during your own turn.

**Bots.** Levels 1-2: random. Levels 3-5: works on one objective. Levels 6-8: chooses the action pair that brings the most objectives closer. Levels 9-10: calculates all action pairs with the points per remaining turn, and slows down the leader with the panda.

**UI.** The largest interface work on the list: a garden that grows and therefore has to zoom and pan on a phone, with stacks of bamboo, channels on the edges and two figures. Drawn from above in SVG, bamboo as a clear number plus segments. For keyboard and screen reader there is a list of legal targets next to the map.

**Tests:** placement rules, irrigation network, growth and eating with each improvement, straight lines without gaps, all six weather results, recognising patterns with rotation but without mirroring, end and tie.

---

## Commercial games: names and artwork

Not legal advice, but a practical line. Rules of a game can generally be reimplemented; names, artwork, card texts and rulebook text belong to the publisher. The repository and the site are public. For #29 you chose to avoid existing names and draw everything yourself. I propose the same line for the games below, with our own names, drawings and explanation. The slugs can still be changed easily, because none of these games is live.

| Now | Proposed name NL / EN |
| --- | --- |
| Take-5 | Zesde kaart / Sixth Card |
| Love Letters | Hofpost / Court Mail |
| Machiavelli | Stad en Kroon / City and Crown |
| Takenoko | Pandatuin / Panda Garden |
| Fire-and-Ice | Vuur en IJs / Flame and Frost |
| Battle Chess | Vechtschaak / Fighting Chess |
| ICQ-chess | Schaken zonder beurten / Chess Without Turns |

## Answers from Percy (2026-12-27)

- Own names, drawings and explanations for the commercial games: yes.
- Maxxen is Mexen, with two dice.
- Machiavelli is the city-building game; the card lists for Machiavelli and Takenoko are our own.
- Mancala: 6 pits, 4 seeds. Nim: one row of 15 or rows of 7, 5 and 3, with options for who starts and whether the last match wins or loses.
- Klein Hartenjagen: limit 30, 35, 40 or 50, optionally back down to 0, exactly or past it.
- Blufpoker as described. Canasta with the house rules above.
- Love Letters: 21 cards is an option, not the default.
- Battle Chess: own 2D characters with combinable animations.
- ICQ-chess: half a second of delay, pausing when somebody drops out and the bot table are approved. A pawn only moves diagonally if an enemy is there when the order is given.
- New: a choice for two-coloured cards (red and black) next to the four-coloured deck.

## Sources

- Blufpoker: https://nl.wikipedia.org/wiki/Blufpoker and https://www.ai.rug.nl/mas/finishedprojects/2013/MartenMichiel/Game.html
- Mexen: https://nl.wikipedia.org/wiki/Mexen. Maexchen: search summary of several pages, not read separately
- Hartenjagen: https://nl.wikipedia.org/wiki/Hartenjagen
- Fire and Ice: https://jpneto.github.io/world_abstract_games/rognlie/fireandice.html and https://rulespal.com/fire-and-ice/rulebook
- Love Letter: https://en.wikipedia.org/wiki/Love_Letter_(card_game); tokens per player count from a search summary, not checked in the rulebook
- Citadels: rulebooks 2010 (https://desktopgames.com.ua/games/2606/Citadels_rules.pdf) and 2016 edition (https://cdn.svc.asmodee.net/production-zman/uploads/2024/10/zc01-rulebook_web.pdf)
- Canasta: https://www.pagat.com/rummy/canasta.html
- Takenoko: rulebook 2020 (https://www.dover.nh.gov/Assets/government/city-operations/library/borrow/library-of-things/TAKENOKO_rulebook_EN.pdf), https://en.wikipedia.org/wiki/Takenoko_(board_game) and https://en.doc.boardgamearena.com/Gamehelptakenoko
- Take 5: https://en.wikipedia.org/wiki/6_nimmt!
- Battle Chess for sale: https://www.gog.com/en/game/battle_chess and https://store.steampowered.com/app/622830/Battle_Chess/
