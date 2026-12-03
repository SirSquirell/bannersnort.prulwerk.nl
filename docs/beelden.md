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

Richting B: dichter bij het spel zelf. Donker leer of perkament als ondergrond, dunne gouden
lijnen, een klassieke schreefletter voor koppen, iets meer sier. Wel rustig: geen krullen in elke
hoek, geen gloed, geen nepreliëf. Dit is de kant van `referentie-dashboard.png`, maar dan
ingehouden.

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

`docs/ontwerp/workshop-voorvertoning.png` bestaat al. Na de keuze opnieuw maken in dezelfde stijl
als de site: vierkant, 1024×1024, onder 1 MB, het schild groot met de naam "BannerSnort" en één
regel "Clan tracker for Bannerlord". Dit is het enige beeld waar tekst in mag.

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
