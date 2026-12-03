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
| 5 | Plannen | Kaart, prijzen per stad, betere waarschuwingen, de clanadviseur (zie onder) | nog niet begonnen |
| 6 | Workshop | Zie de lijst in `veiligheid.md` | nog niet begonnen |

## Wat de mod nu vastlegt

Stand: held, clan, party met troepen, clanleden (met alle skills en focuspunten), fiefs met
dorpen, workshops, karavanen, koninkrijk met actief beleid en lopende besluiten, oorlogen van het
eigen rijk, alle oorlogsparen tussen koninkrijken (`warPairs`), quests, gevangen helden in de hoofdparty, de tien beste vrienden en tien ergste
vijanden onder de heren buiten de eigen clan.

Voor de look van de site heeft het `clan`-blok acht optionele velden (nog steeds `schema: 1`):
`cultureId` en `kingdomId` (de ruwe `StringId` in kleine letters; `kingdomId` is `null` zonder
koninkrijk), en `color`, `color2`, `kingdomColor`, `kingdomColor2`, `cultureColor`,
`cultureColor2` als `#rrggbb`. De twee koninkrijkkleuren ontbreken zonder koninkrijk. Ids uit de
1.5.7-referentiebestanden: koninkrijken `empire`, `empire_w`, `empire_s`, `sturgia`, `vlandia`,
`battania`, `khuzait`, `aserai`, en `nord` uit War Sails; culturen `empire` (voor alle drie
Empire-rijken), `sturgia`, `vlandia`, `battania`, `khuzait`, `aserai`, `nord`, `darshi` en
`vakken`. Een zelf gesticht koninkrijk of een mod kan andere ids hebben.

Vloot (War Sails, optioneel blok `fleet`, nog steeds `schema: 1`): de schepen van de hoofdparty.
De scheeps-API zit in 1.5.7 in de kern (`TaleWorlds.CampaignSystem.Naval.Ship`,
`MobileParty.Ships`), niet in de DLC, dus de mod verwijst niet naar War Sails en laadt ook zonder.
Zonder schepen (of zonder War Sails) ontbreekt het blok. Vorm:

```json
"fleet": {
  "count": 2, "crewCapacity": 140, "cargoCapacity": 650,
  "ships": [
    { "name": "Grey Sow", "hullId": "nord_medium_ship", "hull": "…", "class": "medium",
      "health": 87, "crew": 80, "cargo": 400, "flagship": true }
  ]
}
```

`hullId` is de ruwe `StringId` van de romp in kleine letters, `hull` de vertaalde naam, `class`
de grootte (`light`, `medium`, `heavy`), `health` de romp in procenten, `crew` en `cargo` de
capaciteit van het schip. Hooguit 40 schepen in de lijst; `count` telt ze allemaal.

Dagpunt in de reeks (ook in begin- en eindstand van een sessie): goud, level, renown, influence,
tier, aantal fiefs, troepen, gewonden, gevangenen, plus dagloon, voedsel, moreel, totale welvaart
van de eigen fiefs, vermogen (goud plus waarde van de inventaris), workshopwinst en handelsgoud
van de karavanen. Om de drie dagen ook welvaart en loyaliteit per leengoed (`fiefStats`, hooguit 12).

Gebeurtenissen: gevecht, handel, level-up, fief gekregen of kwijt, oorlog, vrede, toernooi
(gewonnen of verloren, alleen als je meedeed), sterfgeval, gevangenneming, quest afgerond,
clantier omhoog, geboorte en huwelijk in de eigen clan, skill van een clanlid over een veelvoud
van 25, gesmeed wapen. Met War Sails ook `shipGained` (buitgemaakt, gekocht of overgedragen) en
`shipLost` (afgepakt, verkocht, overgedragen, gezonken of afgedankt) voor schepen van de
hoofdparty, met `ship`, `hullId`, `hull`, `detail` en zo nodig `party`. In een haven leggen of
ophalen telt niet mee. Een gevecht op zee krijgt `naval: true` en per kant `shipCasualties`.

Grootte: de reeks (400 dagpunten) is ongeveer 110 kB, plus tot 90 kB voor `fiefStats`; de
snapshot met 25 clanleden ongeveer 50 kB. Events kunnen veel groter worden (een handelsevent is
tot 1,6 kB). Daarom meet de mod de payload vóór het versturen: boven 350 kB vallen eerst de oudste
events weg, daarna zo nodig de oudste dagpunten, met één regel per sessie in `bannersnort.log`.
Alleen de upload wordt ingekort, niet de sessie in het geheugen.

Alle teksten die de speler of de site ziet (eventteksten, de toestemmingsvraag, meldingen,
logregels) zijn Engels, omdat de mod publiek gaat.

## Bewust nog niet

- **Kaart en posities.** War Sails heeft de positie-API veranderd; eerst zien wat er in 1.5.7 staat.
- **Schepen buiten de hoofdparty.** Schepen van andere clanparty's en schepen die in een haven
  liggen (`Settlement.ShipStash`) komen niet in `fleet`; eerst in het spel zien wie dan eigenaar is.
- **Prijzen per stad.** Vraagt een eigen opslag per bezochte stad; komt in fase 5.
- **Inkomsten en uitgaven per post.** De signatuur van het financiënmodel wisselt per versie.

## Clanadviseur (fase 5, wens van Mathijs op 3 december)

De tab Plans krijgt een adviseur: bovenaan één voorgestelde volgende stap, daaronder drie tot vijf
actiepunten op volgorde van urgentie, elk met waar het op gebaseerd is. Twee soorten advies:

- **Huishouden:** renown tot de volgende clan-tier, loon tegen inkomsten, voedsel, vrije plekken
  voor companions, dalende loyaliteit of welvaart in een fief.
- **Strategie:**
  - **Op jezelf gaan:** checklist met wat er nog mist voor een eigen rijk.
  - **Clans werven:** clans waarvan de leider jou mag en ontevreden is over zijn eigen vorst.
  - **Een factie overnemen:** zwakke rijken met weinig clans en veel oorlogen, naast je eigen
    fiefs.

Uitgangspunten:
- **Rekenregels op de data, geen taalmodel.** Een model kost geld per aanroep, en alles blijft
  gratis.
- **Alleen uit de data van de gekozen campagne.** Vorst, vazal, huurling en losse clan krijgen elk
  ander advies. Niets neemt aan dat je een rijk, fiefs of een bepaalde cultuur hebt.
- **Onbekende waarden:** een regel die een waarde uit een mod niet kent, valt stil weg.
- **Drempels uit het spel:** de mod haalt de drempels uit de spelmodellen als dat kan, zoals de
  tier voor een eigen rijk. Ze staan niet vast in de site.
- **Volgorde:**
  1. Eerst één keer echt gespeeld met de huidige mod.
  2. Dan een blok met wereldgegevens in de mod: alle clans en rijken, met sterkte, fiefs,
     oorlogen, de relatie van de leider met de speler en met zijn eigen vorst, en of de clan
     huurling is.
  3. Daarna de adviseur in de site.

## Beelden

Codex maakt de beelden via de beeldmaker; de stand staat in `docs/beelden.md`. Het embleem is de
Snort, een everzwijn met een krulsnor in een ronde badge. Daarnaast komen er een voorvertoning
voor de Workshop (vierkant, onder 1 MB) en sfeerbeelden en ornamenten per cultuur voor de site.
