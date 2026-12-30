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
| 1 | Mod compileert en schrijft lokaal | `last-upload.json` klopt met het spel | gedaan: Mathijs speelt ermee (3 december) |
| 2 | Dienst uitgerold, mod uploadt | Data staat binnen een minuut online | gedaan (3 december) |
| 3 | Site live op het subdomein | Inloggen op het werk en je clan zien | live; https hangt aan Enforce HTTPS |
| 4 | Sessiesamenvattingen kloppen | Na een avond spelen een kloppend overzicht | zit in fase 1 tot 3, moet in het echt blijken |
| 5 | Plannen | Kaart, prijzen per stad, betere waarschuwingen, de clanadviseur (zie onder) | adviseur, Companions en AI-briefing live; kaart en prijzen nog niet |
| 6 | Workshop | Zie de lijst in `veiligheid.md` | nog niet begonnen |

## Wat de mod nu vastlegt

Stand: held, clan, party met troepen, clanleden (met alle skills en focuspunten), fiefs met
dorpen, workshops, karavanen, koninkrijk met actief beleid en lopende besluiten, oorlogen van het
eigen rijk, alle oorlogsparen tussen koninkrijken (`warPairs`), quests, gevangen helden in de hoofdparty, de tien beste vrienden en tien ergste
vijanden onder de heren buiten de eigen clan.

Vanaf mod 0.2.0 (veld `mod` in de upload): wanderers, cultuur, `loyaltyWhy` en skill-`id` (zie hieronder).

Vanaf mod `0.3.0-alpha` (13 december, groen gebouwd, nog niet in het spel gestart; nog steeds
`schema: 1`, alles optioneel):
- `world.trade`: prijzen per stad uit de trade rumors van het spel (zie "Prijzen per stad" verderop).
  `{ items: [{id, name, weight}], towns: [{id, name, x, y, hostile, goods: [{item, buy, sell, until}]}] }`. `id` van goed en
  stad is de `StringId` in kleine letters, `buy` en `sell` hele getallen, `until` de campagnedag
  (`CampaignTime.ToDays`, 1 decimaal) tot wanneer de info geldt. Alleen goederen met
  `ItemCategory.IsTradeGood`; verlopen rumors (`until <= nu`) weg; per stad en goed de rumor die het
  langst geldt. Steden met de nieuwste info eerst, hooguit 60, per stad hooguit 40 goederen, nieuwste
  eerst. `items` alleen voor goederen die voorkomen. Zonder behavior of zonder geldige rumor ontbreekt
  het blok. Rond 50 B per goed: realistisch 15 tot 25 kB, met de ongeveer 25 handelsgoederen van
  vanilla in 60 steden hooguit zo'n 85 kB (de grens van 60 × 40 zou 130 kB zijn). Zit in `world`, dus
  alleen in de nieuwste sessie;
- voor de handelsroute in de site ("koop hier, verkoop daar"; 13 december, gebouwd, nog niet in het
  spel gestart). De mod rekent geen afstanden; de site rekent hemelsbreed met `x`/`y`:
  - `party.capacity` (int, `MobileParty.InventoryCapacity`) en `party.weight`
    (`MobileParty.TotalWeightCarried`, 1 decimaal), beide pas na `MapReady` zoals `speed`;
  - `party.x`, `party.y`: positie op de kaart, 1 decimaal (`MobileParty.Position`, sinds War Sails
    een `CampaignVec2`; gelezen via `ToVec2()`), pas na `MapReady`;
  - `party.cargo`: handelsgoederen in de inventaris (`ItemCategory.IsTradeGood`, zelfde test als
    `world.trade`), meeste eerst, hooguit 40: `[{ item, name, count, weight }]`, `weight` per stuk
    (`ItemObject.Weight`, 2 decimalen). Zonder handelsgoederen een lege lijst;
  - `world.trade.items[].weight`: gewicht per stuk, als hierboven;
  - `world.trade.towns[].x`, `.y`: positie van de stad (`Settlement.GatePosition`, anders
    `Settlement.Position`), zelfde eenheid als de party, pas na `MapReady`;
  - `world.trade.towns[].hostile`: alleen als `true`, als de factie van de stad in oorlog is met die
    van de speler (dan kan hij er niet handelen).
  Groottes: rond 50 B voor de vier getallen in `party`, rond 60 B per regel `cargo` (realistisch 5 tot
  10 goederen, dus 0,3 tot 0,6 kB; de grens van 40 is 2,4 kB), rond 13 B per item voor `weight`
  (0,3 kB) en rond 35 B per stad voor `x`, `y` en `hostile` (hooguit 2,1 kB). `party.cargo` staat in
  `HEAVY_PATHS` (besloten door de regisseur, 13 december), dus de lading blijft alleen in de nieuwste
  sessie. De dienst controleert de velden al
  (`cleanParty`, `cleanTrade`);
- `hero.traits` en `relations.lords[].traits`: `{ honor, mercy, valor, generosity, calculating }`
  (`Hero.GetTraitLevel(DefaultTraits.X)`, vanilla -2 tot 2), alleen niet-nul waarden, zonder trekken
  geen veld. Bij de heren alleen als het spel ze ook toont: de encyclopedie verbergt de gegevens van
  een held die je niet kent ("You haven't met this hero yet"), via
  `InformationRestrictionModel.DoesPlayerKnowDetailsOf(Hero)` (vermoedelijk `Hero.IsKnownToPlayer`).
  De mod gebruikt datzelfde model. Rond 40 B per heer, bij 600 heren hooguit zo'n 24 kB extra;
  `relations.lords` staat al in `HEAVY_PATHS`.

Voor de clanadviseur (wie past waar, 5 december, nog steeds `schema: 1`, alles optioneel):
- elk skill-item (`hero.skills`, `members[].skills`, `members[].focus`, `world.wanderers[].skills`)
  heeft naast `name` en `value` ook `id`: de ruwe `SkillObject.StringId` (`Steward`, `OneHanded`),
  niet vertaald en niet in kleine letters. De site matcht op `id`;
- `members[]` en `fiefs[]` hebben `cultureId` (kleine letters) en `culture` (vertaald);
- `fiefs[].loyaltyWhy`: de regels van de loyaliteitstooltip (`SettlementLoyaltyModel.CalculateLoyaltyChange(town, true).GetLines()`),
  `{ name, value }` op 2 decimalen, regels van 0 weg, hooguit 20;
- `world.wanderers[]`: nog niet geworven wanderers (geen clan, niet gevangen, geen kind, niet
  `NotSpawned` of `Disabled`), hoogste level eerst, hooguit 60. Per held `name`, `cultureId`,
  `culture`, `level`, `age`, `settlement` (wat de encyclopedie als "last seen" toont,
  `LastKnownClosestSettlement`, anders `CurrentSettlement`), `skills` (top 6) en `price` (de
  wervingsprijs uit `CompanionHiringPriceCalculationModel`, pas als de kaart klaar is). Rond 440 B
  per held: 30 tot 40 wanderers (vanilla) is 13 tot 18 kB, de grens van 60 is ongeveer 26 kB. Zit in het
  zware blok `world`, dus alleen in de nieuwste sessie; de dienst moet `wanderers` nog doorlaten
  in `cleanWorld`.

`world.clans[]` (rijkspolitiek en clans werven; nog steeds `schema: 1`, alles optioneel): clans met
minstens één levend lid, zonder bandieten en zonder minor factions buiten een rijk, sterkste eerst,
hooguit 200. Per clan `name`, `id`, `kingdomId`, `tier`, `strength`, `fiefs`, `leader`,
`leaderRelation` (leider met jou), `leaderRelationWithRuler` (leider met de vorst van zijn rijk),
`isMercenary`, `isMinorFaction`, `isPlayer`. Vanaf mod `0.6.0-alpha` (21 december, release `a0.6.0`, nog niet
in het spel gestart) ook `leaderSettlement` (waar de leider het laatst gezien is, zelfde regel als
`world.wanderers[].settlement`: `LastKnownClosestSettlement`, anders `CurrentSettlement`) en
`leaderIsPrisoner` (alleen als `true`). Beide ontbreken zonder leider of zonder plek. Rond 35 B per
clan, bij 200 clans rond 7 kB, hooguit ongeveer 25 kB; zit in `world`, dus alleen in de nieuwste sessie.
Ook vanaf `0.6.0-alpha`: `leaderCanDefect` (`true` of `false`), het antwoord van
`Campaign.Current.Models.DefectionModel.CanHeroDefectToFaction(leider, rijk van de speler)` (1.5.7,
`bool`; vanilla `DefaultDefectionModel`). Wat het model precies controleert weten we niet (de
referentiebestanden hebben geen methodebodies); het is een voorwaarde van het spel, geen kans dat de
leider ja zegt. Alleen als de clan van de speler een rijk heeft (ook als huurling: de site beslist of
hij vorst is), de clan een leider heeft en niet al in dat rijk zit; anders, of als de aanroep faalt,
ontbreekt het. Hooguit 24 B per clan, bij 200 clans ongeveer 5 kB.
Vanaf `0.10.2-alpha`: `leaderJoinPrice`, wat de leider in denar wil om over te stappen (0 = geen goud nodig); zie "Mod 0.10.2, wil een clan
overstappen" onderaan. Alleen als `leaderCanDefect` `true` is.
Vanaf `0.7.0-alpha` (22 december, nog niet in het spel gestart), voor elke clan behalve de eigen:
- `leaderMet` (`true` of `false`): of de speler de leider kent volgens het spel, met hetzelfde
  `InformationRestrictionModel.DoesPlayerKnowDetailsOf(Hero)` als bij de trekken. Ontbreekt zonder
  leider of zonder model;
- `seat`: de naam van de plek waar je de clan het eerst zoekt: de eerste stad uit `Clan.Fiefs`, anders
  het eerste kasteel, anders `Clan.HomeSettlement`. Ontbreekt als er niets is;
- `x`, `y`: de positie van de nederzetting uit `leaderSettlement`, en zonder die plek de positie van
  `seat`; zelfde eenheid en aanpak als `world.trade.towns[]` (`GatePosition`, anders `Position`; voor
  het eerste uur speeltijd alleen als de positie al eerder gelezen is). Nooit de positie van de
  leider of zijn party zelf.

Samen rond 55 B per clan, bij 200 clans 11 kB, hooguit ongeveer 26 kB; zit in `world`, dus alleen in
de nieuwste sessie.

`world.places[]` (vanaf mod `0.8.0-alpha`, 24 december, gebouwd, nog niet in het spel gestart; `schema: 1`,
optioneel): alle steden en kastelen met hun plek en eigenaar, voor de kaart op de site.
`[{ id, name, type, x, y, kingdomId, clan, mine }]`:
- `id`: `Settlement.StringId` in kleine letters, dezelfde sleutel als `world.trade.towns[].id`;
- `type`: `town` of `castle`. Geen dorpen, schuilplaatsen, garnizoen of sterkte: alleen wat in de
  encyclopedie van het spel openbaar is;
- `x`, `y`: 1 decimaal, zelfde eenheid, aanpak en onthouden positie als `world.trade.towns[]`. Een plek
  zonder positie gaat niet mee. Voor het eerste uur speeltijd is er nog geen positie, dus dan ontbreekt
  het hele blok;
- `kingdomId`: het rijk van de eigenaar (`OwnerClan.Kingdom`), dezelfde id als `world.clans[].kingdomId`;
  ontbreekt zonder rijk;
- `clan`: naam van de eigenaarsclan; `mine`: alleen als `true`, als het de clan van de speler is.

Hooguit 250; daarboven eerst de eigen plekken, dan steden, dan kastelen. Rond 115 B per plek: bij 140
plekken 16 kB, bij 250 rond 29 kB, met de langste namen en ids 84 kB. Wordt een upload groter dan 480 kB,
dan valt dit blok als eerste weg (`DropFirst` in `TrackerBehavior.cs`). Zit in `world`, dus alleen in de
nieuwste sessie.

`relations.lords[].settlement` (vanaf `0.6.0-alpha`): waar de heer het laatst gezien is, zelfde regel
als `world.wanderers[].settlement` en `world.clans[].leaderSettlement`; ontbreekt zonder plek. Rond 21
tot 36 B per heer, bij 600 heren 13 tot 22 kB, met namen van 80 tekens hooguit ongeveer 58 kB;
`relations.lords` staat in `HEAVY_PATHS`, dus alleen in de nieuwste sessie.

`storyHeroes` (vanaf mod `0.6.1-alpha`, 21 december, nog niet in het spel gestart; `schema: 1`,
optioneel): de twee mentoren uit de hoofdquest van de verhaalcampagne,
`[{ role, name, settlement, isPrisoner, isDead }]`. `role` is `imperial` (Istiana) of `antiImperial`
(Arzagos), `settlement` dezelfde "last seen"-regel als bij de heren (ontbreekt zonder plek),
`isPrisoner` en `isDead` alleen als `true`. De mod zoekt ze op `StringId` met `Hero.Find`, zonder
verwijzing naar `StoryMode.dll` (zodat sandbox niet op een ontbrekend type stuit):
`storymode_imperial_mentor_istiana` en `storymode_imperial_mentor_arzagos` (ja, ook Arzagos heet
`imperial_mentor`). Die ids staan in `StoryMode.dll` uit `Bannerlord.ReferenceAssemblies.StoryMode`
1.5.7.125802, in de volgorde van de getters van `StoryModeHeroes` (`ImperialMentor`,
`AntiImperialMentor`); de methodebodies zijn daar gestript, dus het is afgeleid uit die volgorde,
niet uit IL. In sandbox, of als een held niet bestaat, valt die regel weg; zonder regels ontbreekt het
blok. Rond 120 B per held, dus niet in `HEAVY_PATHS`.

Sneltoets (vanaf mod `0.6.1-alpha`): **Ctrl+Shift+U** op de campagnekaart uploadt meteen, met dezelfde
payload als de uur-tick. Alleen met toestemming ("yes" in het spel); anders de melding "uploading is
off". De rem van de mod en van de dienst geldt gewoon: te vroeg geeft "wait N s" (of "N min" na een
fout). Ingedrukt houden herhaalt niet. Leest de toetsen in `OnApplicationTick`; gaat dat mis, dan
staat de sneltoets uit tot het spel opnieuw start.
Sinds `0.6.2-alpha` geldt dat alleen bij een laad- of bindfout na een game-update
(`TypeLoadException`, `MissingMemberException`, `FileNotFoundException`, `FileLoadException`); een
andere fout, zoals invoer die tijdens een laadscherm nog niet klaar is, wordt één keer gelogd en de
sneltoets blijft aan.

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

Lichte uploads (vanaf mod `0.8.1-alpha`, 28 december, gebouwd, nog niet in het spel gestart; nog steeds
`schema: 1`): de dienst heeft op het gratis plan 10 ms rekentijd per upload, en vrijwel alles daarvan zat in vijf
grote blokken die weinig veranderen.
- **Licht**: zonder `snapshot.world`, `snapshot.policyInfo`, `snapshot.captives`, `snapshot.relations.lords` en
  `snapshot.relations.notables`, met `"heavy": false` op het hoogste niveau. De mod rekent die blokken dan
  ook niet uit. **Vol**: zoals altijd, zonder dat veld.
- De dienst antwoordt `"heavy": true` als hij de blokken voor deze sessie heeft. Ontbreekt dat (oudere
  dienst, eigen `Endpoint`), dan blijft elke upload vol.
- Licht mag alleen als het laatste geslaagde antwoord `heavy: true` was en de laatste geslaagde volle upload korter
  dan 10 minuten geleden begon (`mod/src/HeavyGate.cs`, klok: `Stopwatch`). Vol dus na het laden van een campagne of
  save, bij Ctrl+Shift+U, bij het afsluiten, na een mislukte of geweigerde volle upload en na `heavy: false`. Een
  volle upload van vóór het eerste uur speeltijd telt niet mee, want daarin ontbreken de posities en `world.places`:
  na het laden gaan er dus twee volle.
- Een lichte upload onthoudt nog wel de toernooiprijs in de stad waar de speler is. De posities van alle
  nederzettingen leest de mod één keer, bij de eerste volle upload met een klare kaart, zodat de laatste upload
  bij het afsluiten compleet blijft.
- `last-upload.json` is altijd de laatste volle stand: tijdens het spelen rond 10 minuten oud (ouder als uploads mislukken), na het
  afsluiten de eindstand. Een lichte upload komt in `last-upload-light.json`. Zonder uploaden is elke stand vol.
- `bannersnort.log` krijgt één regel per upload: `upload ok (light, 62 kB, 9 kB compressed), service has the large
  lists: yes`. Bij een weigering of fout staat `full` of `light` met de grootte er ook bij.

Alle teksten die de speler of de site ziet (eventteksten, de toestemmingsvraag, meldingen,
logregels) zijn Engels, omdat de mod publiek gaat.

## Bewust nog niet

- **Kaart en posities.** War Sails heeft de positie-API veranderd; eerst zien wat er in 1.5.7 staat.
- **Schepen buiten de hoofdparty.** Schepen van andere clanparty's en schepen die in een haven
  liggen (`Settlement.ShipStash`) komen niet in `fleet`; eerst in het spel zien wie dan eigenaar is.
- **Prijzen per stad buiten de rumors.** `Town.GetItemPrice` voor alle steden zou meer tonen dan de
  speler weet; de mod stuurt alleen de trade rumors (sinds `0.3.0-alpha`).
- **Inkomsten en uitgaven per post.** De signatuur van het financiënmodel wisselt per versie.

## Portret van de hoofdheld (3 december)

Wens van Mathijs: in de herokaart een portret van zijn eigen personage met harnas, in plaats van de
badge. Een render van het eigen personage mag alleen op de pagina van die speler en zijn deellink
(zie `CLAUDE.md`, "Stijl").

### Poort A: kan het? Ja, netjes

Nagezocht in `Bannerlord.ReferenceAssemblies.Core` en `Bannerlord.ReferenceAssemblies.Native`,
beide 1.5.7.125802 (`ref/net472`). In die bestanden zijn alle methoden leeggemaakt: de signaturen
kloppen, maar wat een methode doet is afgeleid uit typen en namen.

| Stap | Signatuur | Waar |
|---|---|---|
| Mag het nu | `ThumbnailCacheManager.Current` (static), `ThumbnailCacheManager.IsNativeMemoryCleared()` (static) | Native, `TaleWorlds.MountAndBlade.View.dll`, `TaleWorlds.MountAndBlade.View.Tableaus` |
| | `Mission.Current`, `GameStateManager.Current.ActiveState` is `MapState` | Core, `TaleWorlds.MountAndBlade.dll`, `TaleWorlds.Core.dll`, `TaleWorlds.CampaignSystem.dll` |
| Personagecode | `CampaignUIHelper.GetCharacterCode(CharacterObject character, bool useCivilian)` → `CharacterCode` | Core, `TaleWorlds.CampaignSystem.ViewModelCollection.dll` |
| Render aanvragen | `new CharacterThumbnailCreationData(CharacterCode, Action<Texture> setAction, Action cancelAction, bool isBig, int customSizeX = -1, int customSizeY = -1)` | Native, View.dll, `...Tableaus.Thumbnails` |
| | `ThumbnailCacheManager.CreateTexture(ThumbnailCreationData)` → `TextureCreationInfo` (`IsSuccess`, `UsingExistingTexture`, `Texture`) | Native, View.dll |
| Naar bestand | `Texture.SaveToFile(string path, bool isRelativePath)` | Core, `TaleWorlds.Engine.dll` |
| Vrijgeven | `ThumbnailCacheManager.DestroyTexture(ThumbnailCreationData)` → `bool` | Native, View.dll |
| Tikken | `MBSubModuleBase.OnApplicationTick(float dt)` (protected virtual) | Core, `TaleWorlds.MountAndBlade.dll` |

Dit is dezelfde cache waaruit het clanscherm zijn portretten haalt. Geen Harmony, geen waarde in
het spel gewijzigd, niets in de save. Het enige effect: één extra plek in de gedeelde cache.

Afgevallen:
- `TableauCacheManager` bestaat niet meer in 1.5.7.
- Een eigen `ThumbnailCreatorView`: de terugmelding loopt via een openbaar statisch veld van het spel,
  en dat zou de mod moeten overschrijven.
- `ImageIdentifier`: geeft alleen een id door, rendert niets.
- `Texture.GetPixelData(byte[])`: heeft geen lengteparameter. Bij een te kleine buffer schrijft de
  engine buiten de buffer, en dat valt buiten try/catch.

Thread en timing: alles op de game-thread. Het resultaat komt over meerdere frames terug via
`setAction` of `cancelAction`, of meteen als de texture al in de cache zat. Daarna gaat het
schalen en coderen naar JPEG (`System.Drawing`) op een achtergrondthread.

Wat alleen in het spel kan blijken:
- of de cache op de kaart beschikbaar is;
- de maat en het formaat van wat `SaveToFile` schrijft, en of de achtergrond doorzichtig is;
- of het beeld kort hapert;
- of het clanscherm daarna nog gewoon portretten toont.

### Poort B: keuzes

- **Mod:**
  - Instelling `Portrait` in `config.json`, standaard `false`. Reden: een native render kan het spel
    laten crashen buiten try/catch om. **Na een geslaagde test in het spel gaat de standaard naar
    `true`.** Voorwaarde daarvoor: spelers met een ja van vóór het portret krijgen de vraag opnieuw,
    met het portret erin (een toestemmingsversie in `config.json`). Nu zijn er nog geen andere
    spelers, dus het kan wachten tot die wissel.
  - Rendert één keer per sessie op de kaart, 5 seconden na aankomst: alleen na het ja van de
    speler, of lokaal met een leeg `Endpoint`. Verlaat je de kaart tijdens het renderen, dan geeft
    de mod het verzoek terug en probeert hij het later opnieuw, hooguit 3 keer per sessie.
  - JPEG van hooguit 256 px en 60 kB, altijd ook als `portrait.jpg` naast `last-upload.json`.
  - Uploadt alleen als campagne en bytes anders zijn dan bij de vorige geslaagde upload in dit
    spelproces. Dat staat alleen in het geheugen. Eén uploadpoging per sessie, geen herhaling.
  - Alle View-typen staan in één eigen klasse. Breekt een game-update iets, dan valt dat binnen de
    Guard.
  - Vrijgeven, na de veiligheidsreview: één `DestroyTexture` per geslaagde `CreateTexture`. Geen
    `DestroyTexture` als het spel zijn cache al heeft gewist (`IsNativeMemoryCleared`). Tijdens het
    wegschrijven wacht de mod tot het bestand klaar is, ook als de speler de kaart verlaat.
  - Staat `Portrait` aan, dan noemt de toestemmingsvraag in het spel ook het portret. Een eigen
    vraag komt er niet: het valt onder hetzelfde ja.
- **Dienst:**
  - `PUT /v1/portrait?page=…&campaign=…` met de uploadsleutel. Neemt alleen JPEG aan (`FF D8 FF`),
    hooguit 60 kB, hooguit eens per 10 minuten per pagina.
  - Maakt nooit een pagina aan.
  - Eén portret per pagina in kolommen van `pages`, dat overschreven wordt.
  - De state (ook via de deellink) geeft het mee als base64-veld `portrait`. Er komt geen extra
    route of verzoek bij.
- **Campagne erbij (eigen keuze, afwijking van "één portret per pagina, punt"):**
  - De dienst bewaart bij het portret van welke campagne het is, en geeft het alleen mee bij een
    sessie van die campagne.
  - Reden: één pagina kan meerdere campagnes hebben, en de site heeft een campagnekeuze. Zonder
    dit staat in campagne B het gezicht van de held uit campagne A.
  - Kosten: één kolom en één queryparameter.
- **Site:**
  - In de herokaart het portret in plaats van de badge, zelfde maat, alt-tekst de naam van de held.
  - Zonder portret blijft de badge. Dat geldt ook als het veld niet past of het beeld niet laadt.
  - CSP: `img-src 'self' data:`. De privacytekst noemt het portret.
  - De demo heeft geen portret.

### Aannames per speler

- Elke speler heeft een hoofdheld, man of vrouw, van elke cultuur. De render komt uit het spel, dus
  de site hoeft daar niets van te weten.
- Uitrusting uit mods rendert zoals het spel hem rendert.
- Mislukt de render, dan is er geen portret en blijft de badge.
- Een speler zonder het ja in het spel stuurt niets. Met een leeg `Endpoint` komt het portret alleen
  lokaal in `portrait.jpg`.
- Een speler met meerdere campagnes ziet per campagne alleen het portret van die campagne. Na een
  wissel van campagne in hetzelfde spelproces rendert de mod opnieuw.
- Sterft de held en speel je verder als erfgenaam, dan klopt het portret pas weer in de volgende
  sessie. Er wordt één keer per sessie gerenderd.

### Bewust niet (ideeën voor later)

- Een render van de clanbanner, of een badge in de bannerkleuren.
- Een geschiedenis van portretten.
- R2 of andere losse opslag: vraagt een betaalmethode.
- Opnieuw renderen binnen een sessie als de uitrusting verandert.
- Een eigen toestemmingsvraag voor het portret.
- Het portret op de deellink pas tonen als de eigenaar dat apart aanzet.
- In de dienst de afmetingen van de JPEG controleren.
- Inloggen met Google (3 december): sluit andere spelers buiten en is een tweede manier om in te
  loggen. Tot de release houdt `MAX_PAGES` de dienst dicht voor anderen.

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

### Na de eerste speeltest (3 december)

Mathijs heeft gespeeld (stap 1 hierboven is gedaan). Zijn feedback, en wat de regisseur koos:

- **Relaties:** nu de top 10 vrienden en vijanden met alleen naam en rijk. Hij wil een grote,
  scrollbare tabel met meer kolommen en filters. Keuze:
  - mod: per lord naam, clan, rijk, relatie, clanleider ja/nee, rijk in oorlog met jou ja/nee,
    en hoe hij over zijn eigen vorst denkt. Alle levende volwassen lords buiten je eigen clan, niet meer
    top 10. Daarnaast de notabelen in je eigen fiefs (naam, nederzetting, relatie, macht);
  - site: één tabel met sorteren op elke kolom, zoeken op naam en filters op rijk, clan, alleen
    clanleiders, vriend/neutraal/vijand en in oorlog met jou. Bovenaan de aantallen. Op de telefoon
    kaarten in plaats van kolommen.
  - grootte: een paar honderd lords van elk ~150 bytes, dus 30 tot 60 kB per upload. De
    sessiesamenvatting neemt de tabel niet mee, alleen de laatste stand.
- **Rijk-tab, beleid:** de mod stuurt per beleid de vaste id, naam, beschrijving en de
  bijeffecten (tekst uit het spel), voor actief beleid én voor beleid dat je kunt voorstellen. De
  site beoordeelt elk beleid voor jouw positie: goed, slecht of neutraal, met één zin waarom.
  - De beoordeling hangt af van je rol: vorst, vazal, huurling of geen rijk. Die komt uit de data.
  - Het oordeel komt uit een tabel in de site per vaste beleid-id. Die tabel is met de hand
    geschreven uit de effecten in het spel, voor alle beleidsregels van 1.5.7 en War Sails.
  - Een onbekend beleid (uit een mod) krijgt geen oordeel, alleen de tekst uit het spel.
- **Positie verbeteren:** dit is de clanadviseur hierboven, met het wereldblok uit stap 2. Op de
  Rijk-tab staan dan drie tot vijf concrete stappen, bijvoorbeeld:
  - welk slecht beleid je kunt laten intrekken en hoeveel invloed dat kost;
  - welke clanleiders in je rijk je moet paaien voor de volgende stemming;
  - hoe ver je bent van de tier voor een eigen rijk.
  Ook hier rekenregels op de data, geen taalmodel.
- Volgorde: eerst financiën en bank (loopt), dan wereldblok, relaties en beleid in de mod, dan
  de dienst, dan de site in één keer.

### Sparren met een AI (5 december)

Mathijs wil op Plans met Claude of ChatGPT over zijn volgende zetten sparren, met al zijn data erbij.
Keuze van de regisseur: een overdracht, geen chat in de site. Twee knoppen zetten een briefing op het
klembord (instructie, notities, Attention, advies van de site, laatste 5 sessies, laatste 30 events,
de snapshot als JSON zonder portret) en openen een nieuw gesprek bij claude.ai of chatgpt.com.
Zonder klembord (http) verschijnt een dialoog om zelf te kopiëren. Code: `site/src/briefing.js`.

- Waarom geen model in de dienst: de API van Claude of OpenAI kost geld per vraag; Workers AI is
  gratis maar geeft met een groot model ruwweg 25 gesprekken per dag voor alle spelers samen, en
  kent Bannerlord slecht. Geen nieuwe route en geen CSP-wijziging.
- Aannames per speler: werkt zonder rijk, fiefs, sessies of notities; namen uit mods gaan als tekst
  mee. Lange lijsten (lords, notables, clans) worden pas boven 40.000 tekens ingekort, eigen rijk en
  rijken in oorlog eerst.
- Later, als het nodig blijkt: een chat in de site via Workers AI, met die daglimiet.

### Tab Companions (5 december)

Op vraag van Mathijs (governor zoeken voor een fief met dalende loyaliteit). Per fief de
loyaliteitsregels uit het spel en de beste kandidaat voor governor (hoogste Steward, uit de clan en
uit `world.wanderers`), en per rol de top 3 uit de clan en de top 3 wanderers. Code:
`site/src/companions.js`, `site/src/views/Companions.jsx`.

Aannames per speler:
- skills matchen op `id`; een oude mod zonder `id` werkt alleen als het spel Engels is, anders lege staat;
- de hoofdheld kan geen governor zijn en staat dus niet bij de kandidaten per fief, wel bij de rollen;
- "same culture" gaat sinds 24 december onder loyaliteit 50 vóór Steward (zie "ronde 2"); hoeveel loyaliteit het
  oplevert staat niet in de data en beloven we dus niet;
- een onbekende skill of cultuur uit een mod wordt als tekst getoond of genegeerd;
- wanderers: de 60 met het hoogste level. Een sterke Steward met een laag level kan buiten de lijst vallen.

### Rijkspolitiek (12 december)

Op vraag van Mathijs bij "Create Faction" (Secession / Abdication, 100 influence): "hoe weet ik of ik
hier een kans heb". Kaart "Kingdom politics" op Realm en een sectie in de briefing, uit `world.clans`.
Code: `site/src/politics.js` (`kingdomPolitics`), `PoliticsCard` in `site/src/views/Realm.jsx`.

De regel ("vriendelijk" = boven `relations.limits.friendAbove`, zonder drempels boven 0):
- **Ruler's side:** de heersende clan, en clans waarvan de leider vriendelijk is met de vorst en de
  vorst hoger heeft dan jou;
- **Could back you:** de leider heeft jou hoger dan de vorst, en is vriendelijk met jou of staat op 0
  of hoger met jou en negatief met de vorst (aangescherpt op 12 december na toetsing aan het spel van Mathijs:
  leiders als +7 / -46 vielen eerst onder Undecided);
- **Undecided:** de rest, ook bij een gelijke stand of een ontbrekende relatie.
- Voor de vorst een spiegelbeeld op één getal: Loyal (boven de vriend-drempel), Against you (onder de
  vijand-drempel), Wavering (ertussen of onbekend).

Aannames per speler:
- het rijk komt uit `clan.kingdomId`, anders uit de eigen rij (`isPlayer`) in `world.clans`; zonder
  `world`-blok (oude mod), zonder rijk of zonder andere clans in het rijk is er geen kaart en geen sectie;
- een rijk uit een mod werkt gewoon: alles gaat op `kingdomId`, de naam is alleen tekst;
- de heersende clan herkennen we aan de naam (`world.kingdoms[].rulingClan`), anders aan de leider
  gelijk aan `rulerName`; twee clans met dezelfde naam (mods) kunnen dat verwarren;
- huurlingen (`isMercenary`) staan apart en tellen niet mee in de sommen. Of ze in het spel meedoen
  aan zo'n factie weten we niet, dus de site zegt alleen "mercenary";
- de regels van het factiesysteem staan niet in de 1.5.7-referentiebestanden (vermoedelijk een
  nieuwere versie of een mod) en niet in de data. Daarom geen voorspelling, en de kaart zegt dat;
- `world.clans` heeft hooguit 200 clans, sterkste eerst: een heel zwakke eigen clan kan ontbreken,
  dan staan tier uit `clan.tier` en sterkte als streepje;
- de kaart staat er ook voor een huurling-speler (in een rijk, niet de vorst); of een huurling een
  factie mag beginnen weten we niet.

### Clans werven (21 december)

Wens van Mathijs: "als king zien welke clans ik kan inviten, wie ik moet spreken en waar die volgens
de laatst bekende data is". Kaart "Clans to invite" op Realm (onder Kingdom politics) en een sectie
in de briefing, uit `world.clans` en `world.kingdoms`. Code: `site/src/recruit.js`
(`recruitTargets`), `RecruitCard` in `site/src/views/Realm.jsx`, `recruitSection` in
`site/src/briefing.js`. Demo: `?demo=ruler` (de gewone demo, met de speler als vorst; de demonoot
linkt ernaar).

De regel:
- alleen als `playerRole` `ruler` is en er een `world`-blok is;
- kandidaten: elke clan uit `world.clans` behalve de eigen clan, clans in je eigen rijk (ook huurlingen
  in jouw dienst) en de heersende clan van een ander rijk;
- groepen: **No kingdom** (geen `kingdomId`), **Mercenaries** (`isMercenary` of `isMinorFaction`, in
  dienst van een ander rijk), **Vassals of other kingdoms** (de rest);
- volgorde: eerst de clans met `leaderCanDefect` `true` (de controle van het spel, zie hieronder),
  dan de hoogste relatie van de leider met jou (onbekend onderaan), dan sterkte;
- per clan: rijk, tier, aantal fiefs (een clan die overloopt neemt ze mee; 0 staat er ook, onbekend valt weg), sterkte, leider (met trekken uit `relations.lords` op naam), relatie met jou,
  bij een vazal de relatie met zijn eigen vorst, oorlog met jouw rijk (uit `wars` van beide rijken),
  plek (`leaderSettlement`) en gevangen (`leaderIsPrisoner`);
- voor mod 0.10.2 geen eigen drempels: de voorwaarden van het gesprek in het spel (goud, relatie) staan dan niet in de
  data. De kaart zegt in één regel dat het een gesorteerde lijst is, geen belofte. Vanaf 0.10.2 is de prijs bekend, zie onderaan.

Aannames per speler:
- het eigen rijk komt uit `clan.kingdomId`, anders de eigen rij in `world.clans`, anders de naam van
  het rijk in `world.kingdoms`; zonder rijk geen kaart;
- een rijk uit een mod werkt gewoon: alles gaat op `kingdomId`, de naam is alleen tekst. Heeft dat rijk
  geen rij in `world.kingdoms`, dan kent de site zijn vorst en oorlogen niet: de heersende clan valt
  dan niet weg en de oorlogsmarkering ontbreekt;
- de heersende clan herkennen we aan `rulingClan`, anders aan de leider gelijk aan `rulerName`;
  dezelfde beperking bij dubbele namen als bij Kingdom politics;
- de mod stuurt minor factions zonder rijk niet mee (`WorldClans`), dus No kingdom is meestal klein
  of leeg; lege groepen staan er niet;
- `leaderSettlement` is de "last seen near" van de encyclopedie op het moment van de upload, geen
  live positie. Een oude mod (voor 0.6.0) stuurt het niet: dan een streepje en één regel dat een
  nieuwere mod de plek meestuurt. `leaderIsPrisoner` komt alleen mee als het waar is;
- `world.clans` heeft hooguit 200 clans, sterkste eerst: een heel zwakke clan kan ontbreken;
- `leaderCanDefect` (mod 0.6.0) is het antwoord van `DefectionModel.CanHeroDefectToFaction(leider,
  jouw rijk)`. Wat het model controleert weten we niet; de site toont het als "Game check: can switch
  to you" of "Game check: cannot switch now" onder de leider, in gewone tekstkleur (geen groen: het
  is geen belofte), met één regel uitleg boven de lijst: de eigen controle van het spel, geen garantie
  dat de leider ja zegt (prijs en overtuigen komen in het gesprek). Een mod die een eigen
  `DefectionModel` zet, verandert dit antwoord; de site neemt het zoals het komt. `false` en
  ontbrekend tellen voor de volgorde gelijk. Een oude mod stuurt het niet: geen regel, geen uitleg en
  de volgorde van vroeger. Bij huurlingen (groep Mercenaries) geeft het spel altijd `false`:
  die huur je in een ander gesprek, ze lopen niet over. Daar dus geen game check en geen invloed op de
  volgorde, maar bij de groepskop (kaart en briefing) "Mercenaries are hired in conversation, not
  persuaded to switch.";
- `relations.lords[].settlement` (mod 0.6.0): de plek waar de heer het laatst gezien is, zelfde regel
  als `leaderSettlement`. Kolom "Last seen" in de relatietabel op Realm (vanaf 1200 breed, na
  Kingdom, sorteerbaar; de tabel krijgt dan smallere marges zodat hij op 1366 past), daaronder en
  op de telefoon als "seen near X" bij de heer, en in de tooltip van de naam. Ook een kolom in de
  Markdown-tabel (Copy table; in de briefing sinds 22 december als @plek bij de heer). Alleen als minstens één heer een plek heeft: een oude mod
  geeft geen lege kolom. Het zoekveld van de tabel zoekt ook op die plek ("wie zit er bij X"), net als
  op naam en clan, zonder tweede veld; de placeholder wordt dan "Search name, clan or place". Een
  oude mod houdt "Search name or clan";
- briefing: per groep hooguit 15 regels (de eerste in dezelfde volgorde), met de controle van het
  spel samen onder 9.000 tekens.

## Prijzen per stad (Poort A, 12 december): ja

Het spel houdt zelf bij welke prijzen de speler kent: trade rumors, dezelfde lijst als de tooltip
"Trade rumors" in het inventarisscherm. Lezen via `Campaign.GetCampaignBehavior<ITradeRumorCampaignBehavior>().TradeRumors`
(1.5.7): per rumor `Settlement`, `ItemCategory` (een ItemObject), `BuyPrice`, `SellPrice`, `RumorEndTime`.
Alleen via de interface typen: de methoden die iets veranderen zitten op de concrete klasse. Kopiëren
op de game-thread in `SnapshotBuilder`; geen modelberekening. `Town.GetItemPrice` valt af (alle
steden = meer dan de speler weet).

Contract (optioneel, `schema: 1`): `world.trade = { items: [{id, name}], towns: [{id, name, goods: [{item, buy, sell, until}]}] }`.
Alleen `IsTradeGood`, verlopen rumors weg, per stad en goed de nieuwste, hooguit 60 steden en 40
goederen per stad. Realistisch 15-25 kB, slechtst 100 kB; zit in `world`, dus alleen de nieuwste sessie.
De dienst moet `trade` in `cleanWorld` doorlaten.

Site, kleinste vorm: één tabel per goed met goedkoopste koopstad, duurste verkoopstad, marge en hoe
lang de info nog geldt; alleen goederen met twee of meer steden; in de briefing de top 10 marges.

Aannames site (13 december, tab Trade en karaktertrekken): per speler verschillen de steden, goederen, prijzen en
de taal van de namen; alles komt als tekst uit de upload. Een goed zonder naam in `items` toont zijn id als tekst,
een stad zonder naam valt weg, verlopen of onzinnige prijzen vallen weg, en de marge telt alleen tussen twee
verschillende steden. Zonder `trade` (oude mod) een lege staat; de tab staat er voor iedereen. Trekken: alleen de
vijf bekende sleutels (Honor, Mercy, Valor, Generosity, Calculating), een onbekende sleutel uit een mod valt weg;
zonder trekken geen kolom en geen regel. De leider van een clan in Kingdom politics wordt op naam gevonden in
`relations.lords`; bij twee heren met dezelfde naam telt de eerste.

Na te kijken op herman (`dump_il.ps1`): of binnengaan van een stad rumors maakt, welke `rumorLife`
het spel gebruikt, en of het blok klopt met de tooltip in het spel. Bouwen als alpha `a0.3.0` na de
test van 0.2.0 (backlog punt 5).

### Handelsroute (13 december, kaart "Your route" en briefing)

Op verzoek van Mathijs ("bepaal een route op wat ik heb"). Per speler verschillen goud, loon,
capaciteit, cargo, positie, snelheid, steden en wie in oorlog is; alles komt uit de upload. Budget =
goud − 7 × `party.wage`, nooit onder 0; vrije ruimte = `capacity − weight`. Wat onbekend is, beperkt
niet en staat in de noot. Hooguit 3 etappes, gretig, score = winst / hemelsbrede afstand (huidige
positie → A + A → B); zonder positie van de party alleen A → B; kaartstand vanaf twee steden met x/y,
en een stad zonder positie doet dan niet mee; zonder kaart score = winst. Per goed hooguit 20; zonder
gewicht telt een goed als 1. Een goed dat in een stad al gekocht of verkocht is, doet daar later niet
meer mee. Een etappe moet iets kopen; alleen cargo verkopen is in etappe 1 de terugval. Cargo gaat naar
A of B, waar hij meer opbrengt (gelijk: A), voor de volle verkoopprijs; verkocht in A geeft vóór het
kopen goud en ruimte vrij. Reistijd = afstand / (speed × 24) dagen; een prijs die vóór de geschatte
aankomst verloopt, telt niet. Een stad met `hostile` valt weg, ook uit "Best trades". Zonder `trade`
(oude mod) een lege staat.

Na te kijken bij de eerste echte upload: klopt `speed × 24` met de reisdagen in het spel, is
hemelsbreed te grof (zee bij de Nords), en is 20 per goed te krap bij een groot budget (de route
gebruikt dan maar een klein deel van het goud). Pas daarna bijstellen, niet vooraf.

## Backlog (bijgewerkt 15 december)

**Vervangen op 28 december door `docs/roadmap.md`.** Wat hieronder staat is de stand van toen.

Volgorde gekozen door de regisseur. **M** = Mathijs moet iets doen, de rest doet de regisseur met de agents.

Gedaan sinds 12 december:
- 0.2.1 getest op herman (upload 15 december: wanderers, `loyaltyWhy`, skill-id's komen binnen).
- Alpha's `a0.3.0` (trade, route, traits), `a0.4.0` (uitleg per fief, rekruten, warStatus, `minInterval`)
  en `a0.5.0` (huwelijk, gevangen lords, quests, toernooien, dorpen, werkplaatsen); daarmee 5, 7 en
  9a tot en met 9e uit de vorige backlog.
- Upload met gzip, dienst met `MAX_RAW` 512 kB en `MAX_GZIP` 160 kB, uitgerold 15 december.
- Releases via de knop Run workflow (build mod) en het updatescript op herman; eerste releases
  `a0.5.0` en `a0.5.1` op 15 december.

Nu:
1. **M** `a0.5.1` spelen via de snelkoppeling "Bannerlord + BannerSnort". Daarna leest de regisseur de
   upload na: grootte, alle nieuwe blokken, `bannersnort.log`, CPU-tijd in het Cloudflare-dashboard.
2. Betere waarschuwingen en advies op data die er al is (oud punt 8; loopt).
3. **M** Enforce HTTPS in GitHub (Settings → Pages). Inloggen en het klembord hangen hieraan.
4. **M** Portret in het spel testen; daarna staat `Portrait` standaard op `true`.

Bankrente (16 december): de site schat de rente van Simple Bank uit de dagpunten (mediaan van de laatste
5 schone dagstappen, `bankInterest` in `site/src/model.js`); op de upload van 15 december 0,24% per dag,
≈ +7.860. Of de voet vast is of per schijf werkt, zoekt een lokale sessie op herman uit in `SimpleBank.dll`;
pas als de voet zuiver leesbaar is, stuurt de mod hem mee.

Na de eerste upload van `a0.5.1`: drempels van de route bijstellen (20 per goed, hemelsbreed,
`speed × 24`), en wat niet werkt eerst repareren voordat er data bijkomt.

Vóór de Workshop (fase 6, één blok):
5. Privacytekst in de Workshop-beschrijving, de vraag in het spel ook in het Nederlands.
6. Meldpunt voor misbruik en een pagina kunnen blokkeren.
7. Opslaglimiet van D1 nakijken en de remmen erop afstemmen.
8. Token ook in de dienst intrekken bij uitloggen.
9. Workshop-regels van TaleWorlds en Steam nakijken.
10. Zip-bom in productie meten (rooktest uit de veiligheidsreview van 15 december); zo nodig de
    paginacode in een header zodat de dienst de sleutel controleert vóór het uitpakken.
11. `MAX_PAGES` openzetten, als laatste stap.

Geparkeerd (YAGNI tot er vraag naar is):
- Deellinks in de site (de dienst kan het al).
- Kaart met posities: de site is klaar (zie "Kaart (24 december)"). De War-kaart wacht op de eerste upload van mod
  `0.8.0` met `world.places`.
- Schepen buiten de hoofdparty.
- Nieuwe beelden en looks (alleen op de Mac of herman).
- Zelf hosten, versleuteling aan de kant van de speler.

## Waarschuwingen en advies (15 december, backlogpunt 8)

Drempels en aannames, per speler uit de data, niets uit het spel van Adwa:
- Loyalty: onder 25 urgent; dalend en onder 50 alleen een waarschuwing als het huidige tempo de 25
  binnen 30 dagen haalt. Advies: laagste fief, grootste minpost (`explain.loyalty`, anders
  `loyaltyWhy`; posten met "drift" tellen niet), bij Owner Culture een vrij clanlid van de cultuur
  van de fief, en de grootste pluspost die een fief van hetzelfde type wel heeft.
- Kas: kosten = `-finance.expenses`, anders `party.wage`; goud zonder bank. Urgent als een negatief
  saldo het goud binnen 7 dagen opmaakt; waarschuwing onder 7 dagen kosten bij negatief of onbekend saldo.
- Oorlog: overtroefd = minstens 2 vijanden met bekende sterkte, samen sterker dan het eigen rijk (één
  melding). Vorst en vazal krijgen "vrede met de sterkste", iedereen met een rijk "target de zwakste
  met fiefs".
- Parties: vrije slots, positief saldo en goud+bank ≥ 30 dagen kosten; hooguit 3 vrije clanleden
  genoemd, anders hoeveel companions erbij kunnen.
- Route: alleen als de winst ≥ 7 dagen partyloon. Toernooi: hier, of binnen 2 dagen hemelsbreed.
- Relatie van de vorst met jou staat op Kingdom politics en in de briefing, niet als advies.
- Hooguit 6 adviezen, vaste volgorde van belang (gevangen clanlid, besluiten, loyalty, oorlog,
  parties, beleid, clans, route, toernooi, huwelijk, werkplaats, eigen rijk, beleid voorstellen).
- Dalende relaties kunnen niet: relaties staan alleen in de nieuwste sessie en er zijn geen
  relatie-events.

## Tour en War targets (22 december)

Drie dingen op Realm en in de briefing, alleen voor een vorst (`playerRole` `ruler`). Demo: `?demo=ruler`.
Mod 0.7.0 stuurt daarvoor per clan in `world.clans`, alles optioneel: `leaderMet`, `seat`, `x`, `y`
(positie van de laatst bekende plek van de leider, anders van de zetel).

- **Plek bij onbekende leiders** (`whereText` in `site/src/recruit.js`): gevangen gaat voor, dan "Last
  seen near X", dan "Try X (clan seat)". Bij `leaderMet` `false` komt "not met yet" erachter.
- **Recruiting tour** (`site/src/tour.js`, `RecruitTour.jsx`): de 5 hoogste relaties uit Clans to
  invite met een positie en een plek met naam, relatie boven 0, niet gevangen, rijk niet in oorlog met
  jou, en bij vazallen `leaderCanDefect` niet `false`. Daarna telkens de dichtstbijzijnde volgende stop
  vanaf `party.x`/`party.y`. Afstand en reistijd komen uit `route.js` (hemelsbreed, speed × 24). Geen blok bij
  minder dan 2 stops of zonder eigen positie.
- **War targets** (`site/src/wartargets.js`, `WarTargets.jsx`): elk ander rijk uit `world.kingdoms` met
  sterkte (ook als percentage van je eigen rijk), fiefs, oorlog met jou, de huidige vijanden met hun
  gezamenlijke sterkte (jij telt niet mee) en de lopende tribute uit `warStatusView`. Volgorde: rijken met
  fiefs eerst, dan de laagste sterkte. Geen score: sterkte is geen voorspelling en bondgenootschappen
  staan niet in de data; de kaart zegt dat.

Aannames per speler:
- mod-rijken werken gewoon: alles gaat op id, de naam is alleen tekst. Een vijand zonder rij in
  `world.kingdoms` telt als "1 unknown kingdom", zonder id in beeld, en de sterkte wordt "at least";
- een clan in een rijk zonder rij in `world.kingdoms`: de site kent die oorlog alleen als hij in `wars`
  van je eigen rijk staat; anders kan de clan toch in de tour komen;
- een oorlog telt als hij in `wars` van een van beide rijken staat, of in `warStatus`;
- oude mod: zonder `x`/`y` geen tour, zonder `seat` en `leaderMet` de plek zoals voorheen, zonder
  `world.kingdoms` geen War targets, zonder `warStatus` geen tribute;
- onbekende relatie: niet in de tour. Onbekende snelheid: afstand in plaats van dagen. Onbekende sterkte:
  een streepje, onderaan zijn groep. Onbekend aantal fiefs telt als geen fiefs voor de volgorde;
- `peaceDays` staat er alleen bij een rijk met lopende tribute: `warStatusView` laat de andere vredes weg.
  Hoe tribute precies stopt bij een oorlogsverklaring is niet nagekeken in het spel; de kaart noemt het
  daarom "at risk";
- de tour is een momentopname van de upload: heren reizen rond. De dichtstbijzijnde stop eerst is niet altijd
  de kortste route in totaal.

## Realm in onderdelen (22 december)

Klacht van Mathijs: Realm scrollde te lang (met zijn upload 15.068 px op 1366 en 31.501 px op 390). Nu staat er
steeds één onderdeel in beeld:

| Onderdeel | Inhoud | 1366×768 | 390×844 |
|---|---|---|---|
| Overview | advies, rijk, besluiten, oorlogen | 1.218 px (1,6 scherm) | 1.935 px (2,3) |
| War | oorlogsstand, War targets, oorlogen elders, gevangenen | 1.991 px (2,6) | 2.900 px (3,4) |
| Clans | Clans to invite, tour, Kingdom politics, clans per rijk | 2.331 px (3,0) | 4.058 px (4,8) |
| People | relaties, huwelijk, notabelen, quests | 1.949 px (2,5) | 3.494 px (4,1) |
| Policies | wat geldt en wat de site aanraadt | 1.382 px (1,8) | 2.957 px (3,5) |

Zijn upload heeft nog geen posities (mod 0.7.0). Met nagemaakte posities komt de tour erbij: Clans wordt dan
2.697 px (3,5) en 4.773 px (5,7).

- **`components/Sections.jsx`**: de schakelaar, ook voor andere tabs. Hij plakt onder de kopbalk (niet op een scherm
  lager dan 480 px) en onthoudt de keuze per tab zolang de pagina open is. Filters en opengeklapte lijsten in
  een onderdeel beginnen opnieuw als je wisselt.
- **`components/ShowAll.jsx`**: de eerste rijen en "Show all N" / "Show less"; nooit een knop bij vijf rijen of
  minder. Standaard 8 rijen; Clans to invite 5 en Kingdom politics 4 per groep, anders werd Clans te hoog. De
  relatiekaarten op de telefoon gaan per 50 verder: 600 tegelijk is daar traag.
- Op de telefoon hebben notabelen en clans per rijk geen eigen scrollvak meer.
- Policies toont dezelfde twee groepen als voorheen (`policyView`). Beleid dat niet geldt en niet wordt
  aangeraden stond nooit op de kaart en staat er nog steeds niet op.

Aannames per speler: een onderdeel verschijnt alleen als de data ervoor er is. Zonder rijk vallen de kaarten over je
rijk weg, een oude mod houdt soms alleen Overview over; bij één onderdeel is er geen schakelaar.

## Trade in onderdelen (22 december)

De tab Trade was met de echte upload 11.956 pixels hoog op 1366×768 en 21.238 op 390×844. Hij heeft nu dezelfde
schakelaar als Realm (`Sections.jsx`), en lange tabellen staan achter "Show all" (`ShowAll.jsx`). Hoogte met de
echte upload, zoals hij opent:

| Onderdeel | Wat | 1366×768 | 390×844 |
|---|---|---|---|
| Route | per etappe wat je koopt en verkoopt | 1.696 px (2,2 scherm) | 2.833 px (3,4) |
| Goods | per goed de beste koop en verkoop | 884 px (1,2) | 1.470 px (1,7) |
| Towns | toernooien, dorpen en werkplaatsen | 1.988 px (2,6) | 2.574 px (3,0) |

- **Route:** één rij per goed in "Buy at A, sell at B", met de winst; je eigen lading per stad in een aparte tabel.
  Alleen etappe 1 staat open. De som in elke tabelkop telt op tot de winst van de etappe. `route.js` is niet
  gewijzigd: inkoop en verkoop horen bij elkaar op volgorde, niet op naam (mods kunnen dubbele namen hebben).
- **Towns:** één rij per stad, een klik opent de dorpen en werkplaatsen. "For sale" is een kolom met een aantal,
  geen label: in de echte upload staat in elke stad iets te koop.
- **ShowAll** toont geen knop als er maar één rij achter zou zitten; dat geldt ook voor Realm.
- **Realm, People:** de relatietabel opent per 50 rijen in zijn scrollvak. Het onderdeel staat op 1366 na ±0,2 s in
  beeld in plaats van ±1,1 s. Zoeken, sorteren, filters en "Copy table" gaan nog over alle heren.
- **Focus:** knoppen, chips en sorteerkoppen krijgen op de hele site een zichtbare rand bij toetsenbordfocus.

Aannames per speler: zonder handelsdata (oude mod) staat er alleen de lege routekaart, zonder schakelaar; Towns
verschijnt alleen met toernooien of steden in de upload. Bij één etappe valt er niets in te klappen, bij vijf steden
of goederen of minder zijn er geen zoekveld, filters of sortering. Zonder kaartposities vallen de reistijden weg.

## Now in onderdelen (22 december)

De tab Now was met de echte upload 4.556 pixels hoog op 1366×768 (5,9 schermen) en 7.535 op 390×844 (8,9). De
sfeerband blijft bovenaan; daaronder staat dezelfde schakelaar als op Realm en Trade. Hoogte van de hele pagina met
de echte upload, zoals een onderdeel opent:

| Onderdeel | Wat | 1366×768 | 390×844 |
|---|---|---|---|
| Overview | meldingen, kerncijfers, fiefs, notabelen waar je bent, quests, clan | 1.884 px (2,5 scherm) | 2.805 px (3,3) |
| Money | goud, dagtotaal met opbouw, werkplaatsen, karavanen | 1.550 px (2,0) | 2.244 px (2,7) |
| People | clanleden, op een breed scherm in twee kolommen | 1.169 px (1,5) | 1.769 px (2,1) |
| Party | party en vloot | 1.282 px (1,7) | 1.950 px (2,3) |

- **Kaarten** zijn zo hoog als hun inhoud. De clankaart toont alleen parties, companions, fiefs en oorlogen; de rest
  staat al in de sfeerband, de kopbalk of de kerncijfers. Zonder tier in de upload blijft roem in de clankaart staan.
- **Vloot:** een tabel met de conditie als getal. Onder 50% (de drempel die er al was) staat het schip vooraan, met een
  balk. Daarna het vlaggenschip, dan de rest. Fiefs en schepen: de eerste 8, de rest achter "Show all".
- **Rolzin** (`kingdomLine` in `model.js`): "ruler of", "vassal of" of "mercenary for". Stuurt een oude mod niet of je
  vorst bent, dan staat er alleen de naam van het rijk.

Aannames per speler: Money, People en Party verschijnen alleen met data ervoor. Alleen goud in de buidel is niet genoeg
voor Money, want dat staat al bij de kerncijfers. Zonder War Sails vult de party de volle breedte.

## Kleine overgangen (22 december)

Details van een lid of fief schuiven op de telefoon van onderen in beeld en houden hun inhoud tot ze weg zijn; "Copy
table" toont twee seconden "Copied" in de knop zelf; de eerste pagina na het laden en het beeld op de inlogpagina
faden in. Tabs, sorteren en filteren blijven direct. Bij minder beweging schuift er niets. De knoppen op Plans tonen
geen "Copied": ze openen meteen een nieuw tabblad.

## Desktop en telefoon als twee ontwerpen, ronde 1 (22 december)

Wens van Mathijs: "'t is niet per se inkorten, 't is vooral hoe doe je goed desktop en mobile design". Desktop is
het tweede scherm naast het spel: overzicht en vergelijken. De telefoon beantwoordt één vraag per keer: wat gaat mis,
waar moet ik heen. Ronde 1 is Now, Realm Overview, de schil en de navigatie.

**Keuzes**

- **Vers houden** (`site/src/refresh.js`): elke 2 minuten `/v1/state` zolang het venster in beeld is, en bij terugkeer
  als de laatste ophaal ouder is dan 60 s. Alleen bij een nieuwere `lastUploadAt` volgt `/v1/sessions` en wordt alles
  in één keer verwerkt. Fouten zijn stil; na 429 of 503 blijft het 10 minuten stil. De kopbalk toont hoe oud de
  upload is.
- **Meldingen zijn ingangen:** governor en loyaliteit naar het leengoed op Companions, voedsel, veiligheid en beleg
  naar de fiefdialoog, een gevangene naar zijn dialoog, party en geld naar het onderdeel op Now, sterkere vijanden naar
  Wars op Realm. "Nothing being built" en een aflopende quest blijven tekst: de site heeft daar geen antwoord op.
  Meldingen over één leengoed staan op Now in één regel; briefing en Plans houden de losse lijst.
- **Next steps** onder de meldingen: de bovenste drie adviezen die niet over een al gemeld leengoed gaan. Zonder
  nummers, want die zouden afwijken van de nummers op Realm.
- **Desktop:** inhoud tot 1640 px, vanaf 1400 px een zijkolom van 320 px (vanaf 1800: 360). De volgorde in de code is
  die van de telefoon en het toetsenbord. Onder 1400 px staan de kaarten van de zijkolom naast elkaar onder de rest.
- **Telefoon:** kop van 56 px, navigatie Now, Realm, Trade, Plans, More, en per leengoed één rij.
- **Sfeerband:** 96 px, telefoon 72 px. Cultuur en traits staan bij de held op Family.
- **Goud** is overal buidel plus bank, met de buidel eronder; zonder bank alleen de buidel. Sessions en History
  zeggen "in purse" waar het getal alleen de buidel is.

**Verzoeken op het gratis plan** (berekend, niet op de live dienst gemeten)

- Zonder nieuwe uploads: hooguit 30 `/v1/state` per uur per zichtbaar venster.
- Tijdens het spelen, met steeds een nieuwe upload: ook hooguit 30 `/v1/sessions`, samen 60 per uur.
- Daar komen preflights bij (de browser onthoudt ze, Chrome hooguit 2 uur) en een extra ophaal bij terugkeer naar het
  venster na meer dan 60 s.
- 100.000 verzoeken per dag is dan ruim 1.600 uur zichtbaar venster per dag, voor alle spelers samen en zonder de
  uploads van de mod. In D1 gaat het om ongeveer 1.300 gelezen rijen per uur, van 5 miljoen per dag.
- Is het daglimiet van Cloudflare op, dan kan het antwoord zonder CORS-headers komen. De site ziet dan een netwerkfout
  en probeert het na 2 minuten weer, niet na 10.

**Aannames per speler**

- Geen leengoederen, rijk, oorlogen, besluiten of tribute: die kaart of regel valt weg, of zegt het in één zin.
- Geen bank (oude mod): alleen de buidel, zonder subregel. Geen veld `governor`: een streepje, geen "No governor".
- Ontbreekt een onderdeel (oude mod), dan is een melding daarheen gewone tekst (`site/src/parts.js`).
- Veel dringende meldingen: die staan allemaal in beeld, dus dan schuift Fiefs op 1440x900 onder de rand.
- Lange namen breken af in tabellen en worden in de sfeerband afgekapt.
- Verdwijnt een lid of leengoed uit een nieuwe upload terwijl zijn dialoog open is, dan blijft de oude stand staan.

## Desktop en telefoon als twee ontwerpen, ronde 2 (24 december)

Dezelfde gedachte op Companions, Realm War, Clans en People, en Now People. De telefoon krijgt extra aandacht.

**Governor per leengoed** (`governorPlan` in `site/src/companions.js`, één functie voor Now, Realm, Plans, de briefing
en Companions, dus overal dezelfde naam)

1. Fiefs zonder governor eerst, daarbinnen laagste loyaliteit eerst; daarna fiefs met een governor die in de problemen
   zitten (loyaliteit onder 25, of onder 50 en dalend: dezelfde grens als de melding op Now).
2. Iedereen wordt hooguit één keer voorgesteld, ook een wanderer. Nooit de speler zelf, een kind, een gevangene of
   iemand die al een fief bestuurt.
3. Onder loyaliteit 50 gaat de cultuur van het fief voor. Daarna gaan vrije mensen voor op wie een party of karavaan
   leidt, en dan telt Steward. De reden staat erbij: "same culture", "best free Steward" of "best Steward available".
4. Een fief met governor krijgt alleen een voorstel als het in de problemen zit en de kandidaat duidelijk beter is:
   vrij en minstens 50 Steward meer, of van de cultuur van het fief terwijl de governor dat niet is.
5. De site noemt geen loyaliteitswinst: die staat niet in de data.

**Overige keuzes**

- **Companions:** desktop een tabel met uitklapbare rijen, telefoon één regel per fief met alleen het slechtste
  probleemfief open. Een melding klapt het fief open en zet de focus erop. Rollen: op de telefoon één tegelijk.
- **War:** telefoon per oorlog een blok met jij / zij. Vredes met tribute zijn een eigen kaart. Lege kaarten vallen weg.
- **Clans:** de tour staat voorop, vanaf 1400 px in de zijkolom. Op de telefoon staat de controle van het spel er alleen
  als een leider niet kan overstappen; op desktop als kolom.
- **People:** telefoon zoekveld plus filterlade van onderen. Filters werken meteen; zoeken en sorteren tellen niet mee
  in het aantal. Kopiëren alleen vanaf 600 px. Getrouwd: geen kaart Marriage; "Married to ..." staat op Family.
- **Now People:** vanaf 1400 px lijst met details ernaast, daaronder de dialoog.
- **Onderdelen:** de schuifpijltjes van MUI zijn weg. Past de schakelaar niet, dan vervaagt de rand met een pijltje en
  schuift het gekozen onderdeel in beeld.

**Aannames per speler**

- Geen skills in de upload: dan alleen een voorstel op cultuur, of geen voorstel. Geen `governor` (oude mod): onbekend,
  dus een streepje en geen voorstel. Geen cultuur bij fief of lid: alleen Steward telt.
- Minder kandidaten dan fiefs: het fief met de laagste loyaliteit krijgt er een, de rest zegt dat er niemand vrij is.
- Dubbele namen (mods): `governorOf` bij het lid bepaalt wie bezet is. Ontbreekt dat veld (oude mod), dan telt iedereen
  met de naam van de governor als bezet.
- De tabel Relations past vanaf 600 px in zijn kader. Lange namen van heren breken af; clan, rijk en plek worden afgekapt
  en staan voluit in de tooltip van de naam.
- Het partyadvies ("Free to lead one") kijkt niet naar het voorstel voor een fief en kan dus dezelfde persoon noemen.

## Kaart (24 december)

Een kaart die op de telefoon antwoord geeft op "waar moet ik heen?" en op desktop op "hoe ligt het rijk erbij?". Zelf
getekend in SVG (`site/src/components/PlaceMap.jsx`), zonder beeld van TaleWorlds en zonder nieuwe afhankelijkheid.
`places.js` voegt de plekken samen en bepaalt van wie ze zijn, `mapview.js` rekent op pixels. Beide zijn puur.

- **Bron:** `world.places` (mod 0.8.0). Zonder dat blok: de steden uit `world.trade.towns` plus de plekken bij
  `world.clans`, elk één keer op id of naam.
- **Recruiting tour en Your route:** jij, de genummerde stops en de lijn ertussen, uitgesneden op de route. De nummers zijn
  die van de lijst; bij de handelsroute staat "stop 1" nu ook in de etappe. Stops op dezelfde plek, of te dicht op elkaar
  voor losse nummers, delen één marker. De tour noemt per stop de windstreek vanaf de vorige.
- **Towns and castles** (Realm, War): alleen met `world.places` waarin rijken staan. Vier soorten: van jou (gevuld met een
  rand eromheen), je rijk (gevuld), in oorlog met jou (open met een dikke rand), overig (klein). Stad rond, kasteel vierkant.
- **Aanwijzen:** naam, clan en rijk staan op een vaste regel onder de kaart. Een tik kiest de dichtstbijzijnde plek binnen
  44 px, een muis binnen 20 px.
- **Toetsenbord:** de kaart is één keuzelijst (`listbox`) met één tabstop. Een pijltje gaat naar de dichtstbijzijnde plek in die
  richting, te beginnen bij je eigen plek het dichtst bij je party. Zo volgt de toets wat je ziet, en een schermlezer
  leest per plek naam, clan, rijk en soort voor.
- **Namen** vallen weg als ze elkaar of een marker zouden raken; jij en de stops gaan voor. De breedte is een ruime
  schatting. Tekst is minstens 11 px en schaalt niet mee.
- **Briefing:** `world.places` gaat er niet in.
- **Partyadvies:** "Free to lead one" slaat over wie al het voorstel voor een governor is, en telt dan meer companions om te
  werven. Dit vervangt de laatste aanname van ronde 2 hierboven.

**Aannames per speler**

- y loopt in het spel omhoog, dus noord staat boven. Getest met rekenwerk, nog niet naast de kaart in het spel gelegd.
- Afstanden zijn rechte lijnen: de kaart kent geen water, bergen of wegen, en zegt dat.
- Een rijk dat niet in `world.kingdoms` staat (mod) heet "unknown kingdom"; een plek zonder rijk "no kingdom". Beide vallen onder
  overig, tenzij de oorlog uit de data blijkt.
- Een huurling ziet het rijk waarvoor hij vecht als "Your kingdom". Zonder rijk valt die soort weg.
- Geen eigen positie: de handelsroute begint bij stop 1; de tour is er dan niet, zoals voorheen. Een party buiten het gebied
  van de steden en kastelen staat niet op de War-kaart.
- De mod stuurt hooguit 250 plekken; op een grotere modkaart ontbreken er dus kastelen.
- Een plek met een absurde coördinaat (kapotte mod) staat niet op de War-kaart en telt daar niet mee: verder buiten de
  middelste helft dan 20 keer de spreiding daarvan (minstens 100), vanaf acht plekken. De route heeft die grens niet: ligt
  een stop van de tour absurd ver, dan vallen de andere stops samen in één marker. De lijst eronder blijft kloppen.

## Ronde 5 (28 december)

Punten 1 tot en met 6 uit `docs/roadmap.md`, alleen in de site.

- **Fief doctor** (`site/src/doctor.js`): voor een leengoed in de problemen of zonder voedsel de stappen op volgorde: wat er mis
  is, wat het per dag kost, de loyaliteit zonder die post en wat je kunt doen. Eén berekening voor Companions, de dialoog van het
  leengoed, het advies en de briefing.
- **Volgorde:** voedsel eerst als de loyaliteit zonder honger stijgt, als honger de grootste post is, of als je aan de andere post
  niets kunt doen. Dat laatste geldt voor cultuur en voor een post die al je leengoederen betalen.
- **Herkennen zonder namen:** dorpen op naam, het garnizoen als -garnizoen/20, de welvaart als -welvaart/40 (klopt op alle zes de
  leengoederen van de echte upload). Honger alleen op trefwoord. De site raadt nooit aan het garnizoen te verkleinen.
- **Cultuur is die van de eigenaar:** in de referentiebestanden van 1.5.7 is alleen een effect van de cultuur van de eigenaar
  gevonden, geen van de governor. Het advies legt dat verband dus niet meer. `governorPlan` zet dezelfde cultuur onder 50
  loyaliteit nog wel voorop; dat is een open keuze.
- **Your vassals** (`site/src/vassals.js`, Realm > Clans, alleen voor de vorst): wie het volgende leengoed toekomt (clantier min
  leengoederen, dan sterkte) en wie kan weglopen (laagste relatie). Een volgorde van de site, geen regel uit het spel; de kaart
  zegt dat. Huurlingen staan apart. De kaart vervangt voor de vorst Kingdom politics, en de lijst per rijk toont dan alleen de
  andere rijken.
- **Meldingen:** leengoederen met alleen dezelfde melding staan samen op één regel, op Now en op Plans. Een leengoed met iets
  ernstigers houdt zijn eigen regel. De briefing houdt elke melding apart. Getypte notities blijven staan als je op Plans een
  melding aantikt.
- **Planlijst** (`site/src/plan.js`, `useNotes.js`): "Add to plan" bij advies, de stappen van de fief doctor, Clans to invite, de tour,
  War targets en Next fief. De lijst is het blok `- [ ]` en `- [x]` onderaan de notities, na een lege regel; het tekstvak toont alles
  erboven. Een regel die er alleen op lijkt of midden in de tekst staat blijft tekst van de speler. De dienst is niet gewijzigd en de
  lijst gaat vanzelf mee in de briefing.
- **Een plan is een momentopname:** een korte zin zonder getallen (daaraan herkent de site hem terug), en na de laatste ` · ` waar
  iemand gezien is en de speldatum. Staat hij open op de lijst, dan zegt de knop "On plan". Is hij af, dan kan hij er opnieuw op.
  Oorzaken waar je niets aan kunt doen (cultuur, een post die al je leengoederen betalen) krijgen geen knop.
- **Twee schermen tegelijk:** vlak voor elk bewaren haalt de site de notities opnieuw op en past alleen de wijziging toe. Typten twee
  schermen in dezelfde regels, dan blijven beide versies staan en zegt de site dat. Wat overblijft: bewaren twee schermen binnen
  dezelfde fractie van een seconde (tussen ophalen en bewaren), dan wint de laatste. Dat sluiten vraagt een versienummer in de dienst.
- **Eén lijst voor de hele pagina**, want de notities gelden voor de hele pagina. Bij meer dan één campagne staat de clan bij elk plan
  en telt een plan van een andere clan niet als "On plan".
- **Welcome back** (`site/src/welcome.js`): vanaf 6 uur na de laatste upload, hooguit vijf regels: leengoederen, oorlog en vrede, familie,
  de slag met de meeste gevallenen, goud (vanaf 1% verschil) en het aantal open plannen. Wat in de sessie heen en weer ging telt één
  keer. Op de telefoon ingeklapt tot twee regels. Wegtikken geldt voor die sessie, per apparaat.
- **Beginscherm:** `manifest.webmanifest` met iconen uit het bestaande embleem, geen service worker. De CSP is niet gewijzigd:
  `manifest-src 'self'` stond er al. De kleuren in het manifest zijn die van de algemene look; `npm run check` bewaakt dat. Op een
  iPhone heeft de app op het beginscherm een eigen opslag, dus daar log je één keer opnieuw in.

**Aannames per speler**

- Spel in een andere taal: de zin over honger valt weg als het woord er niet op lijkt; de cijfers en de volgorde blijven.
- Een mod met een andere factor voor voedsel: de site noemt de post dan met de naam uit het spel.
- Oude mod zonder `explain`: alleen het tekort, het bouwproject en de governor.
- Geen vorst, geen `world.clans` of geen andere clans in het rijk: geen vazallenkaart.
- Een clan zonder bekende tier of leengoederen staat onderaan, zonder plaats in de volgorde.
- Zonder vriend-drempel uit het spel geldt een relatie boven 0 als goed.
- Een plan met een naam die later verandert (nieuwe clanleider, andere clannaam, spel in een andere taal) wordt niet herkend: het
  kan er dan een tweede keer op, met de nieuwe naam.
- Geen speldatum in de upload: het dagnummer, anders niets. Lange namen uit mods worden in een plan afgekapt op 200 tekens.
- Twee campagnes met dezelfde clannaam delen hun plannen; alleen de speldatum laat dan het verschil zien.
- Nieuwe speler met één sessie: Welcome back werkt hetzelfde. Een sessie zonder events en zonder plannen geeft geen kaart; een oude
  mod geeft wat er is. Events zonder naam vallen weg.

## Ronde 6

### Dienst: één route voor de tijdlijn (28 december)

`GET /v1/chronicle?campaign=<id>`, ingelogd. Uitgerold op 28 december. Geen schemawijziging of index.

```json
{"campaign":"c1","sessionLimit":false,"completeFrom":null,"sessions":[
  {"id":"20261203-190500-abc123","startedAt":1797000000,"updatedAt":1797003600,
   "start":{"day":91953,"gold":83130},"end":{"day":91990,"gold":120000},
   "events":[{"type":"war","text":"...","day":91953.6,"date":"Autumn 16, 1094"}],
   "series":[{"day":91953.6,"date":"Autumn 16, 1094","gold":83130}]}
]}
```

- `campaign` zoals `/v1/state`: onbekend geeft `{"empty":true}`, langer dan 80 tekens 400, niet
  meegegeven de campagne van de laatste upload. Anders dan `/v1/state`: leeg (`?campaign=`) zijn de
  sessies zonder campaignId ("Earlier sessions", sleutel `''` in de site), en in het antwoord is
  `campaign` dan `null`.
- Nieuwste sessie eerst, op `startedAt`, zoals `/v1/sessions`. `start` en `end` zijn `pickKey`.
- Boven 1 MiB aan events en dagpunten krijgt een oudere sessie `"omitted":true` zonder `events` en
  `series`, en alle sessies daarvoor ook. `completeFrom` is dan de `startedAt` van de oudste complete.
- `eventsCapped` en `seriesCapped`: de sessie staat op 400, het oudste kan weg zijn.
  `unreadable`: de opslag is kapot; `events` en `series` zijn dan leeg voor wat niet te lezen was.
  De drie velden ontbreken als ze niet gelden.
- `sessionLimit`: de pagina staat op 40 sessies (alle campagnes), oudere kunnen gewist zijn.
- Rem: 60 aanroepen per pagina per uur, daarna 429 met `Retry-After` en `{"error":"..."}`. De site
  haalt de tijdlijn dus niet bij elke verversing op. Reden en kosten: `docs/veiligheid.md`.
- De elementen van `events` en `series` zijn niet opgeschoond: de site behandelt ze als vreemde data.

Aannames per speler: een nieuwe speler heeft één sessie; een oude mod stuurt geen campaignId; events
van mods komen er als tekst in; een lange campagne (meer dan ±25 sessies van normale grootte) past
niet in één antwoord.

Bewust niet: bladeren door oudere sessies (`/v1/session` kan dat al), de route op een deellink, en
`bought`/`sold` uit handelsevents schrappen (scheelt ongeveer een derde van de events; doen als
campagnes in de praktijk tegen de grens lopen).

## Briefing ingekort (22 december)

De briefing van de echte upload ging van 170.450 naar 97.873 tekens, met alle 597 heren, 95 clans, 55 notabelen, 15 leden
en 43 beleidsregels. De winst komt uit herhaling:

- **Heren en clans** (`site/src/briefingClans.js`): per rijk een kop, per clan één regel met wat voor de hele clan geldt,
  daaronder de leden. Wijkt een heer af van zijn clan, dan staat zijn eigen waarde bij hem. "Copy table" op Realm houdt
  de volledige tabel.
- **JSON** (`site/src/briefingJson.js`): lijsten van naam en waarde worden één object, cargo en roster korte rijtjes,
  `false` valt weg (de uitleg zegt: ontbreekt betekent nee of onbekend), getallen op één decimaal (onder 0,1 twee). Wat
  al in een sectie staat, komt niet nog eens terug.
- **Beleid** staat in een eigen sectie, zonder de interne gewichten. **Werkplaatsen** noemen de eigenaar niet meer.

**Vangnet** (`STEPS` in `site/src/briefing.js`): boven 120.000 tekens valt er weg, minst belangrijk eerst, en de briefing
meldt bovenaan wat en hoeveel:

1. verre heren: niet uit het eigen rijk, niet in oorlog, geen clanleider; relatie dicht bij 0 eerst;
2. werkplaatsen per stad, behalve die van de speler;
3. wanderers;
4. de oudste events;
5. namen afkappen op 40 en dan 24 tekens;
6. secties die iets herhalen of uitwerken (handel eerst, fiefs als laatste), dan JSON buiten de eigen clan;
7. pas daarna heren uit het eigen rijk en van vijanden, en als allerlaatste de JSON van de eigen clan.

Past het, dan komt van achteren naar voren terug wat er nog bij kan. Doel, waarschuwingen en de regel van elke clan met
zijn leider vallen nooit weg. In de proef met 600 heren, 200 clans en gewone namen was alleen stap 1 nodig (234 heren);
met 20.000 tekens notities erbij stap 1 tot en met 6. Stap 7 kwam alleen voor bij uploads groter dan de dienst aanneemt.

Aannames per speler:
- relatie, tier, rijk, oorlog en huurling zijn binnen een clan meestal gelijk, maar daar rekent de code niet op;
- koppelen gaat op `clanId`, anders op naam; heren of clans zonder rijk krijgen een eigen groep;
- een oude mod zonder heren of `world.clans` krijgt de sectie niet en houdt vrienden en vijanden in de JSON;
- namen uit mods met tekens als `,` of `;` staan tussen aanhalingstekens;
- het notitieveld en de dienst nemen hooguit 20.000 tekens; die gaan altijd heel mee.

## Mentoren hoofdquest (21 december)

Mod 0.6.1 stuurt optioneel `snapshot.storyHeroes`: `[{ role, name, settlement?, isPrisoner?, isDead? }]`, de pro- en de anti-keizerlijke mentor uit de hoofdquest. De site toont ze onder de questlijst (Now en Plans, "Main quest mentors") en als korte sectie in de briefing (`mentorsView` in `site/src/extras.js`). Aannames:
- het blok ontbreekt in sandbox en bij een oude mod: dan geen regels, ook geen lege kop;
- namen en plaatsen komen uit de data, in de taal van de speler; niets staat vast in de site;
- `role` is alleen een sleutel (`imperial`, `antiImperial`); een onbekende rol (mod, latere versie) geeft alleen de naam;
- volgorde van status: `isDead`, dan `isPrisoner`, dan "Last seen near" `settlement`, anders een streepje (briefing: "whereabouts unknown");
- hooguit 4 regels, alleen entries met een naam; de demo gebruikt verzonnen namen en plaatsen die al in de demo staan.

## Versies: alpha, beta, release (12 december)

Bannerlord kent in `SubModule.xml` zelf de voorvoegsels `a` (alpha), `b` (beta) en `v` (release). Wij gebruiken ze zo:
- **alpha (`a0.3.0`)**: groen in `build mod`, nog nooit in het spel gestart. Alleen van de werkbranch, nooit op `main`.
- **beta (`b0.3.0`)**: Mathijs heeft hem op herman gespeeld en de upload klopt (de regisseur controleert dat in D1). Pas dan naar `main`.
- **release (`v1.0.0`)**: de Workshop-versie.

`SubModule.ModVersion` (zonder voorvoegsel, bv. `0.3.0-alpha`) gaat mee in elke upload als `mod`; zo is per sessie te zien welke build draaide. De site is één versie: hij kan tegen ontbrekende velden.

## Beelden

Codex maakt de beelden via de beeldmaker; de stand staat in `docs/beelden.md`. Het embleem is de
Snort, een everzwijn met een krulsnor in een ronde badge. Daarnaast komen er een voorvertoning
voor de Workshop (vierkant, onder 1 MB) en sfeerbeelden en ornamenten per cultuur voor de site.

## Ronde 6, tab Clan (28 december)

Clan vervangt Family en Companions, en neemt de ledenlijst van Now over. Van acht tabs naar zeven; alleen in de site.

- **Vier onderdelen, elk één vraag:** Governors (wie bestuurt welk leengoed), People (wie doet wat en wie heeft je nodig), Roles
  (wie past bij welke rol), Family (wie hoort bij je en wat is er gebeurd). Governors staat vooraan: daar wijzen de meldingen heen.
- **People** (`site/src/people.js`): wie iets nodig heeft staat bovenaan: gevangen, onder 40% gezondheid, dan in een plaats
  zonder party of leengoed. Vanaf 1400 px lijst met details ernaast, daaronder rijen die de dialoog openen.
- **Now heeft geen People meer.** De clankaart op Overview noemt gewonden en wie geen party of leengoed heeft, met een knop naar
  Clan > People. Een gevangene staat al bij de meldingen; die melding opent nu op elk scherm de dialoog.
- **Family:** elk lid opent de details, ook een kind, en ieders partner staat erbij als de mod die stuurt. De tijdlijn van
  geboortes, huwelijken en sterfgevallen staat hier tot Chronicle er is.
- **Telefoon:** Clan staat bovenaan onder More. Now, Realm, Trade en Plans blijven in de onderbalk, omdat de meldingen en de
  clankaart op Now al rechtstreeks naar Clan gaan.
- **Geen oude adressen:** de site bewaart de gekozen tab nergens en heeft geen tab in het adres, dus er viel niets om te leiden.

**Aannames per speler**

- Geen leengoederen: geen Governors. Geen volwassen leden in de upload: geen People; Roles dan alleen met wanderers.
  Family staat er altijd, zo nodig met één zin.
- "No party or fief" is wat de data zegt, geen oordeel: iemand kan er met opzet zitten of een taak hebben die de mod niet
  stuurt. Wie onderweg is zonder party telt niet mee.
- Oude mod: zonder `governorOf` telt de naam bij het leengoed; ontbreekt ook die, dan noemt de site niemand vrij.
- Veel leden (getest met 67 volwassenen): op de telefoon de eerste 12 en "Show all"; op een breed scherm de hele lijst, met de
  details in beeld. Dubbele namen: elk een eigen regel op People, maar de dialoog toont na een verversing de eerste met die naam.

## Ronde 6, tab Chronicle (28 december)

Chronicle vervangt Sessions en History: van zeven tabs naar zes. Alleen in de site; heeft `/v1/chronicle` op de dienst nodig.

- **Indeling:** boven een grafiek met één reeks tegelijk, eronder de momenten per sessie, nieuwste eerst. De grafiek blijft staan.
  De streepjes erin zijn de rijen van de lijst, het getinte stuk is wat er van de lijst in beeld is. Een tik op de grafiek brengt
  je naar het dichtstbijzijnde moment. Een moment toont ook de gekozen reeks vlak ervoor en hooguit een week erna.
- **Desktop en telefoon:** vanaf 1400 px staan de details ernaast (een moment of de hele sessie). Daaronder klapt een rij open en
  gaat een sessie in de dialoog; op de telefoon zitten de filters in een lade.
- **Moment** (`momentsOf` in `site/src/chronicle.js`): oorlog, vrede, leengoed erbij of eraf, geboorte, huwelijk, dood,
  gevangenneming, clantier en grote slagen. **Grote slag:** elk verlies, de bloedigste slag van elke sessie en het bloedigste tiende
  deel van de campagne (gevallenen van beide kanten samen). Geen vast aantal: 70 doden is groot voor een nieuwe clan en
  niets voor een leger. In de echte data blijven er 17 van de 117 gevechten over, en 105 van de 868 events.
- **Samenvatting per sessie:** de rest geteld, bijvoorbeeld "12 trades (+140,812 gold), 12 smaller battles". Het goud staat er alleen
  als van elke handel `earned` en `spent` bekend zijn.
- **Zoeken** gaat zonder ander filter door alle events, niet alleen door de momenten.
- **Ophalen** (de dienst staat 60 keer per uur toe): één keer per campagne, als de tab opent. De lopende sessie komt uit
  `/v1/state`. Opnieuw alleen als er een sessie bij kwam waar de site niets van heeft, of met de knop. Mislukt het, dan staan
  alle sessies er met hun begin- en eindstand, en is elke sessie los te laden via `/v1/session`.
- **Gaten:** elke zin staat bij de sessie waar hij over gaat. Oudere save geladen: de grafiek volgt alleen wat telt, de events van het
  overgedane stuk blijven bij hun sessie staan. Dagen zonder de mod (vanaf 2): geen lijn in de grafiek.
- **Clan > Family** heeft geen eigen tijdlijn meer, maar een knop naar Chronicle met het filter Family.
- **Geschrapt:** de reeksen naast elkaar in één grafiek (goud, bank en vermogen; werkplaatsen en karavanen), prosperity en loyalty van
  een leengoed tegelijk in beeld, en van de hele campagne de verhouding, het winstpercentage en de eigen verliezen. Die drie staan
  nog wel per sessie. Winst en verlies per sessie staan in de details, niet meer in de lijst.

**Aannames per speler**

- Nieuwe speler: één sessie zonder dagen geeft een zin in plaats van een grafiek.
- Oude mod zonder bank: de grafiek toont de buidel. Kent alleen een deel van de sessies de bank, dan begint "Gold (purse and
  bank)" pas daar; "Gold in purse" loopt wel door.
- Jaren op de tijdas komen uit het laatste getal in de datum van het spel; staat er geen, dan begin- en einddatum.
- Hoe een leengoed van eigenaar wisselde (`BySiege`, `ByKingDecision` en zo) is een vaste waarde uit het spel. Een onbekende toont niets.
- Events van mods staan onder Other, met hun eigen tekst.

## Ronde 7, mod 0.9.0 (28 december)

`0.9.0-alpha`: gebouwd tegen de referentiebestanden van 1.5.7.125802, nog niet in het spel gestart. Nog steeds `schema: 1`, alles
optioneel, en geen nieuwe toestemmingsronde (de vraag in het spel noemt nu ook legers). Alles gaat mee in de lichte én de volle upload:
samen rond 2,5 kB (0,4 kB gecomprimeerd) op de upload van 28 december. De vijf zware blokken zijn dezelfde gebleven.

**Waar gaat je goud heen.** Bedragen per dag, uit de modellen van het spel (dus ook die van een andere mod).

| Veld | Wat | Waar de speler het ziet |
|---|---|---|
| `fiefs[].garrisonWage` | loon van het garnizoen, 0 zonder garnizoen | clanscherm, Parties en per leengoed |
| `fiefs[].income` | `{ tax, tariffs, projects }` | clanscherm, winst per leengoed |
| `fiefs[].villages[].income` | opbrengst van het dorp | idem |
| `caravans[].wage` | loon van de karavaan | clanscherm, Parties |
| `clanParties[]` | `{ name, leader, troops, wage }` van de andere parties, duurste eerst, hooguit 40 | idem |

- Het loon van de hoofdparty stond al in `party.wage` en staat daarom niet in `clanParties`.
- Controle: `tax`, `tariffs`, `projects` en de dorpen samen horen op "Settlement Income" in `finance.lines` uit te komen (op een paar
  denar afronding na). De lonen samen hoeven niet precies "Garrison and Party Expenses" te zijn: hoe het spel verrekent met het goud
  dat een party zelf draagt is zonder methodebodies niet na te gaan.
- Elke aanroep met de vlag `applyWithdrawals` krijgt `false`; met `true` boekt het spel het geld af.

**Onbesteed.** `members[].unspentFocus`, `unspentAttributes` en `unspentPerks`, alleen bij volwassenen en ook als het 0 is (ontbreekt het,
dan is de mod ouder). `unspentPerks` telt perkparen waarvan de skill hoog genoeg is en waar nog niets gekozen is.

**Legers en belegeringen**, alleen van het eigen rijk:
- `armies[]`: `{ name, leader, mine, parties, men, objective, target, targetId, x, y, near }`, eigen leger eerst, hooguit 20. Zonder rijk
  ontbreekt het blok, zonder legers is het `[]`. Bron is wat de tab Armies op het koninkrijkscherm toont. `men` is het
  aantal soldaten; of "Strength" op dat scherm hetzelfde getal is, moet in het spel blijken. `objective` is de vertaalde zin
  uit het spel. `target` alleen als die zin de plaats zelf noemt; in talen die plaatsnamen verbuigen kan het dus ontbreken. `near` is
  de dichtstbijzijnde stad, kasteel of dorp in een rechte lijn. `x`, `y` en `near` pas na het eerste uur speeltijd.
- `sieges[]`: `{ settlement, settlementId, attacking, mine, by, byFaction, byFactionId }`, hooguit 20. `attacking`: het eigen rijk belegert;
  `mine`: het leengoed is van de eigen clan. Alleen wie waar belegert, want dat meldt het spel zelf. Zonder rijk geldt de eigen clan.

**Laden.** Met uploaden aan gaat de eerste upload pas bij het eerste uur speeltijd weg, meteen compleet. Tot 0.8.1 ging er bij het laden
ook een, zonder posities en `world.places`, en een minuut later nog een volle; de zin "na het laden gaan er dus twee volle" bij Lichte
uploads geldt niet meer. Tot dat eerste uur toont de site wat er al stond. Dat scheelt één volle upload per keer laden; de volle die
overblijft kost de dienst nog steeds meer dan 10 ms. Zonder uploaden schrijft de mod de lokale kopie nog wel meteen.
- Laden en weer afsluiten zonder dat er een uur verliep of iets gebeurde: geen upload, zodat de site de kaart houdt.
- Een gevecht of Ctrl+Shift+U vóór het eerste uur, of afsluiten na een event (een handel), stuurt wel een volle, zonder posities. Speel je
  door, dan volgt bij de eerste uur-tick na de rem een complete. Sluit je af, dan komt de kaart pas de volgende keer spelen terug.

**Bewust niet**
- Legers van andere rijken, sterkte van belegeraars, stand van de machines en duur van een beleg: niet zeker dat de speler dat ziet.
- Samenhang van een leger: staat wel op het scherm, maar er is nog geen vraag die het beantwoordt.
- Inkomen per karavaan en loon van patrouilles. Of een patrouille de clan iets kost is niet te zien in de referentiebestanden.

**Aannames per speler**
- Geen leengoed: geen bedragen per leengoed. Geen rijk: geen `armies`. Huurling: de legers van het rijk waarvoor hij vecht.
- Spel zonder War Sails: niets hiervan hangt aan schepen. Sandbox: niets hiervan hangt aan het verhaal.
- Held gevangen: de rest van de clan gaat gewoon mee. Overleden leden staan niet in `members`.
- Een mod met een eigen geldmodel dat andere posten toevoegt: die staan in `finance.lines`, niet per leengoed.

## Ronde 7, site (28 december)

De site toont de velden van mod 0.9.0. Alles is optioneel: zonder de velden komt er geen kaart, kolom of regel bij. Het beleg en de
geplunderde dorpen werken ook op uploads van 0.8.1.

- **Beleg van een eigen leengoed** staat altijd bovenaan Attention (`alerts` in `model.js`): wie belegert (vanaf 0.9.0), garnizoen, militie, dagen
  voedsel, welke dorpen geplunderd worden en hoe ver de speler weg is. Aantikken opent Realm > War met die plek gekozen op de kaart; staat de
  plek niet in `world.places`, dan opent het leengoed. Zolang het beleg duurt is het stap 1 in de Fief doctor en zwijgen de melding en het advies
  over governor en bouwproject van dat leengoed. Dorpen van een leengoed zonder beleg die geplunderd worden, geven een eigen melding.
- **Realm > War:** kaart "Sieges and armies" (`components/Armies.jsx`, `armies.js`) boven de landkaart. Op de landkaart een onderbroken ring om
  een belegerde plek en een genummerd vaantje per leger. Vaantjes die elkaar raken worden er één; de lijn naar het doel verschijnt pas bij
  aanwijzen of aantikken. Is er een leger of beleg, dan vallen de namen van niet betrokken rijken weg. Een leger zonder plek staat
  alleen in de lijst.
- **Now > Money:** kaart "Where your gold goes" (`components/Costs.jsx`, `money.js`): alle lonen, duurste eerst, met totaal, en per leengoed wat het
  opbrengt en overhoudt. Een leengoed dat geld kost is rood. Dezelfde posten staan in het venster van het leengoed. Mist één post, dan
  is de som onbekend en staat er een streepje. De regels van het spel blijven de waarheid voor het dagtotaal; dat staat erbij.
- **Clan > People:** "points to spend" of "perks to choose" in de lijst, aantallen in het detail, met Add to plan. Op Now één regel met namen.
- **Briefing:** drie korte secties (geld, punten, belegeringen en legers); de ruwe velden gaan dan uit de JSON. Ze vallen weg in de vaste
  volgorde van `SPARE`: punten eerst, daarna legers, geld als een van de laatste.
- **Startpagina:** de privacytekst noemt ook legers en belegeringen.

**Keuzes**
- Geen advies over kleinere garnizoenen: de site weet niet of er een leger in de buurt is, dus dat advies kan een leengoed kosten.
- Geen uitspraak over wie een beleg wint: de sterkte van de belegeraar staat niet in de upload.
- Punten zijn alleen een feit: de site weet niet of de speler ze bij iedereen zelf mag verdelen.

**Aannames per speler**
- Een beleg hoort bij een leengoed op naam (leengoederen hebben geen id). Heeft een mod twee plekken met dezelfde naam, dan kan dat misgaan.
- "Less than a day away" is een rechte lijn bij de snelheid van dat moment. Zonder plek of snelheid valt de zin weg.
- Een dorpsstatus die de site niet kent, wordt getoond zoals hij binnenkomt en telt niet als geplunderd.
- Zonder rijk: geen legers, wel belegeringen van de eigen clan. Huurling: de legers van het rijk waarvoor hij vecht.

**Nog niet gezien:** echte data van 0.9.0. Getest met de demo en een zelf aangevulde kopie van een echte upload.

## Mod 0.9.1, werkplaatsen (28 december)

`0.9.1-alpha`: gebouwd tegen de referentiebestanden van 1.5.7.125802, nog niet in het spel gestart. `schema: 1`, alles optioneel. Vraag van
Mathijs: "als ik workshops moet omzetten, laat het me weten".

**Per eigen werkplaats** (`workshops[]`, elke upload, ook `false` en 0; ontbreekt een veld, dan is het niet gelezen):

| Veld | Wat |
|---|---|
| `typeId` | zelfde id als in `world.workshopTypes` |
| `initialCapital`, `lowLimit`, `expense` | startkapitaal, ondergrens van de kas, kosten per dag |
| `idleDays` | dagen sinds de laatste productie, 1 decimaal |
| `rebellious` | de stad is in opstand (de vlag van het spel, niet zelf uit loyalty afgeleid) |
| `inputsInMarket` | genoeg grondstof op de markt van de stad |
| `inputsFromWarehouse`, `toWarehouse` | grondstof uit het magazijn; deel van de productie naar het magazijn |

Het clanscherm kent vijf teksten voor de status: draait, ligt stil, geen grondstof, geen winst, opstand. De tekst zelf is niet te lezen (privé), de
gegevens erachter wel. Volgorde voor de site: `rebellious`, dan geen `inputsInMarket`, en anders bij stilstand "geen winst" als
vermoeden, niet als feit.

**`world.workshopTypes`** (volle upload): `[{ id, name, cost, lines: [{ speed, inputs, outputs }] }]`, met inputs en outputs als
`[{ category, name, count, items? }]`. `cost` is wat omzetten naar dat type kost.
- Een productielijn noemt een categorie, geen voorwerp. `items` zijn de goederen van die categorie met de ids van `world.trade.items`, zwaarste
  eerst, zodat ijzererts vóór de staven staat en hardhout vóór houtskool. Reken met de eerste.
- Zonder `items` (wapens, kleding, of meer dan 8 voorwerpen) is er geen marge: toon dan "unknown", geen 0.
- `speed` is de basis, zonder perks en gebouwen. Marge per dag is dus een schatting: `speed` × (opbrengst − grondstof), min `expense`.
- De dienst moet `workshopTypes` nog doorlaten in `cleanWorld`; tot dan valt de tabel weg.

**Gezien in de uploads van 21 tot 28 december:** staat de kas onder 5.000, dan rekent het spel "Workshop Expense" 100 per werkplaats bij de
clan. Brewery en Tannery in Varcheg gingen allebei van 6.400 naar 5.000 terwijl de loyalty bij beide metingen onder 25 zat (7,7 en 23,6).
Opstand is dus de eerste verdachte; omzetten helpt daar niet tegen.

**Nakijken in het spel:** `idleDays` van een draaiende werkplaats (hoe vaak zet het spel die tijd?), `toWarehouse` tegen het percentage op het
clanscherm (verwacht 0 tot 1), `cost` tegen het venster Manage, `items` bij Smithy en Wood Workshop, en geen `field …`, `element workshop …`
of `workshop items` in `bannersnort.log`.

**Bewust niet:** hoe vol het magazijn is, voorraad en dagverandering per werkplaats, en de snelheid met perks. Kan later uit dezelfde bron.

## Ronde 8, deellink (28 december)

Een speler kan zijn clan laten zien met een link, zonder wachtwoord en alleen om te lezen. Gebouwd op `/v1/share` en `/v1/shared/<token>/…`.

**Wat er staat**
- **Voor de speler:** "Share my clan" bij Log out (desktop: zijbalk, telefoon: More), `components/ShareDialog.jsx`. Eerst uitleg wat een
  bezoeker wel en niet ziet, daarna pas aanzetten. Dan kopiëren, delen via de telefoon, een nieuwe link of uitzetten, de laatste twee met
  bevestiging.
- **Voor de bezoeker:** `Visitor.jsx`, een eigen beginpunt naast `App`: Now, Realm, Clan en Trade in de look van die clan, met een balk "read
  only" en de dag van de laatste upload. Geen notities, plannen, Chronicle, briefing of campagnekeuze, en geen losse adviezen
  (Next steps, Recruiting tour, War targets, Clans to invite, omzetten van een werkplaats).
- **De link:** `#share=<token>`. Wat na het hekje staat, gaat niet mee in een verzoek of referrer.

**Keuzes**
- De dienst geeft een bestaande link niet terug. De site onthoudt hem in deze browser (`bs.share`), tot uitloggen, uitzetten of verwijderen.
  Op een ander apparaat staat dat delen aan is, met de keuze voor een nieuwe link.
- Eén kaal verzoek per bezoek: geen eigen headers, geen login, geen verversing en geen nieuwe poging uit zichzelf. Dat spaart de dienst en de login
  van een kijker die zelf speler is gaat nooit mee.
- Verandert de link in dezelfde tab, dan laadt de pagina opnieuw. Zo blijft er niets van de ene clan in het geheugen bij de andere.
- De voorkeur voor licht of donker van de kijker wordt niet gelezen of bewaard; een bezoek begint donker.
- Alleen de dag van de upload, in UTC: de dienst geeft een bezoeker geen tijdstip.
- Attention, Fief doctor en het voorstel voor een governor blijven zichtbaar: dat zijn feiten met uitleg op de kaart zelf.

**Aannames per speler**
- De link toont de campagne die het laatst is geüpload, niet de campagne die de speler op dat moment bekijkt.
- Zonder portret komt de badge, zonder clannaam een algemene kop, en een onbekende cultuur krijgt de look uit de kleuren.
- "You" en "your" slaan voor de bezoeker op de held van die clan; dat staat in de balk.

**Nog niet gezien:** de echte dienst en een echte telefoon. Getest met nagebootste antwoorden. Later handig: `createdAt` in het antwoord op
`POST /v1/share`, dat scheelt een verzoek.

## Ronde 8, werkplaatsen op de site (28 december)

`site/src/workshops.js` en `components/Workshops.jsx`, op Now > Money. Eén berekening voor kaart, advies en briefing.

- **Pays nothing yet**, met de kas tegen het startkapitaal. Dat komt uit `initialCapital`; bij een oudere mod uit een eigen werkplaats met
  winst (`capital - profit`). Is dat er niet, dan staat alleen de kas er.
- **Eén oorzaak:** opstand, geen grondstof, productie naar het magazijn, en pas na 3 dagen stilstand "probably no profit". Oudere mod en loyalty
  onder 25 in de eigen stad: mogelijke oorzaak.
- **Omzetten:** hooguit één voorstel, alleen voor een werkplaats die niets betaalt in een stad die niet in opstand en niet vijandig is. De
  marge moet 1,5 keer die van nu zijn en de kosten binnen 84 dagen (een speljaar) terug. Ontbreekt een prijs, de kosten, `expense` of het
  huidige type, dan komt er niets. De beurs moet de kosten aankunnen.
- **Voorzichtig rekenen:** het nieuwe type telt met zijn beste lijn, het huidige met al zijn lijnen met winst. Hoe het spel lijnen naast
  elkaar laat lopen, is niet nagegaan.
- Het voorstel staat altijd bij de drie Next steps, want daar vroeg Mathijs om.

**Aannames per speler:** een stad hoort bij `world.towns`, `world.trade` en de leengoederen op naam. Een type uit een mod doet mee als het in
`workshopTypes` staat. De site weet niet of een stad genoeg grondstof heeft voor het nieuwe type; dat staat bij de schatting.

**Bewust niet:** of de kas vult of leegloopt. De stand per werkplaats van de vorige sessie staat niet in wat de site al ophaalt.

**Nog niet gezien:** echte data van 0.9.1. Snelheden en kosten in de tests en de demo zijn verzonnen.

## Ronde 8, eerste keer goed (28 december)

- **Startpagina:** wat het is en wat je ervan hebt, met het voorbeeld er direct onder. Vier stappen, met de knopteksten uit het spel en de namen uit
  `config.json` (`PageId`, `ViewPassword`, `Consent`). Het veld voor de paginacode krijgt geen focus meer: een nieuwe bezoeker leest eerst.
- **Nog niet open:** de melding "Not open to new players yet" is `T.home.notOpen` in `site/src/text.js`. **Maak die leeg zodra de mod op de
  Workshop staat en `MAX_PAGES` open is**, en zet dan de link naar de Workshop in stap 1.
- **Inloggen:** bij 401 en 400 staat erbij dat de pagina pas na de eerste upload bestaat; dat is de meest waarschijnlijke fout van een nieuwe
  speler. 403 geeft een vaste zin over de blokkade. Tekst van de dienst komt nergens in beeld.
- **Eerste sessie:** geen advies om een werkplaats te kopen die meer kost dan de beurs, en "No lords known yet" als er nog geen heren zijn.
- **Meldpunt:** "Report this page" onderaan de kijkersweergave opent een issue op GitHub met een vaste titel en vaste vragen. Er gaat niets van de
  pagina mee; het formulier vraagt om de clannaam en niet om de link.

**Aannames per speler**
- De map `Documents` kan op de pc vertaald zijn of in OneDrive staan; de rest van het pad is overal gelijk. De vraag in het spel toont het volledige pad.
- De knopteksten "Yes, upload" en "No, local only" zijn die van de Engelse mod. Komt er een Nederlandse vraag, dan moet stap 2 beide noemen.
- Wie zijn wachtwoord in `config.json` wijzigt, logt tot de volgende upload nog met het oude in. Dat staat niet op de site.
- Een melder heeft een GitHub-account nodig. Voor de Workshop is een tweede manier misschien nodig, bijvoorbeeld de reacties daar.
- Een speler zonder rijk, leengoed, clanleden of bekende prijzen ziet in elke tab een nette lege regel.

## Mod 0.10.0, upgrades in de party (29 december)

`0.10.0-alpha`: gebouwd tegen de referentiebestanden van 1.5.7.125802, nog niet in het spel gestart. Pas vrijgeven als 0.9.1 bij de speler
gedraaid heeft. `schema: 1`, alles optioneel.

**`party.roster[].upgrades`** (elke upload): `[{ name, ready, gold, item?, itemHave?, perk?, perkMissing? }]`. `[]` is de hoogste rang, geen veld is
een oudere mod.
- `ready`: hoeveel man genoeg ervaring heeft. Goud, paarden en perk tellen daarin niet mee. Twee doelen delen dezelfde ervaring en `itemHave`
  is van de hele party: nooit optellen.
- `gold` is per man. `item` is de soort paard die elke man kost, `perk` de perk die ervoor nodig is; `perkMissing` alleen als die ontbreekt.
- Voetvolk, schutter, ruiter en ruiter met boog volgen uit `mounted` en `ranged`; daar is geen veld bij gekomen.
- `roster` gaat van 60 naar 120 regels, hoogste rang eerst. De upload van 28 december zat precies op 60, dus er vielen waarschijnlijk lage
  rangen weg.
- De briefing (`ROSTER` in `site/src/briefingJson.js`) kort `roster` alleen in als hij elk veld kent: `upgrades` moet erbij.

**Verder**
- `minInterval` van de dienst werd sinds 0.4.0 al gevolgd. De bovengrens gaat van een dag naar een uur, en een goed antwoord heft een te lang
  getal meteen op. Het punt in `docs/veiligheid.md` kan dus dicht. Een upload bij het afsluiten wacht er niet op.
- Een event of de sneltoets vóór het eerste uur speeltijd leest nu meteen de posities. Handelen en dan afsluiten stuurt dus een complete stand,
  en een gevecht vlak na het laden geen twee volle meer. Dit vervangt de twee uitzonderingen onder "Laden" in Ronde 7.
- `warPairs`: hooguit 200, de oorlogen van het eigen rijk eerst.

**Volle stand in delen** (`UploadParts.cs`, contract in `docs/veiligheid.md`): een kern, gelijk aan een lichte upload, en vier delen uit dezelfde
momentopname, in één taak op de uploadthread.
- De delen gaan alleen weg als het antwoord op de kern `parts: true` heeft. Anders gaat de volgende stand in één keer, zoals tot 0.9.1. Bij een
  oudere dienst is dus de eerste upload van een spelstart een kern; de volle volgt zodra de rem het toelaat (`FullOwed`).
- "De dienst heeft alles" geldt pas na vier keer `ok: true`, niet op grond van `heavy` in het antwoord op de kern.
- Een deel geweigerd als te groot, ongeldig of onbekend (413, 400, 404): de volgende stand in één keer, daarna weer delen. 409 en 429: volgende ronde
  opnieuw. Twee rondes achter elkaar een deel geweigerd, 401, 403, 5xx en geen verbinding: de oplopende wachttijd van een gewone upload.
- **Afsluiten blijft één volle upload.** Er is hooguit 3,5 seconde, en één verzoek komt heel of niet aan. Loopt er nog een reeks, dan krijgt die
  eerst dezelfde 3,5 seconde om af te komen.
- **Sneltoets:** "upload complete." komt pas als alles binnen is, anders "not everything was uploaded" of de reden van de weigering.
- **Afkappen:** in delen geldt de grens van 480 kB alleen voor de kern, dus een grote wereld kost geen events meer. Elk deel heeft een eigen grens
  van 190 kB met dezelfde volgorde (`DropFirst`, dan `DropLast`). In één keer geldt de oude regel voor het geheel.
- `last-upload.json` is de hele stand, precies wat er verstuurd wordt. Een nieuw blok in `world` moet ook in `Blocks` in `UploadParts.cs`, anders
  gaat het niet mee.

**Meldingen over het uploaden** (`Notices` in `TrackerBehavior.cs`, vanuit de uur-tick):
- "Your page: ..." komt pas nadat de dienst in deze spelstart een stand aannam, niet meer bij de ja of bij het laden.
- Weigert de dienst met 401 of 403, dan één melding per spelstart: vol, geblokkeerd, sleutel klopt niet, of algemeen. De soort komt uit een vast
  veld `code` in het 403-antwoord: `"full"`, `"blocked"` of `"key"`. Zonder dat veld de algemene tekst. Tekst uit het antwoord komt nooit in beeld.
- Moet de mod 15 minuten of langer wachten (vier fouten op rij, of een dienst op pauze), dan één keer per spelstart "cannot upload right now".

**Nakijken in het spel:** `ready`, `gold`, paard en perk tegen het partyscherm; na laden, handelen en afsluiten de posities in `last-upload.json`;
en geen `field upgrade…`, `field upgrades`, `upgrade items`, `map after event` of `map before hotkey` in `bannersnort.log`.
Verder in het log: `upload ok (full, core, … kB + … + … + … + …)`, daarna `light`, en na ±10 minuten weer `full, core`; en de melding na de sneltoets.

## Ronde 9, het verloop (29 december)

`site/src/course.js` en `components/FiefCourse.jsx`. Geen nieuwe mod en geen nieuwe route nodig.

- **Venster van een leengoed:** "Loyalty and prosperity over time", dicht tot de speler hem opent. Twee grafieken met de bestaande `LineChart`, met
  25 als streepjeslijn en de stand van nu als laatste punt.
- **Eén verzoek:** `useTimeline` in `useChronicle.js` is nu de enige plek die `/v1/chronicle` ophaalt, voor Chronicle en dit venster samen. Zijn alle
  sessies er al (een nieuwe speler met één sessie), dan gaat er geen verzoek uit.
- **Lijst op Now:** onder de waarde staat "-7 this session", ernaast blijft de verandering per dag. Is er niets veranderd, dan staat er niets. Op de
  telefoon alleen loyalty.
- **Grens kruisen:** `loyaltyCross` en `foodText` in `doctor.js`, bijvoorbeeld "above 25 in about 1 day" en "runs out in about 7 days". In het venster
  en bij loyalty ook in Attention, en dus in de briefing. De melding "loyalty is falling" gebruikt dezelfde berekening.

**Keuzes**
- Verder dan 30 dagen vooruit zegt de site niets: het tempo verandert elke dag mee.
- Een gat in de lijn als er meer dan 7 dagen tussen twee metingen zit (de mod meet om de 3 dagen), als er zonder de mod gespeeld is, of als het
  leengoed niet in de meting stond.
- "This session" begint bij de eerste meting van de sessie, tot 3 speeldagen na het laden. De datum staat op desktop boven de tabel.

**Aannames per speler**
- Een leengoed is alleen op naam te volgen. Twee eigen leengoederen met dezelfde naam (mods): geen verloop en geen verschil. Een andere speltaal
  halverwege de campagne geeft een nieuwe naam, dus dan begint het verloop opnieuw.
- De mod meet hooguit 12 leengoederen. Is de lijst vol, dan geldt een ontbrekend leengoed niet als verloren.
- Een leengoed dat tijdens de sessie binnenkwam of tussendoor weg was, krijgt geen "this session".
- Verloren en binnen 3 dagen terug: dat is in de metingen niet te zien.
- Een kijker ziet geen verloop en geen "this session", wel de schatting, want die komt uit de laatste stand.

## Ronde 10, de oorlog (29 december)

`site/src/risk.js` en `site/src/warpeace.js`, met `components/FiefsAtRisk.jsx` en `components/WarPeace.jsx`. Alles staat op Realm > War; geen
nieuwe mod en geen nieuwe route nodig.

**Fiefs at risk.** Geen score, maar vier regels na elkaar:
1. belegerd;
2. een vijand dichtbij: onder de vijf dichtstbijzijnde steden en kastelen is er een van een rijk waarmee je in oorlog bent. Geen vaste
   afstand, want een kaart uit een mod kan een andere schaal hebben;
3. voedsel voor minder dan 10 dagen (`FOOD_SOON`, dezelfde grens als de melding en de fief doctor);
4. de minste mannen binnen (garnizoen plus militie).

- Elke rij toont garnizoen, militie, voedsel en de dichtstbijzijnde vijandelijke plek, en opent het leengoed.
- Zonder oorlog is de kaart er niet: voedsel, loyaliteit en opstand staan al bij Attention en de fief doctor. Loyaliteit telt hier niet mee.
- Er komt geen nieuwe melding bij. Staat de kaart er, dan herhaalt "Sieges and armies" het garnizoen en het voedsel niet.
- Geen uitspraak over wie een beleg wint en geen advies over het garnizoen.

**War and peace** is één kaart in plaats van War status, Peace with tribute, Wars elsewhere, War targets en Tribute (Overview). Per rijk: sterkte,
fiefs, met wie het vecht, tribuut met resterende dagen, duur van oorlog of vrede, en bij een oorlog de verliezen. `wartargets.js` is weg.
- Volgorde: in oorlog met jou, lopende tribuut, de rest; daarbinnen de laagste sterkte eerst en rijken zonder fiefs achteraan.
- Vorst: één zin met de optelsom van je vijanden nu plus één ander rijk, tegen je eigen sterkte. Per rijk staat die som als "% with your wars".
- Vazal: dezelfde som, met erbij dat er gestemd wordt; geen "Add to plan". Huurling: alleen de oorlogen van het rijk waarvoor hij vecht.
  Losse clan: wie met wie vecht. Een kijker ziet de rijken, zonder de zin, zonder "Add to plan" en zonder Fiefs at risk.
- Wars op Overview blijft: dat is de korte stand, en de melding over een sterkere vijand wijst ernaar.

**Verder.** Een vijand komt nu uit `wars`, `warStatus` en `warPairs`; `world.kingdoms[].wars` telt alleen als die ontbreken, want dat blok kan tien
minuten ouder zijn (ook voor de kaart). De briefing kent `roster[].upgrades` en zet erbij wie klaar is voor de volgende rang.

**Aannames, per speler**
- Een leengoed heeft in de upload geen id en wordt op naam aan een plek gekoppeld. Twee met dezelfde naam en soort: geen afstand.
- Afstand is een rechte lijn, zonder water of bergen. Dagen gelden voor de snelheid van de speler nu; die van een vijand kennen we niet.
- Zonder `world.places` (mod voor 0.8.0) vervalt regel 2, en de kaart zegt dat.
- De duur van vrede stuurt de mod alleen bij lopende tribuut; anders staat er niets.
- Een rijk uit een mod staat er met zijn naam; zonder sterkte een streepje, en dan geen "met geen enkel rijk". Zonder naam telt het als "unknown".
- Vijanden uit kleine clans zonder rijk en bondgenootschappen zitten niet in de data.

## Ronde 11, je party en je mensen (29 december)

**Samenstelling van je party** (`site/src/troops.js`, `components/Troops.jsx`), in de bestaande kaart op Now > Party.
- Infanterie, schutters, ruiters en ruiters met boog volgen uit `mounted` en `ranged`, elk met tiers en gewonden. Ontbreken beide velden, dan staat er
  "Kind unknown".
- "Ready to upgrade" (mod 0.10.0): per troep hoeveel man genoeg ervaring heeft, het goud per man, het paard en de perk die ontbreekt. Bij twee doelen telt
  het hoogste aantal, nooit de som. Hoeveel er met de paarden echt kan, rekent de site niet uit: `itemHave` is van de hele party.
- Is de roster vol (60 regels, vanaf 0.10.0 120), dan zegt de kaart dat hij niet compleet is. Anders is het verschil met het totaal het aantal helden.
- Zonder `upgrades` staat er niets over upgrades, ook geen melding. Een kijker ziet de samenstelling, niet de upgrades.

**Wie leer je wat** (`closestRoles` in `companions.js`), bij de details van een lid op Clan > People.
- Per lid één rol: hij staat in de top 3 van Roles en zit minder dan 50 (`CLEARLY`) achter de beste. Getoond: de skill, het verschil en de focus.
- Heeft hij focus te verdelen, dan gaat een rolskill met minder dan 5 focus voor, en staat in de lijst "focus for Medicine".
- Meer kan niet eerlijk: de waarde van attributen, welke perks open staan en hoe snel iemand leert staan niet in de data. Dus geen advies over
  attributen of perks, alleen de aantallen die er al stonden. Daarvoor is een nieuw modveld nodig.
- In de echte upload krijgen 3 van de 12 leden een rol: de speler zelf is in bijna alles veel verder dan de rest.

**Minder scrollen op de telefoon**
- Captive lords: geen kop per plek meer, de plek staat op de regel. Eigen clan vooraan, dan drie anderen, de rest achter "Show all". Het rijk van wie ze
  vasthoudt staat alleen nog bij je eigen clan.
- Policies: de hele rij opent de tekst uit het spel, in plaats van een eigen knop per rij. De prijs staat er één keer. Vijf per lijst op de telefoon.
- Clans: Clans to invite 3 per groep, Your vassals 5 en Clans outside your kingdom 4.

**Aannames, per speler**
- Geen party of alleen helden: de samenstelling valt weg. Een clan zonder metgezellen: alleen jezelf, als er nog focus bij kan.
- Troepen uit mods en vertaalde namen: soort en tier komen uit velden, skills uit hun id. Een skill uit een mod telt niet voor een rol.
- Een skill kan hooguit 5 focus hebben (`FOCUS_MAX`), zoals de site dat al tekende. Een mod met een andere grens klopt dan niet.

## Mod 0.10.2, wil een clan overstappen (30 december)

Wens Mathijs: vooraf weten of een clan wil overstappen of zegt "I am happy with my current liege. Neither your purse nor our relationship is deep
enough to change that."

**Hoe het spel beslist** (nagelezen in de DLL van 1.5.8)
- `leaderCanDefect`: de leider is geen vorst, huurling, minor faction of gevangene en heeft geen bloedvete met de speler.
- Dan de prijs: de waarde van `JoinKingdomAsClanBarterable` voor zijn clan, met het teken om. Daarin zitten relaties, fiefs, cultuur en
  de band met zijn eigen rijk.
- Hij weigert met die zin als de prijs hoger is dan 250.000 plus een derde van het goud dat de speler bij zich heeft, met een ondergrens van 500.000
  en een plafond van 2.000.000. Meer dan 5.250.000 bij je hebben helpt dus niet verder.
- Daarna komt het overtuigen, en pas dan betaal je. Of het overtuigen lukt, weet de site niet.

**Keuzes**
- De mod stuurt alleen de prijs (`leaderJoinPrice`); de grens staat op één plek, `dealOf` in `site/src/recruit.js`. Verandert het spel de grens, dan
  is alleen de site aan te passen.
- Kaart Clans to invite en briefing: "Will talk", "Carry X first" (genoeg om het gesprek te krijgen en te betalen) of "Refuses, gold will not help".
  Wie altijd weigert, valt uit de Recruiting tour.
- `garrisonWage` loopt nu ook via `MapValue`: bij het afsluiten op 30 december gaf het een NullReferenceException (0.10.1).

**Aannames, per speler**
- Alleen goud van de held zelf telt, niet dat op een bank van een mod.
- Een mod die het gesprek of de diplomatie verandert, kan een andere grens hebben. De prijs zelf komt dan nog steeds uit het spel.
- De prijs is hooguit tien minuten ouder dan het goud (`HeavyGate`). Een oude mod stuurt geen prijs: de kaart blijft dan zoals hij was.

**Nog nakijken in het spel:** een clan met "Refuses" en een met "Will talk" aanspreken, de prijs vergelijken met het ruilscherm, geen `field leaderJoinPrice`
of `field garrisonWage` in `bannersnort.log`, en of een volle upload niet merkbaar hapert.
