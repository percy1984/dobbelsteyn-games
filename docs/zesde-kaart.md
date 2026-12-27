# Zesde kaart

Voor twee tot tien spelers (issue #22, daar "Take-5"). De regels staan in `api/src/Games/SixthCard.php`, de bots in `SixthCardBot.php`, het scherm in `src/app/games/zesde-kaart/`.

## Regels

Er zijn 104 kaarten. Iedereen krijgt er tien en vier kaarten beginnen elk een rij. Alle spelers kiezen tegelijk een kaart. Daarna worden de kaarten van laag naar hoog aangelegd, elk in de rij met de hoogste laatste kaart die nog lager is.

- Wordt je kaart de zesde in een rij, dan pak je de vijf kaarten die er lagen en begint jouw kaart de rij opnieuw.
- Is je kaart lager dan alle rijen, dan kies je welke rij je pakt.
- Na tien beurten is de ronde klaar. De laagste score wint; bij een gelijke laagste score winnen die spelers samen.

Strafpunten per kaart: 55 is 7, andere veelvouden van 11 zijn 5, veelvouden van 10 zijn 3, andere veelvouden van 5 zijn 2 en de rest is 1.

| Instelling | Keuzes | Standaard |
| --- | --- | --- |
| `end` | `66`, `33`, `100` (na de ronde waarin iemand dat haalt), `one-round`, `three-rounds` | `66` |
| `deck` | `all`, `tactical` (alleen kaart 1 tot en met 10 x het aantal spelers + 4) | `all` |

## Zetten en zetlog

- `{ "type": "choose", "card": 57 }`: alle spelers tegelijk, en definitief. Anderen zien alleen dat je gekozen hebt.
- `{ "type": "takeRow", "row": 2 }`: alleen voor de speler met een te lage kaart.

Gebeurtenissen: `dealt` (nieuwe ronde), `revealed` (alle gekozen kaarten), `placed` (een kaart aangelegd, met `points` als de speler een rij pakte en `rows` als stand erna) en `roundEnded` (scores). Dat iemand gekozen heeft, staat in de view en niet in de zetlog.

## Bots

Een bot weet alleen wat een speler aan tafel ook weet: de eigen hand, de rijen en de kaarten die deze ronde gespeeld zijn. Boven op de gedeelde foutkans (`BotErrors`):

| Niveau | Hoe hij denkt |
| --- | --- |
| 1-2 | Willekeurig |
| 3-5 | De kleinste sprong achter een rij die niet vol is |
| 6-8 | Rekent ook uit hoe waarschijnlijk het is dat anderen er nog tussen komen |
| 9 / 10 | Deelt de onbekende kaarten 10 / 40 keer willekeurig uit en speelt de rest van de ronde na |

Dat naspelen maakt verschil: in een proef met vier spelers pakte deze aanpak gemiddeld 9 strafpunten per ronde, tegen 14 voor bots die alleen de berekening van niveau 6-8 gebruiken (zonder fouten, 370 rondes). Negen bots van niveau 10 kiezen samen in ongeveer 0,3 seconde (lokale Docker-omgeving).

## Scherm

Kiezen en bevestigen: de eerste tik kiest een kaart (of rij), de tweede speelt hem. Na de laatste keuze worden de kaarten een voor een aangelegd. Na elke ronde staat de tussenstand er tot je verder gaat; dat houdt de andere spelers niet op.
