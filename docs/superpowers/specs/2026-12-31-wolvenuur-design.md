# Wolvenuur: ontwerp en bouwplan

Een eigen verborgen-rollenspel voor een groep in een ruimte. De telefoon is de kaart en de spelleider. Naam, rollen, teksten, tekeningen en geluiden zijn van onszelf.

## Wat de opdrachtgever vroeg

- Speelbaar op een telefoon, uitbreidingen los aan te zetten.
- Chat alleen in de lobby, niet tijdens het spel.
- Het spel roept met geluid af wie er aan de beurt is.
- Wie de ogen dicht heeft, krijgt geen extra informatie op het scherm.

## Aanpak

1. Alleen het scherm verbergen: snel, maar de gegevens zitten dan toch in de telefoon.
2. **De server houdt de nacht achter (gekozen).** Wie slaapt, krijgt niets over de nacht binnen.
3. Een telefoon doorgeven: geen netwerklek, maar traag met een grote groep.

## Keuzes van de bouwer

- Een nachtfase duurt vaste tijd, ook als er al gekozen is of de rol uitgespeeld is. Tussen de fases zit een wisselende pauze.
- Tijdens de nacht hoogt een zet de versie niet op; de server doet dat om de 1,5 seconde, wat er ook gebeurt.
- `activeSeats` noemt altijd alle levende spelers.
- De eerste nacht valt er geen slachtoffer: de wolven leren elkaar kennen.
- Kiezen gaat met een vinger: vasthouden, naar een naam schuiven en loslaten. Met een toetsenbord zet Enter het scherm open en dicht.
- Is de telefoon met de stem weg, dan staat het spel stil en kan een ander de stem overnemen.
- Wordt het Dwaallicht weggestemd, dan is het spel afgelopen en wint alleen die speler.
- Bots stemmen op basis van het openbare stemgedrag en wat hun eigen rol weet.

## Bouwplan

1. Platform: `SecretGame` (stille nacht, geen chat tijdens het spel) met tests op de database.
2. Regels: `Wolvenuur.php` en `WolvenuurBot.php` met regeltests, waaronder "een slaper ziet de hele nacht hetzelfde".
3. Scherm: vasthouden om te kijken, dagscherm, stem en wake lock, met tests.
4. Vertalingen, tegel, documentatie; daarna alle tests, lint, build en een potje in de browser op telefoonformaat.
