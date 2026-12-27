# Nim

Een kort spel voor twee spelers (issue #20). De regels staan in `api/src/Games/Nim.php`, het scherm in `src/app/games/nim/`.

## Regels

Er liggen rijen met lucifers. In je beurt kies je één rij en neem je daar een of meer lucifers uit. Wie de laatste lucifer neemt, verliest (of wint, naar keuze). Gelijkspel bestaat niet.

| Instelling | Keuzes | Standaard |
| --- | --- | --- |
| `rows` | `7-5-3` (drie rijen), `15` (één rij) | `7-5-3` |
| `max` | `3` (hooguit drie per beurt), `free` (zoveel als je wilt uit één rij) | `3` |
| `last` | `loses`, `wins` | `loses` |
| `starter` | `random`, `first`, `second` | `random` |

Bij één rij geldt het maximum van drie altijd, ook met `max: free`: zonder maximum wint de beginner daar in één zet.

## Zet

`{ "type": "take", "row": 0, "count": 3 }`. De rij telt vanaf 0.

## Bots

Nim is op te lossen: de bot rekent alle standen door (hooguit 192) en kiest een zet waarna de ander niet meer kan winnen. Is die er niet, dan doet hij een willekeurige zet.

- Niveau 1 tot en met 3 zien alleen een zet die meteen wint.
- Niveau 4 tot en met 9 rekenen alles door, maar maken fouten volgens de gedeelde foutkans (`BotErrors`).
- Niveau 10 maakt nooit een fout.

## Scherm

Tik op een lucifer: die en alles rechts ervan is gekozen. "Neem 3" bevestigt. Wat er net genomen is, blijft als stippellijn zichtbaar tot de volgende zet. De rij van 15 loopt op een aanraakscherm door over drie regels van vijf; met een muis ligt hij op één regel. Na je zet gaat de focus naar het bord.
