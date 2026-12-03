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
| 1 | Mod compileert en schrijft lokaal | `last-upload.json` klopt met het spel | code staat, niet in het spel getest |
| 2 | Dienst uitgerold, mod uploadt | Data staat binnen een minuut online | code en tests staan, niet uitgerold |
| 3 | Site live op het subdomein | Inloggen op het werk en je clan zien | pagina staat, DNS en Pages nog niet |
| 4 | Sessiesamenvattingen kloppen | Na een avond spelen een kloppend overzicht | zit in fase 1 tot 3, moet in het echt blijken |
| 5 | Plannen | Kaart, prijzen per stad, betere waarschuwingen | nog niet begonnen |
| 6 | Workshop | Zie de lijst in `veiligheid.md` | nog niet begonnen |

## Wat de mod nu vastlegt

Stand: held, clan, party met troepen, clanleden, fiefs met dorpen, workshops, karavanen,
koninkrijk, oorlogen, quests.

Gebeurtenissen: gevecht, handel, level-up, fief gekregen of kwijt, oorlog, vrede, toernooi
gewonnen, sterfgeval, gevangenneming, quest afgerond, clantier omhoog.

## Bewust nog niet

- **Kaart en posities.** War Sails heeft de positie-API veranderd; eerst zien wat er in 1.5.7 staat.
- **Schepen.** Zelfde reden.
- **Prijzen per stad.** Vraagt een eigen opslag per bezochte stad; komt in fase 5.
- **Inkomsten en uitgaven per post.** De signatuur van het financiënmodel wisselt per versie.
- **Geboortes en huwelijken.** Events bestaan, nog niet aangesloten.

## Beelden

Codex maakt de beelden: het embleem (everzwijnkop op een rood schild), een voorvertoning voor de
Workshop (vierkant, onder 1 MB) en referentiebeelden voor het ontwerp. De site heeft een eigen
middeleeuwse stijl, los van prulwerk.
