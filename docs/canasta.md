# Canasta

Canasta met huisregels, in drie varianten met dezelfde regels: 1v1 (issue #26), 2v2 (issue #27) en 1v1v1 (issue #28). De regels staan in `api/src/Games/Canasta.php` en `CanastaRules.php`, de bots in `CanastaBot.php`, het scherm in `src/app/games/canasta/`. Een klasse krijgt de variant mee en staat drie keer in het register.

## Regels

- Twee pakken met vier jokers: 108 kaarten. Tweeën en jokers zijn wild. Iedereen krijgt 13 kaarten.
- Punten: joker 50, aas en twee 20, acht tot en met heer 10, vier tot en met zeven en drieën 5.
- Een beurt: pak twee kaarten of de aflegstapel, leg combinaties neer en gooi een kaart weg. Een stapel van een kaart levert ook een kaart van de stok op.
- Een combinatie is minstens drie kaarten van een rang, met altijd meer echte dan wilde kaarten en hooguit drie wilde. Bij twee echte mag er dus een wilde, bij drie echte mogen er twee en vanaf vier echte drie. Vanaf zeven kaarten is het een canasta: 700 extra zonder wilde kaarten, 300 met.
- De eerste combinaties van een ronde zijn samen minstens 60 punten, 90 vanaf 1500, 120 vanaf 3000, of 15 bij een negatieve stand. Dit telt per zet, en alleen met kaarten uit je eigen hand: de kaart die je van de stapel pakt telt niet mee.
- De stapel pakken mag als je de bovenste kaart meteen neerlegt: met twee echte kaarten van die rang uit je hand, of bij een combinatie van je partij die er al ligt. Een echte kaart met een wilde kaart is niet genoeg. Zit er een wilde kaart in wat je kunt pakken, dan kan het alleen met twee echte kaarten. Ligt er een joker of twee bovenop, dan mag je de stapel pakken als je die kaart meteen gebruikt: bij een combinatie van je partij, of met twee echte kaarten van een rang uit je hand. Zelf jokers of tweeën hebben hoeft niet, en een wilde kaart in de stapel maakt dan niet uit. Een drie, rood of zwart, zit vast met alles eronder: je pakt alleen wat erboven ligt.
- Uitgaan kan alleen door je laatste kaart weg te gooien, met minstens een canasta. Dat is altijd 100 punten, maar niets meer als de stapel deze ronde geschud is. Zwarte drieën leg je alleen neer in de beurt waarin je uitgaat. Houd je na een zet één kaart over waarmee je alleen nog uit kunt, dan gooit de server die vanzelf weg.
- Kaarten in de hand gaan van de score af. Een rode drie telt daar als 5.
- Wie als eerste partij het doel haalt wint, anders volgt een nieuwe ronde.

### Rode drieën

Een rode drie is een gewone kaart in je hand. Speel je hem, dan ligt hij op de stapel, krijgt je partij 100 punten en pak je twee kaarten. Je mag verder neerleggen of nog een rode drie spelen, maar gooit niets meer weg en kunt die beurt niet uit. De vierde van een partij in een ronde is 500 punten, latere weer 100. Alles onder een rode drie zit vast.

### Lege stok

Is de stok leeg, dan mag je nog kiezen: de stapel pakken of kaarten van de stok. Bij die laatste keuze wordt de hele stapel geschud als nieuwe stok, ook wat onder een drie lag. De rode drieën van de lopende beurt blijven liggen. Vanaf dan geldt tot het eind van de ronde (`shuffled`):

- De stapel is niet meer te pakken. Je pakt altijd twee kaarten van de stok.
- Rode en zwarte drieën zijn gewone kaarten, net als een vier: 5 punten, samen neer te leggen, ook met wilde kaarten, en gewoon weg te gooien. Een rode drie geeft geen 100 punten of extra kaarten meer.
- Uitgaan levert geen 100 punten meer op.

Het schudden gebeurt een keer per ronde. Is de stok daarna weer leeg, dan maakt wie de laatste kaart pakte de beurt nog af en is de ronde klaar.

| Instelling                | Keuzes         | Standaard |
| ------------------------- | -------------- | --------- |
| `target`                  | `4000`, `5000` | `5000`    |
| `askPartner` (alleen 2v2) | `on`, `off`    | `off`     |

Met `askPartner` mag je een keer per beurt vragen of je uit mag. Bij "nee" kun je die beurt niet uit.

## Scherm

De speelvelden liggen boven elkaar: die van de tegenstanders boven (met drie spelers naast elkaar), het jouwe eronder over de hele breedte. In de kop van een veld staan de spelers met hun dichte hand en de score. Stok en stapel liggen ernaast, of op een staande tablet ertussen. De tafel gebruikt de hele breedte (`FULL_WIDTH_GAMES`), en alle kaarten schalen mee met het scherm en met wat er ligt; pas als er heel veel ligt, scrolt een veld.

Een combinatie ligt als een kolom: jokers en tweeën bovenaan, de echte kaarten er telkens iets lager overheen, met het aantal eronder. Bij een tegenstander ligt alles andersom. Een canasta is een stapeltje met een kaart in zicht: een rode bij een zuivere (aantal in goud), een zwarte bij een gemengde (aantal in blauw). De combinaties liggen op volgorde van rang. Je hand is een waaier van laag naar hoog, met de tweeën en jokers achteraan; elke kaart kies je apart.

Zolang je partij nog niets heeft liggen, staat in je speelveld hoeveel punten er nodig zijn, hoeveel er klaarligt en hoeveel er nog bij moet. Kun je de stapel pakken, dan tellen de kaarten mee die je daarvoor uit je hand gebruikt, maar de kaart van de stapel niet. Bij een tegenstander staat het aantal in het lege veld. Kan een joker of twee van de stapel naar meer combinaties, dan kies je naast de knop welke het wordt.

Zetten van anderen worden rustig nagespeeld: de kaarten vliegen, de melding staat in het veld van die speler en de stok of stapel waar het om gaat licht op. Staat bewegen uit op het apparaat (`prefers-reduced-motion`), dan blijft elke zet langer staan en biedt een knop bovenaan aan het bewegen aan te zetten (ook bij de kaartvoorkeuren).

Is de stok gedraaid, dan verschijnt dat groot in beeld. Tot het eind van de ronde staat er bovenaan een gele melding, heeft de stok een draaiteken en de stapel een slot.

Het kaartdeck heeft hier standaard twee kleuren (rood en zwart); wie liever vier kleuren heeft, kiest dat bij de kaartvoorkeuren. Die keuze staat los van de andere kaartspellen.

## Teams

Bij 2v2 spelen de eerste en derde speler in de lobby tegen de tweede en vierde. De lobby toont de teams (`TEAM_GAMES`) en een beheerder kan spelers wisselen met `POST /lobbies/{code}/swap`.

## Zetten en zetlog

Een kaart is kleur en rang (`HT`), een joker `XX`. Gelijke kaarten zijn uitwisselbaar en hebben geen eigen nummer.

| Zet                                  | Wanneer                                                                                                                                                                                |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `draw`                               | begin van je beurt                                                                                                                                                                     |
| `takePile { cards, groups, rank }`   | begin van je beurt; `cards` horen bij de bovenste kaart, `rank` is bij een joker of twee de combinatie waar die heen gaat, `groups` zijn extra combinaties om aan het minimum te komen |
| `meld { groups: [{ rank, cards }] }` | nieuwe combinaties en aanleggen                                                                                                                                                        |
| `playRedThree { card }`, `endTurn`   | na een rode drie sluit je je beurt met `endTurn`                                                                                                                                       |
| `discard { card }`                   | einde van je beurt                                                                                                                                                                     |
| `askOut`, `answerOut { yes }`        | alleen 2v2                                                                                                                                                                             |

Gebeurtenissen: `dealt`, `drew` (alleen het aantal), `reshuffled`, `tookPile`, `melded`, `redThree`, `discarded`, `turnEnded`, `asked`, `answered`, `roundEnded` (met de telling en de overgebleven handen).

## Bots

| Niveau | Hoe hij speelt                                                                                                                      |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| 1-2    | Legt neer wat kan, gooit willekeurig weg                                                                                            |
| 3-5    | Bewaart paren, gebruikt zwarte drieën om een grote stapel te sluiten                                                                |
| 6-8    | Pakt de stapel pas vanaf drie kaarten en let bij het wegleggen op welke kaarten al gezien zijn en wat een ander van de stapel pakte |
| 9-10   | Als 6-8, en weegt af of uitgaan nu genoeg oplevert                                                                                  |

De foutkans (`BotErrors`) neemt per niveau af. Gemeten met bots tegen elkaar, duizenden spellen per regel:

| Niveaus    | 1v1 | 2v2 | 1v1v1 (een sterke tegen twee zwakke) |
| ---------- | --- | --- | ------------------------------------ |
| 4 tegen 1  | 81% | 90% | 78%                                  |
| 7 tegen 4  | 66% | 57% | 37%                                  |
| 10 tegen 7 | 52% | 52% | 35%                                  |

Bij drie spelers is 33% gelijkwaardig.
