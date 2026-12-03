# Beleid in Bannerlord 1.5.7

Alle beleidsregels (policies) die een koninkrijk in 1.5.7 kan aannemen, met War Sails erbij. Dit is
de bron voor de tabel in de site die per beleid een oordeel geeft voor vorst, vazal, huurling en
speler zonder rijk (zie "Na de eerste speeltest" in `plan.md`).

Waar het vandaan komt: de teksten staan niet in een XML maar in de code. Ze zijn op 3 december
alleen-lezend uit de DLL's van 1.5.7 gehaald (IL van `DefaultPolicies.RegisterAll` en
`InitializeAll` in `TaleWorlds.CampaignSystem.dll`, en van `NavalPolicies` in
`Modules\NavalDLC\bin\Win64_Shipping_Client\NavalDLC.dll`). De effecttekst is letterlijk
`PolicyObject.SecondaryEffects` in het Engels; een `<br>` staat voor `{newline}` in het spel.
De speler ziet dezelfde tekst in zijn eigen taal; de mod stuurt die vertaalde tekst mee in
`snapshot.policyInfo`.

- **id** is de `StringId` in kleine letters, zoals de mod hem stuurt (`policyInfo[].id`). Het spel
  zelf schrijft `policy_Kings_pardon_for_pirates` met een hoofdletter; de mod maakt er kleine letters
  van, net als bij `cultureId` en `kingdomId`. De typfout in `policy_land_grands_for_veteran` komt uit
  het spel.
- **A, O, E** zijn `AuthoritarianWeight`, `OligarchicWeight` en `EgalitarianWeight` (-1 tot 1): hoe
  graag clans met een autoritaire, oligarchische of egalitaire inslag voor dit beleid stemmen. Ook in
  de payload (`authoritarianWeight` enz.).
- Een beleid dat hier niet staat (uit een mod) krijgt in de site geen oordeel, alleen de tekst uit
  het spel.
- War Sails voegt geen eigen regel toe voor wie een beleid mag voorstellen
  (`IsPolicyDecisionAllowed` geeft in 1.5.7 altijd `true`). Zonder War Sails ontbreken de elf
  scheepsregels gewoon in `policyInfo`.

## Basisspel (32)

| id | Naam (Engels) | Effecten (speltekst) | A | O | E |
|---|---|---|---|---|---|
| `policy_land_tax` | Land Tax | 5% of the village income is paid to the ruler clan as tax<br>5% less village income for clans | 0.7 | 0.15 | -0.7 |
| `policy_state_monopolies` | State Monopolies | Ruler clan gains 5% of settlement as tax per town<br>Workshop production is decreased by 10% | 0.75 | 0.1 | -0.6 |
| `policy_sacred_majesty` | Sacred Majesty | Ruler clan earns 3 influence per day<br>Non-ruler clans lose 0.5 influence per day | 0.85 | 0.1 | -0.9 |
| `policy_magistrates` | Magistrates | Town security is increased by 1 per day<br>Town taxes are reduced by 5% | 0.6 | 0.35 | 0.1 |
| `policy_debasement_of_the_currency` | Debasement Of The Currency | Ruler clan gains 100 denars per day for each town in the kingdom<br>Settlement loyalty is decreased by 1 per day | 0.7 | 0.1 | -0.7 |
| `policy_precarial_land_tenure` | Precarial Land Tenure | The influence cost of proposing settlement annexation is reduced by 50% for the ruler clan | 0.75 | 0 | -0.6 |
| `policy_crown_duty` | Crown Duty | 5% tax on tariffs is paid to the ruler clan<br>Higher trade penalty in towns<br>Town prosperity is decreased by 1 per day | 0.75 | 0.15 | -0.4 |
| `policy_imperial_towns` | Imperial Towns | Towns held by the ruler clan gain 1 Loyalty and 1 Prosperity per day<br>Towns held by non-ruler clans lose 0.3 Loyalty per day | 0.7 | 0.15 | -0.3 |
| `policy_royal_commissions` | Royal Commissions | The influence cost of creating an army is reduced by 30% for the ruler<br>Armies led by the ruler earn cohesion at 30% less cost<br>Armies led by non-ruler nobles cost 10% more influence to create | 0.65 | 0 | -0.45 |
| `policy_royal_guard` | Royal Guard | Ruler's party size is increased by 60<br>Non-ruling clans lose 0.2 influence per day. | 0.75 | 0 | -0.5 |
| `policy_war_tax` | War Tax | Ruler gains 5% tax from all settlements<br>Towns lose 1 prosperity per day<br>The influence cost of declaring war is doubled for the ruler clan | 0.7 | -0.1 | -0.65 |
| `policy_royal_privilege` | Royal Privilege | For kingdom decisions, the influence cost of the ruler overriding the popular decision outcome is reduced by 20% | 0.8 | -0.15 | -0.75 |
| `policy_senate` | Senate | Tier 3+ clans gain 0.5 influence per day, influence cost of inviting lower tier clans to army are increased by 10% | -0.7 | 0.85 | 0.7 |
| `policy_lords_privy_council` | Lords' Privy Council | Tier 5+ clans gain 0.5 influence per day, influence cost of inviting lower tier clans to army are increased by 20% | -0.5 | 0.7 | -0.15 |
| `policy_military_coronae` | Military Coronae | Military achievements grant 20% more influence<br>Troop wages are increased by 10% | -0.15 | 0.6 | 0.35 |
| `policy_feudal_inheritance` | Feudal Inheritance | The cost of revoking a fief from a clan is doubled<br>Clans gain 0.1 influence for each fief they own | -0.75 | 0.75 | 0.65 |
| `policy_serfdom` | Serfdom | Villages grant 0.2 influence per day to the owner clan<br>Towns gain 1 security but lose 1 militia per day | -0.4 | 0.5 | -0.25 |
| `policy_noble_retinues` | Noble Retinues | Tier 5+ clans lose 1 influence per day and the party size of their leaders is increased by 40 | -0.35 | 0.65 | -0.45 |
| `policy_castle_charters` | Castle Charters | Castle upgrade costs are reduced by 20% | -0.65 | 0.45 | 0 |
| `policy_bailiffs` | Bailiffs | Town security is increased by 1 per day<br>Towns with a security greater than 60 yield 1 additional influence to the owner clan.<br>Tax from towns are reduced by 5% | 0 | 0.4 | -0.1 |
| `policy_hunting_rights` | Hunting Rights | Food production in towns and castles are increased by 2<br>Town loyalty is decreased by 0.2 | -0.2 | 0.35 | -0.15 |
| `policy_road_tolls` | Road Tolls | Trade tax paid to the town owner is increased by 3%<br>Town prosperity is decreased by 0.2 | -0.5 | 0.45 | -0.35 |
| `policy_marshals` | Marshals | Armies led by Tier 5+ nobles require 10% less influence<br>Influence of the ruler clan is reduced by 1 per day | -0.45 | 0.5 | 0 |
| `policy_council_of_the_commons` | Council of the Commons | Each notable yields 0.1 influence per day to the settlement's owner clan<br>Tax from fortifications 5% decreased | -0.5 | 0.1 | 0.7 |
| `policy_forgiveness_of_debts` | Forgiveness of Debts | Settlement loyalty is increased by 2 per day<br>Settlement production is reduced by 5% | -0.4 | -0.4 | 0.6 |
| `policy_citizenship` | Citizenship | +0.5 Loyalty per day to settlements that have the same culture as their owner clan<br>Settlement militia production is increased by 1<br>-0.5 Loyalty per day to settlements with a different culture than its owner clan | -0.65 | -0.35 | 0.7 |
| `policy_tribunes_of_the_people` | Tribunes of the People | Town taxes paid to the ruler are reduced by 5%<br>Town loyalty is increased by 1 per day | -0.6 | -0.2 | 0.55 |
| `policy_grazing_rights` | Grazing Rights | Settlement loyalty is increased by 0.5 per day<br>Daily hearth production at villages decreases by 0.25 per day | -0.75 | -0.3 | 0.7 |
| `policy_lawspeakers` | Lawspeakers | All clans whose leader has high Charm gain 1 influence per day<br>All clans whose leader has low Charm lose 1 influence per day | 0 | 0.25 | 0.45 |
| `policy_trial_by_jury` | Trial by Jury | Settlement loyalty is increased by 0.5 per day<br>Settlement security is decreased by 0.2 per day<br>Clans lose 1 influence per day | -0.3 | 0.1 | 0.6 |
| `policy_cantons` | Cantons | Daily militia production is increased by 1<br>Recruits replenish 20% faster<br>Tax income in settlements are reduced by 10% | -0.2 | -0.1 | 0.4 |
| `policy_land_grands_for_veteran` | Land Grants for Veterans | Settlement militia veterancy increased by +10%<br>Village tax income -5% | -0.35 | -0.15 | 0.5 |

## War Sails (11)

| id | Naam (Engels) | Effecten (speltekst) | A | O | E |
|---|---|---|---|---|---|
| `policy_fraternal_fleet_doctrine` | Auxiliaries to the Fleet | Naval combat morale of lord parties is increased by 20%<br>Troop XP gain is reduced by 15% | -0.7 | 0.1 | -0.8 |
| `policy_kings_tithe_on_keels` | Tithe on Keels | The ruler's clan receives 15% of the revenue from ship sales of other clans. | 0.9 | -0.5 | -0.5 |
| `policy_royal_ransom_claim` | Royal Ransom Claim | The ruling clan collects a 15% commission on ransom payments to other clans. | 0.8 | -0.6 | -0.4 |
| `policy_royal_navy_prerogative` | Royal Navy Prerogative | Purchase price and upgrade costs of the ruling clan's ships is decreased by 10%<br>Wood and smithy workshop output is decreased by 5% kingdom-wide. | 0.5 | -0.6 | -0.6 |
| `policy_maritime_weal_edict` | Maritime Weal Edict | Production in coastal settlement workshops and their bounded villages is increased by 25%<br>Settlement project building speed in non-coastal towns is decreased by 20% | 0.1 | 0.5 | -0.4 |
| `policy_kings_pardon_for_pirates` | Amnesties for Pirates | Each day, a pirate party operating within the kingdom's coastline has a 5% chance to surrender to the nearest coastal town. Upon surrendering, its ships are donated to the town's shipyard, and some of its members join the town's garrison.<br>For each surrendered pirate party that settlement's security is immediately decreased by 5. | 0.2 | 0.1 | -0.3 |
| `policy_raiders_spoils` | Writs of Reprisal | Successfully raiding a village grants the raiding clan +5 influence.<br>For each lord party currently staying in a town owned by the kingdom, town security is reduced by 1 daily | -0.8 | -0.1 | 0.6 |
| `policy_coastal_guard_edict` | Coastal Guard Edict | A coastal guard force stands ready to assist allies in battles within the town's territorial waters<br>Coastal town garrisons wages are increased by 15% | -0.1 | -0.1 | 0.4 |
| `policy_bolster_the_fyrd` | Bolster the Militia | Kingdom-wide militia generation boost: +25%<br>Kingdom-wide village production penalty: -5% | -0.2 | 0.4 | -0.1 |
| `policy_naval_conjoining_statute` | Naval Wardenships | Clans with a heavy ship gain +1 influence daily.<br>Clans possessing no heavy or medium ships lose -1 influence daily | 0 | 0.2 | -0.8 |
| `policy_arsenal_depository_act` | Arsenals of State | All clans within the kingdom benefit from a -15% reduction in ship purchase costs on own kingdom's ports.<br>-10% tariff income | -0.2 | 0.1 | 0.6 |
