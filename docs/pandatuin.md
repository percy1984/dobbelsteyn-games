# Pandatuin

Een tuin met drie kleuren bamboe, een tuinier die laat groeien en een panda die alles opeet, voor twee tot vier spelers (issue #32). De regels staan in `api/src/Games/PandaGarden.php`, de kaart in `PandaMap.php`, de opdrachten in `PandaGoals.php`, de bots in `PandaBot.php` en het scherm in `src/app/games/pandatuin/`.

De spelregels zijn die van Takenoko. De naam, de tekeningen, de teksten, de verdeling van de percelen en de punten van de opdrachten zijn van onszelf.

## Een beurt

1. **Het weer**, vanaf je tweede beurt: zon (een derde actie), regen (een stuk bamboe erbij op een perceel met water), wind (twee keer dezelfde actie mag), onweer (zet de panda waar je wilt, hij eet daar), wolken (pak een verbetering) of vrije keuze.
2. **Twee verschillende acties:**

| Actie    | Wat er gebeurt                                                                                                           |
| -------- | ------------------------------------------------------------------------------------------------------------------------ |
| Perceel  | Trek er drie en leg er een neer, naast de vijver of naast twee andere percelen                                           |
| Kanaal   | Pak een kanaal                                                                                                           |
| Tuinier  | Loopt in een rechte lijn. Bamboe groeit waar hij stopt en op de buren met dezelfde kleur, alleen met water en tot 4 hoog |
| Panda    | Loopt in een rechte lijn en eet een stuk bamboe, dat jij krijgt                                                          |
| Opdracht | Trek een opdracht van een soort naar keuze, met hooguit vijf in je hand                                                  |

Kanalen en verbeteringen leggen kost geen actie en mag op elk moment van je beurt, alleen niet midden in een keuze (het weer of een getrokken perceel). Opdrachten inleveren kost ook geen actie en mag altijd, ook voordat je de regen of het onweer afhandelt.

**Water.** Percelen naast de vijver hebben altijd water. Andere krijgen het via een kanaal langs hun rand, of met een bron. De eerste keer water geeft meteen een stuk bamboe. Een kanaal ligt altijd tussen twee percelen en sluit aan op de vijver of op een ander kanaal.

**Verbeteringen** liggen op een perceel zonder bamboe: een bron geeft water, met mest groeit het bamboe met twee tegelijk en achter een hek eet de panda niet. Sommige percelen hebben er al een.

**Einde.** Wie als eerste genoeg opdrachten heeft (9 met twee spelers, 8 met drie, 7 met vier) krijgt 2 punten extra. Daarna heeft iedereen anders nog een beurt. De meeste punten wint; bij een gelijke stand tellen de punten van de panda-opdrachten. Komt er geen eind aan, dan stopt het spel na 40 beurten per speler.

## Opdrachten

| Soort    | Wat je nodig hebt                                                                    | Punten                                    |
| -------- | ------------------------------------------------------------------------------------ | ----------------------------------------- |
| Percelen | Een driehoek, rij of bocht van drie percelen met water                               | 3 groen, 4 geel, 5 roze                   |
| Percelen | Een ruit van vier in een kleur, of twee aan twee in twee kleuren                     | 4, 5 en 6                                 |
| Tuinier  | Bamboe van 4 hoog op een perceel zonder verbetering, of met een bepaalde verbetering | 5 groen, 6 geel, 7 roze                   |
| Tuinier  | Precies 3 hoog op vier groene, drie gele of twee roze percelen                       | 9, 8 en 7                                 |
| Panda    | Twee stukken bamboe van een kleur, of een van elke kleur                             | 2 groen, 3 geel, 4 roze, 5 voor alle drie |

Een vorm mag je draaien, niet spiegelen. Bij een opdracht van de tuinier moet hij op een van de percelen staan.

## Zetten en zetlog

Acties: `plots`, `channel`, `gardener` en `panda` met `to`, `goal` met `kind`. Zonder actie: `dig` met `to`, `improve` met `improvement` en `to`, `complete` met `goal`. Verplichte keuzes: `choice` met `weather`, `clouds` met `improvement`, `rain` en `storm` met `to`, `place` met `plot` en `to`. Als je acties op zijn: `endTurn`.

Een plek is `"q,r"` (de vijver is `0,0`), een kanaal is `"plek|plek"`.

Gebeurtenissen: `started`, `turn`, `weather`, `gotImprovement`, `rain`, `storm`, `placed`, `tookChannel`, `gardener`, `panda`, `drewGoal`, `dug`, `improved`, `completed`, `lastRound`, `ended`. Welke opdracht iemand trok staat er nooit in, alleen de soort. `view()` geeft alleen je eigen opdrachten; de getrokken percelen ziet alleen wie aan de beurt is.

## Bots

De bots krijgen alleen de `view()` van hun eigen plaats.

| Niveau | Hoe hij speelt                                                                     |
| ------ | ---------------------------------------------------------------------------------- |
| 1-2    | Willekeurige zetten, levert wel in wat gehaald is                                  |
| 3-5    | Werkt aan een opdracht tegelijk                                                    |
| 6-8    | Weegt al zijn opdrachten: hoe minder stappen nog nodig, hoe meer een opdracht telt |
| 9-10   | Kijkt bij de beste acties ook wat de beste tweede actie is                         |

Tot en met niveau 9 doet een bot soms een willekeurige keuze (`BotErrors`). Gemeten met twee spelers (50% is gelijk): 3 tegen 1 wint 99%, 5 tegen 3 60%, 7 tegen 5 64%, 8 tegen 6 60%, 9 tegen 7 53% en 10 tegen 8 54%. Met vier spelers, waarvan een van niveau 10 en drie van niveau 8, wint de sterkste 34% (25% is gelijk).
