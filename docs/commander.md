# Commander

Magic: The Gathering, Commander, voor twee tot vier spelers of bots (niveau 1 tot en met 10), met kant-en-klare decks en decks die een toernooi wonnen. Speelbaar op telefoon en computer.

## Waar draait wat?

Magic heeft tienduizenden kaarten met elk hun eigen regels. Die zitten niet in deze website maar in [Forge](https://github.com/Card-Forge/forge) (GPL-3), een Java-programma dat niet op de webhosting kan draaien. Daarom zijn er twee delen:

- **De site** (deze repository): lobby, plaatsen, chat, deckkeuze en het scherm. `api/src/Games/Commander.php` bewaart per speler de laatste stand en een wachtrij met acties; `src/app/games/commander/` tekent de tafel.
- **De spelcomputer** (een aparte map, `Dobbelsteyn.Commander`, in Docker): speelt de partijen en kent de decks.

Staat de spelcomputer uit, dan kan Commander niet gespeeld worden. Het scherm zegt dat en gaat vanzelf verder als hij terug is. Is hij opnieuw gestart, dan zijn lopende potjes weg; ze eindigen zonder winnaar. Een potje waar niemand meer naar kijkt stopt na een half uur, of al na twee minuten als er iemand op een tafel wacht.

## De verbinding

De spelcomputer belt zelf naar de site, dus thuis staat er geen poort open. Hij doet dat met `POST /api/commander/engine`:

- Kop `X-Engine-Token`: `engine_token` uit `config.php`, of anders HMAC-SHA256 van de tekst `commander-engine` met het migratietoken als sleutel. Zo hoeft `config.php` op de server niet te veranderen.
- Heen: `games` met per potje `key`, `code`, `taken` (nummer van de laatst verwerkte actie), `views` (nieuwe stand per plaats) en aan het eind `winners` en eventueel `problem` (`restart`, `crash` of `idle`); `decks` en `decksHash` alleen als de lijst veranderd is. Mag met gzip, tot 2 MB.
- Terug: `games` met de lopende potjes (plaatsen, mens of bot, niveau, deck, wachtrij, en hoeveel seconden er al niemand keek) en de bekende `decksHash`.

`GET /api/commander/decks` geeft de deckkeuze, `GET /api/commander/status` of de spelcomputer er is (laatste teken van leven hooguit 20 seconden geleden).

Elke speler krijgt alleen de eigen stand. Kaarten die je niet mag zien, stuurt de spelcomputer niet mee.

## Spelverloop

1. Iedereen kiest een deck; bots krijgen een willekeurig deck. De maker van de lobby bepaalt welke soort decks er te kiezen is.
2. De spelcomputer zet een tafel klaar (ongeveer tien seconden, hooguit drie tafels tegelijk).
3. Een klik gaat naar de wachtrij. Elke stand heeft een stapnummer; een klik op een oude stand telt niet mee.
4. Wie wegvalt wordt een bot met dezelfde kaarten. Komt die speler terug, dan neemt die het over bij de volgende fase.

## Plaatjes

Kaartplaatjes komen rechtstreeks van `cards.scryfall.io`; daarvoor staat dat adres in de Content-Security-Policy in `public/.htaccess`. Lukt het laden niet, dan staat de naam en het type op de kaart. Kaartteksten zijn in het Engels, vaste knoppen en vragen zijn vertaald in `commander-text.ts`.

Magic: The Gathering is van Wizards of the Coast. Toernooidecks: data van [TopDeck.gg](https://topdeck.gg).
