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
| `/` (root) | De site. GitHub Pages serveert de root rechtstreeks. Geen build, geen deploy-workflow |
| `mod/` | De Bannerlord-mod (C#, net472). Bouwt in GitHub Actions tegen publieke referentiebestanden |
| `worker/` | De opslagdienst: Cloudflare Worker + D1 |
| `docs/` | Start, team, plan, ontwerp en veiligheid |
| `.claude/agents/` | De agents van het projectteam |

Deze repo is publiek. Er hoort **nooit** een geheim in: geen uploadsleutel, geen wachtwoord, geen
`TOKEN_SECRET`, geen Cloudflare-token. De enige echte geheimen zijn `TOKEN_SECRET` (als Worker-secret)
en per speler `config.json` op hun eigen pc.

## Stand van zaken (3 december 2026)

Getest:
- `worker/`: `node worker/test.mjs` slaagt tegen een nagebootste D1 (inloggen, remmen, scheiding
  tussen spelers, opruimen). Nog niet uitgerold bij Cloudflare.
- Site: staat in het ontwerp uit `docs/ontwerp.md`, Engelstalig, zes tabs (Now, Sessions, Realm,
  Family, Plans, History). Bekeken met voorbeelddata via `/?demo=1` en `/?demo=old` (upload van een
  oudere mod zonder de nieuwe velden), 0 consolefouten. Nog niet tegen de echte dienst. Embleem en
  favicons zijn nog tijdelijk; die moet de beeldmaker leveren.
- Mod: compileert tegen 1.5.7.125802 (workflow `build mod` groen, 0 warnings). Alle game-API's zijn
  nagekeken tegen de referentiebestanden.

Niet getest:
- **De mod is nog nooit in het spel gestart.** Dat geldt voor alles, ook voor de velden en events
  die er op 3 december bij kwamen (zie `docs/plan.md`). Runtime is elk veld apart afgeschermd, dus
  één fout veld haalt de rest niet onderuit; weggevallen velden staan in `bannersnort.log`.
- De dienst neemt in de sessiesamenvatting (`pickKey`) alleen de oude sleutels mee. Grafieken van de
  nieuwe reeksen komen daardoor alleen uit volledig geladen sessies.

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
3. **Dienst uitrollen** (vraagt eerst akkoord van Mathijs; hij logt zelf in bij Cloudflare):
   `cd worker && npx wrangler login`, `npx wrangler d1 create bannersnort`, het `database_id` in
   `wrangler.toml` zetten, `npx wrangler d1 execute bannersnort --remote --file schema.sql`,
   `npx wrangler secret put TOKEN_SECRET` (minstens 32 willekeurige tekens), `npx wrangler deploy`.
4. **Adres invullen** op drie plekken: `config.js` (`api`), `Config.DefaultEndpoint` in
   `mod/src/Config.cs`, en `connect-src` in de CSP van `index.html` (vernauw van `*.workers.dev`
   naar het echte adres).
5. **Subdomein aansluiten** volgens de skill `prulwerk-admin`: CNAME `bannersnort` →
   `sirsquirell.github.io`, `proxied: false`, Pages aanzetten op `main` / root, later Enforce HTTPS.
   Lees eerst de vier regels in die skill. Werk daarna `references/zone.md` bij.
6. **Echt testen:** spelen, de vraag in het spel met ja beantwoorden, inloggen op de site met de
   paginacode en het wachtwoord uit `config.json`.

## Regels bij wijzigingen

- **Mod:** geen Harmony, niets in de save (`SyncData` blijft leeg), nooit iets aan het spel
  veranderen. Alles wat de game aanroept staat in een `Guard` of `Try`. Netwerk nooit op de
  game-thread. Uploaden alleen na een ja van de speler in het spel.
- **Worker:** vertrouw niets uit een upload. Elke nieuwe route krijgt een test in `test.mjs`.
  Reken bij elke wijziging na wat het met de gratis limieten doet (`docs/veiligheid.md`).
- **Site:** gamedata alleen via `textContent`. Geen inline script of style (CSP). Kleuren alleen in
  het `:root`-blok.
- **Stijl:** deze site volgt **niet** de prulwerk-huisstijl. Mathijs wil dat hij past bij de
  look en feel van Bannerlord: bijna zwart, olijfgrijs en bruin, effen rijen, één ornament per
  scherm. Het mag er niet "AI-middeleeuws" uitzien; `docs/ontwerp.md` is leidend. Niet futuristisch, wel gewoon goed bruikbaar.
  Eigen ontwerp in die sfeer; geen logo's, lettertypes of beelden van TaleWorlds overnemen.
  Het embleem is een everzwijnkop (de "snort") met een dikke volle snor, op een rood schild.
- **Schema:** de payload heeft `schema: 1`. Een wijziging die oude mods breekt krijgt een nieuw
  nummer, en de Worker blijft het oude accepteren zolang er spelers op zitten.

## Naslag

- `docs/start.md`: hoe je begint en welke werkpakketten klaarliggen. **Begin hier.**
- `docs/team.md`: rollen, modellen en hoe werk van hand tot hand gaat.
- `docs/beelden.md`: welke beelden Codex nog moet maken en waarom het uiterlijk opnieuw moet.
- `docs/ontwerp.md`: de middeleeuwse stijl van de site, met referentiebeelden in `docs/ontwerp/`.
- `docs/plan.md`: fasering en wat er nog moet komen.
- `docs/veiligheid.md`: dreigingen, maatregelen, gratis limieten, wat er voor de Workshop nog moet.
