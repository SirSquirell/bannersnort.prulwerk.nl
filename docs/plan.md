# Plan

"Live" betekent hier: de stand van het laatste speelmoment. De site toont wat de mod tijdens het
spelen heeft doorgestuurd.

## Drie delen

1. **Mod** (`mod/`): leest de stand van de clan en luistert naar gebeurtenissen. Stuurt hooguit
   eens per minuut de hele lopende sessie door, en direct na een gevecht als de rem dat toelaat.
2. **Dienst** (`worker/`): Cloudflare Worker met D1. Eén pagina per speler, eigen sleutel en wachtwoord.
3. **Site** (root): statisch op GitHub Pages. Vier tabs: nu, sessies, plannen, historie.

Een sessie loopt van het laden van een campagne tot het afsluiten van het spel. Herlaad je een
eerdere save binnen dezelfde spelstart, dan vervalt wat daarna gebeurde.

## Fasering

| Fase | Wat | Klaar als | Stand |
|---|---|---|---|
| 0 | Opzet: code, tests, repo | Repo staat, dienst-tests slagen | gedaan |
| 1 | Mod compileert en schrijft lokaal | `last-upload.json` klopt met het spel | compileert tegen 1.5.7.125802, nog niet in het spel getest |
| 2 | Dienst uitgerold, mod uploadt | Data staat binnen een minuut online | code en tests staan, niet uitgerold |
| 3 | Site live op het subdomein | Inloggen op het werk en je clan zien | pagina staat, DNS en Pages nog niet |
| 4 | Sessiesamenvattingen kloppen | Na een avond spelen een kloppend overzicht | zit in fase 1 tot 3, moet in het echt blijken |
| 5 | Plannen | Kaart, prijzen per stad, betere waarschuwingen | nog niet begonnen |
| 6 | Workshop | Zie de lijst in `veiligheid.md` | nog niet begonnen |

## Wat de mod nu vastlegt

Stand: held, clan, party met troepen, clanleden (met alle skills en focuspunten), fiefs met
dorpen, workshops, karavanen, koninkrijk met actief beleid en lopende besluiten, oorlogen van het
eigen rijk, alle oorlogsparen tussen koninkrijken (`warPairs`), quests, gevangen helden in de hoofdparty, de tien beste vrienden en tien ergste
vijanden onder de heren buiten de eigen clan.

Dagpunt in de reeks (ook in begin- en eindstand van een sessie): goud, level, renown, influence,
tier, aantal fiefs, troepen, gewonden, gevangenen, plus dagloon, voedsel, moreel, totale welvaart
van de eigen fiefs, vermogen (goud plus waarde van de inventaris), workshopwinst en handelsgoud
van de karavanen. Om de drie dagen ook welvaart en loyaliteit per leengoed (`fiefStats`, hooguit 12).

Gebeurtenissen: gevecht, handel, level-up, fief gekregen of kwijt, oorlog, vrede, toernooi
(gewonnen of verloren, alleen als je meedeed), sterfgeval, gevangenneming, quest afgerond,
clantier omhoog, geboorte en huwelijk in de eigen clan, skill van een clanlid over een veelvoud
van 25, gesmeed wapen.

Grootte: de reeks (400 dagpunten) is ongeveer 110 kB, plus tot 90 kB voor `fiefStats`; de
snapshot met 25 clanleden ongeveer 50 kB. Events kunnen veel groter worden (een handelsevent is
tot 1,6 kB). Daarom meet de mod de payload vóór het versturen: boven 350 kB vallen eerst de oudste
events weg, daarna zo nodig de oudste dagpunten, met één regel per sessie in `bannersnort.log`.
Alleen de upload wordt ingekort, niet de sessie in het geheugen.

Alle teksten die de speler of de site ziet (eventteksten, de toestemmingsvraag, meldingen,
logregels) zijn Engels, omdat de mod publiek gaat.

## Bewust nog niet

- **Kaart en posities.** War Sails heeft de positie-API veranderd; eerst zien wat er in 1.5.7 staat.
- **Schepen.** Zelfde reden.
- **Prijzen per stad.** Vraagt een eigen opslag per bezochte stad; komt in fase 5.
- **Inkomsten en uitgaven per post.** De signatuur van het financiënmodel wisselt per versie.

## Beelden

Codex maakt de beelden: het embleem (everzwijnkop op een rood schild), een voorvertoning voor de
Workshop (vierkant, onder 1 MB) en referentiebeelden voor het ontwerp. De site heeft een eigen
middeleeuwse stijl, los van prulwerk.
