# Maxxen

Maxxen is mexen: met twee dobbelstenen zo hoog mogelijk gooien, voor twee tot tien spelers (issue #34). De regels staan in `api/src/Games/Maxxen.php`, de kansrekening van de bots in `MaxxenOdds.php`, het scherm in `src/app/games/maxxen/`.

## Regels

- De hoogste steen telt eerst: 3 en 5 is 53. Dubbel is honderd keer de steen: 4 en 4 is 400, 1 en 1 is 100. 2 en 1 is Mex en is het hoogst.
- Wie begint gooit hooguit drie keer en mag eerder stoppen. De rest mag net zo vaak gooien. De laatste worp telt. Na Mex is je beurt klaar.
- De laagste verliest een leven. Is er Mex gegooid, dan verliest die speler in plaats daarvan twee levens per Mex.
- Zijn er meer spelers het laagst, dan gooien zij elk een keer, zo nodig vaker. Een Mex in zo'n beslissing maakt het verlies niet groter.
- Wie geen levens meer heeft ligt eruit. De laatste met levens wint. De verliezer van een ronde begint de volgende, of de speler erna als de verliezer eruit ligt.

| Instelling | Keuzes | Standaard |
| --- | --- | --- |
| `lives` | `3`, `6` | `6` |
| `mex` | `double` (twee levens per Mex), `normal` (altijd een leven) | `double` |

## Zetten en zetlog

Zetten: `{ "type": "throw" }` en `{ "type": "stop" }`. Gebeurtenissen: `roundStarted`, `thrown`, `stopped`, `tied`, `lost`. Er is geen verborgen informatie. Een Mex staat in de staat als score 1000.

## Bots

| Niveau | Hoe hij speelt |
| --- | --- |
| 1-3 | Stopt vanaf 61, zonder naar de anderen te kijken |
| 4-10 | Kiest wat de kleinste kans geeft om de laagste te worden (`MaxxenOdds`); alleen de foutkans (`BotErrors`) verschilt per niveau |

Het blijft vooral geluk: met vier bots per spel wint niveau 10 ongeveer 71% van niveau 1 en 51% van niveau 7.
