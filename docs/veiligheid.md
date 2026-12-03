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

Er worden geen namen, e-mailadressen, Steam-ID's of gegevens over de pc verzameld.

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

## Dreigingen en maatregelen

| Dreiging | Maatregel |
|---|---|
| Iemand leest andermans pagina | Alles behalve inloggen en uploaden vereist een token dat aan één pagina hangt. Getest in `test.mjs` |
| Wachtwoord raden | 8 missers per kwartier per adres per pagina, 60 per uur per pagina in totaal. Zelfde foutmelding voor onbekende pagina en fout wachtwoord |
| Gestolen token | Verloopt na 30 dagen. Wachtwoord wijzigen maakt alle tokens direct ongeldig |
| Iemand overschrijft andermans data | Upload vereist de uploadsleutel van die pagina |
| Kwaadaardige naam in het spel (clan heet `<script>…`) | De site zet gamedata alleen via `textContent`. Strenge CSP: geen inline script, alleen eigen bestanden, verbinding alleen met de dienst |
| Dienst volspammen | Maximaal 400 kB per upload, 25 s tussen uploads per pagina, 5 nieuwe pagina's per adres per dag, 300 per dag in totaal, 40 sessies per pagina |
| Limieten raken op door succes | Noodrem `PAUSED=1` weigert uploads met `Retry-After`. De mod wacht bij elke fout steeds langer, tot ruim een uur |
| De mod stuurt de sleutel naar het verkeerde adres | Alleen https (of localhost), en redirects worden niet gevolgd |
| De mod laat het spel crashen of haperen | Elke aanroep afgeschermd, netwerk buiten de game-thread, niets in de save |
| Speler weet niet dat er data weggaat | Uploaden staat uit tot de speler in het spel ja zegt. Zonder ja schrijft de mod alleen lokaal |
| Data blijft eeuwig staan | Pagina's zonder upload in 120 dagen worden gewist. Een speler kan zijn pagina zelf wissen (`DELETE /v1/page`) |
| IP-adressen in de database | Alleen als sleutel in de tellers, gehasht met het servergeheim, en na afloop gewist |

## Gratis limieten (Cloudflare, stand eind 2026, controleer bij uitrol)

| Limiet | Per dag | Wat een speler gebruikt |
|---|---|---|
| Worker-verzoeken | 100.000 | Ongeveer 1 per minuut spelen, plus een handvol per sitebezoek |
| D1 rijen geschreven | 100.000 | Ongeveer 3 per upload |
| D1 opslag | 5 GB totaal | Hooguit 40 sessies van maximaal 400 kB per speler |
| Rekentijd | 10 ms per verzoek | Geen trage hashes, geen zware bewerkingen |

Vuistregel: de schrijflimiet is de krapste. Bij 1 upload per minuut is er ruimte voor ruim 500
speeluren per dag. De opslag is de tweede grens: 5 GB is genoeg voor een paar honderd actieve
spelers bij volle sessies, in de praktijk meer omdat een sessie zelden 400 kB haalt. Komt een van
beide in zicht, dan zijn de knoppen: langere tijd tussen uploads (de dienst kan `minInterval`
teruggeven), minder sessies bewaren, eerder opruimen.

KV is bewust niet gebruikt: daar is de gratis schrijflimiet 1.000 per dag, te weinig voor meer dan
één speler.

## Nog te doen voor de Workshop

- [ ] In de site een knop "wis mijn pagina" (de route bestaat al).
- [ ] De mod laat `minInterval` uit het antwoord van de dienst meewegen.
- [ ] Een korte privacytekst op de site en in de Workshop-beschrijving: wat er verstuurd wordt,
      waarheen, hoe lang het blijft, hoe je het wist.
- [ ] De vraag in het spel in het Engels, met Nederlands als vertaling.
- [ ] Beslissen of zelf hosten wordt ondersteund (het `Endpoint` is al instelbaar).
- [ ] Een meldpunt voor misbruik, en een manier om één pagina te blokkeren.
- [ ] Controleren of de Workshop-regels van TaleWorlds en Steam iets zeggen over mods die data
      naar buiten sturen. Niet nagezocht.
- [ ] Overwegen: versleuteling aan de kant van de speler, zodat de dienst de data niet kan lezen.
      Kost meer werk in de mod (net472 heeft geen AES-GCM) en is nu niet nodig.
