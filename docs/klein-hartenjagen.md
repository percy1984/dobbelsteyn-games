# Klein Hartenjagen

Voor drie of vier spelers (issue #25). De regels staan in `api/src/Games/SmallHearts.php`, de bots in `SmallHeartsBot.php`, het scherm in `src/app/games/klein-hartenjagen/`.

## Regels

Er wordt gespeeld met 32 kaarten, zeven tot en met aas. Met vier spelers krijgt iedereen er acht; met drie spelers gaan ruiten zeven en acht eruit en krijgt iedereen er tien. In de eerste ronde deelt een willekeurige speler, daarna schuift dat een plaats op. De speler na de deler komt uit.

- Kleur bekennen is verplicht. Kun je dat niet, dan mag elke kaart. Er is geen troef.
- De hoogste kaart van de gevraagde kleur pakt de slag en komt daarna uit.
- Strafpunten: elke harten 1, klaveren boer 2, schoppenvrouw 5. Samen 15.
- Wie alle 15 pakt, heeft een pit: de anderen krijgen er 15 bij. Met `pit: choose` mag die speler er ook voor kiezen om zelf 15 punten kwijt te raken (nooit onder 0).

Het spel stopt na de ronde waarin iemand de grens haalt; de laagste score wint, en een gelijke laagste score wint samen.

Met `countdown: on` is de grens het keerpunt. Vanaf de volgende ronde gaan strafpunten eraf en wint wie het eerst op 0 komt. Strafpunten zijn dan dus gunstig, en daarom telt een pit op de terugweg gewoon als 15 punten eraf voor de speler zelf, ook met `pit: others-15` of `choose`. Met `zero: exact` moet je precies op 0 komen; ga je er voorbij, dan telt de rest weer op (3 min 5 wordt 2). Met `zero: past` is onder 0 ook goed. Komen er in dezelfde ronde meer spelers aan, dan wint de laagste score.

| Instelling | Keuzes | Standaard |
| --- | --- | --- |
| `end` | `30`, `35`, `40`, `50` | `50` |
| `countdown` | `off`, `on` | `off` |
| `zero` (alleen met `countdown`) | `exact`, `past` | `exact` |
| `pit` | `others-15`, `choose` | `others-15` |
| `firstTrick` | `free`, `no-penalty-cards` (tenzij je niets anders hebt) | `free` |

## Zetten en zetlog

- `{ "type": "play", "card": "SQ" }`: kleur (`S`, `H`, `D`, `C`) en rang (`7` tot en met `9`, `T`, `J`, `Q`, `K`, `A`).
- `{ "type": "pit", "option": "others" }` of `"self"`: alleen met `pit: choose`.

Gebeurtenissen: `dealt`, `played`, `trick` (wie de slag pakt, met de punten en kaarten), `pit` en `roundEnded` (scores, en `turned` als het terugtellen begint).

## Bots

Een bot weet alleen wat een speler aan tafel ook weet. Boven op de gedeelde foutkans (`BotErrors`):

| Niveau | Hoe hij denkt |
| --- | --- |
| 1-2 | Willekeurig |
| 3-5 | Vuistregels: onder de slag blijven, dure kaarten weggooien |
| 6 / 7 / 8 / 9 / 10 | Deelt de onbekende kaarten 4 / 8 / 20 / 40 / 80 keer uit en speelt de ronde na |

De bots jagen niet bewust op een pit; een nagespeelde ronde die op een pit uitkomt telt wel zo mee. Bots die er wel op speelden (geprobeerd vanaf 7 en vanaf 11 punten) haalden in zelfgespeelde rondes geen betere score.

Bij het uitdelen onthoudt de bot welke kaarten gespeeld zijn en wie een kleur niet meer heeft. Per kaart krijgt hij hooguit 150 ms (in de lokale Docker-omgeving was 53 ms het langst).

## Scherm

De eerste tik kiest een kaart, de tweede speelt hem. Kaarten die niet mogen zijn gedimd en de melding zegt waarom. De slag ligt in speelvolgorde van links naar rechts; de vorige slag is na te lezen onder het bord. De kaartset, achterkant en letters komen uit de kaartvoorkeuren, net als bij 31-en.

De hand (`cards/card-hand.ts`) en de tussenstand (`shared/round-summary.ts`) zijn gedeelde onderdelen voor andere kaartspellen.
