# Beelden: wat er nodig is

Opdracht voor een sessie op de Mac of op herman, waar Codex is ingelogd. In de cloud staat Codex
niet, dus daar kan dit niet. De regisseur leest dit, start de agent `beeldmaker` per onderdeel en
bekijkt elk resultaat zelf voordat het de repo in gaat. Daarna bouwt de `site-bouwer` de gekozen
mockup na.

## Waarom

Mathijs vindt de site van 3 december (commit `66c26fe`) lelijk: "voelt als 1995". Oorzaken:

- Platte bruine blokken met harde randen, geen diepte, geen textuur, geen beeld.
- Het sierlettertype Fondamento op elke kop, tab en knop.
- Het embleem is niet gebruikt; er staat een effen rood vlak.

`docs/ontwerp.md` schreef die effen rijen en die schrijfletter zelf voor, en keurde
`docs/ontwerp/referentie-dashboard.png` af als "AI-middeleeuws". Opnieuw bouwen op die tekst geeft
hetzelfde resultaat. Daarom eerst beelden waar Mathijs ja tegen zegt, dan bouwen, dan
`docs/ontwerp.md` aanpassen aan wat gekozen is.

De inhoud en de indeling van de site blijven: zes tabs (Now, Sessions, Realm, Family, Plans,
History), Engelstalig, vaste balk onderin met goud, invloed, troepen, voedsel, moraal en gezondheid.
Alleen het uiterlijk gaat om.

## Regels voor elk beeld

- Via `beeldmaker` (`codex exec`, ingebouwde `image_gen`), in een scratch-map buiten de repo, met
  een volledige prompt die niets bekend veronderstelt. De regels staan in de globale CLAUDE.md van
  Mathijs.
- Eigen ontwerp in de sfeer van Bannerlord. Geen logo, lettertype, icoon, portret of schermbeeld
  van TaleWorlds, ook niet "in de stijl van" met de naam van het spel in de prompt.
- Geen tekst in een beeld dat op de site komt, behalve in de mockups.
- Niets dat geld kost: geen stockbeelden, geen betaalde lettertypes.
- Bestanden klein houden; de site is een statische pagina op GitHub Pages. Richtmaat staat per
  onderdeel.

## Cultuur van de clan (eis van Mathijs, 3 december)

De site past zich aan de cultuur van de clan aan. Mathijs speelt Aserai; een Vlandische speler
moet een pagina zien die bij Vlandia klopt. Dit geldt voor de mockups, het embleem en de bouw.

Bevestigd door Mathijs op 3 december: het thema volgt de cultuur (de bannerkleuren van een clan
horen daar in het spel al bij, dus die sturen we niet apart mee), en het logo krijgt per cultuur
een variant plus een algemene voor de startpagina. De uitwerking hieronder is het voorstel van de
regisseur, te toetsen in de mockups:

- **Basis voor iedereen gelijk:** indeling, componenten, broodletter, iconen en bediening. Een
  speler van een andere cultuur hoeft niets opnieuw te leren.
- **Eigen look per cultuur** (bijgesteld op 3 december; Mathijs: "de look is natuurlijk nog wel
  cultuur afhankelijk"): per cultuur een met de hand ontworpen kit met kleuren en tint van de
  vlakken, vorm (hoeken, randen, kop van kaarten), een sierletter alleen voor clannaam en titels,
  een eigen ornament, eigen sfeerbeelden (dag voor licht, schemer voor donker) en de kleuren van
  de badge. De themabouwer maakt van een kit een compleet thema en bewaakt het contrast; voor een
  cultuur die de site niet kent bouwt hij de kit automatisch uit de kleuren uit het spel.
- **Zeven thema's:** Aserai, Battania, Empire, Khuzait, Sturgia, Vlandia, en algemeen. Algemeen is
  de rode badge met gouden accent en geldt op het inlogscherm, in de favicon, op de Workshop en
  voor elke cultuur die de site niet kent.
- **Kleurrichting per cultuur**, aansluitend bij wat spelers uit het spel kennen: Aserai zand en
  oker, Battania donkergroen, Empire purper, Khuzait blauwgroen, Sturgia blauw, Vlandia rood. De
  ornamenten zijn eigen ontwerp; geen patronen, banieren of iconen van TaleWorlds.

Wat dit betekent voor de rest van dit document:

- **Embleem:** zeven versies, één per cultuur en één algemene (rode schijf, gouden ring) voor de
  startpagina, de favicon en de Workshop. Het zwijn en de snor zijn in alle zeven precies
  hetzelfde; per cultuur wisselen alleen de kleuren van de schijf en de ring. De schijf krijgt een
  diepe tint van de cultuurkleur, donker genoeg om het gouden zwijn te dragen. Geen
  cultuurattributen op het zwijn zelf (hoofddeksel, kleding): een varken met het hoofddeksel van
  een cultuur die op de echte wereld lijkt, leest snel als spot. De zeven versies worden afgeleid
  van het ene gekozen zwijn en niet zeven keer gegenereerd, want dan is het elke keer een ander
  zwijn. Daarom: zwijn uitgesneden op transparant (of als svg), schijf en ring als aparte laag
  met kleurvariabelen. Vlandia en algemeen zijn allebei rood; Vlandia krijgt een helderder rood
  met geel om ze uit elkaar te houden.
- **Mockups:** Login in het algemene thema, Now in Aserai, Sessions in Vlandia, zodat de zes
  beelden ook laten zien dat één basis met een cultuurlaag werkt.
- **Mod (werk voor `mod-bouwer`, na de keuze):** stuurt nu alleen `hero.culture` als vertaalde
  naam. Nodig: `clan.cultureId` (`Culture.StringId`). Dat is een extra veld, dus `schema` blijft
  1; ontbreekt het, dan toont de site het algemene thema.

Open vraag voor Mathijs:

- Een clan kan een ander koninkrijk dienen dan zijn eigen cultuur. Voorstel: thema volgt de
  cultuur van de clan, het koninkrijk staat als naam in de kop.

## Beelden voor Command (stand 3 december)

De regisseur bepaalt welke beelden nodig zijn en laat ze maken (Mathijs: "jij bent verder voor
foto's enzo in de lead"). Alles vlak, in gelaagde silhouetten of effen vormen, eigen ontwerp.

| Beeld | Per | Status |
|---|---|---|
| `zwijn.png`, uitgesneden uit het gekozen embleem, transparant | één | klaar |
| `scene-<cultuur>.jpg`, sfeerband 1600×500, dag (lichte modus) | 7 | klaar |
| `scene-<cultuur>-dusk.jpg`, sfeerband 1600×500, schemer (donkere modus) | 7 | klaar |
| `ornament-<cultuur>.png`, naadloos masker 512×512, gevuld met de themakleur | 7 | klaar |
| `home.jpg`, startscherm 1600×1000, algemene look | één | klaar |
| Sfeerbanden dag en schemer voor Northern, Western en Southern Empire | 6 | in de maak |
| Nords: sfeerband dag en schemer, ornament | 3 | in de maak |
| Favicons en embleem in vaste maten, uit het gekozen embleem | | in de maak |
| Illustraties per soort leengoed (stad, kasteel, dorp) per cultuur | 18 | later |
| Workshop-voorvertoning | `docs/ontwerp/workshop-voorvertoning.png` | klaar (30 december) |

Onderdelen 1 (mockups) en 3 hieronder zijn hiermee vervallen.

## 1. Mockups (eerst, hier kiest Mathijs uit)

Drie schermen, elk in twee richtingen, dus zes beelden. Formaat 1600×1000, donker. Opslaan in
`docs/ontwerp/` als `mockup-a-now.png`, `mockup-a-sessions.png`, `mockup-a-login.png` en hetzelfde
met `b`.

Richting A, het advies van de regisseur: strak en van nu, met Bannerlord alleen in kleur en
embleem. Bijna zwarte achtergrond met een warme ondertoon, vlakken in donker olijfgrijs en diep
bruin met zachte hoeken en een heel lichte schaduw of rand, één accentkleur (gedempt goud of
amber), rood alleen voor gevaar en voor het schild. Een gewone goed leesbare schreefloze letter
voor alles; alleen de naam van de clan bovenaan mag een schreefletter met karakter zijn. Veel
lucht, duidelijke hiërarchie, getallen rechts uitgelijnd. Het everzwijnschild is het enige
ornament. Denk aan een modern dashboard dat toevallig over een middeleeuws spel gaat.

Richting B, bijgesteld op 3 december: niet langer leer en perkament. Mathijs koos een vlak
mascottelogo en wil de site niet in een geschilderde stijl. B neemt de tekenstijl van het logo
over: effen kleurvlakken, stevige donkere randen om kaarten en knoppen, ronde hoeken, de
cultuurkleur ruim gebruikt (gekleurde kopband en tabs), dezelfde schreefloze letter maar vet in
de koppen. Speels, maar een gewoon bruikbaar dashboard en geen stripboek. De keuze tussen A en B
is dus: hoeveel van het logo en van de cultuurkleur neemt de site over.

Wat er op elk scherm moet staan (verzonnen voorbeeldgegevens, Engels):

- **Now:** bovenaan het schild, clannaam "dey Adwa", "Clan tier 4" met een voortgangsbalk voor
  renown, en de zes tabs. Links een lijst met drie waarschuwingen ("Loyalty in Usek Castle is 21",
  "Your party has food for 6 days", "Usek Castle has no governor"), daaronder Overview, Party, vier
  clanleden en twee leengoederen. Rechts het detail van Overview: een blok Clan (renown, influence,
  parties, companions, fiefs) en een blok Finance (gold, wages per day, workshops, caravans), en een
  lijst inkomsten. Onderin de vaste balk met zes waarden en kleine iconen.
- **Sessions:** links een samenvatting (sessions, campaign days, time played, battles won and lost)
  en een lijst van twee sessies. Rechts één sessie: voortgang van goud, troepen en renown, drie
  gevechtsuitslagen als kaart (twee keer Victory, één keer Defeat) met een tabelletje per kant, en
  een logboek met filters en een regel per gebeurtenis.
- **Login:** gecentreerd het schild, de titel "BannerSnort", twee velden (page code, password) en
  één knop. Verder leeg. Hier mag één geschilderd sfeerbeeld achter of naast staan.

Ook één beeld op telefoonformaat van de gekozen richting, 780×1690, tab Now, als
`mockup-a-now-mobile.png` of `-b-`. Dat kan na de keuze.

Klaar als: Mathijs één richting kiest of zegt wat er anders moet.

## 2. Embleem, opnieuw

**Gekozen op 3 december: variant v8**, nu `docs/ontwerp/embleem.png`. Een mascottelogo in een
ronde badge: gouden zwijn in driekwart naar links, grote bruinzwarte krulsnor, crème snuit en
oren, op een ossenbloedrode schijf met een dubbele ring. Vlak getekend met dikke donkere lijnen;
het zwijn kijkt tevreden, niet streng. De beschrijving hieronder (schild, profiel, strenge blik,
borstelsnor) was de opdracht voor de varianten en geldt niet meer. De lijst "Nodig van de gekozen
variant" geldt nog wel, met de rand van de badge in plaats van de rand van het schild.

Het embleem mag helemaal opnieuw. Wat blijft: een everzwijnkop in goud, naar links kijkend, op een
rood schild met gouden rand. Wat erbij moet, op verzoek van Mathijs: **het zwijn heeft een grote,
dikke, volle snor**, het type borstelsnor dat breed over de bovenlip ligt en aan de uiteinden iets
omhoog krult (denk aan Stalin). De snor zit tussen de snuit en de slagtanden en is het eerste wat
je ziet, ook op klein formaat. Het is een grap, maar strak getekend: het zwijn kijkt er streng bij.

Beschrijf in de prompt voor Codex de vorm van de snor en noem geen bestaande persoon; een
beeldgenerator kan daarop weigeren of er een portret van maken. Geen pet, uniform, ster of andere
verwijzing: alleen de snor.

Minder fijne arcering dan in het huidige `docs/ontwerp/embleem.png`; die loopt op klein formaat
dicht. Geef het huidige embleem mee als uitgangspunt voor houding en kleuren. Maak drie varianten
en laat Mathijs kiezen.

Nodig van de gekozen variant:

- `embleem-512.png`, `embleem-128.png`, `embleem-64.png`: transparante achtergrond, strak
  uitgesneden langs de rand van het schild. Elk onder 60 kB. De oude `docs/ontwerp/embleem.png`
  vervangen door de nieuwe op 1024×1024.
- Een vereenvoudigde versie voor klein gebruik: zelfde silhouet, vlakke kleuren, weinig detail,
  snor nog herkenbaar op 32 pixels. Hieruit komen `favicon.svg` (of als een nette svg niet lukt
  `favicon-32.png`), `favicon-light.svg` voor een lichte browserbalk en `apple-touch-icon.png` op
  180×180 met eigen achtergrondkleur. De huidige favicons zijn nog prulwerk-groen.

Het embleem komt eerst, vóór de mockups van onderdeel 1, zodat het nieuwe zwijn daarin staat.

## 3. Achtergrond en sfeerbeeld

Alleen maken als de gekozen mockup ze gebruikt.

- `textuur.webp`: naadloos herhalend, 512×512, heel subtiel (ruw linnen, leer of steen, bijna
  zwart), onder 40 kB. Moet over de hele pagina kunnen zonder dat je het patroon ziet terugkomen.
- `login.webp`: één geschilderd beeld voor het inlogscherm, 1600×1000, onder 250 kB. Een
  legerkamp bij schemer of een burcht op een heuvel, gedempte kleuren, donker genoeg om lichte
  tekst overheen te zetten, randen die naar zwart wegvallen. Geen herkenbare personages, geen
  tekst, geen banieren met tekens van bestaande facties.

## 4. Iconen

De vaste balk en de waarschuwingen gebruiken nu zelf getekende svg-iconen. Als die in de gekozen
mockup anders zijn: één set van acht in dezelfde lijnstijl, elk als losse svg van 24×24 met
`currentColor`: gold, influence, troops, food, morale, health, warning, danger. Lukt een nette svg
niet via Codex, dan een png-blad als voorbeeld en tekent de site-bouwer ze na als svg.

## 5. Workshop

Klaar op 30 december: `docs/ontwerp/workshop-voorvertoning.png`, 900×900, onder 1 MB. De ronde badge met de Snort, de naam "BannerSnort"
en de regel "Clan tracker for Bannerlord". Dit is het enige beeld waar tekst in mag.

## Daarna

1. De gekozen mockups blijven in `docs/ontwerp/` als doel voor de site-bouwer; de afgevallen
   richting gaat weg.
2. `site-bouwer`: `style.css` en waar nodig `index.html` en `app.js` ombouwen naar de mockup, met de
   echte beelden erin. De regels blijven: geen inline script of style, kleuren alleen in `:root`,
   gamedata via `textContent`. Lettertypes van Google Fonts, of zelf gehost als dat de CSP
   eenvoudiger maakt.
3. De regisseur legt schermafbeeldingen naast de mockups, op 1280 en 390 breed, en keurt pas goed
   als ze overeenkomen.
4. `docs/ontwerp.md` bijwerken naar de gekozen richting en de zin over
   `referentie-dashboard.png` rechtzetten.
