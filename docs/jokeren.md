# Jokeren

Voor twee tot en met zes spelers. De regels staan in `api/src/Games/Jokeren.php` en `JokerMelds.php`, de bots in `JokerBot.php`, het scherm in `src/app/games/jokeren/`.

Jokeren kent geen officiële regels; elke familie speelt het anders. De basis komt van [Wikipedia](https://nl.wikipedia.org/wiki/Jokeren) (13 kaarten, vier jokers, kaartwaarden, aanleggen, jokers omruilen, uitgaan met een kaart op de stapel, 5 rondes en de reeks met een andere eis per ronde). De eis van 40 punten in één kleur is een keuze van de opdrachtgever. Wat bronnen niet noemen of verschillend doen, is een eigen keuze: hoe vaak je van de stapel mag pakken, altijd meer echte kaarten dan jokers, en de grens van dertig beurten.

## Regels

- Twee pakken met vier jokers: 108 kaarten. Iedereen krijgt er 13, een kaart ligt open.
- Een beurt: pak de bovenste kaart van de stok of de stapel, leg neer, leg aan of ruil jokers, en gooi een kaart weg. De kaart die je net van de stapel pakte gaat niet meteen terug, tenzij je er nog een hebt of ermee uitgaat.
- Een setje is drie of vier gelijke kaarten van verschillende kleuren. Een straatje is drie of meer opeenvolgende kaarten van een kleur, met de aas onder de twee of boven de heer (niet rond).
- In een combinatie liggen altijd meer echte kaarten dan jokers.
- Op tafel komen kan met straatjes in een kleur die samen minstens 40 punten zijn, in een beurt. Andere combinaties mogen er meteen bij. Plaatjes zijn 10, de aas 11 (1 onder de twee), een joker telt als de kaart waar hij voor ligt.
- Lig je op tafel, dan leg je ook aan bij anderen, en ruil je een joker voor de kaart waar hij voor ligt. In een setje van twee echte kaarten is dat elke kleur die ontbreekt.
- Uit ben je als je je laatste kaart weggooit. Houd je na een zet één kaart over en kun je er niets anders mee, dan gaat die vanzelf weg. De anderen krijgen strafpunten voor hun hand, met 25 voor een joker.
- Is de stok op, dan wordt de stapel geschud. Heeft iedereen dan al dertig beurten gehad (`MAX_TURNS`), dan stopt de ronde zonder winnaar.
- De minste strafpunten wint.

| Instelling | Keuzes                                          | Standaard |
| ---------- | ----------------------------------------------- | --------- |
| `opening`  | `suit40`, `any40`, `any30`, `free`, `contract`  | `suit40`  |
| `pile`     | `free`, `opened`                                | `free`    |
| `swap`     | `on`, `off`                                     | `on`      |
| `goOut`    | `discard`, `free`                               | `discard` |
| `penalty`  | `points`, `points50`, `cards`                   | `points`  |
| `double`   | `off`, `on`                                     | `off`     |
| `end`      | `rounds5`, `rounds10`, `points250`, `points500` | `rounds5` |

Bij `contract` is per ronde iets anders nodig: een combinatie, 40 punten, een straatje van vier, een straatje van vijf, en in ronde vijf alles in een keer. Daarna begint de reeks opnieuw.

## Zetten en zetlog

Een combinatie is `{ id, seat, type: 'set' | 'run', cards, suit?, start? }`. Een straatje ligt van laag naar hoog; `start` is de plek van de eerste kaart (1 is de lage aas, 14 de hoge).

| Zet                            | Wanneer                                           |
| ------------------------------ | ------------------------------------------------- |
| `draw`, `takePile`             | begin van je beurt                                |
| `meld { groups: [[kaarten]] }` | nieuwe combinaties; de server legt ze op volgorde |
| `add { meld, cards }`          | aanleggen, als je op tafel ligt                   |
| `swap { meld, card }`          | een joker ruilen, als je op tafel ligt            |
| `discard { card }`             | einde van je beurt                                |

Gebeurtenissen: `dealt`, `drew`, `tookPile`, `reshuffled`, `melded`, `added`, `swapped`, `discarded`, `roundEnded` (met de overgebleven handen).

## Scherm

De combinaties van iedereen liggen in het midden, met de naam eronder. Zolang je niet op tafel ligt, leg je combinaties klaar tot het genoeg is; de balk laat zien hoever je bent. Kies je een kaart die ergens past, dan licht die combinatie op. Je hand sorteer je op kleur of op waarde (bewaard in de browser, `dg.jokeren.sort`). Het kaartdeck heeft standaard vier kleuren.

## Bots

De bot zoekt met `cover()` de combinaties die het meeste uit zijn hand halen, en met `target()` in welke kleur 40 punten het dichtstbij is.

| Niveau | Hoe hij speelt                                                                         |
| ------ | -------------------------------------------------------------------------------------- |
| 1-2    | Legt neer wat kan, gooit willekeurig weg                                               |
| 3-4    | Bewaart buren en pakt van de stapel wat meteen past; vanaf 4 spaart hij naar 40 punten |
| 5      | Pakt ook van de stapel wat hem dichter bij de 40 punten brengt                         |
| 6-10   | Gooit liever niets weg waar een ander meteen iets mee kan                              |

De foutkans (`BotErrors`) neemt per niveau af. Gemeten met honderden spellen per regel:

| Niveaus    | 2 spelers | 4 spelers (een sterke tegen drie zwakke) |
| ---------- | --------- | ---------------------------------------- |
| 4 tegen 1  | 98%       | 93%                                      |
| 7 tegen 4  | 78%       | 52%                                      |
| 10 tegen 7 | 54%       | 31%                                      |

Bij vier spelers is 25% gelijkwaardig.
