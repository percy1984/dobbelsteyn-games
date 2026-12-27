# Stad en Kroon

Een kaartspel voor twee tot zeven spelers: kies elke ronde in het geheim een rol, verdien goud en bouw als eerste een volle stad (issue #31). De regels staan in `api/src/Games/CityCrown.php`, de gebouwen en de punten in `CityCards.php`, de bots in `CityBot.php` en het scherm in `src/app/games/stad-en-kroon/`.

De spelregels zijn die van Citadels (Machiavelli) met acht rollen. De naam, de tekeningen, de teksten, de prijzen van de gebouwen en de paarse gebouwen zijn van onszelf.

## Een ronde

1. **Rollen kiezen.** Wie de kroon heeft, kiest eerst en geeft de rest door. Vooraf gaat er een rol dicht weg, en met vier spelers ook twee en met vijf spelers ook een open (nooit de koning). De zevende speler mag ook de dichte rol nemen. Met twee en drie spelers heeft iedereen twee rollen; met twee spelers leg je na het kiezen ook rollen weg.
2. **Rollen roepen**, van 1 tot 8. Wie de rol heeft, is aan de beurt: pak 2 goud, of trek twee kaarten en houd er een, en bouw daarna hooguit een gebouw. Twee dezelfde gebouwen in een stad mag niet.

| Rol           | Kracht                                                                                                                                 |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| 1 Moordenaar  | Noemt een rol, die slaat over                                                                                                          |
| 2 Dief        | Noemt een rol en krijgt al het goud van die speler als de rol geroepen wordt. Niet de moordenaar of zijn slachtoffer                   |
| 3 Magier      | Ruilt van hand met een speler, of wisselt kaarten om met de stapel                                                                     |
| 4 Koning      | Krijgt de kroon, ook als hij vermoord is (dan na de ronde). 1 goud per geel gebouw                                                     |
| 5 Prediker    | Beschermd tegen slopen, tenzij hij vermoord is. 1 goud per blauw gebouw                                                                |
| 6 Koopman     | 1 goud extra bij het nemen van goud of kaarten. 1 goud per groen gebouw                                                                |
| 7 Bouwmeester | 2 kaarten extra en drie keer bouwen                                                                                                    |
| 8 Condottiere | 1 goud per rood gebouw. Sloopt als laatste actie een gebouw voor de prijs min 1, niet in een volle stad; daarmee is de beurt afgelopen |

Je mag je eigen rollen niet noemen. De krachten zijn nooit verplicht. Goud voor je gebouwen dat je nog niet pakte, krijg je aan het eind van je beurt vanzelf.

**Einde.** Heeft iemand een volle stad, dan wordt de ronde afgemaakt. Punten: de prijs van je gebouwen, 3 voor vijf kleuren, 4 voor de eerste volle stad en 2 voor elke andere. Bij gelijke stand beslist de waarde van de gebouwen, dan het goud.

| Instelling | Keuzes                                                               | Standaard  |
| ---------- | -------------------------------------------------------------------- | ---------- |
| `cityPlan` | `standard` (8 gebouwen bij twee of drie spelers, anders 7), `7`, `8` | `standard` |
| `purple`   | `on`, `off`                                                          | `on`       |

## Gebouwen

12 gele, 11 blauwe, 20 groene en 11 rode kaarten, en acht paarse, elk een keer:

| Paars gebouw | Prijs | Voordeel                                                |
| ------------ | ----- | ------------------------------------------------------- |
| Sterrenwacht | 5     | Je ziet drie kaarten als je kaarten trekt               |
| Boekenzaal   | 6     | Je houdt twee kaarten als je kaarten trekt              |
| Werkplaats   | 5     | Een keer per beurt: 2 goud voor twee kaarten            |
| Pandjeshuis  | 5     | Een keer per beurt: een kaart voor 1 goud               |
| Vesting      | 3     | Kan niet gesloopt worden                                |
| Doolhof      | 2     | Telt bij de kleurenbonus als een kleur naar keuze       |
| Schatkamer   | 5     | Aan het eind 1 punt per goudstuk                        |
| Stadspoort   | 6     | Aan het eind 8 punten waard (ook bij een gelijke stand) |

## Zetten en zetlog

Zetten: `takeRole` en `dropRole` met `role`, `gather` met `what` (`gold` of `cards`), `keep` met `cards`, `build`, `income`, `murder` en `steal` met `role`, `swap` met `seat`, `exchange` met `cards`, `destroy` met `seat` en `card`, `workshop`, `pawn` en `endTurn`.

Gebeurtenissen: `roundStarted`, `chose`, `called`, `murder`, `steal`, `robbed`, `crowned`, `tookGold`, `drew`, `built`, `cityComplete`, `destroyed`, `swapped`, `exchanged`, `workshop`, `pawned`, `ended`. Een gekozen rol of getrokken kaart staat er nooit in; `view()` geeft alleen je eigen rollen, je eigen kaarten en de rollen die jij doorgaf.

## Bots

De bots krijgen alleen de `view()` van hun eigen plaats.

| Niveau | Hoe hij speelt                                                                                                                                        |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1-2    | Willekeurige rollen, bouwt wat kan                                                                                                                    |
| 3-5    | Kiest de rol die het meeste oplevert en noemt als moordenaar of dief de rol die waarschijnlijk het meeste raakt                                       |
| 6-7    | Weet wat hij zelf doorgaf en let op wie bijna klaar is                                                                                                |
| 8-10   | Bouwt eerst in de kleur van zijn rol, spaart paarse gebouwen voor het juiste moment en weegt de rollen met waarden uit duizenden partijen tussen bots |

Tot en met niveau 9 doet een bot soms een willekeurige keuze (`BotErrors`). Gemeten met vier spelers, waarvan een twee niveaus hoger (25% is gelijk): 3 tegen 1 wint 60%, 5 tegen 3 34%, 6 tegen 4 33%, 7 tegen 5 31%, 8 tegen 6 32%, 9 tegen 7 34% en 10 tegen 8 29%. Er zit veel geluk in het spel, dus de hoge niveaus liggen dicht bij elkaar.
