# Super-Tic-Tac-Toe

Boter-kaas-en-eieren in het groot, voor twee spelers (issue #21). De regels staan in `api/src/Games/SuperTicTacToe.php`, de bots in `SuperTicTacToeBot.php`, het scherm in `src/app/games/super-tic-tac-toe/`.

## Regels

Negen kleine borden vormen samen één groot bord. Het vakje waarin je speelt, wijst het kleine bord aan waarin de ander moet spelen. Drie op een rij wint een klein bord; drie gewonnen borden op een rij wint het spel. Word je naar een bord gestuurd dat al gewonnen of vol is, dan kies je zelf een open bord. In een gewonnen bord wordt niet verder gespeeld.

| Instelling | Keuzes | Standaard |
| --- | --- | --- |
| `tie` (niemand heeft drie borden op een rij) | `draw` (gelijkspel), `most-boards` (de meeste kleine borden wint; evenveel is gelijkspel) | `draw` |
| `starter` | `random`, `first`, `second` | `random` |

## Zet

`{ "type": "place", "board": 4, "cell": 2 }`. Borden en vakjes tellen vanaf 0, van linksboven naar rechtsonder.

## Bots

Boven op de gedeelde foutkans (`BotErrors`):

| Niveau | Hoe hij denkt |
| --- | --- |
| 1-2 | Wint of blokkeert alleen een klein bord |
| 3-5 | 2 zetten vooruit |
| 6 / 7 / 8 / 9 | 3 / 4 / 5 / 6 zetten vooruit |
| 10 | Zo diep als past in 0,7 seconde (in de lokale Docker-omgeving 7 tot 8 zetten) |

Het zoeken doet `api/src/Games/Search/AlphaBeta.php`. Die is niet aan dit spel gebonden: een ander spel voor twee spelers met open informatie hoeft alleen `SearchGame` te implementeren. De tijdgrens geldt voor elk niveau; op een tragere server denkt de bot dus minder diep, maar niet langer.

## Scherm

Op een groot scherm speel je rechtstreeks in de 81 vakjes. Op een klein of laag scherm is het grote bord een overzicht en speel je in het uitvergrote bord eronder of ernaast. Het verplichte bord staat meteen vergroot; bij een vrije keuze tik je eerst een bord aan. In de vergroting kies je een vakje en tik je nog een keer om te plaatsen.
