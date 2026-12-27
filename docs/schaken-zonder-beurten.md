# Schaken zonder beurten

Schaken waarbij jullie allebei tegelijk zetten en de stukken echt over het bord schuiven, voor twee spelers (issue #69). De regels staan in `api/src/Games/LiveBoard.php` (bewegen, botsen, slaan) en `LiveChess.php` (klok, opdrachten, einde), de bots in `LiveChessBot.php`, het scherm in `src/app/games/schaken-zonder-beurten/`.

## Regels

- Elk stuk beweegt zoals in gewoon schaak. Je mag een stuk altijd een opdracht geven zolang het stilstaat en uitgewacht is, ook als er iets in de weg staat.
- Een schuivend stuk staat op het veld waar het midden het dichtst bij is. Halverwege gaat het dus over naar het volgende veld, en dan wordt gekeken wat daar staat.
  - Een stilstaande tegenstander wordt geslagen; het stuk stopt daar.
  - Een bewegende tegenstander: wie het eerst vertrok slaat de ander en gaat door. Bij hetzelfde moment telt de opdracht die de server het eerst kreeg.
  - Een eigen stuk dat stilstaat: het stuk stopt op het veld ervoor. Eigen stukken die allebei bewegen gaan door elkaar heen, behalve als ze naar hetzelfde veld gaan: dan krijgt de eerste dat.
- Een pion slaat een stilstaand stuk alleen schuin en stopt recht vooruit voor een stilstaande tegenstander. Voor een bewegend stuk geldt de gewone botsregel. Schuin mag alleen als daar bij de opdracht een tegenstander staat; is die weg bij aankomst, dan maakt de pion de zet af.
- Een paard is onderweg nergens te raken en slaat alles op het veld waar het landt, ook een eigen stuk.
- Rokeren mag met een koning en toren die nog niet bewogen hebben en klaar zijn, als er niets tussen staat of beweegt. Schaak telt niet. Koning en toren schuiven tegelijk en volgen daarna de gewone regels.
- Een pion op de laatste rij wordt een dame. En passant bestaat niet.
- Je wint door de koning te slaan. Remise: te lang geen slag, alleen nog koningen, of beide koningen op hetzelfde moment geslagen. Opgeven kan altijd.

Kan een stuk niet stoppen waar het hoort, omdat er net een eigen stuk achteraan kwam, dan stopt het op het dichtstbijzijnde lege veld.

| Snelheid (`speed`)   | Per veld | Paardensprong | Wachttijd | Remise zonder slag na |
| -------------------- | -------- | ------------- | --------- | --------------------- |
| `slow`               | 3 s      | 6 s           | 10 s      | 5 minuten             |
| `normal` (standaard) | 1 s      | 2 s           | 3 s       | 2 minuten             |
| `fast`               | 0,4 s    | 1 s           | 1 s       | 2 minuten             |

## Tijd op een server zonder achtergrondproces

De staat bevat geen posities maar opdrachten met een starttijd. Bij elke poll en elke zet speelt `LiveChess::tick()` eerst na wat er sinds de vorige keer gebeurd is, in volgorde van tijd. Hoe vaak er gekeken wordt maakt voor de uitkomst niets uit; daar is een test voor. Een poll waarbij niets gebeurt vergrendelt de lobby niet.

Deze game vraagt om een poll per 500 ms, en op snel per 250 ms (`RealTimeGame::pollMs()`); de andere games houden 2 seconden.

De server stuurt van elk stuk de hele baan mee, zoals die loopt als niemand verder iets doet, inclusief waar het stopt en wanneer het geslagen wordt. De browser speelt die af op de klok van de server en hoeft de botsregels dus niet te kennen. In de gegevens is daardoor te zien waar een stuk van de ander heen gaat; op het scherm niet.

Horen we 4 seconden niets van een speler, dan staat de klok stil vanaf dat moment. Is iedereen terug, dan telt het spel 3 seconden af.

## Zetten en zetlog

Zetten: `{ "type": "order", "piece": 8, "to": "e4" }` (het nummer van het stuk) en `resign`; allebei vrije zetten. Gebeurtenissen: `captured`, `promoted`, `ended`.

## Bots

Een bot kijkt om de zoveel tijd en geeft dan hooguit een stuk opdracht. Hij laat het bord vooruitlopen voor elke mogelijke zet en telt wat dat oplevert, en wat het stuk in zijn wachttijd te vrezen heeft. Hij ziet een vertrek 300 ms later dan het gebeurt. Op langzaam duurt het twee keer zo lang, op snel 0,6 keer.

| Niveau | Kijkt elke | Stukken tegelijk | Fout | Ziet gevaar voor koning / andere stukken | Zoekt aanvallen |
| ------ | ---------- | ---------------- | ---- | ---------------------------------------- | --------------- |
| 1      | 6,0 s      | 1                | 60%  | nee / nee                                | nee             |
| 2      | 5,0 s      | 1                | 45%  | nee / nee                                | nee             |
| 3      | 4,0 s      | 1                | 35%  | 30% / nee                                | nee             |
| 4      | 3,2 s      | 2                | 25%  | 60% / nee                                | nee             |
| 5      | 2,6 s      | 2                | 18%  | altijd / 30%                             | nee             |
| 6      | 2,1 s      | 2                | 12%  | altijd / 50%                             | ja              |
| 7      | 1,7 s      | 3                | 8%   | altijd / 70%                             | ja              |
| 8      | 1,3 s      | 3                | 4%   | altijd / 85%                             | meer            |
| 9      | 1,0 s      | 4                | 2%   | altijd / 95%                             | nog meer        |
| 10     | 0,8 s      | 5                | 0%   | altijd / altijd                          | nog meer        |

Steeds twee niveaus hoger wint 85 tot 95% van de partijen op normale snelheid.
