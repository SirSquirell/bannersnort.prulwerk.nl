# Roadmap

Vastgesteld op 28 december 2026 door de regisseur, op basis van de live site met de echte upload van
22 december en de 15 opgeslagen sessies. Dit vervangt de backlog in `plan.md`; daar blijft staan hoe
iets gebouwd is en waarom. Volgorde is van belang: per ronde komt er iets af dat je kunt gebruiken.

Meetlat voor elk idee: helpt het je binnen tien seconden beslissen wat je nu in het spel doet, of wil je
het na het spelen teruglezen? Zo niet, dan komt het er niet in.

## Klaar op 28 december

- **Minder rekentijd** (mod 0.8.1 en dienst): uitgerold en in het spel gezien (licht 5,9 ms, vol 28,6 en 47,3 ms, drie uploads). Een upload kostte de dienst 14 tot
  87 ms, het gratis plan staat 10 ms toe. De mod stuurt de grote blokken nog eens per 10 minuten.
- **Ronde 5**, alle zes de punten. Hoe het gebouwd is staat in `plan.md`.
- **Ronde 6**, tabs Clan en Chronicle met de route `/v1/chronicle`.
- **Ronde 7**, mod 0.9.0 met dienst en site. Uitgebracht, nog niet in het spel gezien.
- **Werkplaatsen**, mod 0.9.1 met dienst en site: waarom een werkplaats niets oplevert en of omzetten loont. Nog niet in het spel gezien.

## Ronde 5: beter maken wat er is (klaar)

| # | Wat | Waarom, met wat er nu te zien is | Klaar als |
|---|---|---|---|
| 1 | **Fief doctor.** Per fief in de problemen de keten van oorzaken en wat elke stap oplevert | Varcheg staat op loyalty 8. De site noemt Owner Culture (-3) als grootste oorzaak, maar daar doe je zonder andere governor weinig aan. De stad verhongert ook (-2) en verliest 0,23 loyalty per dag: zonder honger is dat +1,77. Er is 17,5 voedsel per dag te weinig en het garnizoen eet er 22,5 | Elke fief in de problemen toont tekort, grootste eter en het effect op loyalty, alleen gerekend uit posten die het spel zelf geeft |
| 2 | **Your vassals.** Voor de vorst: elke clan in je rijk met tier, fiefs, sterkte en relatie, met bovenaan wie de volgende fief verdient en wie kan weglopen | De data is er al, maar staat verspreid. Vezhoving is tier 5 en heeft 0 fiefs; Throsniring heeft met 66 de laagste relatie en is de sterkste vazal | Eén kaart op Realm; huurlingen apart; dezelfde volgorde in de briefing |
| 3 | **Plans wordt een werklijst.** Knop "Add to plan" bij advies, clans om te werven, oorlogsdoelen en governors; op Plans vink je af | Plans is nu een leeg tekstvak naast een herhaling van Attention en Quests van Now | Regels staan als `- [ ]` in de bestaande notities, dus geen wijziging in de dienst en ze gaan vanzelf mee in de briefing |
| 4 | **Welcome back.** Bovenaan Now na een pauze: wat er in de vorige sessie gebeurde en wat er nog open staat | Na een week weet je niet meer waar je was. Now toont alleen de stand | Hooguit vijf regels (oorlog en vrede, fiefs erbij en eraf, grootste slag, goud), verdwijnt bij de volgende sessie |
| 5 | **Advies dat klopt met de situatie** | "Target Khuzait, your weakest enemy" terwijl het de enige vijand is; drie losse meldingen "has no governor" vullen de telefoon | Eén vijand krijgt een andere zin; gelijke meldingen worden één regel |
| 6 | **Op je beginscherm.** Webmanifest en iconen, zodat de site op de telefoon als app opent | Naast het spel scheelt dat de adresbalk en het zoeken van het tabblad | Geen service worker en geen offline opslag |

Volgorde binnen de ronde: 1 en 5 samen, dan 2, dan 3 en 4, dan 6.

## Ronde 6: van acht tabs naar zes (klaar)

Sessions, History en Family zijn samen drie dunne schermen; clanleden staan nu op drie plekken.

| Nieuw | Vervangt | Inhoud |
|---|---|---|
| **Chronicle** | Sessions, History | Eén tijdlijn van je hele campagne: oorlogen, fiefs, grote slagen, geboortes en huwelijken, met de grafiek op dezelfde tijdas erboven. Tik op een moment en je ziet die sessie |
| **Clan** | Family, Companions | Leden, kinderen, governors en rollen bij elkaar |

- Er is genoeg om te vertellen: 15 sessies met 867 events en 612 dagpunten, van herfst 1088 tot winter 1095.
- De dienst krijgt een route die alleen events en dagpunten van een campagne geeft. Nu moet de browser
  elke oude sessie apart ophalen. Vraagt een test in `test.mjs` en een veiligheidsreview.
- Elke sessie bewaart hooguit 400 events (grens van de mod) en de dienst 40 sessies. Wat daarbuiten valt is weg; de tijdlijn
  zegt dan waar hij begint.

## Ronde 7: mod 0.9.0, nieuwe data (gebouwd, nog te zien in het spel)

Pas als 0.8.1 in het spel gedraaid heeft en `bannersnort.log` schoon is.

| # | Wat | Waarom | Zekerheid |
|---|---|---|---|
| 1 | **Waar gaat je goud heen?** Loon per garnizoen, per party en per karavaan, inkomsten per fief | 24.900 van de 25.166 goud kosten per dag is nu één regel. Je ziet niet welke fief geld kost | `TotalWage` en `GarrisonParty` staan in de referentiebestanden; inkomsten per fief nog uitzoeken |
| 2 | **Onbesteed.** Clanleden met vrije focus- en attribuutpunten | Leden in karavanen en als governor spreek je zelden, dus hun punten blijven liggen | `UnspentFocusPoints` en `UnspentAttributePoints` bestaan; vrije perks nog uitzoeken |
| 3 | **Belegeringen en legers van je eigen rijk**, op de War-kaart | Maakt de kaart van een overzicht tot iets waar je tijdens een oorlog naar kijkt | Alleen wat het spel de speler ook laat zien; eerst uitzoeken wat dat is |

## Ronde 8: klaar voor de Workshop

1. Eerste keer goed: startpagina, inloggen en lege toestand klaar op 28 december. De vraag in het spel blijft
   Engels (zie `docs/workshop.md`). De privacytekst voor de Workshop komt in ronde 12.
2. Deellink in de site: klaar op 28 december.
3. Misbruik: meldpunt en blokkeren van een pagina klaar op 28 december. Tokens intrekken bij uitloggen
   komt er niet: een nieuw wachtwoord trekt alles in.
4. Grenzen: opslag in D1, zip-bom meten, en de rekentijd van een volle upload (28 december: 13 tot 52 ms in productie, het gratis plan staat 10 ms toe; nog niets geweigerd).
5. Regels van TaleWorlds en Steam: nagezocht op 29 december, zie `docs/workshop.md`. Voor de release nog één keer op de pagina's zelf lezen.
6. `MAX_PAGES` openzetten, als laatste. Dan ook `T.home.notOpen` in `site/src/text.js` leegmaken en de Workshop-link in stap 1 zetten.

## Ronde 9: het verloop (29 december)

De site toont nu de stand. Of het beter of slechter gaat, zie je niet, terwijl elke sessie per dag de loyalty en prosperity van
elk leengoed bewaart (`series[].fiefStats`). Kan zonder nieuwe mod.

| # | Wat | Klaar als |
|---|---|---|
| 1 | **Verloop per leengoed** in het venster van een fief: loyalty en prosperity over de hele campagne | Je ziet of Varcheg opklimt, en wanneer het misging. Zonder oude sessies staat er niets in plaats van een lege grafiek |
| 2 | **Richting in de lijst**: per fief wat er sinds het begin van deze sessie veranderde | Een blik op Now zegt wat stijgt en wat zakt |
| 3 | **Wanneer kruist het een grens**: "loyalty above 25 in 2 days" uit de dagelijkse verandering | Alleen als de verandering bekend is, en als schatting |

## Ronde 10: de oorlog

| # | Wat | Klaar als |
|---|---|---|
| 1 | **Fiefs at risk**: je eigen leengoederen op volgorde van kwetsbaarheid, uit garnizoen, militie, voedsel en de afstand tot vijandelijke steden en kastelen | De reden staat erbij in gewone cijfers. Geen voorspelling wie een beleg wint |
| 2 | **Oorlog of vrede**: per oorlog en per rijk de sterkte, tribuut en hoe lang vrede duurt, op één plek | Een vorst ziet welke vijand je er niet bij kunt hebben; een vazal of losse clan krijgt de versie die bij hem past |

## Ronde 11: je party en je mensen (deels mod 0.10.0)

| # | Wat | Klaar als |
|---|---|---|
| 1 | **Samenstelling van je party**: voetvolk, schutters en ruiters, per tier, en wat klaar is voor een upgrade | Wat er al is, werkt nu; upgrades pas met mod 0.10.0 |
| 2 | **Wie leer je wat**: per rol wat iemand nog mist, naast de vrije punten | Eén lijst bij Clan > People, geen tweede bron naast Roles |

## Ronde 12: generale repetitie voor de Workshop

1. Elke soort speler nalopen: nieuw, losse clan, huurling, vazal, vorst, vertaald spel, mods met eigen culturen, oude mod.
2. Snelheid en toegankelijkheid van de site op een telefoon, gemeten.
3. Tekst voor de Workshop-pagina, privacytekst en een korte handleiding, klaar om te plakken.
4. Een lijst voor de dag zelf, met `MAX_PAGES` als laatste stap. **Openzetten en publiceren alleen na akkoord van Mathijs.**

### Uit de review van PR 1 (30 december), nog te doen voor het item openbaar gaat

- De dagrem op nieuwe pagina's geeft een 429 en de mod zegt dan "your page is not up to date", ook als er nog geen pagina is. Een eigen
  `code` met eigen tekst.
- Een onleesbare `config.json` wordt overschreven met nieuwe codes. Eerst wegzetten als `config.json.bak`.
- Een fout in de mod zelf staat bij het uploaden alleen met zijn soort in het log. De tekst erbij, zolang de sleutel er niet in kan staan.
- `PortraitJob.cs`: een omleiding of HTML-pagina telt als gelukt. Pas nodig als het portret standaard aan gaat.
- Na een melding "service is full" volgt in dezelfde spelstart geen melding meer over een blokkade of sleutel. Bewuste keuze, laten staan.

## Wat alleen Mathijs kan

- Een sessie spelen met 0.9.1 en `bannersnort.log` sturen.
- Enforce HTTPS in GitHub (Settings, Pages).
- Het portret in het spel testen.

## Bewust niet

- **Pushmeldingen:** de stand verandert alleen terwijl je speelt, en dan zit je al achter het scherm.
- **Een eigen AI-chat in de site:** kost geld of een daglimiet; de knoppen naar Claude en ChatGPT doen dit.
- **Iets in het spel laten doen door de mod:** hij leest alleen mee.
- **Achievements en ranglijsten:** geen beslissing die er beter van wordt.
- **Smeden, schepen buiten de hoofdparty, nieuwe looks:** pas als iemand erom vraagt.

## Aannames die per speler verschillen

- Vazallenkaart alleen voor de vorst; een vazal ziet zijn eigen plek in het rijk, een losse clan niets.
- Fief doctor rekent met de namen van posten uit het spel, en die zijn vertaald. Herkennen gaat daarom niet
  op naam. Hoe dan wel, bepaalt de bouwer eerst; tot die tijd werkt het alleen op een Engels spel. Bij een
  post die de site niet herkent valt het advies weg, niet de cijfers.
- Een kleiner garnizoen scheelt voedsel, maar kan een opstand makkelijker maken. Hoe het spel dat weegt is
  niet nagekeken, dus de site noemt het tekort en de eter en raadt dit niet blind aan bij lage loyalty.
- Een nieuwe speler heeft één sessie: Chronicle en Welcome back moeten daar niet leeg uitzien.
- Mods kunnen eigen events, posten en clans toevoegen: die staan er als tekst, zonder advies.
