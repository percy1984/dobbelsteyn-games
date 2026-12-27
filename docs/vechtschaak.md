# Vechtschaak

Gewoon schaken voor twee spelers, waarbij het scherm van elke slag een gevecht maakt (issue #68). De regels staan in `api/src/Games/BattleChess.php` en `ChessBoard.php`, de bots in `ChessBot.php` en `ChessSearch.php`, het scherm in `src/app/games/vechtschaak/`. De stukken zelf staan in `src/app/games/chess/`.

Het idee komt van Battle Chess. Dat spel is niet vrij van rechten, dus alle tekeningen, animaties en de naam zijn van onszelf.

## Regels

- Alle gewone schaakregels: rokade, en passant, promotie naar dame, toren, loper of paard, schaakmat en pat.
- Automatisch remise bij pat, drie keer dezelfde stelling, vijftig zetten van beide spelers zonder slag of pionzet, en te weinig stukken voor mat (koning tegen koning, eventueel met een loper of paard, of lopers op dezelfde kleur velden). Schaakmat gaat voor.
- Wie aan zet is kan remise voorstellen, vanaf de tweede zet. De ander antwoordt eerst. Na een voorstel moet je vijf eigen zetten wachten met het volgende.
- Opgeven kan altijd, ook als de ander aan zet is.
- Er is geen klok.

| Instelling | Keuzes                                                                                  | Standaard |
| ---------- | --------------------------------------------------------------------------------------- | --------- |
| `color`    | `random`, `first-white`, `first-black` (de bovenste speler in de lobby is wit of zwart) | `random`  |
| `fights`   | `full` (groot over het bord), `short` (op het bord), `off`                              | `full`    |

## Zetten en zetlog

Zetten: `{ "type": "move", "from": "e2", "to": "e4", "promotion"?: "q" }`, `offerDraw`, `{ "type": "answerDraw", "yes": true }` en `resign` (een vrije zet). Gebeurtenissen: `moved`, `drawOffered`, `drawAnswered`, `ended`. Er is geen verborgen informatie.

De staat bewaart de stand als FEN, plus hoe vaak elke stelling er was sinds de laatste slag of pionzet.

## Gevechten

Elk stuk heeft een eigen aanval en een eigen nederlaag; elke combinatie van aanvaller en verliezer wordt daaruit samengesteld. Bij schaakmat valt de koning om. Een gevecht duurt 2,6 seconden en iedere speler kan het voor zichzelf overslaan. Wie in het systeem minder beweging heeft ingesteld, ziet geen gevechten.

## Bots

`ChessSearch` rekent zetten vooruit met alfa-beta en speelt aan het eind slagen en schaak uit. De beoordeling telt materiaal en de plek van de stukken. `ChessBoardTest` toetst de zettengenerator met bekende aantallen stellingen (perft).

| Niveau | Hoe hij speelt                                                           |
| ------ | ------------------------------------------------------------------------ |
| 1-2    | Kijkt een zet vooruit en ziet niet dat een stuk teruggeslagen kan worden |
| 3-4    | Kijkt twee halve zetten vooruit; 4 speelt ook slagen uit                 |
| 5-6    | Drie halve zetten vooruit, en kent een paar openingen                    |
| 7-8    | Vier halve zetten vooruit                                                |
| 9      | Vijf halve zetten vooruit                                                |
| 10     | Zo diep als binnen 0,9 seconde lukt                                      |

Tot en met niveau 9 doet een bot soms een willekeurige zet (`BotErrors`). De bedenktijd is voor elk niveau hooguit 0,9 seconde. Steeds twee niveaus hoger won in de meting 91 tot 97% (1 tegen 3 tot en met 6 tegen 8); daarboven zijn te weinig partijen gespeeld voor een percentage.
