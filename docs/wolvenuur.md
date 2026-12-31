# Wolvenuur

Een eigen verborgen-rollenspel voor 5 tot 18 spelers in een ruimte. De telefoon is je kaart en de spelleider. De regels staan in `api/src/Games/Wolvenuur.php`, de bots in `WolvenuurBot.php`, het scherm in `src/app/games/wolvenuur/`.

## Verloop

1. **Rollen.** Iedereen bekijkt stiekem de eigen rol en meldt zich klaar.
2. **Nacht.** Iedereen doet de ogen dicht. De stem roept een voor een wie wakker mag worden. De eerste nacht leren de wolven elkaar alleen kennen; Kruidenvrouw en Spoorzoeker doen mee vanaf de tweede nacht.
3. **Dag.** De stem vertelt wie er uit ligt. Daarna praten, tot de tijd om is of alle levende mensen willen stemmen.
4. **Stemming.** Hooguit een minuut, tegelijk en geheim; daarna is te zien wie op wie stemde. Alle vorige stemrondes blijven na te kijken (`rounds`), per speler naast elkaar. Bij gelijke stemmen, of als blanco minstens zo veel stemmen heeft, blijft iedereen.

Het dorp wint als alle wolven weg zijn, de wolven als ze minstens de helft van de levenden zijn.

| Rol                           | Hoort bij | Wat die kan                                                        | Pakket       |
| ----------------------------- | --------- | ------------------------------------------------------------------ | ------------ |
| Wolf                          | wolven    | Kiest elke nacht met de roedel een slachtoffer                     | basis        |
| Dorpeling                     | dorp      | Slaapt                                                             | basis        |
| Sterrenlezer                  | dorp      | Ziet elke nacht van een speler of het een wolf is                  | basis        |
| Kruidenvrouw                  | dorp      | Beschermt elke nacht iemand, niet twee keer achter elkaar dezelfde | basis        |
| Klokkenluider                 | dorp      | Stem telt dubbel                                                   | Schemervolk  |
| Spoorzoeker (vanaf 7 spelers) | dorp      | Hoort of een speler een rol heeft die 's nachts wakker werd        | Schemervolk  |
| Schaduwwolf (vanaf 8 spelers) | wolven    | Lijkt voor de Sterrenlezer onschuldig                              | Oude Vloeken |
| Dwaallicht (vanaf 6 spelers)  | niemand   | Wint alleen, als het wordt weggestemd                              | Oude Vloeken |

Aantal wolven: 1 tot en met 7 spelers, 2 tot en met 11, 3 tot en met 15, daarboven 4.

| Instelling           | Keuzes                                                 | Standaard |
| -------------------- | ------------------------------------------------------ | --------- |
| `talk`               | `2`, `3`, `5`, `8` minuten                             | `3`       |
| `tempo`              | `calm` (30 s per rol), `normal` (22 s), `quick` (15 s) | `normal`  |
| `reveal`             | `role`, `hidden`                                       | `role`    |
| `twilight`, `curses` | `off`, `on`                                            | `off`     |

## Niets verklappen

- `viewAt()` geeft een slaper de hele nacht precies hetzelfde. `awake` is alleen gevuld bij wie nu geroepen is.
- `activeSeats()` noemt altijd alle levenden.
- Een zet in de nacht hoogt de versie niet op. Alle telefoons krijgen om de 1,5 seconde een nieuwe versie, wat er ook gebeurt (`SecretGame`, zie `docs/game-contract.md`).
- Elke rol is even lang wakker, ook als er al gekozen is of de speler eruit ligt.
- Wie slaapt, ziet 's nachts een donker scherm, voor iedereen hetzelfde. Wie geroepen wordt, ziet vanzelf wat er te kiezen valt en tikt een naam aan; daarna wordt het scherm weer donker. Dat mag open en bloot, want de anderen hebben de ogen dicht. Overdag houd je een knop ingedrukt om je rol te zien.
- Chatten kan alleen in de lobby. Wie eruit ligt, ziet niets extra's.

## De stem

Een telefoon is de stem (`voice`), standaard die van de eerste mens. Alleen die krijgt `cues`: wat er hardop geroepen moet worden. De telefoon speelt een eigen motief (Web Audio) en spreekt de tekst uit met de ingebouwde stem (`speechSynthesis`), dus die klinkt per toestel anders. Zonder Nederlandse stem op het toestel spreekt een andere stem de tekst uit.

De browser laat geluid pas toe na een aanraking en het scherm moet aan blijven; het spel vraagt daarvoor een wake lock. Is de telefoon met de stem 10 seconden weg, dan staat het spel stil en kan een ander de stem overnemen.

## Zetten

`{ "type": "ready" }`, `{ "type": "pick", "target": 3 }`, `{ "type": "vote", "target": 3 }` (`-1` is blanco) en `{ "type": "voice" }`. Er is geen zetlog: die is voor iedereen.

## Bots

Bots vullen aan, maar praten niet mee. Ze stemmen op grond van wie eerder op dorpelingen of wolven stemde; de Sterrenlezer gebruikt ook wat die zelf zag. Een lager niveau kiest vaker willekeurig. Bot-wolven volgen de menselijke wolven.
