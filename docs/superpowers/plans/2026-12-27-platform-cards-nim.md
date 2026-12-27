# Platform fixes, two-colour cards and Nim: implementation plan

> Executed in one session (superpowers:executing-plans). Percy approved the design and asked to work through automatically, with a pull request per phase.

**Goal:** the first phase of the remaining games: two platform fixes, a red/black deck, neutral names on the tiles, and Nim (#20).

**Spec:** `docs/superpowers/specs/2026-12-27-remaining-games-design.md`

**Constraints:** PHP 8.2 without runtime dependencies; server decides; NL and EN; WCAG AA; touch targets 44 px; no external requests.

## Tasks

- [x] **1. Stage texts** (`game-stage.ts`): shared wins ("Jij wint, samen met Anna!", "Anna en Bob winnen!") and several active players ("Wachten op Anna en Bob"). Tests in `game-stage.spec.ts`.
- [x] **2. Catalog and names:** own names and slugs for commercial games that are not live yet; tiles for `vechtschaak` and `schaken-zonder-beurten` (19 tiles).
- [x] **3. Two-colour cards:** `scripts/two-colour-cards.mjs` derives red diamonds and black clubs from the existing sets into `<set>/two-colour/`; optional `twoColour` in `CardSetManifest`; `CardPreferences.colours` (`four` | `two`, default `four`), stored under `dg.cards`; a choice in the preferences panel. A set without `twoColour` keeps its own colours.
- [x] **4. Nim rules and bots:** `api/src/Games/Nim.php` implements `Game`; `NimTest.php`.
  - Settings `rows` (`7-5-3`, `15`), `last` (`loses`, `wins`), `starter` (`random`, `first`, `second`).
  - Move `{type: 'take', row, count}`; with one row at most 3 per turn.
  - Bots use an exact solver plus the shared error chance; levels 1 to 3 only see an immediate win.
- [x] **5. Nim UI:** `src/app/games/nim/`, translations, tile image, catalog, `docs/nim.md`, README.
- [x] **6. Verification:** PHP tests, frontend tests, lint, build, external URL check, and a real game in the browser on phone size with an axe check.

## Review focus

- A numeric-looking setting (`'15'`) must stay a string through JSON and PHP arrays.
- Selection must disappear when the other player has moved in the meantime.
- Bot replies arrive in the same response: the player must still see what the bot took.
- A row of 15 must fit a 360 px screen with 44 px targets.
- An old `dg.cards` value without the new field must keep working.
