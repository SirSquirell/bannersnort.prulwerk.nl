# BannerSnort

Clantracker voor Mount & Blade II: Bannerlord. Een mod stuurt tijdens het spelen de stand van je
clan door, een kleine dienst bewaart die, en `bannersnort.prulwerk.nl` toont het na inloggen.
Bedoeld om later op de Steam Workshop te zetten, dus elke speler krijgt een eigen pagina.

Eigenaar: Mathijs (GitHub `SirSquirell`). Zijn personage heet Adwa. Antwoord in het Nederlands.

## Werkverdeling (niet onderhandelbaar)

- **Fable is de regisseur: plant, coördineert en reviewt. Fable bouwt niet zelf.** Schrijf een
  brief, laat de juiste agent uit `.claude/agents/` het werk doen, lees daarna zelf de diff en
  draai de checks. Wie wat doet en op welk model staat in `docs/team.md`.
- **Beelden komen van Codex**, via de agent `beeldmaker` (`codex exec`, ingebouwde `image_gen`), in een aparte scratch-map,
  met een volledige from-scratch prompt. Bekijk het resultaat zelf voordat het de repo in gaat.
  De regels staan in de globale CLAUDE.md van Mathijs.
- **Alles blijft gratis.** Cloudflare gratis plan, GitHub Pages, GitHub Actions op een publieke repo.
  Voeg niets toe dat een betaald plan of een creditcard vereist.

## Indeling

| Pad | Wat |
|---|---|
| `site/` | De site: Vite + React + Material UI. `.github/workflows/site.yml` bouwt hem en zet hem op GitHub Pages. Sinds 3 december op `main` (de ombouw kwam van branch `ombouw-material`) |
| `mod/` | De Bannerlord-mod (C#, net472). Bouwt in GitHub Actions tegen publieke referentiebestanden |
| `worker/` | De opslagdienst: Cloudflare Worker + D1 |
| `docs/` | Start, team, plan, ontwerp en veiligheid |
| `.claude/agents/` | De agents van het projectteam |

Deze repo is publiek. Er hoort **nooit** een geheim in: geen uploadsleutel, geen wachtwoord, geen
`TOKEN_SECRET`, geen Cloudflare-token. De enige echte geheimen zijn `TOKEN_SECRET` (als Worker-secret)
en per speler `config.json` op hun eigen pc.

## Live sinds 3 december

- Dienst: de versie met portret en de uitgebreide sessiesamenvatting draait op
  `https://bannersnort-api.prijswacht-worker.workers.dev`. De migratie `0001_portrait.sql` is op de
  live D1 gedraaid (kolommen nagekeken), `TOKEN_SECRET` staat er nog.
- Site: `ombouw-material` is naar `main` gezet (`48ce05a`); de workflow `site.yml` heeft hem op Pages
  gezet. Over http komt de pagina; https wacht op het certificaat van GitHub. Daarna moet
  Mathijs in GitHub zelf Enforce HTTPS aanzetten (Settings → Pages): de Pages-API is vanuit een
  cloudsessie geblokkeerd. Zolang alleen http werkt, weigert de dienst het inloggen (CORS staat
  alleen `https://bannersnort.prulwerk.nl` toe). Zo hoort het.
- Volgende stap, op herman (de game-pc): stap 6 hieronder, echt testen. Het artefact
  `BannerSnort-module` van de run `build mod` op `main` heeft het adres van de dienst al.
- Dicht tot de Workshop-release (besloten 3 december): `MAX_PAGES = "1"` in `worker/wrangler.toml`,
  uitgerold. De eerste upload maakt de enige pagina aan; dat moet die van Mathijs vanaf herman
  zijn (op 3 december stonden er 0). Krijgt herman bij de eerste upload `403 nieuwe pagina's
  staan nog dicht`, dan was iemand anders eerst: die rij in `pages` weghalen. Google-login komt er
  niet: het zou elke andere speler buitensluiten en is een tweede manier om in te loggen; deze
  grens geeft hetzelfde ("alleen ik") zonder extra login.

## Sinds 5 december (live op `main`, dienst uitgerold)

- **Plans:** knoppen "Discuss with Claude/ChatGPT" zetten een briefing op het klembord
  (`site/src/briefing.js`): notities, Attention, advies, sessies, events, alle lords en notables
  als Markdown-tabel en de snapshot zonder portret. Geen taalmodel in de dienst; besluit in `docs/plan.md`.
- **Tab Companions:** governor per fief met `loyaltyWhy`, en per rol de top 3 uit de clan en uit
  `world.wanderers` (`site/src/companions.js`).
- **Realm:** relatietabel responsive, tooltips, "Copy table".
- **Mod:** stuurt `world.wanderers` (hooguit 60), cultuur bij leden en fiefs, `loyaltyWhy`, skill-`id`.
  Groen in `build mod`, nog niet in het spel gedraaid: de upload van 6 december kwam van de oude mod.
- **Dienst:** `cleanWanderers` laat `world.wanderers` door (getest), uitgerold op 5 december.
- **Cloudflare vanuit de cloud:** het token staat als network secret voor `api.cloudflare.com` in de
  cloudomgeving "bannersnort". Wrangler: `CLOUDFLARE_API_TOKEN=proxy-injected` en
  `CLOUDFLARE_ACCOUNT_ID` uit `GET /accounts`. De regisseur leest de laatste upload ook zelf via de D1-API
  om Mathijs strategisch advies te geven (op zijn verzoek, 5 december).
- **Werkwijze:** Mathijs (5 december): "jij doet alles". De regisseur zet zelf naar `main` en rolt
  zelf uit; alleen het spel starten en de mod op herman zetten blijft bij Mathijs.

## Sinds 21 december (live op `main`, dienst uitgerold, release `a0.7.0`)

- **Clans werven** (wens Mathijs: "als king zien welke clans ik kan inviten, wie ik moet spreken en
  waar die is"): kaart "Clans to invite" op Realm en sectie in de briefing, alleen voor de vorst
  (`site/src/recruit.js`). Mod `a0.6.0` stuurt per clan `leaderSettlement`, `leaderIsPrisoner` en
  `leaderCanDefect` (`DefectionModel.CanHeroDefectToFaction`), per heer `settlement`. Getest op de
  uploads van 21 december: `leaderCanDefect` is false bij vorsten, huurlingen en gevangenen, verder
  true; huurlingen tonen het daarom niet. Een plek ontbreekt vrijwel alleen bij heren die de speler
  nooit ontmoet heeft (geen traits): het spel kent dan zelf geen "last seen".
- **Mod `a0.6.1`/`a0.6.2`** (releases 21 en 22 december, nog niet in het spel gedraaid; 0.6.2 zet de sneltoets alleen bij een laadfout uit): `storyHeroes` (Istiana en
  Arzagos op StringId, zonder verwijzing naar StoryMode.dll) en sneltoets Ctrl+Shift+U om meteen te
  uploaden (de rem uit `config.json`, 60 s, geldt).
- **Mod `a0.7.0`** (release 22 december, draait in het spel; velden gezien in de upload van 22 december): per clan `leaderMet`, `seat`
  (eerste stad, anders kasteel, anders `HomeSettlement`) en `x`/`y` van de laatst bekende plek, anders
  de zetel. Site, alleen voor de vorst: "Try X (clan seat), not met yet", kaart "Recruiting tour"
  (`site/src/tour.js`) en kaart "War targets" (`site/src/wartargets.js`, werkt ook op oude uploads).
  Na de eerste sessie in `bannersnort.log` kijken naar `field seat`, `field leaderMet`,
  `field world clan place` en `field world clan position`.
- **Tabs in onderdelen** (22 december, wens Mathijs: minder scrollen): Now, Realm en Trade hebben een
  schakelaar (`components/Sections.jsx`) en lange lijsten staan achter `components/ShowAll.jsx`. Gebruik
  die twee en `DENSE`/`TOUCH` uit `bits.jsx` voor nieuwe onderdelen en tabellen. Tabellen volgen het
  minimum van de skill `tabel-endgame`, gebouwd in MUI; de losse JS-kast van die skill komt niet in de
  site. Geen animatie op tabs, sorteren, filteren of uitklappen.
- **Briefing ingekort** (22 december): de echte upload gaat van 170.450 naar 97.873 tekens met alle heren
  en clans erin (`site/src/briefingClans.js`, `briefingJson.js`). Boven `MAX` (120.000) kort `STEPS` in
  `site/src/briefing.js` in vaste volgorde in en meldt de briefing wat weg is; zie `docs/plan.md`.
- **Desktop en telefoon als twee ontwerpen** (22 en 24 december, wens Mathijs: "vooral hoe doe je goed desktop en
  mobile design"): desktop is een tweede scherm naast het spel (vergelijken, plannen), telefoon is één vraag per keer.
  Vanaf 1400 px hoofdkolom plus zijkolom (`WIDE_UP`, `COLUMNS`, `SIDE` in `bits.jsx`); op de telefoon Now, Realm, Trade en
  Plans in de onderbalk, rijen die uitklappen en filters in een lade. Meldingen en adviezen zijn aan te tikken
  (`navigate.js`, `go` in `model.js`) en de pagina ververst zichzelf elke 2 minuten zolang hij in beeld is (`refresh.js`).
  Eén voorstel voor een governor per fief, overal dezelfde naam: `governorPlan` in `companions.js`. Zie `docs/plan.md`.
- **Kaart** (24 december): zelf getekend in SVG (`components/PlaceMap.jsx`, `mapview.js`, `places.js`), op Recruiting tour
  en Trade > Your route; werkt op uploads vanaf mod 0.7.0. De kaart "Towns and castles" op Realm > War heeft
  `world.places` nodig (mod `a0.8.0`: elke stad en elk kasteel met plek, rijk en eigenaar; dienst uitgerold op 24
  december). Gezien in het spel op 28 december (0.8.1): 133 plekken, `mine` klopt. Nog nakijken: in `bannersnort.log` geen `field places`, `place filter`, `element place` of
  `field place position`.
- **Roadmap** (28 december): `docs/roadmap.md` vervangt de backlog in `docs/plan.md`.
- **Lichte uploads** (28 december, mod `a0.8.1` en dienst uitgerold): een upload kostte in productie 14 tot 87 ms CPU, het
  gratis plan staat 10 ms toe. De mod stuurt `world`, `policyInfo`, `captives`, `relations.lords` en `relations.notables`
  hooguit eens per 10 minuten (`HeavyGate.cs`, veld `heavy: false`); D1 zet ze terug uit dezelfde sessie. Ook grenzen op
  coördinaten, diepte en opgeslagen grootte. Nog nakijken: in
  `bannersnort.log` twee keer `full`, dan `light`, na ±10 minuten weer `full`, met `large lists: yes`; en de CPU-tijd per
  verzoek opnieuw meten via de GraphQL-API van Cloudflare. Meet lokaal altijd koud (nieuw proces per meting).
- **Fief doctor en Your vassals** (28 december): `site/src/doctor.js` en `vassals.js`, één berekening voor tab, dialoog,
  advies en briefing. Posten herkennen op getal of eigennaam, want de namen komen vertaald uit het spel.
- **Planlijst, Welcome back, beginscherm** (28 december): plannen zijn de regels `- [ ]` onderaan de bestaande notities
  (`site/src/plan.js`). Bewaren gaat altijd via `useNotes.js`: eerst opnieuw ophalen, dan de wijziging toepassen. Nooit
  rechtstreeks `putNotes` aanroepen. Welcome back (`welcome.js`) komt vanaf 6 uur na de laatste upload.
- **Tab Clan** (28 december) vervangt Family en Companions en neemt Now > People over: Governors, People, Roles, Family
  (`views/Clan.jsx`, `people.js`). Waar deze docs "tab Companions" noemen, is dat nu Clan > Governors of Roles.
- **0.8.1 draait in het spel** (28 december): 133 plekken in de upload, `mine` op de zes eigen fiefs, zware lijsten
  compleet na een lichte upload. Productie: licht 5,9 ms CPU, vol 28,6 en 47,3 ms (drie uploads).
- **Tab Chronicle** (28 december) vervangt Sessions en History: `chronicle.js`, `useChronicle.js`, `views/Chronicle.jsx`, op de
  route `GET /v1/chronicle?campaign=` (uitgerold; rem van 60 per uur per pagina, dus nooit bij elke verversing ophalen; de
  lopende sessie komt uit `/v1/state`). Zes tabs: Now, Realm, Clan, Trade, Plans, Chronicle.
- **Mod `a0.9.0`** (release 28 december, nog niet in het spel gedraaid; dienst uitgerold): loon en inkomsten per leengoed, loon per
  party en karavaan, vrije punten en perks, `armies` en `sieges` van het eigen rijk. Na laden komt de eerste upload pas na een uur
  speeltijd. Nog nakijken: zie `docs/plan.md`, sectie "Ronde 7, mod 0.9.0": som van de inkomsten tegen
  "Settlement Income", `unspentPerks` tegen het karakterscherm, `men` tegen de tab Armies, en geen `field …` in `bannersnort.log`.
- **Site bij 0.9.0** (28 december): beleg van een eigen leengoed bovenaan Attention (werkt ook op oudere uploads), kaart "Where your
  gold goes" (`money.js`), legers en belegeringen op Realm > War (`armies.js`). Alleen met testdata gezien. Vaste keuze: geen
  advies om een garnizoen te verkleinen en geen uitspraak over wie een beleg wint, want dat staat niet in de data.
- **Mod `a0.9.1`** (release 28 december, nog niet in het spel gedraaid; dienst uitgerold): per eigen werkplaats waarom hij stilstaat
  (`rebellious`, `inputsInMarket`, `toWarehouse`, `idleDays`, startkapitaal) en in `world.workshopTypes` wat omzetten kost en per soort de
  grondstoffen en producten. Nog nakijken: zie `docs/plan.md`, sectie "Mod 0.9.1, werkplaatsen".
- **Deellink en werkplaatsadvies in de site** (28 december): "Share my clan" (`ShareDialog.jsx`, `share.js`) en de kijkersweergave
  `Visitor.jsx` op `#share=<token>`; de deelroute geeft alleen de laatste stand. Een nieuw onderdeel dat de speler raad geeft of iets bewaart,
  hoort niet bij een kijker: gebruik `visitor` uit `useApp()`. Elk nieuw modveld is via de link openbaar, dus kijk dat na. Werkplaatsen:
  `workshops.js`, één berekening voor kaart, advies en briefing; geen omzetadvies in een opstandige stad.
- **Blokkeren en melden** (28 december, uitgerold): `pages.blocked` zet de beheerder via D1 (`docs/veiligheid.md`, "Eén pagina blokkeren"; plak
  nooit een clannaam in een commando). "Report this page" in de kijkersweergave opent een openbaar issue. Tekst in de snapshot hooguit 200
  tekens en lijsten hooguit 500 rijen (`MAX_TEXT`, `MAX_ROWS`): denk daaraan bij een nieuw modveld met lange tekst.
- **Mod `a0.10.0`** (release 30 december, dienst uitgerold, nog niet in het spel gedraaid): volle stand in delen, duidelijke meldingen bij een
  weigering, een antwoord zonder `ok: true` telt als mislukt. Volgende stap: een sessie van Mathijs, daarna het Workshop-item **verborgen**
  aanmaken (`docs/workshop.md`). Openbaar en `MAX_PAGES` omhoog pas na zijn akkoord.
- **Mod `a0.10.1`** (30 december, draait in het spel): bij het afsluiten gaven de financiën `field finance` (NullReferenceException, op
  0.8.1 gezien op 22 en 29 december). `finance` en de inkomsten per leengoed en dorp lopen nu via `MapValue`: bij het afsluiten gaat de laatst
  gelezen waarde mee. `finance` was in de sessie van 30 december schoon. De sessie vóór het Workshop-item hoort nu op 0.10.2 te zijn.
- **Mod `a0.10.2`** (30 december, nog niet in het spel gedraaid): 0.10.1 gaf bij het afsluiten nog `field garrisonWage`; die loopt nu via `MapValue`.
  Nieuw is `leaderJoinPrice` per clan: wat een leider wil om over te stappen. De grens waarop hij weigert staat in `dealOf` (`site/src/recruit.js`),
  nagelezen in 1.5.8. Zie `docs/plan.md`, "Mod 0.10.2".
- **Release maken vanuit de cloud:** `gh api -X POST repos/SirSquirell/bannersnort.prulwerk.nl/actions/workflows/build-mod.yml/dispatches -f ref=main`
  na een groene `build mod` op `main`; de workflow maakt tag en release uit `SubModule.xml`.

## Stand van zaken (3 december 2026)

Getest:
- `worker/`: `node worker/test.mjs` slaagt tegen een nagebootste D1 (inloggen, remmen, scheiding
  tussen spelers, opruimen). Uitgerold op 3 december op
  `https://bannersnort-api.prijswacht-worker.workers.dev` (D1 `bannersnort` in WEUR, `TOKEN_SECRET`
  gezet). `GET /v1` en een foute login geven het juiste antwoord. Het adres staat sinds 3 december
  op de vier plekken uit stap 4. CORS-preflight en een foute login met `Origin:
  https://bannersnort.prulwerk.nl` geven de juiste headers. Een latere schemawijziging moet als
  `ALTER TABLE` op de live database.
- `worker/` (3 december, later op de dag): ook de clanvelden voor de look, campagnes
  (`/v1/state?campaign=`) en deellinks (`/v1/share`, `/v1/shared/<token>/…`). De
  veiligheidsreview is verwerkt en de tests slagen. Sinds 3 december neemt de sessiesamenvatting
  (`pickKey`) ook `wage`, `food`, `morale`, `prosperity`, `netWorth`, `workshopIncome` en
  `caravanGold` mee (hooguit 9 kB extra per pagina bij 40 sessies).
- Site: opnieuw gebouwd in `site/` (Vite, React, MUI, concept Command). Elf looks (zeven culturen,
  drie Empire-rijken, algemeen) plus een look uit de kleuren voor onbekende culturen. Verder
  campagnekeuze, startpagina met privacytekst en de knop "Delete my page". `npm run build` en
  `npm run check` (contrast van elke look in licht en donker) slagen. Bekeken met `?demo=1`,
  `?demo=old` en `?demo=1&look=<sleutel>`, 0 consolefouten. Het adres van de dienst staat erin;
  nog niet in de browser ingelogd met een echte pagina (die bestaat pas na de eerste upload). De
  workflow `site.yml` is groen op `main`, inclusief de controle van de CSP en de uitrol naar Pages. Delen staat
  alleen in de dienst, nog niet in de site.
- Mod: compileert tegen 1.5.7.125802 (workflow `build mod` groen, 0 warnings). Alle game-API's zijn
  nagekeken tegen de referentiebestanden. De clanvelden voor de look en het blok `fleet` (War
  Sails, uit de kern van het spel) bouwen ook in de workflow.
- Portret van de hoofdheld (3 december, zie `docs/plan.md`):
  - mod: compileert, met een extra verwijzing naar `Bannerlord.ReferenceAssemblies.Native` voor
    de thumbnail-cache van het spel;
  - dienst: `PUT /v1/portrait` en het veld `portrait` in de state, getest in `test.mjs`, ook tegen
    het oude schema plus de migratie;
  - site: het portret in de herokaart, bekeken met een zelfgemaakte JPEG op 1366 en 390, donker en
    licht. Een kapotte of ontbrekende waarde geeft de badge.

Niet getest:
- **Mod 0.1.0 draait in het spel** (uploads van herman sinds 3 december). **0.2.0 nog niet**: zie
  de backlog in `docs/plan.md`. Runtime is elk veld apart afgeschermd, dus één fout veld haalt de
  rest niet onderuit; weggevallen velden staan in `bannersnort.log`.
- **Het portret is nooit in het spel gerenderd.** `Portrait` staat standaard op `false` in
  `config.json`: een native render kan het spel laten crashen buiten try/catch om. Na een
  geslaagde test door Mathijs gaat de standaard naar `true`; de stappen staan in `docs/start.md`.
- **Een bestaande `config.json` met `"Endpoint": ""`** houdt dat lege adres; de nieuwe standaard
  geldt alleen voor een nieuw bestand. Er is nog niemand met zo'n bestand, want de mod is nooit
  gestart. Heb je hem toch lokaal gestart, zet dan het adres in je `config.json` of haal die
  regel weg.
- Het portret via een deellink is alleen met nagebootste antwoorden getest.

Alle tekst die een speler ziet (site, spel, events, log) is Engels. Docs, commentaar en overleg
blijven Nederlands.

## Volgorde om het werkend te krijgen

1. **Mod laten compileren (gedaan).** `gh run list --workflow "build mod"` en de log lezen. Fouten laten
   oplossen door een subagent, opnieuw pushen, tot de build groen is. Controleer bij twijfel de
   echte signatuur in de game-DLL's op de game-pc (`find_callers.ps1` uit de mod-fix-skill).
2. **Lokaal testen zonder dienst.** Artefact `BannerSnort-module` downloaden, de map `BannerSnort`
   in `...\Mount & Blade II Bannerlord\Modules\` zetten, aanvinken in de launcher. Met een leeg
   `Endpoint` schrijft de mod alleen `Documents\Mount and Blade II Bannerlord\Configs\BannerSnort\last-upload.json`.
   Vergelijk dat bestand met wat het spel toont. Kijk in `bannersnort.log` voor weggevallen velden.
   Mathijs start het spel, niet Claude.
3. **Dienst uitrollen (gedaan op 3 december).** Vraagt eerst akkoord van Mathijs; hij logt zelf in bij Cloudflare:
   `cd worker && npx wrangler login`, `npx wrangler d1 create bannersnort`, het `database_id` in
   `wrangler.toml` zetten, `npx wrangler d1 execute bannersnort --remote --file schema.sql`,
   `npx wrangler secret put TOKEN_SECRET` (minstens 32 willekeurige tekens), `npx wrangler deploy`.
4. **Adres invullen (gedaan op 3 december)** op vier plekken:
   - `site/src/config.js` (`API`);
   - `Config.DefaultEndpoint` in `mod/src/Config.cs`;
   - `connect-src` in de CSP in `site/vite.config.js`: die staat op `'self'`, zet er het exacte
     adres naast en geen `*.workers.dev`;
   - `EXPECTED_CSP` in `.github/workflows/site.yml`, precies gelijk aan de CSP, anders faalt de
     workflow (met opzet).
5. **Subdomein aansluiten** volgens de skill `prulwerk-admin`. Substap 1 tot en met 5 zijn gedaan
   op 3 december. Het TXT-record `_github-pages-challenge-sirsquirell` moet blijven staan, want
   GitHub controleert het opnieuw. De site verschijnt pas na de merge naar `main`. In deze volgorde:
   1. **Domein verifiëren:** verifieer `prulwerk.nl` in de GitHub-instellingen van het account
      (Pages → Verified domains). Dat voorkomt dat iemand anders het subdomein claimt als Pages
      ooit uit staat. Het geldt meteen voor alle subdomeinen.
   2. **Pages aanzetten:** met bron "GitHub Actions", vóór de merge naar `main`. Met "Deploy from
      a branch" zou Pages de root van `main` publiceren, inclusief `docs/` en de prototypes, die
      scripts van een CDN laden.
   3. **Uitrollen alleen vanaf `main`:** zet in environment `github-pages` de deployment-branchregel
      op alleen `main`.
   4. **Eigen domein invullen** in de Pages-instellingen. Bij een uitrol via Actions telt het
      bestand `CNAME` niet.
   5. **DNS-record:** CNAME `bannersnort` → `sirsquirell.github.io`, `proxied: false`.
   6. **Nog doen (Mathijs):** Enforce HTTPS, zodra GitHub het certificaat heeft.
   Lees eerst de vier regels in die skill. Werk daarna `references/zone.md` bij.
6. **Echt testen:** spelen, de vraag in het spel met ja beantwoorden, inloggen op de site met de
   paginacode en het wachtwoord uit `config.json`.

## Regels bij wijzigingen

- **Van elke speler, niet van Adwa:** elke speler krijgt een eigen pagina. Niets uit het spel van
  Mathijs staat hard in de site of de mod; naam, cultuur, kleuren, koninkrijk en taal komen uit de
  data. Loop vóór elk ontwerp en elke nieuwe functie na wat per speler verschilt en wat er gebeurt
  bij een waarde die de site niet kent (mods voegen culturen en facties toe). Schrijf die lijst
  met aannames op in `docs/plan.md` en meld hem aan Mathijs; wacht niet tot hij het zelf ziet.
- **De regisseur kiest (Mathijs, 3 december: "ik wil dat jij de keuzes maakt"):** beslis zelf, leg
  de keuze en de reden vast en meld ze. Wacht alleen op Mathijs bij alles wat naar buiten gaat
  (uitrol, DNS, Pages, Workshop) en bij het spel starten.
- **KISS en YAGNI:** bouw de kleinste versie die werkt. Geen voorzieningen voor later, geen extra
  opties, geen tweede manier om hetzelfde te doen. Twijfel je of iets nodig is, laat het weg en
  zet het in `docs/plan.md`.
- **Cultuur:** de site kleurt mee met de cultuur van de clan: een Aserai-clan ziet een andere
  pagina dan een Vlandische. Indeling en bediening zijn voor iedereen gelijk; de look verschilt
  per cultuur (zie `docs/beelden.md`). De mod stuurt de vaste id (`Culture.StringId`), niet de vertaalde
  naam. Elke cultuur heeft een eigen, met de hand
  ontworpen look (kleuren, vorm, sierletter voor de titels, ornament, sfeerbeelden); de
  themabouwer maakt daar een compleet thema van en bewaakt het contrast. Voor een cultuur die de
  site niet kent (mods, DLC) bouwt hij de look automatisch uit de kleuren uit het spel; de mod
  stuurt daarvoor naast de id de kleuren mee. Zonder kleuren geldt de algemene look. Het logo heeft per cultuur
  een variant (zelfde zwijn, andere kleuren van de badge) en een algemene voor de startpagina.
  Looks: Aserai, Battania, Empire, Khuzait, Nords (DLC War Sails), Sturgia, Vlandia en de
  algemene. Empire heeft daarnaast een variant per rijk (Northern, Western, Southern Empire),
  gekozen op het koninkrijk van de clan; een Empire-clan buiten die drie rijken krijgt de gewone
  Empire-look. De ids `empire` (Northern), `empire_w`, `empire_s` (rijken) en `nord` (cultuur
  en koninkrijk) zijn op 3 december nagekeken in de 1.5.7-referentiebestanden; een huurlingclan
  krijgt de `kingdomId` van het rijk waarvoor hij vecht.
- **Mod:** geen Harmony, niets in de save (`SyncData` blijft leeg), nooit iets aan het spel
  veranderen. Alles wat de game aanroept staat in een `Guard` of `Try`. Netwerk nooit op de
  game-thread. Uploaden alleen na een ja van de speler in het spel.
- **Worker:** vertrouw niets uit een upload. Elke nieuwe route krijgt een test in `test.mjs`.
  Reken bij elke wijziging na wat het met de gratis limieten doet (`docs/veiligheid.md`).
- **Site:** gamedata alleen als tekst renderen: in React nooit `dangerouslySetInnerHTML` of
  `innerHTML`. Geen inline script; scripts blijven `'self'`. Stijlen mogen inline
  (`style-src 'self' 'unsafe-inline'`) omdat Material UI ze zo invoegt (besloten 3 december).
  Beelden mogen ook als `data:` (`img-src 'self' data:`), alleen voor het portret van de held en
  alleen via `portraitUrl` in `site/src/api.js` (besloten 3 december).
  Kleuren alleen in de cultuurkits van de themabouwer. Lettertypes zelf gehost; geen externe hosts
  behalve de dienst.
- **Stijl (gekozen op 3 december 2026):** Material UI, concept Command: een donker dashboard met
  navigatie links en kaarten. Het doel staat als werkend prototype in
  `docs/ontwerp/prototypes/command/`. De eerdere richting (olijfgrijs en bruin, effen rijen,
  ornamenten) en de mockups A en B zijn afgekeurd; `docs/ontwerp.md` en de mockupsecties in
  `docs/beelden.md` zijn op dit punt achterhaald. Mathijs gaf op 3 december akkoord om de echte
  site zo om te bouwen, met React, een build-stap en een lossere CSP voor stijlen.
  Niet de prulwerk-huisstijl. Geen logo's, lettertypes of beelden van TaleWorlds overnemen.
  Eén uitzondering (besloten 3 december): het portret dat het spel van het eigen personage van de
  speler rendert, alleen op de pagina van die speler (en zijn deellink). Zo'n render komt nooit in
  de repo, het logo, de startpagina, de demo of het Workshop-beeld.
  Het embleem is een mascottelogo: de Snort, een tevreden, ruigharig everzwijn met een grote
  krulsnor in een ronde badge, vlak getekend. Zie `docs/ontwerp/embleem.png`. Op 3 december
  besloten: hij blijft zo, gewoon een everzwijn. Spelerstekst: "All boar, all moustache."
- **Schema:** de payload heeft `schema: 1`. Een wijziging die oude mods breekt krijgt een nieuw
  nummer, en de Worker blijft het oude accepteren zolang er spelers op zitten. Op 3 december
  kwamen er velden bij voor de look (blijft schema 1, alles optioneel): in `clan` de velden
  `cultureId`, `kingdomId`, `color`, `color2`, `kingdomColor`, `kingdomColor2`, `cultureColor`,
  `cultureColor2`; ids als kleine letters, cijfers en `_`, kleuren als `#RRGGBB`.

## Cloudflare-beheer

- **API-token in een cloudsessie (3 december):** de connector gaf geen tools, dus heeft Mathijs een
  Cloudflare-token (D1 Edit, Workers Scripts Edit, Account Settings Read) als network secret voor
  `api.cloudflare.com` in de cloudomgeving gezet. De proxy zet het in elke aanroep. Wrangler werkt
  dan met `CLOUDFLARE_API_TOKEN=proxy-injected` en `CLOUDFLARE_ACCOUNT_ID` uit `GET /accounts`;
  D1 kan ook direct via `POST /accounts/<id>/d1/database/<id>/query`. Het token hoort kort te
  leven; verwijder het in Cloudflare als het werk klaar is.
- **Connector:** Mathijs heeft op 3 december een Cloudflare-connector gekoppeld. In de cloudsessie
  van 3 december gaf hij geen tools: hij moet opnieuw worden ingelogd in de connector-instellingen
  van claude.ai. Test hem aan het
  begin van een sessie met een aanroep die alleen leest, bijvoorbeeld de zone `prulwerk.nl`
  opvragen. Werkt hij, gebruik hem dan voor alle beheertaken: Worker, D1, secrets en DNS.
- **Zonder connector:**
  - voor Worker en D1: `npx wrangler` vanuit `worker/` (ingelogd op de Mac van Mathijs);
  - voor DNS: de dashboard-API via de ingebouwde browser, zoals de skill `prulwerk-admin` het
    beschrijft.
- **Altijd:** de vier regels uit die skill. Proxy uit, geen CAA, en de mailrecords niet aanraken.

## Naslag

- `docs/start.md`: hoe je begint en welke werkpakketten klaarliggen. **Begin hier.**
- `docs/team.md`: rollen, modellen en hoe werk van hand tot hand gaat.
- `docs/beelden.md`: welke beelden Codex nog moet maken en waarom het uiterlijk opnieuw moet.
- `docs/ontwerp.md`: de middeleeuwse stijl van de site, met referentiebeelden in `docs/ontwerp/`.
- `docs/plan.md`: fasering en wat er nog moet komen.
- `docs/veiligheid.md`: dreigingen, maatregelen, gratis limieten, wat er voor de Workshop nog moet.
