# Mancala

De variant Kalah, voor twee spelers (issue #19). De regels staan in `api/src/Games/Mancala.php`, de bots in `MancalaBot.php`, het scherm in `src/app/games/mancala/`.

## Regels

Elke speler heeft zes kuiltjes en een bak. In je beurt neem je alle stenen uit een van je kuiltjes en zaai je ze een voor een tegen de klok in, ook in je eigen bak, maar niet in die van de ander.

- Komt je laatste steen in je eigen bak, dan ben je nog een keer.
- Komt hij in een leeg kuiltje van jezelf en ligt er iets in het kuiltje ertegenover, dan gaan die stenen en je laatste steen naar je bak (slaan).
- Zijn alle kuiltjes van een van de spelers leeg, dan is het spel afgelopen. De ander legt wat er nog ligt in de eigen bak. Wie de meeste stenen heeft, wint; evenveel is gelijkspel.

| Instelling | Keuzes | Standaard |
| --- | --- | --- |
| `seeds` (stenen per kuiltje) | `3`, `4`, `5`, `6` | `4` |
| `capture` (slaan) | `on`, `off` | `on` |
| `starter` | `random`, `first`, `second` | `random` |

## Zet en zetlog

Zet: `{ "type": "sow", "pit": 2 }`, geteld vanaf 0 in de zaairichting. Bij elke zet hoort een gebeurtenis `sown` met `seat`, `pit`, `before` en `after` (het hele bord), `path` (waar elke steen kwam), `again` en `captured`. Een client hoeft de regels dus niet na te rekenen om de zet te laten zien.

Het bord heeft veertien plekken in de zaairichting: 0-5 en 6 zijn de kuiltjes en de bak van de eerste speler, 7-12 en 13 die van de tweede.

## Bots

Boven op de gedeelde foutkans (`BotErrors`):

| Niveau | Hoe hij denkt |
| --- | --- |
| 1-2 | Let alleen op een extra beurt |
| 3-5 | 2 zetten vooruit |
| 6-7 | 4 zetten vooruit |
| 8 / 9 | 6 / 8 zetten vooruit |
| 10 | Zo diep als past in 0,3 seconde per zet |

De tijd per zet is kort, omdat een bot met extra beurten meerdere zetten na elkaar doet binnen hetzelfde verzoek.

## Scherm

De eerste tik op een kuiltje laat zien waar je laatste steen komt, de tweede tik zaait. Zetten worden steen voor steen afgespeeld; bij `prefers-reduced-motion` in een keer. Op een telefoon rechtop staan jouw kuiltjes links en je bak onderaan, zodat het zaaien ook daar tegen de klok in loopt.
