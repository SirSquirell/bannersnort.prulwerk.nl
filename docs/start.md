# Start

Hoe het echte project begint in Claude Code, en welke werkpakketten klaarliggen.

## Openen

```bash
gh repo clone SirSquirell/bannersnort.prulwerk.nl
```

Open die map in Claude Code. `CLAUDE.md` en de agents in `.claude/agents/` worden vanzelf geladen.
Begin de sessie met:

> Je bent de regisseur van BannerSnort. Lees CLAUDE.md, docs/team.md, docs/start.md en docs/plan.md.
> Je bouwt niet zelf: je schrijft briefs voor de agents, leest hun diffs en draait de checks.
> Begin met werkpakket 1 en vertel me per pakket wat er klaar is en wat ik moet testen.

## Wat er al staat

Een eerste opzet van mod, dienst en pagina, geschreven vóór het team bestond. Behandel die als
een voorzet die nog door de review moet, niet als af werk.

| Onderdeel | Stand |
|---|---|
| Dienst | Tests slagen lokaal (`node worker/test.mjs`). Niet uitgerold |
| Pagina | Werkt met voorbeelddata, maar nog in de oude prulwerk-stijl. Moet om |
| Mod | **Compileert niet.** Nog nooit in het spel gestart |
| Beelden | Embleem, dashboardreferentie en Workshop-beeld staan in `docs/ontwerp/` |
| Subdomein | Nog niet aangemaakt. `CNAME` staat klaar, Pages staat uit |

## Werkpakketten

Pakket 1 en 2 kunnen naast elkaar. Voor vanavond telt alleen 1, dan 3, dan 4 tot 6.

### 1. Mod compileert — mod-bouwer

De eerste build (3 december) gaf drie fouten. Na het oplossen kunnen er nieuwe bovenkomen.

```
src\SnapshotBuilder.cs(91,23):  CS0103  The name 'Skills' does not exist in the current context
src\SnapshotBuilder.cs(111,42): CS1061  'Clan' does not contain a definition for 'CommanderLimit'
src\TrackerBehavior.cs(260,36): CS1061  'MapEventSide' does not contain a definition for 'Casualties'
```

Klaar als: de workflow `build mod` groen is en het artefact `BannerSnort-module` een
`SubModule.xml` en `BannerSnort.dll` bevat. Controleur leest de run uit, regisseur leest de diff.

### 2. Pagina in middeleeuwse stijl — site-bouwer

`docs/ontwerp.md` is geijkt op echte schermen uit het spel; de links staan onderaan dat
document. De site-bouwer opent ze naast zijn werk en bouwt volgens het document. Het doel is het
clanscherm van het spel, niet de Codex-schets: die staat er als voorbeeld van wat te "AI" is.
De kleuren zijn gemeten in kleine JPEG's; als Mathijs thuis een eigen schermafbeelding van het
clanscherm maakt, ijkt de regisseur ze daar nog één keer op. Favicons opnieuw vanuit het embleem
(beeldmaker levert zo nodig een vereenvoudigde versie die op 32 pixels leesbaar is).
Neem mee: de grafieklabels zijn op een telefoon onleesbaar.

Klaar als: alle vier de tabs kloppen met de richting op 375, 800 en 1280 pixels, contrast is
nagerekend, er staat geen prulwerk-lime of -wordmark meer, en geen van de punten onder "te veel AI"
in `docs/ontwerp.md` is terug te zien.

### 3. Eerste keer in het spel — Mathijs, daarna controleur

Artefact downloaden, de map `BannerSnort` in `Modules` zetten, aanvinken, een campagne laden.
De mod vraagt eerst of hij mag uploaden; zonder ja schrijft hij alleen lokaal.

Klaar als: het spel start, `last-upload.json` klopt met wat het spel toont, en
`bannersnort.log` geen weggevallen velden meldt. Wat wegvalt gaat terug naar de mod-bouwer.
Vóór de eerste start: kopie van `Game Saves` maken.
Staat uploaden aan (vanaf mod 0.8.1), dan is `last-upload.json` de laatste volle stand, tijdens het spelen
rond 10 minuten oud; de lichte uploads daartussen staan in `last-upload-light.json`. Ctrl+Shift+U of
afsluiten geeft een verse volle.

Daarna apart het portret: `"Portrait": true` in `config.json`, spel opnieuw starten, een campagne
laden en een halve minuut op de kaart blijven. Klaar als:
- `portrait.jpg` naast `last-upload.json` staat en je held met harnas toont;
- het beeld niet merkbaar hapert;
- het clanscherm daarna nog gewoon portretten toont;
- `bannersnort.log` de regels van het portret laat zien.

Daarna de randgevallen, elk vanaf een nieuw geladen save, binnen 20 seconden na aankomst op de
kaart:
1. een gevecht beginnen;
2. een stad in gaan;
3. met Esc naar het hoofdmenu gaan.

Open daarna steeds het clanscherm en kijk of de portretten er nog staan.

Crasht het spel, zet `Portrait` dan terug op `false` en stuur het log naar de mod-bouwer.

### 4. Dienst uitrollen — regisseur met Mathijs, na veiligheidsreview

Eerst de veiligheidsreviewer over `worker/` en het uploaddeel van de mod. Daarna de stappen uit
`CLAUDE.md`. Mathijs logt zelf in bij Cloudflare en keurt elke stap goed.

Klaar als: `GET /v1` op het workers.dev-adres `{"service":"bannersnort","ok":true}` geeft.

### 5. Adressen koppelen — dienst-, site- en mod-bouwer (drie kleine wijzigingen)

Het adres van de dienst komt op vier plekken:
- in `site/src/config.js`;
- in `Config.DefaultEndpoint`;
- in `connect-src` van de CSP in `site/vite.config.js`. Die staat nu op `'self'`; zet er het exacte
  adres naast;
- in `EXPECTED_CSP` in `.github/workflows/site.yml`.
Daarna bouwt de mod opnieuw.

### 6. Subdomein live — regisseur met Mathijs

Volgens de skill `prulwerk-admin`: CNAME `bannersnort`, proxy uit, Pages aan met bron "GitHub
Actions" (de workflow `site.yml` bouwt `site/`). Vul het eigen domein in de Pages-instellingen in.

Klaar als: `https://bannersnort.prulwerk.nl/?demo=1` de voorbeeldpagina toont met geldig certificaat.

### 7. Echte speeltest — Mathijs

Spelen, ja zeggen op de vraag, inloggen op de site met de code en het wachtwoord uit `config.json`.

Klaar als: de stand binnen een minuut op de site staat en de sessie na afloop klopt.

De mod uploadt vanzelf na een gevecht, en na een andere gebeurtenis of een nieuwe dag bij het
eerstvolgende uur in het spel; hooguit eens per minuut. Wil je de site meteen bijwerken (na een belangrijke gebeurtenis), druk dan op
de campagnekaart op **Ctrl+Shift+U** (vanaf mod 0.6.1). Je ziet "BannerSnort: uploading...", of
"BannerSnort: wait N s" als de vorige upload te kort geleden was. Zonder toestemming zegt hij
"BannerSnort: uploading is off".

### Open: beelden en nieuw uiterlijk — beeldmaker, daarna site-bouwer (alleen op Mac of herman)

Mathijs vindt de site van 3 december lelijk ("1995"). Wat er aan beelden nodig is en in welke
volgorde staat in `docs/beelden.md`. Begin met de mockups en laat Mathijs kiezen voordat er iets
gebouwd wordt.

### Open: banksaldo uit de bankmod — mod-bouwer, alleen op herman (Windows game-pc)

Mathijs speelt met een bankmod en wil het saldo meetellen in het totale vermogen. Dit kan niet in
de cloud: de DLL van die mod staat alleen op herman.

Uitgezocht op 3 december op herman (alleen-lezen-reflectie, niets uitgevoerd):
- De bankmod is **Simple Bank**, module-id `SimpleBank`, v1.5.7.0, uit de Steam Workshop
  (`steamapps\workshop\content\261550\2886479768`, dus niet onder `Modules\`). DLL `SimpleBank.dll`,
  assembly `SimpleBank`.
- Het saldo: `Birke.BankCampaignBehavior.Bank` (publiek, **statisch**) geeft een `Birke.Bank`; daarin
  `Saldo` (publiek, `int`). In code: `Type.GetType("Birke.BankCampaignBehavior, SimpleBank")`, dan
  property `Bank` met `BindingFlags.Public | BindingFlags.Static`, `GetValue(null)`, en daarvan
  `Saldo`. Is het type er niet of is `Bank` null (nog geen campagne), dan blijft `bank` weg.
- Lenen kan (`CanDoLoan`, `MaxLoanAmount`), maar `Bank` heeft geen apart veld voor schuld.
  Aanname: een lening maakt `Saldo` negatief. Nog niet in het spel nagekeken; tot dan telt de mod
  een negatief `Saldo` gewoon mee in `netWorth`.
- Er staat ook `BannerLord.Banks` op herman, maar die staat uit in de launcher. Niet uitgezocht.

Afspraak: veld `bank` in elk dagpunt van de reeks, opgeteld bij `netWorth`. Alleen lezen, via
reflectie, zonder harde verwijzing naar die mod en zonder Harmony. Is de mod niet geladen of is het
veld hernoemd, dan blijft `bank` weg en komt er één regel in `bannersnort.log`. De site toont `bank`
als eigen lijn naast goud zodra het veld er is.

Voor de Workshop mag dit niet aan één pc of één bankmod hangen. De mod kijkt zelf bij het starten
welke modules geladen zijn en vergelijkt die met een lijstje bekende bankmods (per mod: module-id,
klasse, veld). Herman is alleen de plek waar we de eerste uitzoeken, geen controle in de code. De
speler regelt het in `config.json`: `Bank` op `auto` (standaard: gebruik wat gevonden wordt), `uit`,
of een eigen module-id met klasse en veld voor een bankmod die wij niet kennen. Een instelscherm in
het spel kan later, als het zonder extra afhankelijkheid lukt.

Daarnaast biedt BannerSnort zelf een klein publiek aanspreekpunt, zodat andere mods hun waarde
kunnen aanmelden zonder dat wij hun code hoeven te lezen: een statische klasse `BannerSnortApi` met
`Register(string key, string label, Func<double> read)`. Aangemelde waarden komen per dag in de
reeks onder `extra.<key>` en de site tekent er vanzelf een lijn voor. Dezelfde regels: alleen lezen,
elke aanroep in een Guard, maximaal 10 sleutels, sleutel alleen kleine letters en cijfers, label
maximaal 40 tekens. Reflectie blijft nodig voor bankmods die ons aanspreekpunt niet gebruiken.

Klaar als: `bank` in `last-upload.json` gelijk is aan het saldo dat de bankmod in het spel toont.

### Daarna

Fase 5 (kaart, prijzen, betere waarschuwingen) en fase 6 (Workshop) uit `docs/plan.md`, met de
lijst uit `docs/veiligheid.md`.

## Automatisch bijwerken op herman

Besluit van 14 december: de mod werkt zichzelf niet bij (geen code downloaden vanuit het spel).
Een los PowerShell-script, `mod/tools/BannerSnort-update.ps1`, zet vóór het starten de nieuwste
release van GitHub in `Modules\BannerSnort` en start daarna het spel via Steam.

**Eenmalig, op herman:** plak deze regel in een PowerShell-venster (geen beheerder nodig):

```powershell
[Net.ServicePointManager]::SecurityProtocol = 'Tls12'; $f = "$env:TEMP\BannerSnort-update.ps1"; Invoke-WebRequest -UseBasicParsing 'https://raw.githubusercontent.com/SirSquirell/bannersnort.prulwerk.nl/main/mod/tools/BannerSnort-update.ps1' -OutFile $f; powershell -NoProfile -ExecutionPolicy Bypass -File $f -Install
```

Of download het script zelf van die raw-link en draai in die map
`powershell -NoProfile -ExecutionPolicy Bypass -File .\BannerSnort-update.ps1 -Install`.
Rechtsklik → Run with PowerShell kan geen `-Install` meegeven en doet dus alleen een update.

`-Install` kopieert het script naar `%LOCALAPPDATA%\BannerSnort\`, zet op het bureaublad de
snelkoppeling **Bannerlord + BannerSnort** en werkt meteen bij. Start het spel voortaan met die
snelkoppeling. Wat er gebeurt:

- Bannerlord wordt gevonden via Steam (register en `libraryfolders.vdf`); anders `-GameDir "<pad>"`.
- De nieuwste release met een asset `BannerSnort-*.zip` telt, prereleases ook. Wijkt de tag af van
  `<Version value>` in de geïnstalleerde `SubModule.xml`, dan wordt hij geïnstalleerd (ook terug
  naar een oudere: wat gepubliceerd is, geldt).
- De zip wordt gecontroleerd tegen de SHA256 die GitHub bij de asset geeft; zonder die digest
  weigert het script.
- Draait Bannerlord al, of is GitHub niet bereikbaar: melding, geen update, het spel start gewoon.
- Log: `%LOCALAPPDATA%\BannerSnort\update.log`. `config.json` in `Documents` blijft onaangeroerd.
- Het script werkt zichzelf niet bij. Is het script veranderd, draai de regel hierboven opnieuw.

**Een release maken:** zet `<Version value>` in `mod/SubModule.xml` op de nieuwe versie (bv.
`a0.3.0`), zet die op `main`, en ga in GitHub naar Actions → build mod → Run workflow (branch
`main`). De workflow bouwt de module en maakt zelf de tag en de GitHub Release met
`BannerSnort-<versie>.zip`. Bestaat die versie al als release of tag, dan faalt hij: hoog eerst
`<Version value>` op. Run workflow op een andere branch dan `main` faalt in de job `release`.

Als alternatief (niet vanuit een cloudsessie, die kan geen tags pushen) kun je na de push naar
`main` zelf een tag met precies die naam pushen:

```bash
git tag a0.3.0 && git push origin a0.3.0
```

De workflow controleert dan dat de tag gelijk is aan `<Version value>` (anders faalt hij) en
maakt de release. Versies `a*` (alpha) en `b*` (beta) worden een prerelease, `v*` een gewone
release. Herman pikt hem op bij de volgende start via de snelkoppeling.
