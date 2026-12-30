# Veiligheid en gratis blijven

Dit ontwerp gaat ervan uit dat de mod op de Steam Workshop komt en dat onbekenden hem gebruiken
tegen dezelfde dienst. Dat betekent: de broncode is openbaar, iedereen kan de dienst aanroepen,
en alles wat een speler in het spel kan typen komt vroeg of laat op de site terecht.

## Wat er beschermd wordt

| Wat | Hoe gevoelig |
|---|---|
| De stand van iemands campagne | Laag. Het is speldata, maar wel van die speler |
| Notities die een speler op de site typt | Laag tot middel. Vrije tekst, kan van alles bevatten |
| Het wachtwoord van een pagina | Middel. Mensen hergebruiken wachtwoorden |
| De gratis limieten van de dienst | Hoog. Raken die op, dan ligt het voor iedereen stil |
| De pc van de speler | Hoog. Een mod draait met alle rechten van het spel |
| Een deellink | Middel. Wie hem heeft, ziet zonder wachtwoord de laatste stand van de clan |

Er worden geen echte namen, e-mailadressen, Steam-ID's of gegevens over de pc verzameld. Wel namen
uit het spel (held, clan, familie, schepen, ook zelfgekozen) en de echte tijdstippen waarop je speelt.
Zet de speler `Portrait` aan in `config.json`, dan ook een portret van zijn personage zoals het spel
het rendert (JPEG, hooguit 256 px en 60 kB). Dat staat alleen op zijn eigen pagina en zijn deellink.

## Sleutels

Per speler-pc maakt de mod bij de eerste start drie waarden aan, in `config.json`:

- **Paginacode** (16 tekens): openbaar, het adres van je pagina.
- **Uploadsleutel** (40 willekeurige tekens): bewijst dat een upload van jouw pc komt. De dienst
  bewaart alleen de SHA-256 ervan. Wie als eerste voor een paginacode uploadt, legt de sleutel vast.
- **Wachtwoord** (16 willekeurige tekens, zelf te wijzigen, minimaal 10): voor de site. De mod stuurt
  alleen een hash; het wachtwoord zelf gaat alleen bij het inloggen over de lijn, via https.

Er zit geen gedeeld geheim in de mod. Dat kan ook niet: alles in een Workshop-mod is uit te lezen.

Het wachtwoord is gehasht met één ronde SHA-256, niet met een trage functie. Dat is een bewuste
afweging: de gratis Worker heeft 10 ms rekentijd per verzoek en dat is te weinig voor een trage hash.
Het wordt opgevangen doordat het standaardwachtwoord willekeurig is (ongeveer 79 bits) en gokken op
de site geremd wordt. Het resterende risico: lekt de database én heeft iemand zelf een zwak
wachtwoord gekozen, dan is dat wachtwoord te kraken. Daarom waarschuwt de mod-documentatie tegen
hergebruik van een bestaand wachtwoord.

## Deellinks

Een speler kan een openbare link maken naar zijn pagina, alleen lezen. Er is één route,
`GET /v1/shared/<token>/state`; elk ander pad onder `/v1/shared/` geeft 404.

- **Wat de link toont:** de snapshot van de laatst geüploade sessie (clan, held, familie, party,
  leengoederen, geld, relaties, wereld), het portret als dat bij die campagne hoort, en `lastUploadAt`
  naar beneden afgerond op een hele UTC-dag. Speelt de speler een andere campagne, dan wisselt de link
  mee; een kijker kan geen campagne kiezen (`?campaign=` wordt genegeerd). De site moet dit zeggen op
  het moment dat de speler de link aanzet.
- **Wat de link niet toont:** het blok `session` (gebeurtenissen, dagpunten, tijden), `receivedAt`, de
  mod-versie, eerdere sessies, de tijdlijn, de notities, de paginacode, de uploadsleutel en de hash van
  het wachtwoord. De datum en dag in de snapshot zijn die van het spel, niet van de klok.
- **Wat hij toch verraadt:** wie de link steeds opnieuw ophaalt, ziet de stand veranderen en weet zo
  wanneer de speler speelt. De afronding verbergt alleen het tijdstip bij een los bezoek. Velden in de
  snapshot die de dienst niet kent gaan ongewijzigd mee; een nieuw modveld met een echte tijd of een
  code moet hier dus worden nagekeken (nagekeken op 28 december: `SnapshotBuilder.cs` leest geen klok
  en de upload van die dag bevat geen echte tijd en geen paginacode).
- **Het token:** 256 bits willekeurig. De dienst bewaart alleen `sha256("share:"+token)`. De site
  zet het token in het fragment (`#`) van haar eigen adres. Richting de dienst staat het in het pad;
  daarom staat Workers Logs in `wrangler.toml` uit (`[observability] enabled = false`). Zet het niet aan.
- **Wanneer de link stopt:** er is één link per pagina. Een nieuwe link, uitzetten, het wachtwoord
  wijzigen of de pagina wissen maakt de vorige direct ongeldig. Een browser kan nog tot 30 seconden
  een oude kopie tonen (`private, max-age=30`). Verder verloopt de link niet. De link
  wordt alleen opgeslagen als het wachtwoord nog dat van het inlogtoken is, zodat een gestolen token
  tijdens een wachtwoordwissel niets overhoudt.
- **Ingrijpen door de beheerder:**
  `npx wrangler d1 execute bannersnort --remote --command "UPDATE pages SET share_hash = NULL WHERE id = '<paginacode>'"`.
  Een portret weghalen:
  `npx wrangler d1 execute bannersnort --remote --command "UPDATE pages SET portrait = NULL, portrait_campaign = NULL WHERE id = '<paginacode>'"`.
  Beide helpen maar kort tegen iemand die het met opzet doet: hij maakt een nieuwe link (20 per uur)
  en zet elke 10 minuten een nieuw portret. Tegen opzet is er de blokkade hieronder.

### Eén pagina blokkeren

`pages.blocked = 1`, alleen door de beheerder via D1; er is geen beheerroute en geen beheerwachtwoord.

**Uitrolvolgorde, niet omdraaien:** eerst de migratie, dan de Worker. De nieuwe Worker leest de kolom en
geeft zonder de kolom op vrijwel elke route 500. De oude Worker werkt gewoon door met de kolom erbij.

```
cd worker
npx wrangler d1 execute bannersnort --remote --file migrations/0002_blocked.sql
npx wrangler deploy
```

Blokkeren en vrijgeven (vanuit `worker/`):

```
npx wrangler d1 execute bannersnort --remote --command "UPDATE pages SET blocked = 1 WHERE id = '<paginacode>'"
npx wrangler d1 execute bannersnort --remote --command "UPDATE pages SET blocked = 0 WHERE id = '<paginacode>'"
```

Van een gemelde deellink is de paginacode niet bekend. Zoek hem op met de hash van het token (het deel
achter `#` in het adres). Controleer eerst dat het token precies 43 tekens is, alleen letters, cijfers,
`-` en `_`, en plak niets anders in een commando:

```
node -e "console.log(require('crypto').createHash('sha256').update('share:'+process.argv[1]).digest('hex'))" -- '<token>'
npx wrangler d1 execute bannersnort --remote --command "SELECT id FROM pages WHERE share_hash = '<hash>'"
```

Heeft de speler de link intussen vervangen, zoek dan op de clannaam. **Plak een clannaam nooit in een
shell- of SQL-commando:** hij is door de speler gekozen, en een clan die `$(commando)` heet voert dat uit
op de pc van de beheerder. Haal de lijst op en zoek met het oog (`$.clan` blijft in bash tussen dubbele
aanhalingstekens letterlijk staan):

```
npx wrangler d1 execute bannersnort --remote --command "SELECT DISTINCT page_id, json_extract(summary, '$.clan') FROM sessions"
```

Wat een geblokkeerde pagina doet:

| | |
|---|---|
| Deellink | 404; een browser kan nog 30 seconden een oude kopie tonen |
| Uploaden, portret, inloggen | 403 `This page has been blocked by the service owner.`, zonder schrijfactie (op de twee uploadroutes met `"code": "blocked"`). Alleen met de juiste sleutel of het juiste wachtwoord, anders de gewone foutmelding |
| Al ingelogd (token, hooguit 30 dagen) | De eigenaar kan zijn eigen gegevens nog zien en wissen |
| Wissen door de eigenaar | Sessies, notities, portret, deellink en wachtwoordhash gaan weg. Er blijft: de paginacode, de hash van de uploadsleutel, de blokkade, `created_at`, `last_upload_at` en de tellers in `limits` tot hun afloop (de nachtelijke opruiming wist ze). Dezelfde code is niet opnieuw te gebruiken |
| Na 120 dagen zonder upload | De nachtelijke opruiming wist de inhoud; de blokkade blijft |

De blokkade geldt voor de paginacode, niet voor de persoon: een nieuwe code met een nieuwe `config.json`
is een nieuwe pagina, alleen geremd door de grenzen op nieuwe pagina's. Vanaf mod 0.10.0 leest de speler de weigering in het spel (een eigen tekst bij `code`); oudere mods zetten alleen `HTTP 403` in `bannersnort.log`. Een geblokkeerde rij telt mee voor `MAX_PAGES`.

**Een geblokkeerde eigenaar zonder geldig token** kan niet inloggen en dus niet zelf wissen. Op zijn
verzoek doet de beheerder dat; de blokkade blijft:

```
npx wrangler d1 execute bannersnort --remote --command "DELETE FROM sessions WHERE page_id IN (SELECT id FROM pages WHERE id = '<paginacode>' AND blocked != 0); UPDATE pages SET notes = '', portrait = NULL, portrait_campaign = NULL, portrait_at = NULL, share_hash = NULL, share_created_at = NULL, latest_session = NULL, view_hash = '' WHERE id = '<paginacode>' AND blocked != 0"
```

Beide opdrachten doen niets bij een pagina die niet geblokkeerd is.

**Terugdraaien naar een oudere Worker heft alle blokkades op**: die kent de kolom niet. Deellink, uploaden
en inloggen werken dan weer. Zet daarom eerst de deellinks van geblokkeerde pagina's uit:

```
npx wrangler d1 execute bannersnort --remote --command "UPDATE pages SET share_hash = NULL, share_created_at = NULL WHERE blocked != 0"
```

Uploaden en inloggen (en dus een nieuwe link) zijn daarmee niet dicht; rol zo snel mogelijk weer vooruit.

## Dreigingen en maatregelen

| Dreiging | Maatregel |
|---|---|
| Iemand leest andermans pagina | Alles behalve inloggen, uploaden en de deelroute vereist een token dat aan één pagina hangt. De deelroute geeft alleen lezen, alleen de laatste snapshot, en alleen voor de pagina van dat token. Getest in `test.mjs` |
| Wachtwoord raden | 8 missers per kwartier per adres per pagina (een IPv6-adres telt per /64, IPv4 in IPv6-vorm als IPv4), 60 per uur per pagina in totaal. Een misser op een niet-bestaande pagina telt niet: dat zou per verzonnen code schrijfacties kosten. Zelfde foutmelding voor onbekende pagina en fout wachtwoord |
| Gestolen token | Verloopt na 30 dagen. Wachtwoord wijzigen maakt alle inlogtokens én de deellink direct ongeldig |
| Iemand overschrijft andermans data | Upload vereist de uploadsleutel van die pagina |
| Kwaadaardige naam in het spel (clan heet `<script>…`) | De site rendert gamedata alleen als tekst (React, nooit `innerHTML`). Strenge CSP: geen inline script, alleen eigen bestanden, verbinding alleen met de dienst. Via een deellink ziet een ander de data van een vreemde pagina; ids en kleuren die de site voor de look gebruikt, controleert de dienst daarom op vorm |
| Iemand zet een ander beeld of een kwaadaardig bestand als portret | Uploaden vereist de uploadsleutel van die pagina. De dienst neemt alleen bytes aan die met `FF D8 FF` (JPEG) beginnen, hooguit 60 kB, en maakt er zelf base64 van. De site gebruikt het alleen als `data:image/jpeg;base64,…` in een `<img>`, na een controle op base64-vorm. De CSP staat `data:` alleen toe voor beelden (`img-src`), niet voor scripts of verbindingen. Een beeld in `<img>` voert geen code uit |
| Iemand maakt zelf een pagina, zet er een aanstootgevend beeld als portret op en verspreidt de deellink | Pagina's maken kan iedereen, zonder account. De dienst controleert alleen of het een JPEG is, niet wat erop staat. De site toont deellinks sinds 28 december: het beeld wordt daar een rondje van 56 of 88 px op ons domein. Nu afgedekt door `MAX_PAGES = "1"`: een vreemde kan geen pagina maken. De beheerder kan één pagina blokkeren (zie "Eén pagina blokkeren"); melden gaat via "Report this page". Een JPEG met enorme afmetingen kan het tabblad van wie zo'n deellink opent zwaar belasten; de dienst kijkt niet naar de afmetingen |
| Kapotte of ontbrekende snapshot achter een deellink | D1 controleert met `json_valid` en `json_type` voor het uitknippen; het antwoord is dan `{"empty": true}`, geen 500 |
| Een naam van 400.000 tekens of duizenden oorlogen hangt het tabblad van een kijker op | De dienst kapt bij de upload in alles van de snapshot dat hij niet zelf opbouwt elke tekst af op 200 tekens (`MAX_TEXT`) en elke lijst op 500 rijen (`MAX_ROWS`); de blokken die hij wel opbouwt hadden al eigen grenzen. Echte uploads halen 37 tekens en 60 rijen. Niet begrensd: sleutelnamen en het aantal velden van een object, en wat vóór deze uitrol al is opgeslagen (tot de volgende upload) |
| Portret van de verkeerde campagne | De dienst bewaart bij het portret de campagne en stuurt het alleen mee bij een sessie van die campagne |
| Deellink raden | 256 bits, niet te doen. Geen rem op missers: die zou per misser een schrijfactie kosten |
| Deellink gaat viraal of wordt bestookt | Kost Worker-verzoeken, geen schrijfacties. Er is geen rem per link; de site hoort de gedeelde pagina niet vanzelf te verversen. Uitzetten stopt het, ook door de beheerder via D1 |
| Dienst volspammen | Maximaal 400 kB per ongecomprimeerde upload, of 160 kB gzip (`MAX_GZIP`) met 512 kB uitgepakt, hooguit 560 kB opgeslagen data per upload (`MAX_STORED`) en 32 niveaus diep (`MAX_DEPTH`), 25 s tussen uploads per pagina, een portret hooguit 60 kB en eens per 10 minuten per pagina (geweigerd vóór de body gelezen wordt, en zonder schrijfactie), 5 nieuwe pagina's per adres per dag (IPv6 per /64), 300 per dag in totaal, 40 sessies per pagina. Een deel (`/v1/ingest/part`) hooguit 200 kB na opschonen, en per geaccepteerde kern elk deel één keer |
| Zip-bom (klein gzip-bestand dat enorm uitpakt) | Alleen de uploadroute pakt gzip uit (`Content-Encoding: gzip`; andere codering geeft 415, kapotte gzip 400). De dienst leest hooguit `MAX_GZIP` (160 kB) gecomprimeerd (echte uploads zijn bij 480 kB ruw ongeveer 70 kB) en pakt streamend uit: zodra de uitgepakte grootte `MAX_RAW` (512 kB) overschrijdt, stopt het uitpakken en komt er 413. Let op: in workerd pakt `DecompressionStream` naar verwachting elk invoerbrok in één keer helemaal uit, dus het geheugen is ongeveer invoerbrok × ~1000 (gzip pakt tot ongeveer 1000× uit) plus 512 kB, ook boven onze grens. `MAX_GZIP` begrenst dat in het slechtste geval; het is niet gemeten in workerd en moet na de uitrol worden nagekeken (geheugen en CPU in het dashboard). De sleutelcontrole kan niet vóór het lezen van de body: de paginacode staat in de body zelf, en een nieuwe pagina heeft nog geen sleutel. Getest met 40 MB uitgepakt uit minder dan 100 kB |
| Limieten raken op door succes | Noodrem `PAUSED=1` weigert uploads met `Retry-After`. De mod wacht bij elke fout steeds langer, tot ruim een uur |
| De mod stuurt de sleutel naar het verkeerde adres | Alleen https (of localhost), en redirects worden niet gevolgd |
| De mod laat het spel crashen of haperen | Elke aanroep afgeschermd, netwerk buiten de game-thread, niets in de save |
| Speler weet niet dat er data weggaat | Uploaden staat uit tot de speler in het spel ja zegt. Zonder ja schrijft de mod alleen lokaal |
| Data blijft eeuwig staan | Pagina's zonder upload in 120 dagen worden gewist (van een geblokkeerde pagina blijft alleen de lege rij met de blokkade). Een speler kan zijn pagina zelf wissen (`DELETE /v1/page`) |
| IP-adressen in de database | Alleen als sleutel in de tellers, gehasht met het servergeheim, en na afloop gewist |

## Tijdlijn (`/v1/chronicle`, 28 december)

Alleen lezen, achter dezelfde inlogtoken als de andere leesroutes en alleen de sessies van de eigen
pagina; een deellink heeft deze route niet. Het antwoord bevat per sessie id, tijden, `start`, `end`,
events en dagpunten; geen snapshot en geen portret. D1 haalt die stukken met `json_extract` uit de
rij en de Worker plakt ze aan elkaar zonder ze te ontleden. Elke kolom gaat eerst door `json_valid`:
een kapotte rij geeft `unreadable` voor die sessie, geen 500. Events en dagpunten samen zijn hooguit
1 MiB (`MAX_CHRONICLE`), nieuwste sessie eerst; oudere houden alleen `start` en `end` en het antwoord
zegt met `completeFrom` vanaf waar het compleet is. Een sessie met 400 events of dagpunten (de grens
van de mod) wordt gemeld; wat de mod of de dienst om de grootte heeft weggelaten is niet te zien.

Koud gemeten op 28 december in lokale workerd 1.20261217.1, mediaan van 11 verse processen, alleen
het deel van de Worker (D1-resultaat vooraf opgehaald, in de Worker alleen ontleed zoals de binding
doet; niet in productie):

| | CPU | Antwoord | gzip |
|---|---|---|---|
| nulmeting (404) | 2,2 ms | | |
| `/v1/state`, ter vergelijking | 4,1 ms | 353 kB | |
| 15 sessies, 867 events, 612 dagpunten | 7,2 ms | 546 kB, compleet | 85 kB |
| 40 sessies, elk 500 events en 500 dagpunten | 7,4 ms | 756 kB, 2 sessies compleet | 120 kB |
| 40 sessies, rijen tot ±545 kB | 8,8 ms | 1,0 MB, 2 sessies compleet | 129 kB |

Met een grens van 1,5 MiB was het slechtste geval 10,7 ms en met 2 MiB 12,9 ms, vandaar 1 MiB. De
testsessies herhalen dezelfde echte events, dus echte data pakt wat minder goed in. Het werk van D1
komt daar niet bij in de CPU van de Worker: lokaal 12 tot 14 ms queryduur bij 15 sessies en 165 tot
205 ms bij 40 volle. Een verzoek leest ongeveer 108 rijen bij 15 sessies en 283 bij 40 (lokale D1,
`meta.rows_read`); 5 miljoen per dag is dan ruim 17.000 keer de tijdlijn openen.

**Slechtste geval voor D1.** Met 40 sessies vol lege lijsten (`[]`) duurt één aanroep lokaal 461 tot
637 ms (proef van de review, niet in productie), en 20 aanroepen tegelijk lieten een andere pagina 9 s
wachten: D1 doet de query's één voor één.

**Rem** (`CHRONICLE_PER_HOUR`): 60 aanroepen per pagina per uur, daarna 429 met `Retry-After`. Zo
houdt één pagina D1 niet blijvend bezet. Elke toegelaten aanroep schrijft 1 rij in `limits` (2 als de
teller nog niet bestond), dus hooguit ongeveer 1.440 per dag per pagina; een geweigerde schrijft
niets. Rond 70 pagina's die dat een etmaal volhouden maken samen de schrijflimiet op. De nachtelijke
opruiming wist verlopen tellers, ook deze.

**Restpunt:** `hit` leest eerst en telt daarna. Een eerste stoot van parallelle aanroepen kan daardoor
boven de 60 uitkomen.

## Kosten van een bezoek aan een deellink (28 december)

Eén bezoek is één `GET` zonder `Authorization` of andere eigen headers, dus zonder preflight zolang de
site er geen toevoegt: **1 Worker-verzoek**, **3 tot 4 gelezen rijen** in D1 (pagina via `share_hash`,
nieuwste sessie, portret; `meta.rows_read` in lokale D1 is meestal 1 per query; de
review mat in totaal soms 4) en **0 geschreven rijen**.
Een onbekend token leest niets uit `sessions`.

D1 knipt de snapshot met `json_extract` uit de rij; de Worker plakt de tekst in het antwoord zonder
hem te ontleden. Koud gemeten in lokale workerd met de upload van 28 december (350 kB, portret van
40 kB), mediaan van 11 verse processen, niet in productie:

| CPU | vroeger (hele `data`) | nu (alleen `snapshot`) | nulmeting (404) |
|---|---|---|---|
| alleen het deel van de Worker (D1-resultaat vooraf klaar) | 4,3 ms | 4,1 ms | 1,3 ms |
| met lokale D1 in hetzelfde proces | 14,5 ms | 16,0 ms | |
| antwoord | 390 kB | 378 kB | |

De Worker doet dus ongeveer hetzelfde als eerst; het uitknippen is ±1,5 ms extra werk voor D1, dat in
productie niet bij de CPU van de Worker hoort. Dat laatste is niet in productie nagemeten.

## Gratis limieten (Cloudflare, stand 29 december 2026, controleer bij uitrol)

Volgens de documentatie van Cloudflare (nagezocht door de regisseur; vanuit de bouwomgeving niet bereikbaar)
heeft een gratis D1-database 500 MB en gelden de dagelijkse rijlimieten sinds 1 september 2026 hard: daarboven
geven de query's een fout tot middernacht UTC. Een isolate mag zelden over de CPU-grens, maar een Worker die er
steeds overheen gaat wordt afgebroken.

| Limiet | Per dag | Wat een speler gebruikt |
|---|---|---|
| Worker-verzoeken | 100.000 | Ongeveer 1 per minuut spelen; met de stand in delen 4 extra per 10 minuten (samen ±84 per speeluur). Plus per sitebezoek twee per API-aanroep (de browser doet een preflight per unieke URL, die Chrome hooguit 2 uur bewaart). Een gewoon bezoek kost er rond 10; "Load older sessions" over 40 sessies rond 80. Een bezoek aan een deellink, van wie dan ook, kost er 1 (zie "Kosten van een bezoek aan een deellink") |
| D1 rijen geschreven | 100.000 | Ongeveer 3 per upload, meer bij de eerste upload van een nieuwe sessie (nieuwe rij met indexen, en de vorige sessie wordt afgeslankt). Elk deel van een stand in delen 1 (zie "Volle upload in delen"). Een portret kost 1 rij (een UPDATE op `pages`, geen index geraakt), in de praktijk één keer per sessie en hooguit 144 per dag per pagina. Een index telt als extra geschreven rij: een nieuwe pagina kost 3 rijen, een deellink aanmaken ook 3. Een upload die na de rem wordt geweigerd (te diep of te groot om op te slaan) kost 1 rij. De tijdlijn openen kost 1 rij (de teller, 2 de eerste keer), hooguit ongeveer 1.440 per dag per pagina |
| D1 rijen gelezen | 5 miljoen | Ongeveer 46 per paginabezoek (de sessielijst leest tot 40 rijen; de state leest 1 rij extra voor het portret). De tijdlijn openen leest er tot ongeveer 283 bij, zie "Tijdlijn". Een deellink openen leest er 3 tot 4 |
| D1 opslag | 500 MB per database, 5 GB per account | Hooguit 40 sessies per speler, per upload hooguit 560 kB opgeslagen data plus enkele kB samenvatting, plus één portret van hooguit 80 kB (base64), in de praktijk 20 tot 55 kB. Een rij met blokken uit een volle upload plus een lichte is hooguit ongeveer 1,1 MB, met delen hooguit 1.720 KiB (±1,76 MB). Alleen de nieuwste sessie van elke campagne houdt de zware blokken (`relations.lords`, `relations.notables`, `world`, `policyInfo`); in de praktijk 3 tot 9 MB per speler met één campagne |
| Grootte van het antwoord | geen limiet per dag | `/v1/state` wordt met het portret tot 80 kB groter, naast de data van normaal hooguit ongeveer 520 kB (met opzet opgeblazen: tot ±1,8 MB, zie hieronder). Geen extra verzoek |
| Rekentijd | 10 ms per verzoek | **Een volle upload zit er in productie boven** (13 tot 87 ms); een lichte niet (5,9 ms). Met de stand in delen blijft elk verzoek eronder (zie "Volle upload in delen"). Geen trage hashes, geen zware bewerkingen. Base64 van een portret van 60 kB kost rond 0,25 ms |
| Grootte van de upload (bandbreedte) | geen limiet | Gzip maakt de echte upload van 269 kB tot 37 kB (7x) |

### Volle upload in delen (29 december)

Een volle upload kost in productie 13 tot 52 ms CPU. Vanaf de eerstvolgende mod kan dezelfde stand in vijf
verzoeken: een lichte upload (de kern) en vier delen. Oudere mods (0.8.1 tot 0.10.0) sturen zoals ze deden en
kosten evenveel als eerst.

**Waar de tijd zit** (volle upload van 28 december, lokale workerd met lege D1-stub, koud, mediaan van 9):
verzoek aannemen en sleutel 2 ms, uitpakken en ontleden 3,5 ms, opschonen 11 ms, diepte en lengtes 1,5 ms,
`stringify` en opslaan 1,5 tot 2 ms. Samen 20 tot 22 ms.

**Afgewogen:**

| Optie | Uitkomst |
|---|---|
| Goedkoper opschonen | Zelfs helemaal niet opschonen is 8,7 ms; er blijft dus geen ruimte. Een andere volgorde in `pick` gaf niets meetbaars |
| Ongecontroleerd bewaren, controleren bij lezen | 8,7 ms bij schrijven, en ±11 ms erbij op elke keer lezen, ook voor een kijker van een deellink. Lezen is nu doorgeven zonder ontleden. Afgevallen |
| In twee delen (relations, world) | 12 en 13 ms per deel. Te duur |
| Kern plus vier delen van ±70 kB | Gekozen |

**Koud, mediaan van 11 verse processen, niet in productie:**

| Verzoek | invoer | CPU mediaan | hoogste |
|---|---|---|---|
| volle upload, oude en nieuwe dienst | 350 kB | 22,0 en 22,2 ms | 24 ms |
| kern | 62 kB | 7,6 ms | 9,3 ms |
| kern met `roster[].upgrades` op 120 regels (mod 0.10.0, proefdata) | 78 kB | 8,6 ms | 9,4 ms |
| deel `lords-a` / `lords-b` | 80 / 72 kB | 8,5 / 7,7 ms | 9,8 ms |
| deel `world-a` / `world-b` | 73 / 64 kB | 8,1 / 8,5 ms | 10,3 ms |

Hierin zit ±2 ms voor het verzoek zelf. In productie was een lichte upload sneller (5,9 ms) dan lokaal. Na de
uitrol in het dashboard nakijken. Alle 120 regels van `party.roster` passen: de controle van `upgrades` gebeurt
in de rij zelf en kost niets meetbaars (met een kopie per doel 1,5 ms).

`lords-b` bond de eerste helft van de lords zes keer (±0,3 ms per extra keer 36 kB), nu één keer. Met echte
binding naar lokale D1 in hetzelfde proces (koud, mediaan van 9): `lords-b` 23,8 → 21,6 ms. Die getallen tellen
het werk van D1 en het openen van de database mee (een leeg `lords-b` kost zo al 13,4 ms) en zijn dus niet de
CPU van de Worker; `lords-a` 18,7, `world-a` 21,8 en `world-b` 26,0 ms (leeg 16,3). Productie blijft de maat.

#### Contract voor de mod

Rol eerst de dienst uit; de mod vraagt niets na behalve het antwoord op de kern.

1. **Kern.** `POST /v1/ingest` zoals een lichte upload (`"heavy": false`, zonder `world`, `policyInfo`,
   `captives`, `relations.lords`, `relations.notables`). Antwoord: `{ ok, minInterval, heavy, parts: true }`.
2. **Alleen als het antwoord `parts: true` heeft** en het tijd is voor een volle stand (`HeavyGate` zegt niet
   licht, of `heavy: false` in het antwoord): meteen de vier delen. Ontbreekt `parts` (oudere dienst, eigen
   `Endpoint`), dan de volgende upload vol zoals nu.
3. **Delen,** in deze volgorde, na elkaar, zonder wachttijd:
   `POST /v1/ingest/part?page=<paginacode>&session=<session.id>&campaign=<session.campaignId>&part=<naam>`,
   met dezelfde `Authorization: Bearer <uploadsleutel>`, `Content-Type: application/json` en liefst
   `Content-Encoding: gzip`. `campaign` URL-gecodeerd, leeg als er geen is. Body:
   `{ "schema": 1, "snapshot": { ... } }` met alleen:

   | `part` | `snapshot` |
   |---|---|
   | `lords-a` | `relations.lords` (de eerste helft, afgerond naar boven), `policyInfo` |
   | `lords-b` | `relations.lords` (de rest), `captives` |
   | `world-a` | `world.trade`, `world.wanderers`, `world.towns` |
   | `world-b` | `world.kingdoms`, `clans`, `places`, `rules`, `workshopTypes`, `tournaments`, `issues`, `workshopSlots`, en `relations.notables` |

   De vorm van elk blok is die van de volle upload. Een deel **vervangt** zijn blokken: wat ontbreekt, is weg.
   Stuur een lege lijst als lege lijst, ook een lege helft van de lords. Stuur alle vier, ook als er niets in
   zit (`"snapshot": {}`). Hooguit 300 lords per helft; de rest valt weg.
4. **Antwoord:** `{ ok: true }`. Bij elke andere uitkomst stoppen, de rest niet sturen, en `HeavyGate` niet op
   "de dienst heeft alles" zetten: de volgende upload is weer een kern met alle delen. Alleen na de vier keer 200
   mag de mod licht sturen.

   | Code | Betekenis | Wat de mod doet |
   |---|---|---|
   | 409 | geen kern van deze sessie (of niet de laatste), of niet op volgorde | stoppen; volgende ronde opnieuw (zie de wachttijd hieronder) |
   | 429 | dit deel is er al, er is intussen een nieuwere upload, of een eerder deel van deze kern is geweigerd (400, 413) | stoppen; volgende ronde opnieuw (zie de wachttijd hieronder) |
   | 413 | deel te groot (400 kB invoer, 200 kB na opschonen) | stoppen; de volgende stand vol in één keer (`/v1/ingest` zonder `heavy`) |
   | 401, 403, 503 | zoals bij de gewone upload (403: zie `code` hieronder) | zoals bij de gewone upload |

   Een herhaling van een deel waarvan het antwoord verloren ging krijgt 429; dat is goed, begin de volgende
   ronde gewoon opnieuw. Na een 400 of 413 neemt de dienst van deze kern geen deel meer aan.

   **Wachttijd (mod 0.10.0).** Een eerste geweigerd deel (409, 429, 400, 413) kost niets extra: de volgende ronde
   komt op de gewone tijd. Weigert de dienst twee rondes achter elkaar een deel, dan loopt de wachttijd op: 2, 4,
   8 minuten, tot ruim een uur, en bij een 429 minstens `Retry-After`. Een geslaagde upload zet dat terug.

5. **`code` bij 403.** Elke 403 op `/v1/ingest` en `/v1/ingest/part` heeft naast `error` een vast veld `code`:

   | `code` | Betekenis |
   |---|---|
   | `full` | nieuwe pagina's staan dicht (`MAX_PAGES` bereikt); alleen `/v1/ingest` |
   | `blocked` | pagina geblokkeerd door de beheerder |
   | `key` | de uploadsleutel hoort niet bij deze pagina |

   Andere routes (inloggen, portret) sturen geen `code`. `full` verraadt niets nieuws: de tekst zei het al. Wie
   een paginacode raadt, kon uit het antwoord op een upload al afleiden of die bestaat; `code` maakt dat niet
   ruimer. `blocked` hoort alleen wie de juiste sleutel heeft.

**Half verstuurd** kan niets stuk maken. Wat niet aankwam houdt de vorige waarde van deze sessie. De eerste helft
van de lords wacht in `data.staged` en de oude lijst blijft heel tot de tweede er is. Bij een nieuwe sessie
toont de site tot dan alleen wat binnen is, en de vorige sessie verliest haar zware blokken pas bij `world-b` of bij een volle upload. Met dat afslanken
gaat ook een eerste helft in `data.staged` weg die nooit af kwam. `world-b` telt alleen als de sessie dan nog
de laatste is en er geen nieuwere kern kwam; anders 429 en wordt er niets afgeslankt.
`updated_at` (waar de site op ververst) schuift bij de kern en bij `world-b`.

**Rem, zonder schrijfactie:** een deel wordt alleen aangenomen voor de laatst geüploade sessie, één keer per
geaccepteerde kern en op volgorde (`data.parts`). Sleutel, blokkade en rem gaan vóór het lezen van de body. Per
25 seconden kan een pagina dus hooguit 1 kern en 4 delen schrijven. Een deel waarvan de body wordt geweigerd
(400 of 413) zet `data.parts` op `<tijd>:9` (1 geschreven rij, ook bij gelijktijdige verzoeken): daarna stopt
elk deel van deze kern bij de 429, voor het lezen. In het gewone geval kost dat niets. Gelijktijdige verzoeken
lezen de rem vóór de eerste weigering is opgeslagen en doen elk wel het rekenwerk.

**Kosten** (`meta.rows_written` en `rows_read` in lokale D1):

| | geschreven | gelezen |
|---|---|---|
| kern, bestaande sessie | 3 | 5 |
| elk deel | 1 (`world-b` 2 als er een vorige sessie af te slanken is) | 5 tot 8 (`world-b` hooguit ±45 bij 40 sessies) |
| oude volle upload | 3 | 7 bij 2 sessies, 44 bij 40 (elke volle upload kijkt of er iets af te slanken is) |
| kern van een nieuwe sessie bij 40 sessies | 6 (met het opruimen van de oudste) | ±86 |

Bij 1 upload per minuut en een volle stand per 10 minuten: ±204 geschreven rijen en ±84 verzoeken per speeluur
(eerst 180 en 60).

### Rekentijd van een upload

**Gemeten in productie** (Cloudflare, 21 en 22 december, echte uploads van ±345 kB): elke upload
kost 14 tot 87 ms CPU, meestal 20 tot 40. Het gratis plan staat 10 ms toe. Alle uploads slaagden,
maar dat is geen garantie.

De meting van 15 december (ongeveer 1 ms vast plus 1,25 ms per 100 kB, "rond 6 ms") klopte niet voor
de praktijk: het was een gemiddelde over 50 runs in één node-proces, dus met opgewarmde code. In het
echt komt er hooguit één upload per minuut op koude code. Meet daarom koud: een nieuw proces per
meting, en neem de mediaan.

Sinds 28 december:

- **Lichte uploads.** Met `"heavy": false` laat de mod `world`, `policyInfo`, `captives`,
  `relations.lords` en `relations.notables` weg (de echte upload gaat van 345 naar 78 kB). D1 zet ze
  bij het opslaan terug uit de rij van dezelfde pagina, sessie en campagne (`json_insert` in de
  upsert), zodat de Worker ze niet leest, ontleedt of opschoont. Komt zo'n blok toch mee in een
  lichte upload, dan negeert de dienst het. Elke andere waarde van `heavy` is een volle upload. Het
  antwoord zegt met `heavy` of de dienst de blokken van deze sessie heeft; bij `false` stuurt de mod
  alles. Een lichte upload slankt geen vorige sessie af, dat doet een volle upload (of het
  laatste deel) van de nieuwe sessie. Is de eerste upload van een sessie licht, dan toont `/v1/state` tot de volle upload
  geen wereld.
- **Opschonen:** `pick` loopt met `for-in` over de velden in plaats van `Object.entries`. De uitkomst
  is byte voor byte gelijk op de echte upload en `site/public/demo.json`.
- **Kosten:** geen extra verzoek en geen extra geschreven rijen. Elke volle upload draait de afslank-`UPDATE` en leest
  dan tot 40 rijen (hij schrijft alleen rijen die nog blokken hebben); ook na een half verstuurde stand in
  delen blijft zo niets staan. Een sitebezoek verandert niet.

**Koud gemeten op 28 december** met de echte upload van 22 december (mediaan, niet in productie):

| Node 22, alleen de eigen stappen | ontleden | opschonen | samenvatting en `stringify` |
|---|---|---|---|
| vol, oude code | 3,6 ms | 15,7 ms | 2,0 ms |
| vol, nieuwe code | 4,3 ms | 10,4 ms | 2,0 ms |
| licht, nieuwe code | 1,5 ms | 1,3 ms | 0,8 ms |

31 runs, oud en nieuw om en om. Tussen reeksen schommelt het opschonen (oud 12 tot 18 ms, nieuw 7 tot
10 ms); de verhouding bleef gelijk, ruim een derde minder.

| Lokale workerd 1.20261217.1, CPU van het hele proces, hele upload, 15 verse processen | met een lege D1-stub | met lokale D1 in hetzelfde proces |
|---|---|---|
| vol, oude code | 23,6 ms | 32,0 ms |
| vol, nieuwe code | 19,9 ms | 29,3 ms |
| licht, oude code (slaat hem op als volle upload) | 6,6 ms | 13,2 ms |
| licht, nieuwe code (met samenvoegen) | 6,8 ms | 18,8 ms |
| nulmeting (verzoek dat meteen 404 geeft) | 2,5 ms | 2,5 ms |

De kolom met D1 telt het werk van D1 mee, ook het samenvoegen. In productie draait D1 apart en hoort
dat niet bij de CPU van de Worker; dat is niet nagemeten. **Verwachting, niet gemeten:** een lichte
upload kost ongeveer een derde van een volle. Een volle upload blijft ruim boven de 10 ms. De controle op diepte en het tellen van de bytes
kosten samen koud in node 0,6 ms; in lokale workerd (lege D1-stub, 25 runs) ging vol van 23,7 naar
24,6 ms en licht van 7,7 naar 9,0 ms. Kijk na de
uitrol in het dashboard naar beide. Blijft het te hoog, dan is de volgende knop minder vaak vol
uploaden of minder heren per upload; `MAX_RAW` verlagen kan niet veel, de echte upload is al 345 kB.

**Velden van mod 0.9.0** (28 december): `armies` (hooguit 20), `sieges` (20), `clanParties` (40),
`fiefs[].garrisonWage`, `fiefs[].income`, `villages[].income`, `caravans[].wage` en de vrije punten van
`members` worden nu gecontroleerd; een veld in een andere vorm valt weg. Koud in node 22 met een lege
D1-stub (echte upload plus proefdata, 338 kB vol en 56 kB licht, 21 processen, oud en nieuw om en om):
vol 59,6 → 59,7 ms CPU, licht 37,4 → 37,6 ms, dus binnen de ruis. Die getallen tellen het eerste
gebruik van streams in node mee en zeggen niets absoluuts over productie. Geen extra verzoeken of
geschreven rijen. De blokken staan in elke upload en worden niet afgeslankt: ±2,5 kB per sessie
(normaal ±0,1 MB per pagina bij 40 sessies; met alle teksten op maximale lengte rond 1,2 MB), en `/v1/state` wordt ±2,5 kB groter.

**Velden van mod 0.9.1** (28 december): `world.workshopTypes` (hooguit 30, met hooguit 20 lijnen van
elk 6 grondstoffen en 6 opbrengsten; een lijn die niet klopt valt in zijn geheel weg) en de nieuwe velden
van `workshops[]`. `members` (500), `caravans` (200), `workshops` (200) en `fiefs[].villages` (20 per
fief) hebben nu een grens op het aantal rijen; een grote clan met mods blijft daar ver onder. Koud in
lokale workerd met een lege D1-stub (upload van 28 december plus proefdata, gzip, mediaan van 11 verse
processen, niet in productie):

| CPU | voor | na |
|---|---|---|
| volle upload, 355 kB | 21,9 ms | 21,8 ms |
| lichte upload, 62 kB | 7,4 ms | 7,4 ms |
| 469 kB foute rijen in `workshops` | 18,2 ms | 11,6 ms |
| nulmeting (404) | 2,0 ms | 2,0 ms |

Geen extra verzoeken of geschreven rijen. `workshopTypes` zit in `world`: een lichte upload krijgt hem uit
de vorige volle terug, en alleen de nieuwste sessie van elke campagne bewaart hem (naar schatting ±5 kB).
Via een deellink zijn deze velden ook te zien: het zijn gegevens van het spel en van de eigen
werkplaatsen, in speltijd, zonder echte tijd of paginacode.

Vuistregel: de schrijflimiet is de krapste, en hij is hard. Alle spelers samen:

| Per dag | zonder delen | met delen |
|---|---|---|
| speeluren door de schrijflimiet (100.000 rijen) | ±550 | ±490 |
| speeluren door de verzoeklimiet (100.000, sitebezoeken niet meegeteld) | ±1.650 | ±1.190 |
| speeluren door de leeslimiet (5 miljoen) | ruim 10.000 | ruim 10.000 |
| spelers die elk 2 uur per dag spelen | ±270 | ±240 |

Sitebezoeken gaan van dezelfde verzoeken en leesacties af; een tijdlijn openen schrijft 1 rij. De opslag is de
tweede grens, met 500 MB per database:

| | Grootste omvang | Database vol bij |
|---|---|---|
| Eén rij, één upload | 560 kB (`MAX_STORED`, gemeten in bytes zoals opgeslagen) | |
| Eén rij, blokken uit een volle upload plus een lichte | ±1,1 MB (2 × 560 kB; meer stapelt niet, want blokken in een lichte upload worden genegeerd). Onder de rijgrens van D1 (2 MB) | |
| Eén rij met delen | hooguit 2 × 560 KiB plus 3 × 200 KiB = 1.720 KiB, ±1,76 MB (volle upload, drie delen, dan een lichte upload die de blokken overneemt; berekend). Onder de rijgrens van D1 (2 MB) | |
| Eén pagina, 40 sessies (elk een eigen campagne) vol met opzet gemaakte delen | ±70 MB plus portret | ±7 pagina's |

Dat is de grens tegen iemand die het met opzet doet: de dienst begrenst de bekende blokken, maar
onbekende velden in de snapshot komen door (teksten en lijsten afgekapt, niet het aantal velden) tot die 560 kB.

**Waarom een grens op de opslag en op de diepte.** `MAX_RAW` begrenst alleen de invoer: `1e20` wordt
bij het opslaan 21 tekens en een ongeldige UTF-8-byte 3 bytes, waardoor een rij 2,3 tot 2,6 MB kon
worden. En SQLite leest JSON tot 1000 niveaus: een dieper veld kwam wel door `JSON.parse`, waarna
elke volgende upload van die sessie en campagne 500 gaf en de rem niet meer liep. Nu krijgt te diep
400 en te groot 413, voor er iets wordt opgeslagen. Een echte upload wordt ±345 kB opgeslagen (78 kB
licht) en is 8 niveaus diep; de mod kapt af op 480 kB in UTF-8.

**De rem bij een late weigering.** Deze twee weigeringen komen na het dure werk, dus zetten ze
`last_upload_at` (1 geschreven rij): herhalen binnen 25 s stopt bij de 429. `/v1/state` neemt de tijd
daarom van de sessierij en niet meer van de pagina. Wat niet geremd is, en dat ook al niet was: elk
verzoek wordt eerst uitgepakt en ontleed voordat de sleutel en de rem bekeken kunnen worden (de
paginacode staat in de body). Kapotte JSON, 413 op de invoer, een foute sleutel en de 429 zelf kosten
dus CPU zonder rem. Alleen de grens van 100.000 verzoeken per dag houdt dat tegen.

In de praktijk (gemeten in D1 op 21 december, mod `a0.6.0`, sessie van ±1,5 uur): de nieuwste sessie
is 355 kB opgeslagen, waarvan `relations` 143 kB en `world` 108 kB; oudere sessies zijn na het
afslanken ±85 kB. De zware blokken zijn dus ±250 kB, niet de 100 tot 170 kB uit de eerste schatting
(597 heren met plek en traits, 96 clans, 100 beleidsregels, handel). De mod kapt af op 480 kB en
schrapt daarvoor eerst de oudste events en dagpunten: er is nog ±125 kB ruimte voordat dat in een
lange sessie gebeurt. Reken dat na bij elk nieuw veld per heer of per clan. Bij de eerste upload van
een nieuwe sessie haalt de dienst ze uit de vorige sessie van dezelfde campagne, en uit sessies
zonder campagne (één UPDATE met `json_remove`, 1 geschreven rij); elke campagne houdt zo haar
nieuwste sessie compleet. Oudere sessies houden samenvatting, events, reeks en de rest van de
snapshot. Per speler met één campagne: de nieuwste sessie tot ±400 kB, plus 39 oudere van 85 kB
(korte sessie) tot 220 kB (volle reeks en events), dus 3,7 tot 9 MB. Elke extra campagne kost ±250 kB
extra (haar zware blokken). Eén database is dan vol bij ongeveer 55 tot 135 spelers; zonder
het afslanken was dat 35 tot 60. Het slechtste geval met opzet is de 70 MB per pagina hierboven.
Kaartcoördinaten (`x` en `y` in `world.places`, `world.clans`, `world.trade.towns` en `party`) gaan
alleen door als ze hooguit 100000 van nul liggen; anders valt het veld weg, bij een plek de hele plek.
Kaartplekken (`world.places`, 24 december, berekend en niet gemeten): hooguit 250, ±130 B per plek
met gewone namen, dus ±32 kB per upload; met alle teksten op lengte (ASCII) ±84 kB. Een echte upload
gaat van ±345 naar ±377 kB uitgepakt (slechtste geval ±429 kB), onder `MAX_RAW` (512 kB) en onder
de grens van 480 kB in de mod; de ruimte die daar overblijft wordt kleiner (±100 kB). Rekentijd naar
schatting +0,4 ms per upload. Geen extra geschreven of gelezen rijen. Het blok zit in `world`, dus
alleen de nieuwste sessie van elke campagne bewaart het (±32 kB opslag per campagne), en
`/v1/state` wordt evenveel groter.
Het portret voegt hooguit 80 kB per pagina toe. Komt een van
beide in zicht, dan zijn de knoppen: langere tijd tussen uploads (de dienst kan `minInterval`
teruggeven), minder sessies bewaren, eerder opruimen.

KV is bewust niet gebruikt: daar is de gratis schrijflimiet 1.000 per dag, te weinig voor meer dan
één speler.

## Nog te doen voor de Workshop

- [ ] In de site een knop "wis mijn pagina" (de route bestaat al; de knop zit in de ombouw van
      3 december, nog niet bekeken).
- [x] De mod laat `minInterval` uit het antwoord van de dienst meewegen (sinds 0.4.0, begrensd in 0.10.0).
- [x] Een korte privacytekst op de site en in de Workshop-beschrijving (`docs/workshop.md`): wat er verstuurd wordt,
      waarheen, hoe lang het blijft, hoe je het wist, en wat een deellink laat zien.
- [x] De vraag in het spel blijft alleen Engels (besluit 29 december, `docs/workshop.md`).
- [x] Zelf hosten: kan via `Endpoint`, zonder ondersteuning (besluit 29 december).
- [x] Eén pagina kunnen blokkeren (zie "Eén pagina blokkeren"). Migratie en uitrol gedaan op 28 december.
- [x] Een meldpunt voor misbruik: "Report this page" op de kijkersweergave, een openbaar issue op GitHub. Vraagt een
      GitHub-account; wie dat niet heeft, kan niets melden.
- [x] Namen en lijsten in de dienst begrenzen (een naam van 400.000 tekens liet het tabblad van een kijker 8
      seconden hangen). Uitgerold op 28 december.
- [x] De site toont bij 403 op inloggen dat de pagina geblokkeerd is.
- [ ] Remmen op de opslag en de schrijflimiet. D1 is 500 MB per gratis database en de dagelijkse rijlimieten zijn
      hard. Eén aanvaller kan met ongeveer 7 eigen pagina's de database vullen, en met 3 de schrijflimiet van een dag
      opmaken (elke 25 seconden een kern van een nieuwe sessie en 4 delen: 11 geschreven rijen, 38.000 per dag
      per pagina). De rem van 5 nieuwe pagina's per adres telt
      sinds 29 december per /64, maar wie veel netwerken heeft komt daar langs.
      Tot de release afgedekt door `MAX_PAGES`.
- [ ] De mod stuurt de volle stand in delen (zie "Volle upload in delen"). Tot dan blijft een volle upload boven
      de 10 ms.
- [ ] Bij de Workshop-release `MAX_PAGES` in `worker/wrangler.toml` op 25 zetten (nu "1": alleen de
      pagina van de eigenaar), niet leeg, en opnieuw uitrollen; zie `docs/workshop.md`. Daarna gelden de remmen en de punten hierboven
      weer volledig.
- [x] Besloten (29 december): uitloggen trekt het token niet in de dienst in. Uitloggen wist het in de browser;
      een nieuw wachtwoord maakt alle inlogtokens en de deellink direct ongeldig. Een tweede weg daarvoor
      ("log overal uit") komt er niet.
- [ ] Regels van TaleWorlds en Steam: nagezocht op 29 december (`docs/workshop.md`), niets gevonden over mods die
      data naar buiten sturen. Voor de release nog één keer op de pagina's zelf lezen.
- [ ] Overwegen: versleuteling aan de kant van de speler, zodat de dienst de data niet kan lezen.
      Kost meer werk in de mod (net472 heeft geen AES-GCM) en is nu niet nodig.
