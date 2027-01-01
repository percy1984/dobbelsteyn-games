# Uiterlijk en gevoel

Zo ziet de site eruit en zo maak je er iets bij dat erbij past. De meeste mensen spelen op een telefoon; ontwerp daar dus eerst voor.

## Uitgangspunten

- **Een donkere speelzaal, een wereld per spel.** Er is één look, zonder lichte modus. Elk spel heeft eigen kleuren, die ook de lobby, de aftelling en de knoppen kleuren.
- **Tastbaar.** Knoppen hebben een lip en zakken in, stukken liggen op een tafel met dikte en licht van boven.
- **Elke zet geeft een reactie** in beweging, geluid en trilling. Grote momenten mogen groot zijn.
- **Het scherm is van het spel.** Tijdens het spelen is de balk van de site weg. Linksboven zit een terugknop, rechtsboven de chat en eventueel een tandwiel.
- **Je duim bepaalt de indeling:** je hand en de hoofdknop onderaan, de tafel in het midden.

## Waar staat wat?

| Plek | Wat |
| --- | --- |
| `src/styles/_tokens.scss` | Kleuren, letters en veertjes (`--dg-*`) |
| `src/styles/_worlds.scss` | De kleuren per spel: `[data-game='<slug>']` zet `--g-tile`, `--g-base` en `--g-accent` |
| `src/styles/_game.scss`, `_duel.scss` | Bouwstenen voor speeltafels: spelersplaatje, laken, plank, kuil, uitleg |
| `src/styles.scss` | Knoppen, kaarten, velden en schermovergangen |
| `src/app/core/fx/fx.ts` | `Fx.play('place')`: geluid (ter plekke gemaakt, geen bestanden) plus trilling |
| `src/app/shared/avatar/` | `dg-avatar`, een poppetje op basis van naam en plaats |
| `src/app/shared/confetti/` | `dg-confetti`, voor wie wint |
| `public/manifest.webmanifest`, `public/icons/` | Installeren als app |

Letters: Lilita One voor titels en knoppen, Nunito voor de rest. Beide komen mee in de build, niet van een andere server.

## Thema's

Het uiterlijk beweegt mee met het jaar. Elk thema geeft kleuren aan het overzicht, een slinger en zwevende versiering, een banner, iets op het hoofd van de avatars, een medaillon op de achterkant van de speelkaarten, een gloed onderin de speeltafel en eigen confetti. Een spel houdt wel zijn eigen kleuren.

- `core/season/calendar.ts` bepaalt uit de datum welk thema aan de beurt is. Pasen, carnaval, Hemelvaart, Pinksteren, Moederdag, Vaderdag, Koningsdag en de intocht worden per jaar berekend. Alle wettelijke feestdagen van België doen mee. Wapenstilstand valt samen met Sint-Maarten en komt alleen als dat uit staat. Een bijzondere dag gaat voor het jaargetijde; bij overlap wint de feestdag zelf, en anders de kortste periode.
- `core/season/season.ts` bewaart de keuze van de speler in de browser (`dg.season`): een zelf gekozen thema geldt tot er een nieuwe periode ingaat, tenzij "Wissel mee met het jaar" uit staat. Thema's zijn ook los uit te zetten.
- `shared/season/` heeft de tekeningen (`season-art.data.ts`) en de aankleding per thema (`season-looks.ts`); de kleuren staan in `styles/_seasons.scss`.

Een thema erbij: zet het in `EVENTS` met een periode, en vul de aankleding, de kleuren en de teksten `season.<naam>.name` en `.greeting` aan. Zet `<dg-season-sky />` als eerste in elke nieuwe pagina met `class="world"`.

## Een nieuw spel

1. Zet in `core/games/game-catalog.ts` ook `players`, `kind` en, als "Speel nu" kan, `bots` (het aantal bots).
2. Voeg een wereld toe in `_worlds.scss` en gebruik dezelfde kleur als achtergrond van het plaatje op de tegel.
3. Gebruik `dg-avatar` in elk spelersplaatje en `Fx` voor wat er op tafel gebeurt. De beurt, winst, verlies en tikken op knoppen doet het platform.
4. Vult het spel het hele scherm (`WIDE_GAMES`), laat dan links in de bovenste balk `var(--stage-lead)` vrij voor de terugknop. Let op de liggende stand, als de balk daar ergens anders staat.
5. Schrijf een korte, pakkende intro (`game.<slug>.pitch`, in beide talen) en een uitleg in `features/guide/content/<slug>.ts`, en zet die in `features/guide/guides.ts`. De uitleg bestaat uit `steps` (een oefenpotje op een gewone oefentafel, met per stap hooguit één ding om te doen) en `rules` (de complete spelregels). Een ingewikkeld spel krijgt een eigen `scene`, zoals Pandatuin, Hofpost en Stad en Kroon. De intro staat op de spelpagina en in de wachtkamer; de test `game-intro.spec.ts` speelt elke uitleg door.
6. De plek in `GAMES` is de standaardplek in het overzicht: na de favorieten op alfabet. Wie zelf een volgorde heeft gesleept, houdt die (`dg.order` in de browser) en ziet een nieuw spel achteraan.

Tic-Tac-Toe is ook hiervoor het voorbeeld.

## Altijd

- Contrast volgens WCAG AA, en nooit alleen kleur als signaal.
- Bij "minder beweging" op het toestel staan de animaties uit.
- Geluid staat standaard aan; de knop ernaast zet geluid en trilling uit en onthoudt dat.
- Geen horizontaal scrollen vanaf 360 pixels breed.
