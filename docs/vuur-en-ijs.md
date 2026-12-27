# Vuur en IJs

Voor twee spelers (issue #33, daar "Fire-and-Ice"). De regels staan in `api/src/Games/FireAndIce.php`, de bots in `FireAndIceBot.php`, het scherm in `src/app/games/vuur-en-ijs/`.

## Regels

Het bord heeft zeven eilanden met elk zeven plekken. De eilanden liggen in hetzelfde patroon als de plekken op een eiland:

```
      0
   1     2
      4
3     6     5
```

De zeven lijnen: `0-1-3`, `0-2-5`, `3-6-5`, `0-4-6`, `3-4-2`, `5-4-1` en de ring `1-2-6`.

Vuur begint met een pion in het midden van het middelste eiland en is als eerste aan de beurt. In je beurt zet je een eigen pion naar een lege plek op hetzelfde eiland, of naar dezelfde plek op een ander eiland. Op de plek die je verlaat, komt een pion van de ander.

Een eiland is van jou zolang je er drie pionnen op een lijn (of op de ring) hebt. Wie als eerste drie eilanden op een lijn (of op de ring) heeft, wint. Dat kan ook door een zet van de ander. Kan een speler niets, dan slaat die over.

Gelijkspel bestaat niet: elke beurt komt er een pion bij, na 48 beurten is het bord vol, en een vol bord heeft altijd precies een winnaar.

| Instelling | Keuzes | Standaard |
| --- | --- | --- |
| `starter` (speelt vuur) | `random`, `first`, `second` | `random` |

## Zet

`{ "type": "move", "from": [4, 4], "to": [2, 4] }`, steeds eiland en plek.

Het spel heeft geen zetlog (`EventedGame`): er is een zet per beurt en die staat als `lastMove` in de view. Moest iemand een beurt overslaan, dan staat die plaats in `skippedSeat` tot die speler weer gezet heeft.

## Bots

Boven op de gedeelde foutkans (`BotErrors`):

| Niveau | Hoe hij denkt |
| --- | --- |
| 1-2 | Wint als dat in een zet kan, anders willekeurig |
| 3 | 1 zet vooruit |
| 4-5 | 2 zetten vooruit |
| 6-8 | 3 zetten vooruit |
| 9 | 4 zetten vooruit |
| 10 | Zo diep als past in 0,7 seconde (in de lokale Docker-omgeving meestal 4, aan het begin tot 6) |

## Scherm

Boven staat het overzicht van alle eilanden, eronder (of ernaast) een eiland in het groot. Tik in het overzicht een eiland aan om het te vergroten en kies daar een pion. De plekken waar die heen mag, worden gestippeld. Op een ander eiland is dat er altijd hooguit een, dus daar tik je het hele eiland aan. Nog een keer tikken zet. Tik je de pion zelf nog een keer aan, dan laat je hem los.

Vuur is een vlam en ijs een kristal, dus de kleur is nooit het enige verschil.
