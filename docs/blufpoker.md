# Blufpoker

Drie dobbelstenen onder een beker, voor twee tot acht spelers (issue #24). De regels staan in `api/src/Games/BluffPoker.php`, de bots in `BluffPokerBot.php`, het scherm in `src/app/games/blufpoker/`.

## Regels

De hoogste steen telt eerst: 2, 6 en 4 is 642. Drie dezelfde is een poker en gaat boven alles, dus na 665 (het hoogste zonder poker) komt 111 en 666 is het hoogst.

1. Wie begint gooit alle stenen, hooguit drie keer; de derde worp is blind. Daarna meldt die speler een waarde. Bij de eerste worp kiest de beginner ook de speelrichting (vanaf drie spelers).
2. De volgende gelooft het of roept bluf. Bij bluf gaat de beker omhoog: is de echte waarde lager dan gemeld, dan krijgt de melder een strafpunt, anders wie bluf riep.
3. Wie het gelooft krijgt de beker en moet iets hogers melden: blind, of na een blik en eventueel een nieuwe worp met een of meer stenen. Je mag stenen die je gezien hebt open leggen.
4. Wie een poker gelooft krijgt drie open worpen om er zelf een te gooien. De eerste is met alle stenen, daarna kies je. Hoger: de melder krijgt een strafpunt. Even hoog: niemand. Lager of niets: jij.
5. Wie het laatste strafpunt kreeg begint de volgende ronde.

Eigen keuzes: na het kijken mag je ook melden zonder te gooien. Een melding die niet bij de open stenen past is toegestaan, want soms is er geen andere, maar iedereen ziet dan dat het bluf is.

| Instelling | Keuzes | Standaard |
| --- | --- | --- |
| `points` | `3`, `5`, `7`, `10` | `7` |
| `end` | `last-standing` (de laatste wint), `one-loser` (de eerste die vol zit verliest, de rest wint) | `last-standing` |
| `rethrow` | `one-throw`, `one-by-one` (elke steen hooguit een keer) | `one-throw` |

## Zetten en zetlog

- `{ "type": "throw", "dice": [0, 2], "direction": -1 }`; `direction` alleen bij de eerste worp van een ronde. Ook voor de worpen om een poker.
- `{ "type": "look" }`, `{ "type": "believe" }`, `{ "type": "bluff" }`
- `{ "type": "announce", "value": 642, "open": [0] }`

Gebeurtenissen: `roundStarted`, `thrown`, `looked`, `announced`, `believed`, `revealed`, `pokerThrown`, `tied`, `penalty`. Een steen onder de beker staat alleen in de view van wie hem gezien heeft. Gooit iemand een dichte steen opnieuw, dan vervalt wat de anderen wisten: zij zien niet welke steen het was.

## Bots

| Niveau | Hoe hij denkt |
| --- | --- |
| 1-2 | Gelooft willekeurig, bluft vaak en geeft de beker soms blind door |
| 3-5 | Let op hoe zeldzaam de gemelde worp is |
| 6-8 | Weegt de vorige melding en de open stenen mee, en bluft in ongeveer 15% van de gevallen |
| 9-10 | Onthoudt ook hoe vaak iemand betrapt is, en kiest de melding die de meeste kans geeft |

Gemeten met vier bots per spel: niveau 4 wint 87% van niveau 1, 7 wint 70% van 4, en 10 wint ruim 80% van zowel 7 als 5.
