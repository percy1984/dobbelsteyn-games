# Hofpost

Een kort kaartspel naar Love Letter, voor twee tot zes spelers (issue #30). De regels staan in `api/src/Games/CourtMail.php`, de bots in `CourtMailBot.php`, het scherm in `src/app/games/hofpost/`.

## Regels

Je hebt een kaart. In je beurt trek je er een bij en speel je een van de twee. Wie als laatste overblijft, of de hoogste kaart heeft als de stapel leeg is, krijgt een zegel en begint de volgende ronde. Bij een gelijke hoogste kaart krijgen beiden een zegel en loot het spel wie begint.

| Kaart | 16 kaarten: waarde (aantal) | 21 kaarten: waarde (aantal) | Effect |
| --- | --- | --- | --- |
| Spion | - | 0 (2) | Extra zegel als je de enige overlevende bent die er een speelde of aflegde |
| Wachter | 1 (5) | 1 (6) | Noem een kaart (niet de wachter); heeft de ander die, dan ligt die speler eruit |
| Priester | 2 (2) | 2 (2) | Bekijk een kaart |
| Baron | 3 (2) | 3 (2) | Vergelijk; de laagste ligt eruit |
| Hofdame | 4 (2) | 4 (2) | Beschermd tot je volgende beurt |
| Prins | 5 (2) | 5 (2) | Iemand (of jijzelf) legt de kaart af en trekt een nieuwe |
| Kanselier | - | 6 (2) | Trek er twee, houd er een, leg twee onder de stapel |
| Koning | 6 (1) | 7 (1) | Ruil van kaart |
| Gravin | 7 (1) | 8 (1) | Verplicht als je ook de koning of een prins hebt |
| Prinses | 8 (1) | 9 (1) | Speel je haar of leg je haar af, dan lig je eruit |

- Elke ronde gaat er een kaart dicht opzij; met twee spelers nog drie open.
- Is iedereen beschermd, dan heeft een kaart geen effect. De prins moet dan op jezelf.
- Is de stapel leeg, dan pakt het doel van de prins de kaart die opzij lag.

| Instelling | Keuzes | Standaard |
| --- | --- | --- |
| `edition` | `16-cards` (2 tot 4 spelers), `21-cards` (2 tot 6) | `16-cards` |
| `tokens` | `standard`, `short` (twee minder) | `standard` |

Zegels om te winnen bij 2/3/4 spelers met 16 kaarten: 7/5/4; bij 2/3/4/5/6 spelers met 21 kaarten: 6/5/4/3/3. Het maximum van de lobby volgt de uitgave (`PlayerLimits`, zie `docs/game-contract.md`).

## Zetten en zetlog

- `{ "type": "play", "card": "guard", "target": 2, "guess": "baron" }`. `target` is een plaatsnummer; laat het weg als er geen doel is.
- `{ "type": "keep", "card": "king", "bottom": ["spy", "baron"] }` na de kanselier; de laatste komt helemaal onderop.

Gebeurtenissen: `dealt`, `played`, `discarded`, `out`, `kept`, `roundEnded`. Wat alleen een speler mag weten (priester, gelijke baron, koning) staat in de view als `known` bij de andere speler, zolang het zeker klopt.

## Bots

Een bot weet alleen wat hij zelf kan zien. Boven op de gedeelde foutkans (`BotErrors`):

| Niveau | Hoe hij denkt |
| --- | --- |
| 1-2 | Willekeurig, maar gooit de prinses niet weg als het anders kan |
| 3-5 | Vuistregels op basis van de kaarten die open liggen |
| 6-8 | Onthoudt ook wat hij zelf gezien heeft |
| 9 / 10 | Verdeelt de onbekende kaarten hooguit 60 / 200 keer en speelt de ronde na |

Per keuze krijgt een bot hooguit 150 ms. Het blijft een geluksspel: in zelfgespeelde rondes met vier spelers pakte niveau 10 ongeveer 58% van de zegels tegen niveau 8.
