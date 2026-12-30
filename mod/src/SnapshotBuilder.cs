using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using Newtonsoft.Json.Linq;
using TaleWorlds.CampaignSystem;
using TaleWorlds.CampaignSystem.BarterSystem.Barterables;
using TaleWorlds.CampaignSystem.CampaignBehaviors;
using TaleWorlds.CampaignSystem.CharacterDevelopment;
using TaleWorlds.CampaignSystem.ComponentInterfaces;
using TaleWorlds.CampaignSystem.Issues;
using TaleWorlds.CampaignSystem.Naval;
using TaleWorlds.CampaignSystem.Party;
using TaleWorlds.CampaignSystem.Roster;
using TaleWorlds.CampaignSystem.Settlements;
using TaleWorlds.CampaignSystem.Settlements.Workshops;
using TaleWorlds.CampaignSystem.TournamentGames;
using TaleWorlds.Core;

namespace BannerSnort
{
    /// <summary>
    /// Leest de stand van de clan uit de campagne. Alleen lezen, nooit iets aan het spel veranderen.
    /// Elk veld staat in een eigen Try: als TaleWorlds iets hernoemt of een waarde ontbreekt,
    /// valt alleen dat ene veld weg en blijft de rest van de snapshot heel.
    /// </summary>
    public static class SnapshotBuilder
    {
        /// <summary>
        /// Pas waar na het eerste uur speeltijd van deze campagne. De eerste snapshot wordt gemaakt in
        /// OnSessionLaunched, vóór de kaartweergave klaar is: de afstandscache tussen nederzettingen
        /// (DefaultMapDistanceModel._navigationCache, gezet door SettlementPositionScript.OnInit in
        /// SandBox.View) en de weercache bestaan dan nog niet. MobileParty.Speed en Town.SecurityChange
        /// rekenen daarmee en gaven daardoor een NullReferenceException. Bij het verlaten van de
        /// campagne geldt hetzelfde: dan wordt de kaart al afgebroken. TrackerBehavior zet dit op false
        /// bij OnSessionLaunched en in FlushOnExit, en op true bij het eerste HourlyTick, of eerder als de
        /// speler al iets deed terwijl de kaart er is (EnsureMap, sinds 0.10.0).
        /// Velden die de kaart raken lopen via MapValue: is de kaart niet klaar, dan gaat de laatst
        /// gelezen waarde mee, of valt het veld weg als er nog geen is. Zo lopen speed, foodChange,
        /// foodDays, capacity, weight, securityChange en de posities (party, steden in trade,
        /// clans, places; via TryPos) en de plek van een leger (TryArmyPlace). Sinds 0.10.1 ook finance en de
        /// inkomsten per leengoed en dorp, sinds 0.10.2 garrisonWage: die gaven bij het afsluiten een NullReferenceException. Alleen de wervingsprijs van wanderers wacht nog direct op MapReady.
        /// </summary>
        internal static bool MapReady;

        // Laatst gelezen waarden van velden die de kaart raken (sleutel: veldnaam, bij een fief, een
        // stad in trade, de plek van een clan of een plek in places met de StringId van de nederzetting erachter), plus de
        // toernooiprijs die de speler in een arena zag ("prize:" + townId, zie Tournaments). Alleen in het geheugen,
        // alleen op de game-thread.
        private static readonly Dictionary<string, JToken> Remembered = new Dictionary<string, JToken>();

        /// <summary>Nieuwe sessie: kaart nog niet klaar, en waarden van een vorige save gelden niet meer.</summary>
        internal static void ResetMap()
        {
            MapReady = false;
            Remembered.Clear();
        }

        /// <summary>
        /// Leest één keer alles wat MapValue onthoudt, zodat een upload bij het afsluiten compleet is ook als er
        /// nog geen uur verliep (TrackerBehavior.EnsureMap). De uitkomst zelf wordt weggegooid.
        /// </summary>
        internal static void RememberMap()
        {
            var o = new JObject();
            Try(o, "party", () => PartyBlock());
            Try(o, "fiefs", () => Fiefs());
            Try(o, "armies", () => Armies());
            Try(o, "finance", () => MapValue("finance", () => Finance()));
            Try(o, "clans", () => WorldClans()); // leaderJoinPrice (0.10.2)
            RememberPositions();
        }

        /// <summary>
        /// Leest een veld dat via de kaart rekent (weer, terrein, afstand, navigatie). Is de kaart klaar,
        /// dan lezen en onthouden; anders de onthouden waarde, of null (veld valt weg, zonder fout).
        /// </summary>
        private static JToken MapValue(string key, Func<JToken> read)
        {
            JToken v;
            if (!MapReady) return Remembered.TryGetValue(key, out v) ? v.DeepClone() : null;
            v = read();
            if (v == null) Remembered.Remove(key); else Remembered[key] = v.DeepClone();
            return v;
        }

        private static void Try(JObject o, string key, Func<JToken> read)
        {
            try
            {
                var v = read();
                if (v != null) o[key] = v;
            }
            catch (Exception e)
            {
                Log.ErrorOnce("field " + key, e);
            }
        }

        private static JToken R(float v) { return Math.Round(v, 1); }

        internal static string S(object o) { return o == null ? null : o.ToString(); }

        /// <summary>Afgerond op een heel getal, zodat de reeks klein blijft.</summary>
        private static JToken I(double v) { return (long)Math.Round(v); }

        /// <summary>Een kleur uit het spel (uint in ARGB) als "#rrggbb". Alpha valt weg.</summary>
        private static JToken Hex(uint argb)
        {
            return "#" + (argb & 0xFFFFFFu).ToString("x6", CultureInfo.InvariantCulture);
        }

        /// <summary>
        /// De ruwe StringId (niet de vertaalde naam), in kleine letters. De dienst controleert
        /// cultureId en kingdomId in het clanblok, en hullId en class in de vloot, op
        /// [a-z0-9_]{1,40}. Een id met andere tekens gaat toch mee; de dienst laat dan dat ene veld weg.
        /// </summary>
        private static JToken Id(string stringId)
        {
            return stringId == null ? null : (JToken)stringId.ToLowerInvariant();
        }

        /// <summary>
        /// Als Try, maar het doel gaat als object mee en de lambda vangt niets. Voor scheepstypes:
        /// zo komt Ship alleen in de body van de lambda voor, niet in een veld of signatuur van een
        /// gegenereerde klasse, en wordt het pas bij de aanroep (binnen de try) opgezocht.
        /// </summary>
        private static void TryOn(JObject o, string key, object target, Func<object, JToken> read)
        {
            try
            {
                var v = read(target);
                if (v != null) o[key] = v;
            }
            catch (Exception e)
            {
                Log.ErrorOnce("field " + key, e);
            }
        }

        /// <summary>Voegt één element toe aan een lijst; een fout element valt weg, de rest blijft.</summary>
        private static void TryAdd(JArray arr, string where, Func<JToken> read)
        {
            try
            {
                var v = read();
                if (v != null) arr.Add(v);
            }
            catch (Exception e)
            {
                Log.ErrorOnce("element " + where, e);
            }
        }

        /// <summary>
        /// Als Try, maar false en null vallen weg. Voor de lange lijsten (relations.lords, world.clans):
        /// zo blijft een rij rond de 150 bytes. Ontbreekt een ja/nee-veld, dan is het false; ontbreekt
        /// een ander veld, dan is het null (of kon het niet gelezen worden).
        /// </summary>
        private static void TryC(JObject o, string key, Func<JToken> read)
        {
            try
            {
                var v = read();
                if (v == null || v.Type == JTokenType.Null) return;
                if (v.Type == JTokenType.Boolean && !(bool)v) return;
                o[key] = v;
            }
            catch (Exception e)
            {
                Log.ErrorOnce("field " + key, e);
            }
        }

        /// <summary>De paar getallen waarmee begin en eind van een sessie worden vergeleken.</summary>
        public static JObject Key()
        {
            var o = new JObject();
            var hero = Hero.MainHero;
            var clan = Clan.PlayerClan;
            var party = MobileParty.MainParty;
            Try(o, "day", () => Math.Round(CampaignTime.Now.ToDays, 2));
            Try(o, "date", () => S(CampaignTime.Now));
            Try(o, "gold", () => hero.Gold);
            Try(o, "level", () => hero.Level);
            Try(o, "renown", () => R(clan.Renown));
            Try(o, "influence", () => R(clan.Influence));
            Try(o, "tier", () => clan.Tier);
            Try(o, "fiefs", () => clan.Fiefs.Count);
            Try(o, "troops", () => party.MemberRoster.TotalManCount);
            Try(o, "wounded", () => party.MemberRoster.TotalWounded);
            Try(o, "prisoners", () => party.PrisonRoster.TotalManCount);
            // Loon per dag van alleen de eigen party (niet garnizoenen of andere parties van de clan).
            // De volledige dagelijkse goudverandering staat in snapshot.finance.
            Try(o, "wage", () => party.TotalWage);
            Try(o, "food", () => I(party.Food));
            Try(o, "morale", () => I(party.Morale));
            Try(o, "prosperity", () => I(clan.Fiefs.Sum(t => (double)t.Prosperity)));
            // Saldo bij de bankmod Simple Bank; mag negatief zijn (lening). Zonder die mod valt het weg.
            var bank = BankReader.Read();
            if (bank.HasValue) o["bank"] = bank.Value;
            Try(o, "netWorth", () => (long)hero.Gold + party.ItemRoster.TotalValue + (bank ?? 0));
            // Workshop.ProfitMade is in 1.5.7 Max(0, Capital - InitialCapital): de opgespaarde winst die
            // nog in de werkplaatsen zit, geen bedrag per dag. Het spel keert daar elke dag een vijfde van
            // uit aan de eigenaar (CalculateOwnerIncomeFromWorkshop: ProfitMade / RevenueSmoothenFraction()
            // = 5) en haalt dat van het kapitaal af. Naam blijft voor de oude data.
            Try(o, "workshopIncome", () => hero.OwnedWorkshops.Sum(w => (long)w.ProfitMade));
            // PartyTradeGold is het handelskapitaal dat de karavanen meedragen (inclusief startkapitaal),
            // geen inkomen. De eigenaar krijgt per dag een vijfde van wat boven het startkapitaal uitkomt
            // (CalculateOwnerIncomeFromCaravan). Naam blijft voor de oude data.
            Try(o, "caravanGold", () => hero.OwnedCaravans.Sum(c => (long)c.MobileParty.PartyTradeGold));
            return o;
        }

        /// <summary>
        /// De stand van nu. Zonder heavy (lichte upload, zie HeavyGate) ontbreken world, policyInfo,
        /// captives, relations.lords en relations.notables, en worden ze ook niet uitgerekend. Wat die
        /// blokken onthouden voor een latere volle upload mag daarbij niet verloren gaan: de prijs van
        /// een toernooi waar de speler nu is (RememberPrizeHere). De posities leest de volle upload die
        /// aan elke lichte voorafgaat allemaal in één keer (RememberPositions).
        /// </summary>
        public static JObject Build(bool heavy)
        {
            var o = new JObject();
            Try(o, "key", () => Key());
            Try(o, "hero", () => HeroBlock());
            Try(o, "clan", () => ClanBlock());
            Try(o, "party", () => PartyBlock());
            Try(o, "finance", () => MapValue("finance", () => Finance()));
            Try(o, "members", () => Members());
            Try(o, "fiefs", () => Fiefs());
            Try(o, "workshops", () => Workshops());
            Try(o, "caravans", () => Caravans());
            Try(o, "clanParties", () => ClanParties());
            Try(o, "fleet", () => Fleet());
            Try(o, "kingdom", () => KingdomBlock());
            Try(o, "wars", () => Wars());
            Try(o, "quests", () => Quests());
            Try(o, "prisonerHeroes", () => PrisonerHeroes());
            Try(o, "storyHeroes", () => StoryHeroes());
            if (heavy) Try(o, "captives", () => Captives());
            Try(o, "marriage", () => Marriage());
            Try(o, "relations", () => Relations(heavy));
            Try(o, "policies", () => Policies());
            if (heavy) Try(o, "policyInfo", () => PolicyInfo());
            Try(o, "decisions", () => Decisions());
            Try(o, "warPairs", () => WarPairs());
            Try(o, "warStatus", () => WarStatus());
            Try(o, "armies", () => Armies());
            Try(o, "sieges", () => Sieges());
            if (heavy) Try(o, "world", () => World());
            else RememberPrizeHere();
            return o;
        }

        private static JObject HeroBlock()
        {
            var h = Hero.MainHero;
            var o = new JObject();
            Try(o, "name", () => S(h.Name));
            Try(o, "level", () => h.Level);
            Try(o, "age", () => (int)h.Age);
            Try(o, "gold", () => h.Gold);
            Try(o, "hp", () => h.HitPoints);
            Try(o, "maxHp", () => h.MaxHitPoints);
            Try(o, "culture", () => S(h.Culture.Name));
            Try(o, "skills", () => TopSkills(h, 8));
            // Eigen trekken ziet de speler altijd (karakterscherm), dus zonder de kennis-check van de heren.
            Try(o, "traits", () => Traits(h));
            return o;
        }

        /// <summary>
        /// De vijf zichtbare karaktertrekken als { "honor": 1, "calculating": -1 }, alleen niet-nul
        /// waarden; zonder trekken null (dan valt het veld weg). 1.5.7:
        /// TaleWorlds.CampaignSystem.CharacterDevelopment.DefaultTraits.Honor / Mercy / Valor /
        /// Generosity / Calculating (statische getters, TraitObject) en Hero.GetTraitLevel(TraitObject) → int
        /// (in vanilla -2 tot 2). Elke trek apart afgeschermd.
        /// </summary>
        private static JObject Traits(Hero h)
        {
            var o = new JObject();
            Trait(o, "honor", h, () => DefaultTraits.Honor);
            Trait(o, "mercy", h, () => DefaultTraits.Mercy);
            Trait(o, "valor", h, () => DefaultTraits.Valor);
            Trait(o, "generosity", h, () => DefaultTraits.Generosity);
            Trait(o, "calculating", h, () => DefaultTraits.Calculating);
            return o.Count == 0 ? null : o;
        }

        private static void Trait(JObject o, string key, Hero h, Func<TraitObject> trait)
        {
            try
            {
                var v = h.GetTraitLevel(trait());
                if (v != 0) o[key] = v;
            }
            catch (Exception e)
            {
                Log.ErrorOnce("trait " + key, e);
            }
        }

        private static JArray TopSkills(Hero h, int count)
        {
            var arr = new JArray();
            // 1.5.7: Skills staat in de namespace TaleWorlds.CampaignSystem.Extensions.
            var top = TaleWorlds.CampaignSystem.Extensions.Skills.All
                .Select(s => new { Skill = s, Value = h.GetSkillValue(s) })
                .Where(s => s.Value > 0)
                .OrderByDescending(s => s.Value)
                .Take(count);
            foreach (var s in top) arr.Add(SkillItem(s.Skill, s.Value));
            return arr;
        }

        /// <summary>Alle skills boven nul, hoogste eerst.</summary>
        private static JArray AllSkills(Hero h)
        {
            return TopSkills(h, int.MaxValue);
        }

        /// <summary>Focuspunten boven nul, hoogste eerst.</summary>
        private static JArray Focus(Hero h)
        {
            var arr = new JArray();
            var dev = h.HeroDeveloper;
            if (dev == null) return arr;
            var all = TaleWorlds.CampaignSystem.Extensions.Skills.All
                .Select(s => new { Skill = s, Value = dev.GetFocus(s) })
                .Where(s => s.Value > 0)
                .OrderByDescending(s => s.Value);
            foreach (var s in all) arr.Add(SkillItem(s.Skill, s.Value));
            return arr;
        }

        /// <summary>
        /// Eén skill-regel: id, name, value. id is SkillObject.StringId zoals het spel hem heeft
        /// (1.5.7: MBObjectBase.StringId, bv. "Steward", "OneHanded"), dus niet in kleine letters en
        /// niet vertaald: de site matcht op id, want name is vertaald. Valt id of name weg, dan blijft
        /// de rest van de regel staan.
        /// </summary>
        private static JObject SkillItem(SkillObject skill, int value)
        {
            var o = new JObject();
            Try(o, "id", () => skill.StringId);
            Try(o, "name", () => S(skill.Name));
            o["value"] = value;
            return o;
        }

        private static JObject ClanBlock()
        {
            var c = Clan.PlayerClan;
            var o = new JObject();
            Try(o, "name", () => S(c.Name));
            Try(o, "tier", () => c.Tier);
            Try(o, "renown", () => R(c.Renown));
            Try(o, "influence", () => R(c.Influence));
            Try(o, "kingdom", () => c.Kingdom == null ? null : S(c.Kingdom.Name));
            Try(o, "isMercenary", () => c.IsUnderMercenaryService);
            // Positie van de speler voor het advies: "ruler", "vassal", "mercenary" of "none". Staat hier
            // en niet in "kingdom", omdat dat blok zonder koninkrijk ontbreekt. Een huurling heeft in 1.5.7
            // ook een Kingdom (het rijk waarvoor hij vecht), dus huurling gaat vóór vazal.
            Try(o, "role", () => Role(c));
            Try(o, "parties", () => c.WarPartyComponents.Count);
            Try(o, "partyLimit", () => c.WarPartyLimit); // 1.5.7: CommanderLimit heet nu WarPartyLimit
            Try(o, "companions", () => c.Companions.Count);
            Try(o, "companionLimit", () => c.CompanionLimit);
            // Voor de look van de site. Culture, Kingdom, Color en Color2 zijn in 1.5.7 openbare
            // getters op Clan, Kingdom en BasicCultureObject; StringId komt van MBObjectBase.
            Try(o, "cultureId", () => c.Culture == null ? null : Id(c.Culture.StringId));
            // Zonder koninkrijk expliciet null, zodat de site weet dat de clan op zichzelf staat.
            Try(o, "kingdomId", () => c.Kingdom == null ? JValue.CreateNull() : Id(c.Kingdom.StringId));
            Try(o, "color", () => Hex(c.Color));
            Try(o, "color2", () => Hex(c.Color2));
            // Zonder koninkrijk vallen deze twee weg.
            Try(o, "kingdomColor", () => c.Kingdom == null ? null : Hex(c.Kingdom.Color));
            Try(o, "kingdomColor2", () => c.Kingdom == null ? null : Hex(c.Kingdom.Color2));
            Try(o, "cultureColor", () => c.Culture == null ? null : Hex(c.Culture.Color));
            Try(o, "cultureColor2", () => c.Culture == null ? null : Hex(c.Culture.Color2));
            return o;
        }

        private static JObject PartyBlock()
        {
            var p = MobileParty.MainParty;
            var o = new JObject();
            Try(o, "troops", () => p.MemberRoster.TotalManCount);
            Try(o, "healthy", () => p.MemberRoster.TotalHealthyCount);
            Try(o, "wounded", () => p.MemberRoster.TotalWounded);
            Try(o, "prisoners", () => p.PrisonRoster.TotalManCount);
            Try(o, "sizeLimit", () => p.Party.PartySizeLimit);
            Try(o, "morale", () => R(p.Morale));
            Try(o, "food", () => R(p.Food));
            // FoodChange (en dus foodDays) leest via DefaultMobilePartyFoodConsumptionModel.CalculatePerkEffects
            // het terrein onder de party (MapSceneWrapper.GetFaceTerrainType(CurrentNavigationFace)).
            Try(o, "foodChange", () => MapValue("foodChange", () => Math.Round(p.FoodChange, 2)));
            Try(o, "foodDays", () => MapValue("foodDays", () => p.GetNumDaysForFoodToLast()));
            Try(o, "wage", () => p.TotalWage);
            Try(o, "speed", () => MapValue("speed", () => Math.Round(p.Speed, 2)));
            // Voor de handelsroute in de site. 1.5.7: MobileParty.InventoryCapacity → int en
            // MobileParty.TotalWeightCarried → float (openbare getters; ze rekenen via
            // Campaign.Current.Models.InventoryCapacityModel, CalculateInventoryCapacity en
            // CalculateTotalWeightCarried, met War Sails ook de schepen). TotalWeightCarried vult
            // daarbij de eigen gewichtscache van de party (_totalWeightCarriedCache), net als het
            // inventarisscherm; dat is geen waarde in het spel. Via MapValue, net als speed: de
            // bodies zijn in de referentiebestanden leeg, dus niet te bewijzen dat ze werken zonder
            // kaartweergave; zo gaat buiten de kaart de laatst gelezen waarde mee.
            Try(o, "capacity", () => MapValue("capacity", () => p.InventoryCapacity));
            Try(o, "weight", () => MapValue("weight", () => R(p.TotalWeightCarried)));
            TryPos(o, "position", "party position", () => Pos(p.Position));
            Try(o, "cargo", () => Cargo(p));
            Try(o, "army", () => p.Army == null ? null : S(p.Army.Name));
            Try(o, "inSettlement", () => p.CurrentSettlement == null ? null : S(p.CurrentSettlement.Name));
            Try(o, "lastSettlement", () => p.LastVisitedSettlement == null ? null : S(p.LastVisitedSettlement.Name));
            Try(o, "roster", () =>
            {
                var arr = new JArray();
                var stock = ItemsPerCategory(p);
                foreach (var e in p.MemberRoster.GetTroopRoster()
                             .Where(e => e.Character != null && !e.Character.IsHero)
                             .OrderByDescending(e => e.Character.Tier).ThenByDescending(e => e.Number)
                             .Take(MaxRoster))
                {
                    var troop = e;
                    var row = new JObject
                    {
                        ["name"] = S(e.Character.Name),
                        ["tier"] = e.Character.Tier,
                        ["count"] = e.Number,
                        ["wounded"] = e.WoundedNumber,
                        ["mounted"] = e.Character.IsMounted,
                        ["ranged"] = e.Character.IsRanged
                    };
                    Try(row, "upgrades", () => Upgrades(p.Party, troop, stock));
                    arr.Add(row);
                }
                return arr;
            });
            return o;
        }

        // Tot 0.9.1 was dit 60; een grote party zat daar precies op, en de laagste rangen vielen weg: juist de
        // manschappen die nog omhoog kunnen.
        private const int MaxRoster = 120;
        private const int MaxUpgrades = 4;

        /// <summary>
        /// Waar een regel van de party naartoe kan (sinds 0.10.0), zoals het partyscherm het toont
        /// (PartyCharacterVM.InitializeUpgrades, UpgradeTargetVM en UpgradeRequirementsVM):
        /// [{ name, ready, gold, item?, itemHave?, perk?, perkMissing? }]. Leeg = hoogste rang.
        /// - ready: hoeveel man genoeg ervaring heeft: TroopRosterElement.Xp (van de hele regel samen) gedeeld door
        ///   CharacterObject.GetUpgradeXpCost(PartyBase, int) → int, hooguit het aantal man. Goud, voorwerp en perk
        ///   tellen daarin niet mee. Bij twee doelen is het dezelfde ervaring: niet optellen.
        /// - gold: per man, CharacterObject.GetUpgradeGoldCost(PartyBase, int) → int.
        /// - item: de soort voorwerp (paard) die elke man kost, CharacterObject.UpgradeRequiresItemFromCategory van het
        ///   doel → ItemCategory; itemHave: hoeveel de party daarvan bij zich heeft.
        /// - perk: PartyTroopUpgradeModel.DoesPartyHaveRequiredPerksForUpgrade(PartyBase, CharacterObject,
        ///   CharacterObject, out PerkObject) → bool; perkMissing alleen als die perk ontbreekt.
        /// 1.5.7: CharacterObject.UpgradeTargets → CharacterObject[]; de index telt mee in de kosten, dus een leeg
        /// doel overslaan en niet eruit filteren. Nooit PartyScreenLogic, die voert de upgrade uit.
        /// Voetvolk, schutter, ruiter of ruiter met boog volgt uit mounted en ranged. Rond 60 tot 130 B per doel.
        /// </summary>
        private static JArray Upgrades(PartyBase party, TroopRosterElement troop, Dictionary<ItemCategory, int> stock)
        {
            var arr = new JArray();
            var from = troop.Character;
            var targets = from.UpgradeTargets;
            for (var n = 0; targets != null && n < targets.Length && arr.Count < MaxUpgrades; n++)
            {
                var i = n;
                var to = targets[i];
                if (to == null) continue;
                var o = new JObject();
                Try(o, "name", () => S(to.Name));
                Try(o, "ready", () =>
                {
                    var cost = from.GetUpgradeXpCost(party, i);
                    return cost <= 0 ? troop.Number : Math.Max(0, Math.Min(troop.Number, troop.Xp / cost));
                });
                Try(o, "gold", () => from.GetUpgradeGoldCost(party, i));
                try
                {
                    var need = to.UpgradeRequiresItemFromCategory;
                    if (need != null)
                    {
                        o["item"] = S(need.GetName());
                        if (stock != null) o["itemHave"] = stock.TryGetValue(need, out var have) ? have : 0;
                    }
                }
                catch (Exception e)
                {
                    Log.ErrorOnce("field upgrade item", e);
                }
                try
                {
                    var has = Campaign.Current.Models.PartyTroopUpgradeModel.DoesPartyHaveRequiredPerksForUpgrade(party, from, to, out var perk);
                    if (perk != null) o["perk"] = S(perk.Name);
                    if (!has) o["perkMissing"] = true;
                }
                catch (Exception e)
                {
                    Log.ErrorOnce("field upgrade perk", e);
                }
                arr.Add(o);
            }
            return arr;
        }

        /// <summary>Hoeveel de party van elke soort voorwerp bij zich heeft, voor itemHave; null als het niet lukt.</summary>
        private static Dictionary<ItemCategory, int> ItemsPerCategory(MobileParty p)
        {
            try
            {
                var map = new Dictionary<ItemCategory, int>();
                foreach (var e in p.ItemRoster.ToList())
                {
                    var item = e.EquipmentElement.Item;
                    if (item == null || item.ItemCategory == null) continue;
                    map.TryGetValue(item.ItemCategory, out var n);
                    map[item.ItemCategory] = n + e.Amount;
                }
                return map;
            }
            catch (Exception e)
            {
                Log.ErrorOnce("upgrade items", e);
                return null;
            }
        }

        private const int MaxCargo = 40;

        /// <summary>
        /// Handelsgoederen in de inventaris van de party, meeste eerst, hooguit MaxCargo:
        /// [{ item, name, count, weight }]. Zelfde test als Trade(): ItemObject.ItemCategory.IsTradeGood.
        /// 1.5.7: MobileParty.ItemRoster → ItemRoster (IEnumerable&lt;ItemRosterElement&gt;);
        /// ItemRosterElement.EquipmentElement.Item → ItemObject en ItemRosterElement.Amount → int;
        /// ItemObject.Weight → float (gewicht per stuk, zonder modifier). Hetzelfde goed kan met
        /// verschillende modifiers meer dan eens in de roster staan; de aantallen worden opgeteld.
        /// Zonder handelsgoederen een lege lijst. Elk element apart afgeschermd.
        /// </summary>
        private static JArray Cargo(MobileParty p)
        {
            var counts = new Dictionary<ItemObject, int>();
            // Eerst kopiëren, zoals bij de trade rumors.
            foreach (var e in p.ItemRoster.ToList())
            {
                try
                {
                    var item = e.EquipmentElement.Item;
                    var amount = e.Amount;
                    if (item == null || amount <= 0) continue;
                    var cat = item.ItemCategory;
                    if (cat == null || !cat.IsTradeGood) continue;
                    counts.TryGetValue(item, out var n);
                    counts[item] = n + amount;
                }
                catch (Exception ex)
                {
                    Log.ErrorOnce("cargo element", ex);
                }
            }
            var arr = new JArray();
            foreach (var kv in counts.OrderByDescending(x => x.Value).Take(MaxCargo))
            {
                var item = kv.Key;
                var count = kv.Value;
                TryAdd(arr, "cargo item", () =>
                {
                    var id = Id(item.StringId);
                    if (id == null) return null;
                    var c = new JObject { ["item"] = id };
                    Try(c, "name", () => S(item.Name));
                    c["count"] = count;
                    Try(c, "weight", () => Math.Round(item.Weight, 2));
                    return c;
                });
            }
            return arr;
        }

        /// <summary>
        /// Een kaartpositie als Vec2, of null als hij ongeldig of (0, 0) is (een niet gezette
        /// CampaignVec2). 1.5.7 (War Sails): MobileParty.Position en Settlement.Position /
        /// Settlement.GatePosition zijn TaleWorlds.CampaignSystem.CampaignVec2 (struct, geen Vec2 meer);
        /// CampaignVec2.ToVec2() → TaleWorlds.Library.Vec2 met openbare velden x en y;
        /// Vec2.IsValid (getter) en Vec2.IsNonZero(). Bewust niet CampaignVec2.Face of IsValid(): die
        /// kunnen de navmesh van de kaart raadplegen.
        /// </summary>
        private static TaleWorlds.Library.Vec2? Pos(CampaignVec2 p)
        {
            var v = p.ToVec2();
            return v.IsValid && v.IsNonZero() ? v : (TaleWorlds.Library.Vec2?)null;
        }

        /// <summary>
        /// Zet x en y (kaarteenheden, 1 decimaal) uit een positie, in een eigen try. Via MapValue
        /// onder sleutel key: de poortpositie van een nederzetting en de navmesh-cache in CampaignVec2
        /// horen bij de kaartscène (zie MapReady), en de bodies zijn in de referentiebestanden leeg.
        /// Buiten de kaart gaat dus de laatst gelezen positie mee. Zonder geldige positie vallen
        /// beide weg.
        /// </summary>
        private static void TryPos(JObject o, string key, string what, Func<TaleWorlds.Library.Vec2?> read)
        {
            try
            {
                var xy = MapValue(key, () =>
                {
                    var v = read();
                    return v == null ? null : new JObject { ["x"] = R(v.Value.x), ["y"] = R(v.Value.y) };
                }) as JObject;
                if (xy == null) return;
                o["x"] = xy["x"];
                o["y"] = xy["y"];
            }
            catch (Exception e)
            {
                Log.ErrorOnce("field " + what, e);
            }
        }

        /// <summary>
        /// x en y van een nederzetting: de poort, anders Settlement.Position. Eén sleutel per
        /// nederzetting voor world.trade, world.clans en world.places samen.
        /// </summary>
        private static void TryPlacePos(JObject o, Settlement place, string what)
        {
            TryPos(o, PositionKey(place), what, () => Pos(place.GatePosition) ?? Pos(place.Position));
        }

        private static string PositionKey(Settlement place) { return "position:" + Id(place.StringId); }

        /// <summary>
        /// De verwachte goudverandering per dag voor de hele clan, met dezelfde regels als de tooltip
        /// bij het goud in het spel. CampaignUIHelper.GetDenarTooltip roept in 1.5.7
        /// CalculateClanGoldChange(Clan.PlayerClan, true, false, false) aan; wij ook:
        /// clan, includeDescriptions = true (regels met namen), applyWithdrawals = false (niets
        /// toepassen: in DefaultClanFinanceModel staat elke wijziging, zoals set_Gold, ChangeGold,
        /// set_PartyTradeGold, AddRenown en de wallets van het koninkrijk, achter deze vlag),
        /// includeDetails = false (samengevatte regels). Via Campaign.Current.Models komt het actieve
        /// model mee, ook een vervangend model van een andere mod; Simple Bank (Birke.BankFinanceModel)
        /// voegt zo zijn rente als regel toe en verandert daarbij niets.
        /// income is de som van de positieve regels, expenses die van de negatieve (dus negatief).
        /// </summary>
        private static JObject Finance()
        {
            var change = Campaign.Current.Models.ClanFinanceModel.CalculateClanGoldChange(Clan.PlayerClan, true, false, false);
            var o = new JObject();
            Try(o, "dailyChange", () => change.RoundedResultNumber);
            long income = 0, expenses = 0;
            var lines = new JArray();
            foreach (var line in change.GetLines())
            {
                var value = (long)Math.Round(line.Item2);
                if (value == 0) continue;
                if (value > 0) income += value; else expenses += value;
                if (lines.Count >= 40) continue;
                var name = line.Item1;
                TryAdd(lines, "finance line", () => new JObject { ["name"] = S(name), ["value"] = value });
            }
            o["income"] = income;
            o["expenses"] = expenses;
            o["lines"] = lines;
            return o;
        }

        private static JArray Members()
        {
            var arr = new JArray();
            foreach (var h in Clan.PlayerClan.Heroes.Where(h => h != null && h.IsAlive).Take(80))
            {
                var hero = h;
                var o = new JObject();
                Try(o, "name", () => S(hero.Name));
                Try(o, "age", () => (int)hero.Age);
                Try(o, "level", () => hero.Level);
                // 1.5.7: Hero.Culture is een openbaar veld (CultureObject); StringId van MBObjectBase.
                Try(o, "cultureId", () => hero.Culture == null ? null : Id(hero.Culture.StringId));
                Try(o, "culture", () => hero.Culture == null ? null : S(hero.Culture.Name));
                Try(o, "isMain", () => hero == Hero.MainHero);
                Try(o, "isChild", () => hero.IsChild);
                Try(o, "isCompanion", () => hero.IsPlayerCompanion);
                Try(o, "hp", () => hero.HitPoints);
                Try(o, "maxHp", () => hero.MaxHitPoints);
                Try(o, "prisoner", () => hero.IsPrisoner);
                Try(o, "state", () => S(hero.HeroState));
                Try(o, "settlement", () => hero.CurrentSettlement == null ? null : S(hero.CurrentSettlement.Name));
                Try(o, "party", () => hero.PartyBelongedTo == null ? null : S(hero.PartyBelongedTo.Name));
                Try(o, "leadsParty", () => hero.PartyBelongedTo != null && hero.PartyBelongedTo.LeaderHero == hero);
                Try(o, "governorOf", () => hero.GovernorOf == null ? null : S(hero.GovernorOf.Name));
                Try(o, "spouse", () => hero.Spouse == null ? null : S(hero.Spouse.Name));
                // Was de top 3; nu alle skills boven nul, nog steeds hoogste eerst.
                Try(o, "skills", () => AllSkills(hero));
                Try(o, "focus", () => Focus(hero));
                TryUnspent(o, hero);
                arr.Add(o);
            }
            return arr;
        }

        /// <summary>
        /// Wat een volwassen clanlid nog te verdelen heeft (sinds 0.9.0): unspentFocus, unspentAttributes en
        /// unspentPerks, ook als het 0 is, zodat de site 0 van "oude mod" kan onderscheiden. Kinderen krijgen
        /// geen van drie. Dit staat in het spel op het karakterscherm (CharacterDeveloperHeroItemVM:
        /// OrgUnspentFocusPoints, OrgUnspentAttributePoints, GetNumberOfUnselectedPerks).
        /// 1.5.7: Hero.HeroDeveloper; HeroDeveloper.UnspentFocusPoints en UnspentAttributePoints → int
        /// (openbare getters). Rond 55 B per lid.
        /// </summary>
        private static void TryUnspent(JObject o, Hero hero)
        {
            Try(o, "unspentFocus", () => hero.IsChild || hero.HeroDeveloper == null ? null : (JToken)hero.HeroDeveloper.UnspentFocusPoints);
            Try(o, "unspentAttributes", () => hero.IsChild || hero.HeroDeveloper == null ? null : (JToken)hero.HeroDeveloper.UnspentAttributePoints);
            Try(o, "unspentPerks", () => hero.IsChild ? null : (JToken)UnspentPerks(hero));
        }

        /// <summary>
        /// Hoeveel perkkeuzes nog openstaan: de skill is hoog genoeg en van het paar is nog niets gekozen.
        /// Een paar telt één keer, een perk zonder alternatief ook. 1.5.7: PerkObject.All
        /// (MBReadOnlyList&lt;PerkObject&gt;), PerkObject.Skill, RequiredSkillValue (float) en AlternativePerk;
        /// Hero.GetPerkValue(PerkObject) → bool. Geen aanroep van een methode die zelf perks kiest.
        /// </summary>
        private static int UnspentPerks(Hero h)
        {
            var pairDone = new HashSet<PerkObject>();
            var open = 0;
            foreach (var p in PerkObject.All)
            {
                if (p == null || p.Skill == null || pairDone.Contains(p)) continue;
                if (h.GetSkillValue(p.Skill) < p.RequiredSkillValue) continue;
                var other = p.AlternativePerk;
                if (other != null) pairDone.Add(other);
                if (!h.GetPerkValue(p) && (other == null || !h.GetPerkValue(other))) open++;
            }
            return open;
        }

        private static JArray Fiefs()
        {
            var arr = new JArray();
            var explain = ExplainSet();
            foreach (var t in Clan.PlayerClan.Fiefs)
            {
                var town = t;
                var o = new JObject();
                Try(o, "name", () => S(town.Name));
                Try(o, "type", () => town.IsTown ? "town" : "castle");
                // 1.5.7: Town.Culture is een openbare getter (CultureObject).
                Try(o, "cultureId", () => town.Culture == null ? null : Id(town.Culture.StringId));
                Try(o, "culture", () => town.Culture == null ? null : S(town.Culture.Name));
                Try(o, "prosperity", () => R(town.Prosperity));
                Try(o, "prosperityChange", () => Math.Round(town.ProsperityChange, 2));
                Try(o, "loyalty", () => R(town.Loyalty));
                Try(o, "loyaltyChange", () => Math.Round(town.LoyaltyChange, 2));
                Try(o, "loyaltyWhy", () => LoyaltyWhy(town));
                Try(o, "security", () => R(town.Security));
                Try(o, "securityChange", () => MapValue("securityChange:" + town.Settlement.StringId, () => Math.Round(town.SecurityChange, 2)));
                Try(o, "food", () => R(town.FoodStocks));
                Try(o, "foodChange", () => Math.Round(town.FoodChange, 2));
                Try(o, "militia", () => R(town.Militia));
                Try(o, "garrison", () => town.GarrisonParty == null ? 0 : town.GarrisonParty.MemberRoster.TotalManCount);
                Try(o, "garrisonWage", () => MapValue("garrisonWage:" + town.Settlement.StringId, () => town.GarrisonParty == null ? 0 : town.GarrisonParty.TotalWage));
                Try(o, "income", () => MapValue("income:" + town.Settlement.StringId, () => FiefIncome(town)));
                Try(o, "governor", () => town.Governor == null ? null : S(town.Governor.Name));
                Try(o, "building", () => town.CurrentBuilding == null ? null : S(town.CurrentBuilding.Name));
                Try(o, "underSiege", () => town.Settlement.IsUnderSiege);
                Try(o, "villages", () =>
                {
                    var v = new JArray();
                    foreach (var bound in town.Settlement.BoundVillages)
                    {
                        var village = bound;
                        var row = new JObject
                        {
                            ["name"] = S(village.Name),
                            ["hearth"] = Math.Round(village.Hearth),
                            ["state"] = S(village.VillageState)
                        };
                        // Zie FiefIncome: ook hier applyWithdrawals altijd false.
                        Try(row, "income", () => MapValue("income:" + village.Settlement.StringId, () =>
                            Campaign.Current.Models.ClanFinanceModel.CalculateVillageIncome(
                                Clan.PlayerClan, village, applyWithdrawals: false)));
                        v.Add(row);
                    }
                    return v;
                });
                if (explain.Contains(town)) Try(o, "explain", () => Explain(town));
                arr.Add(o);
            }
            return arr;
        }

        /// <summary>
        /// Wat een leengoed per dag opbrengt (sinds 0.9.0): { tax, tariffs, projects }, hele denar. De
        /// dorpen staan per dorp in villages[].income, het loon van het garnizoen in garrisonWage. Samen zijn
        /// dat de regels die het clanscherm per leengoed toont (ClanSettlementItemVM.ProfitItemProperties;
        /// ProfitItemPropertyVM.PropertyType kent Tax, Tariff, Garrison, Village en Governor; waar projects daar onder valt is niet te zien). tax plus
        /// tariffs plus projects plus de dorpen, over alle leengoederen, hoort uit te komen op de regel
        /// "Settlement Income" in finance; die rekent met dezelfde modellen.
        /// 1.5.7: SettlementTaxModel.CalculateTownTax(Town, bool includeDescriptions) → ExplainedNumber;
        /// ClanFinanceModel.CalculateTownIncomeFromTariffs(Clan, Town, bool applyWithdrawals) →
        /// ExplainedNumber; CalculateTownIncomeFromProjects(Town) → int; CalculateVillageIncome(Clan,
        /// Village, bool applyWithdrawals) → int. applyWithdrawals = true boekt het geld af: hier altijd
        /// false, met de naam erbij. Loopt net als Finance() via MapValue. Rond 75 B per leengoed plus 14 B per dorp.
        /// </summary>
        private static JObject FiefIncome(Town town)
        {
            var models = Campaign.Current.Models;
            var o = new JObject();
            Try(o, "tax", () => models.SettlementTaxModel.CalculateTownTax(town, includeDescriptions: false).RoundedResultNumber);
            Try(o, "tariffs", () => models.ClanFinanceModel.CalculateTownIncomeFromTariffs(Clan.PlayerClan, town, applyWithdrawals: false).RoundedResultNumber);
            Try(o, "projects", () => models.ClanFinanceModel.CalculateTownIncomeFromProjects(town));
            return o.Count == 0 ? null : o;
        }

        /// <summary>
        /// Hooguit zoveel fiefs krijgen "explain" (rond 1 tot 2 kB per fief): de fiefs met de laagste
        /// loyaliteit, want daar zit het werk. Zo blijft het blok onder de 30 kB, ook bij 30+ fiefs.
        /// </summary>
        private const int MaxExplainFiefs = 15;
        private static bool _explainCapLogged;

        /// <summary>
        /// De fiefs die "explain" krijgen. Leeg zolang de kaart niet klaar is (eerste snapshot van een
        /// sessie en bij afsluiten): Town.SecurityChangeExplanation rekent via de afstandscache van de
        /// kaart (DefaultSettlementSecurityModel.CalculateGarrisonEffectsOnSecurity →
        /// MapDistanceModel.GetDistance), zie MapReady. De andere vier gaan voor de eenvoud mee achter
        /// dezelfde vlag. Geen onthouden waarde: dan valt "explain" in die snapshot weg.
        /// </summary>
        private static HashSet<Town> ExplainSet()
        {
            var set = new HashSet<Town>();
            if (!MapReady) return set;
            try
            {
                var fiefs = Clan.PlayerClan.Fiefs.Where(x => x != null).ToList();
                if (fiefs.Count > MaxExplainFiefs && !_explainCapLogged)
                {
                    _explainCapLogged = true;
                    Log.Info("fiefs: " + fiefs.Count + " fiefs, explain only for the " + MaxExplainFiefs + " with the lowest loyalty");
                }
                foreach (var t in fiefs.OrderBy(x => SafeLoyalty(x)).Take(MaxExplainFiefs)) set.Add(t);
            }
            catch (Exception e)
            {
                Log.ErrorOnce("explain set", e);
            }
            return set;
        }

        private static float SafeLoyalty(Town t)
        {
            try { return t.Loyalty; } catch { return 0f; }
        }

        /// <summary>
        /// De tooltips uit het stadsscherm: per onderdeel de regels achter de verandering per dag.
        /// 1.5.7: de openbare getters op Town die het spel zelf voor die tooltips gebruikt, elk een
        /// nieuw ExplainedNumber uit het actieve model met includeDescriptions = true:
        /// - Town.LoyaltyChangeExplanation → SettlementLoyaltyModel.CalculateLoyaltyChange(Town, true);
        /// - Town.SecurityChangeExplanation → SettlementSecurityModel.CalculateSecurityChange(Town, true);
        /// - Town.FoodChangeExplanation → SettlementFoodModel.CalculateTownFoodStocksChange(Town, true, true)
        ///   (includeMarketStocks, includeDescriptions; Town.FoodChange gebruikt (true, false));
        /// - Town.ProsperityChangeExplanation → SettlementProsperityModel.CalculateProsperityChange(Town, true);
        /// - Town.MilitiaChangeExplanation → SettlementMilitiaModel.CalculateMilitiaChange(Settlement, true).
        /// De IL van de Default-modellen en de NavalDLC-modellen (die het basismodel aanroepen en er een
        /// regel bij zetten) is nagekeken: ze schrijven alleen in het eigen, lokale ExplainedNumber.
        /// Elk onderdeel apart afgeschermd; zonder regels valt het onderdeel weg.
        /// </summary>
        private static JObject Explain(Town town)
        {
            var o = new JObject();
            Try(o, "loyalty", () => Lines(town.LoyaltyChangeExplanation, "loyalty"));
            Try(o, "security", () => Lines(town.SecurityChangeExplanation, "security"));
            Try(o, "food", () => Lines(town.FoodChangeExplanation, "food"));
            Try(o, "prosperity", () => Lines(town.ProsperityChangeExplanation, "prosperity"));
            Try(o, "militia", () => Lines(town.MilitiaChangeExplanation, "militia"));
            return o.Count == 0 ? null : o;
        }

        private const int MaxExplainLines = 20;

        /// <summary>
        /// De regels van een ExplainedNumber als [{ name, value }], waarde op 2 decimalen; regels die op
        /// 0 uitkomen vallen weg, hooguit MaxExplainLines. Leeg → null.
        /// </summary>
        private static JArray Lines(ExplainedNumber n, string what)
        {
            var arr = new JArray();
            foreach (var line in n.GetLines())
            {
                if (arr.Count >= MaxExplainLines) break;
                var value = Math.Round(line.Item2, 2);
                if (value == 0) continue;
                var name = line.Item1;
                TryAdd(arr, "explain " + what, () => new JObject { ["name"] = S(name), ["value"] = value });
            }
            return arr.Count == 0 ? null : arr;
        }

        private const int MaxLoyaltyLines = 20;

        /// <summary>
        /// De regels achter de loyaliteitsverandering per dag, zoals de tooltip in het spel ze toont.
        /// 1.5.7: SettlementLoyaltyModel.CalculateLoyaltyChange(Town, bool includeDescriptions) →
        /// ExplainedNumber; ExplainedNumber.GetLines() → List&lt;(string, float)&gt;. Met
        /// includeDescriptions = true komen de namen mee. Het model rekent in een nieuw, lokaal
        /// ExplainedNumber en zet niets in het spel: Town.LoyaltyChange (hierboven) en
        /// Town.LoyaltyChangeExplanation lezen hetzelfde model bij elke weergave. Via
        /// Campaign.Current.Models komt het actieve model mee, ook dat van een andere mod.
        /// Regels die op 0,00 uitkomen vallen weg, hooguit MaxLoyaltyLines.
        /// </summary>
        private static JArray LoyaltyWhy(Town town)
        {
            var change = Campaign.Current.Models.SettlementLoyaltyModel.CalculateLoyaltyChange(town, true);
            var arr = new JArray();
            foreach (var line in change.GetLines())
            {
                if (arr.Count >= MaxLoyaltyLines) break;
                var value = Math.Round(line.Item2, 2);
                if (value == 0) continue;
                var name = line.Item1;
                TryAdd(arr, "loyalty line", () => new JObject { ["name"] = S(name), ["value"] = value });
            }
            return arr;
        }

        /// <summary>
        /// De werkplaatsen van de speler: [{ type, typeId, town, profit, capital, initialCapital, lowLimit, expense,
        /// idleDays, rebellious, inputsInMarket, inputsFromWarehouse, toWarehouse }]. Vanaf typeId sinds 0.9.1.
        /// Samen zijn dat de gegevens achter de status op het clanscherm (ClanFinanceWorkshopItemVM.GetWorkshopStatus:
        /// draait, ligt stil, geen grondstof, geen winst, opstand in de stad); de tekst zelf is privé in dat scherm.
        /// 1.5.7: Workshop.InitialCapital, Workshop.Expense → int; WorkshopModel.CapitalLowLimit → int;
        /// Workshop.LastRunCampaignTime → CampaignTime; Town.InRebelliousState (openbaar veld, bool). Uit
        /// IWorkshopWarehouseCampaignBehavior alleen de lezers, nooit de twee Set-methoden:
        /// - IsRawMaterialsSufficientInTownMarket(Workshop) → bool: genoeg grondstof op de markt van de stad;
        /// - IsGettingInputsFromWarehouse(Workshop) → bool: grondstof komt uit het eigen magazijn;
        /// - GetStockProductionInWarehouseRatio(Workshop) → float: deel van de productie dat naar het magazijn
        ///   gaat in plaats van naar de markt.
        /// Alles gaat mee, ook false en 0: ontbreekt een veld, dan is het niet gelezen. Rond 200 B extra per werkplaats.
        /// </summary>
        private static JArray Workshops()
        {
            IWorkshopWarehouseCampaignBehavior warehouse = null;
            try
            {
                warehouse = Campaign.Current.GetCampaignBehavior<IWorkshopWarehouseCampaignBehavior>();
            }
            catch (Exception e)
            {
                Log.ErrorOnce("workshop warehouse", e);
            }
            var arr = new JArray();
            foreach (var w in Hero.MainHero.OwnedWorkshops)
            {
                var ws = w;
                var o = new JObject();
                Try(o, "type", () => S(ws.WorkshopType.Name));
                // Zelfde id als in world.workshopTypes.
                Try(o, "typeId", () => Id(ws.WorkshopType.StringId));
                Try(o, "town", () => S(ws.Settlement.Name));
                // Opgespaarde winst in de werkplaats (Capital - InitialCapital), geen bedrag per dag;
                // zie workshopIncome in Key().
                Try(o, "profit", () => ws.ProfitMade);
                Try(o, "capital", () => ws.Capital);
                Try(o, "initialCapital", () => ws.InitialCapital);
                Try(o, "lowLimit", () => Campaign.Current.Models.WorkshopModel.CapitalLowLimit);
                Try(o, "expense", () => ws.Expense);
                Try(o, "idleDays", () => IdleDays(ws.LastRunCampaignTime));
                Try(o, "rebellious", () => ws.Settlement.Town.InRebelliousState);
                if (warehouse != null)
                {
                    Try(o, "inputsInMarket", () => warehouse.IsRawMaterialsSufficientInTownMarket(ws));
                    Try(o, "inputsFromWarehouse", () => warehouse.IsGettingInputsFromWarehouse(ws));
                    Try(o, "toWarehouse", () => Math.Round(warehouse.GetStockProductionInWarehouseRatio(ws), 2));
                }
                arr.Add(o);
            }
            return arr;
        }

        /// <summary>Dagen sinds dat moment; null als het nooit gezet is (nul) of in de toekomst ligt (CampaignTime.Never).</summary>
        private static JToken IdleDays(CampaignTime last)
        {
            var at = last.ToDays;
            var days = CampaignTime.Now.ToDays - at;
            return at <= 0 || days < 0 ? null : (JToken)Math.Round(days, 1);
        }

        private static JArray Caravans()
        {
            var arr = new JArray();
            foreach (var c in Hero.MainHero.OwnedCaravans)
            {
                var caravan = c;
                var o = new JObject();
                Try(o, "name", () => S(caravan.MobileParty.Name));
                Try(o, "leader", () => caravan.MobileParty.LeaderHero == null ? null : S(caravan.MobileParty.LeaderHero.Name));
                // Handelskapitaal dat de karavaan meedraagt, geen inkomen; zie caravanGold in Key().
                Try(o, "gold", () => caravan.MobileParty.PartyTradeGold);
                Try(o, "troops", () => caravan.MobileParty.MemberRoster.TotalManCount);
                // Loon per dag, net als party.wage (sinds 0.9.0).
                Try(o, "wage", () => caravan.MobileParty.TotalWage);
                Try(o, "target", () => caravan.MobileParty.TargetSettlement == null ? null : S(caravan.MobileParty.TargetSettlement.Name));
                arr.Add(o);
            }
            return arr;
        }

        private const int MaxClanParties = 40;

        /// <summary>
        /// De andere parties van de clan met hun loon per dag (sinds 0.9.0): [{ name, leader?, troops, wage }],
        /// duurste eerst. De hoofdparty staat in party.wage, karavanen in caravans[].wage en garnizoenen in
        /// fiefs[].garrisonWage. Zichtbaar op het clanscherm, tab Parties (ClanPartyItemVM.ExpenseItem →
        /// ClanFinanceExpenseItemVM.CurrentWage). 1.5.7: Clan.WarPartyComponents
        /// (MBReadOnlyList&lt;WarPartyComponent&gt;), PartyComponent.MobileParty, MobileParty.TotalWage → int.
        /// Patrouilles (PatrolPartyComponent) zijn geen WarPartyComponent en staan er dus niet in.
        /// Rond 95 B per party.
        /// </summary>
        private static JArray ClanParties()
        {
            var rows = new List<JObject>();
            foreach (var c in Clan.PlayerClan.WarPartyComponents.ToList())
            {
                var party = c == null ? null : c.MobileParty;
                if (party == null || party == MobileParty.MainParty) continue;
                var o = new JObject();
                Try(o, "name", () => S(party.Name));
                TryC(o, "leader", () => HeroName(party.LeaderHero));
                Try(o, "troops", () => party.MemberRoster.TotalManCount);
                Try(o, "wage", () => party.TotalWage);
                rows.Add(o);
            }
            return new JArray(rows.OrderByDescending(x => (int?)x["wage"] ?? 0).Take(MaxClanParties));
        }

        /// <summary>Een echte null zonder held (geen string-JValue zonder waarde), zodat TryC het veld weglaat.</summary>
        private static JToken HeroName(Hero h)
        {
            var name = h == null ? null : S(h.Name);
            return name == null ? null : (JToken)name;
        }

        /// <summary>
        /// Schepen van de hoofdparty (War Sails). De scheeps-API zit in 1.5.7 in de kern
        /// (TaleWorlds.CampaignSystem.Naval.Ship, MobileParty.Ships), niet in de DLC: iedereen heeft
        /// die types. Zonder War Sails is de lijst leeg en valt het blok weg.
        /// </summary>
        private static JObject Fleet()
        {
            // Geen lambda vangt hier een scheepstype en geen lambda heeft Ship in zijn signatuur:
            // het schip gaat als object mee (TryOn) en wordt pas in de body omgezet. Zo staat
            // Ship nergens in een veld of signatuur van een gegenereerde klasse.
            var ships = MobileParty.MainParty.Ships;
            if (ships == null || ships.Count == 0) return null;
            var o = new JObject();
            o["count"] = ships.Count;
            TryOn(o, "crewCapacity", ships, x =>
            {
                long sum = 0;
                foreach (var s in (IEnumerable<Ship>)x) if (s != null) sum += s.TotalCrewCapacity;
                return sum;
            });
            TryOn(o, "cargoCapacity", ships, x =>
            {
                double sum = 0;
                foreach (var s in (IEnumerable<Ship>)x) if (s != null) sum += s.InventoryCapacity;
                return I(sum);
            });
            var list = new JArray();
            foreach (var ship in ships)
            {
                if (ship == null) continue;
                if (list.Count >= 40) break;
                var e = new JObject();
                TryOn(e, "name", ship, x => S(((Ship)x).Name));
                // De romp (ShipHull, een veld op Ship): ruwe id, vertaalde naam en grootte (light, medium, heavy).
                TryOn(e, "hullId", ship, x =>
                {
                    var h = ((Ship)x).ShipHull;
                    return h == null ? null : Id(h.StringId);
                });
                TryOn(e, "hull", ship, x =>
                {
                    var h = ((Ship)x).ShipHull;
                    return h == null ? (JToken)null : S(h.Name);
                });
                TryOn(e, "class", ship, x =>
                {
                    var h = ((Ship)x).ShipHull;
                    return h == null ? (JToken)null : h.Type.ToString().ToLowerInvariant();
                });
                TryOn(e, "health", ship, x =>
                {
                    var s = (Ship)x;
                    return s.MaxHitPoints > 0 ? I(100.0 * s.HitPoints / s.MaxHitPoints) : null;
                });
                TryOn(e, "crew", ship, x => ((Ship)x).TotalCrewCapacity);
                TryOn(e, "cargo", ship, x => I(((Ship)x).InventoryCapacity));
                TryOn(e, "flagship", ship, x => MobileParty.MainParty.Party.FlagShip == (Ship)x);
                list.Add(e);
            }
            o["ships"] = list;
            return o;
        }

        private static JObject KingdomBlock()
        {
            var k = Clan.PlayerClan.Kingdom;
            if (k == null) return null;
            var o = new JObject();
            Try(o, "name", () => S(k.Name));
            Try(o, "ruler", () => k.Leader == null ? null : S(k.Leader.Name));
            Try(o, "rulingClan", () => k.RulingClan == null ? null : S(k.RulingClan.Name));
            Try(o, "isRuler", () => k.RulingClan == Clan.PlayerClan);
            Try(o, "clans", () => k.Clans.Count);
            Try(o, "fiefs", () => k.Fiefs.Count);
            Try(o, "strength", () => Math.Round(k.CurrentTotalStrength));
            Try(o, "armies", () => k.Armies.Count);
            Try(o, "playerInfluence", () => R(Clan.PlayerClan.Influence));
            // Invloed die het kost om een beleid voor te stellen of in te trekken. 1.5.7:
            // DiplomacyModel.GetInfluenceCostOfPolicyProposalAndDisavowal(Clan) : int. DefaultDiplomacyModel
            // rekent 100 min perkeffecten (Charm Firebrand) in een lokaal ExplainedNumber; het leest alleen.
            Try(o, "policyProposalCost", () => Campaign.Current.Models.DiplomacyModel.GetInfluenceCostOfPolicyProposalAndDisavowal(Clan.PlayerClan));
            return o;
        }

        private static string Role(Clan c)
        {
            var k = c.Kingdom;
            if (k == null) return "none";
            if (k.RulingClan == c) return "ruler";
            if (c.IsUnderMercenaryService) return "mercenary";
            return "vassal";
        }

        private static JArray Wars()
        {
            var arr = new JArray();
            var mine = Clan.PlayerClan.MapFaction;
            if (mine == null) return arr;
            foreach (var k in Kingdom.All.Where(k => !k.IsEliminated && k != mine && FactionManager.IsAtWarAgainstFaction(mine, k)))
            {
                var enemy = k;
                var o = new JObject();
                Try(o, "name", () => S(enemy.Name));
                Try(o, "ruler", () => enemy.Leader == null ? null : S(enemy.Leader.Name));
                Try(o, "clans", () => enemy.Clans.Count);
                Try(o, "fiefs", () => enemy.Fiefs.Count);
                Try(o, "strength", () => Math.Round(enemy.CurrentTotalStrength));
                Try(o, "armies", () => enemy.Armies.Count);
                arr.Add(o);
            }
            return arr;
        }

        /// <summary>Welvaart en loyaliteit per leengoed, voor de reeks (maximaal 12).</summary>
        public static JArray FiefStats()
        {
            var arr = new JArray();
            foreach (var t in Clan.PlayerClan.Fiefs.Take(12))
            {
                var town = t;
                TryAdd(arr, "fief stats", () => new JObject
                {
                    ["name"] = S(town.Name),
                    ["prosperity"] = I(town.Prosperity),
                    ["loyalty"] = I(town.Loyalty)
                });
            }
            return arr;
        }

        private const int MaxWarPairs = 200;

        /// <summary>
        /// Elk paar koninkrijken dat met elkaar in oorlog is, elk paar één keer, de oorlogen van het eigen rijk eerst.
        /// Hooguit MaxWarPairs: vanaf 21 rijken (mods) kan het er meer zijn, en de dienst kapt af op 500 rijen.
        /// </summary>
        private static JArray WarPairs()
        {
            var arr = new JArray();
            var mine = Clan.PlayerClan == null ? null : Clan.PlayerClan.Kingdom;
            var kingdoms = Kingdom.All.Where(x => x != null && !x.IsEliminated).OrderBy(x => x == mine ? 0 : 1).ToList();
            for (var i = 0; i < kingdoms.Count; i++)
            {
                for (var j = i + 1; j < kingdoms.Count; j++)
                {
                    if (arr.Count >= MaxWarPairs) return arr;
                    var a = kingdoms[i];
                    var b = kingdoms[j];
                    TryAdd(arr, "war pair", () => FactionManager.IsAtWarAgainstFaction(a, b)
                        ? new JObject { ["a"] = S(a.Name), ["b"] = S(b.Name) }
                        : null);
                }
            }
            return arr;
        }

        /// <summary>
        /// Stand per oorlog van het rijk van de speler (of van de eigen clan zonder rijk:
        /// Clan.MapFaction), alleen tegen andere rijken. Plus rijken waarmee al vrede is maar waar nog
        /// tribute loopt (atWar ontbreekt dan). Vorm per rij:
        /// { id, name, atWar, days, peaceDays, ourLosses, theirLosses, ourShipLosses, theirShipLosses,
        ///   ourSieges, theirSieges, ourTownSieges, theirTownSieges, tributeWePay, tributeTheyPay,
        ///   tributeDaysLeft }.
        /// 1.5.7 (TaleWorlds.CampaignSystem.StanceLink, via IFaction.GetStanceWith(IFaction)):
        /// - WarStartDate / PeaceDeclarationDate → CampaignTime; CampaignTime.ElapsedDaysUntilNow → float;
        /// - GetCasualties(IFaction) → int: troepen die díe factie verloor in veldslagen tegen de ander
        ///   (CampaignWarManagerBehavior.MapEventEnded telt TroopCasualties van de eigen kant op);
        ///   ShipCasualties1/2 → int idem voor schepen (War Sails), 1/2 volgens Faction1/Faction2;
        /// - GetSuccessfulSieges(IFaction) / GetSuccessfulTownSieges(IFaction) → int: door die factie
        ///   gewonnen belegeringen (fiefs en alleen steden) in deze oorlog;
        /// - GetDailyTributeToPay(IFaction) → int: wat die factie per dag betaalt (negatief voor de
        ///   ontvanger, dus hier op 0 begrensd); GetRemainingTributePaymentCount() → int: dagen te gaan.
        /// Een wapenstilstand bestaat in 1.5.7 niet; vrede is gewoon de stand Neutral.
        /// GetStanceWith maakt een StanceLink aan als die er niet is (FactionManager.GetStanceLinkInternal →
        /// AddStance). Daarom alleen als FactionManager.IsAtWarAgainstFaction de link zelf al opzocht:
        /// geen constante oorlog (DiplomacyModel.IsAtConstantWar) en geen ondiepe stand
        /// (DiplomacyModel.GetShallowDiplomaticStance, alleen voor bandieten). Die aanroep doet het spel
        /// bij elke vergelijking ook, en WarPairs/Wars hierboven ook al.
        /// </summary>
        private static JArray WarStatus()
        {
            var mine = Clan.PlayerClan.MapFaction;
            if (mine == null || mine.IsEliminated) return null;
            var model = Campaign.Current.Models.DiplomacyModel;
            var arr = new JArray();
            foreach (var k0 in Kingdom.All)
            {
                var k = k0;
                TryAdd(arr, "war status", () =>
                {
                    if (k == null || k.IsEliminated || k == mine) return null;
                    var atWar = FactionManager.IsAtWarAgainstFaction(mine, k);
                    if (model.IsAtConstantWar(mine, k) || model.GetShallowDiplomaticStance(mine, k).HasValue) return null;
                    var link = mine.GetStanceWith(k);
                    if (link == null) return null;
                    var wePay = Math.Max(0, link.GetDailyTributeToPay(mine));
                    var theyPay = Math.Max(0, link.GetDailyTributeToPay(k));
                    if (!atWar && wePay == 0 && theyPay == 0) return null;
                    var mineIs1 = link.Faction1 == mine;
                    var o = new JObject();
                    TryC(o, "id", () => Id(k.StringId));
                    TryC(o, "name", () => S(k.Name));
                    TryC(o, "atWar", () => atWar);
                    if (atWar)
                    {
                        TryC(o, "days", () => link.WarStartDate.IsFuture ? null : (JToken)Math.Round(link.WarStartDate.ElapsedDaysUntilNow, 1));
                        TryC(o, "ourLosses", () => link.GetCasualties(mine));
                        TryC(o, "theirLosses", () => link.GetCasualties(k));
                        TryC(o, "ourShipLosses", () => mineIs1 ? link.ShipCasualties1 : link.ShipCasualties2);
                        TryC(o, "theirShipLosses", () => mineIs1 ? link.ShipCasualties2 : link.ShipCasualties1);
                        TryC(o, "ourSieges", () => link.GetSuccessfulSieges(mine));
                        TryC(o, "theirSieges", () => link.GetSuccessfulSieges(k));
                        TryC(o, "ourTownSieges", () => link.GetSuccessfulTownSieges(mine));
                        TryC(o, "theirTownSieges", () => link.GetSuccessfulTownSieges(k));
                    }
                    else
                    {
                        TryC(o, "peaceDays", () => link.PeaceDeclarationDate.IsFuture ? null : (JToken)Math.Round(link.PeaceDeclarationDate.ElapsedDaysUntilNow, 1));
                    }
                    if (wePay > 0) o["tributeWePay"] = wePay;
                    if (theyPay > 0) o["tributeTheyPay"] = theyPay;
                    if (wePay > 0 || theyPay > 0) TryC(o, "tributeDaysLeft", () => link.GetRemainingTributePaymentCount());
                    return o;
                });
            }
            return arr;
        }

        private const int MaxArmies = 20;
        private const int MaxSieges = 20;

        /// <summary>
        /// De legers van het eigen rijk (sinds 0.9.0), eigen leger eerst, dan het grootste:
        /// [{ name, leader?, mine?, parties, men, objective?, target?, targetId?, x?, y?, near? }].
        /// Zonder rijk ontbreekt het blok, zonder legers is het een lege lijst.
        /// Alleen wat het koninkrijkscherm (tab Armies) elk lid van het rijk toont, KingdomArmyItemVM:
        /// ArmyName, Leader, LordCount (parties), Strength (men), Behavior (objective) en Location (near), met
        /// de knop "show on map" (KingdomArmyVM.ExecuteShowOnMap: x en y). Of Strength daar het aantal
        /// soldaten is, is zonder methodebody niet te zien; men is hier altijd het aantal. Legers van andere rijken en de
        /// samenhang gaan niet mee.
        /// 1.5.7: Kingdom.Armies; Army.Name, LeaderParty, Parties; Army.GetLongTermBehaviorText(bool
        /// setWithLink) → TextObject; Army.AiBehaviorObject → IMapPoint. target alleen als dat een
        /// nederzetting is waarvan de naam ook in objective staat: dan heeft het spel het doel zelf genoemd.
        /// In talen die plaatsnamen verbuigen kan target daardoor ontbreken; objective staat er dan nog.
        /// Rond 230 B per leger.
        /// </summary>
        private static JArray Armies()
        {
            var k = Clan.PlayerClan.Kingdom;
            if (k == null) return null;
            var arr = new JArray();
            foreach (var a in k.Armies.Where(x => x != null && x.LeaderParty != null)
                         .OrderByDescending(x => x.LeaderParty == MobileParty.MainParty)
                         .ThenByDescending(x => Men(x))
                         .Take(MaxArmies))
            {
                var army = a;
                var leader = a.LeaderParty;
                TryAdd(arr, "army", () =>
                {
                    var o = new JObject();
                    Try(o, "name", () => S(army.Name));
                    TryC(o, "leader", () => HeroName(leader.LeaderHero));
                    TryC(o, "mine", () => leader == MobileParty.MainParty);
                    Try(o, "parties", () => army.Parties.Count);
                    Try(o, "men", () => Men(army));
                    TryC(o, "objective", () => Objective(army));
                    TryArmyTarget(o, army);
                    TryArmyPlace(o, leader);
                    return o;
                });
            }
            return arr;
        }

        private static int Men(Army a)
        {
            return a.Parties.Sum(p => p == null || p.MemberRoster == null ? 0 : p.MemberRoster.TotalManCount);
        }

        private static JToken Objective(Army a)
        {
            var text = S(a.GetLongTermBehaviorText(false));
            return string.IsNullOrWhiteSpace(text) ? null : (JToken)text;
        }

        private static void TryArmyTarget(JObject o, Army army)
        {
            try
            {
                var place = army.AiBehaviorObject as Settlement;
                var name = place == null ? null : S(place.Name);
                var said = (string)o["objective"];
                if (string.IsNullOrEmpty(name) || said == null || !said.Contains(name)) return;
                o["target"] = name;
                o["targetId"] = Id(place.StringId);
            }
            catch (Exception e)
            {
                Log.ErrorOnce("field army target", e);
            }
        }

        /// <summary>
        /// x, y en near van een leger, samen onder één sleutel in MapValue, zodat ze altijd bij elkaar
        /// horen; bij het afsluiten gaat dus de laatst gelezen plek mee. near is de nederzetting waar de
        /// leider in staat, anders de dichtstbijzijnde stad, kasteel of dorp in een rechte lijn (geen
        /// schuilplaatsen: die kan de speler nog niet kennen).
        /// </summary>
        private static void TryArmyPlace(JObject o, MobileParty leader)
        {
            try
            {
                var place = MapValue("army:" + leader.StringId, () =>
                {
                    var at = Pos(leader.Position);
                    if (at == null) return null;
                    var p = new JObject { ["x"] = R(at.Value.x), ["y"] = R(at.Value.y) };
                    TryC(p, "near", () => PlaceName(leader.CurrentSettlement ?? Nearest(at.Value)));
                    return p;
                }) as JObject;
                if (place != null) o.Merge(place);
            }
            catch (Exception e)
            {
                Log.ErrorOnce("field army position", e);
            }
        }

        private static Settlement Nearest(TaleWorlds.Library.Vec2 at)
        {
            Settlement best = null;
            var bestDistance = float.MaxValue;
            foreach (var s in Settlement.All)
            {
                if (s == null || !(s.IsTown || s.IsCastle || s.IsVillage)) continue;
                var p = Pos(s.Position);
                if (p == null) continue;
                var dx = p.Value.x - at.x;
                var dy = p.Value.y - at.y;
                var d = dx * dx + dy * dy;
                if (d >= bestDistance) continue;
                bestDistance = d;
                best = s;
            }
            return best;
        }

        /// <summary>
        /// Belegeringen waarbij het eigen rijk (of zonder rijk de eigen clan) belegerd wordt of belegert
        /// (sinds 0.9.0): [{ settlement, settlementId, attacking?, mine?, by?, byFaction?, byFactionId? }].
        /// attacking: het eigen rijk is de aanvaller; mine: het leengoed is van de eigen clan. Alleen wie
        /// waar belegert: dat meldt het spel zelf bij het begin (BesiegeSettlementLogEntry is een
        /// IChatNotification, IEncyclopediaLog en IWarLog met BesiegerHero, Settlement en BesiegerFaction).
        /// Sterkte, machines en verloop van de vijand gaan niet mee.
        /// 1.5.7: Campaign.SiegeEventManager.SiegeEvents; SiegeEvent.BesiegedSettlement en BesiegerCamp
        /// (openbare velden); BesiegerCamp.LeaderParty en MapFaction. Rond 150 B per belegering.
        /// </summary>
        private static JArray Sieges()
        {
            var mine = Clan.PlayerClan.MapFaction;
            if (mine == null) return null;
            var arr = new JArray();
            foreach (var s in Campaign.Current.SiegeEventManager.SiegeEvents.ToList())
            {
                if (arr.Count >= MaxSieges) break;
                var siege = s;
                TryAdd(arr, "siege", () =>
                {
                    if (siege == null || siege.BesiegedSettlement == null || siege.BesiegerCamp == null) return null;
                    var place = siege.BesiegedSettlement;
                    var by = siege.BesiegerCamp.MapFaction;
                    if (place.MapFaction != mine && by != mine) return null;
                    var leader = siege.BesiegerCamp.LeaderParty;
                    var o = new JObject();
                    Try(o, "settlement", () => S(place.Name));
                    Try(o, "settlementId", () => Id(place.StringId));
                    TryC(o, "attacking", () => by == mine);
                    TryC(o, "mine", () => IsMine(place));
                    TryC(o, "by", () => HeroName(leader == null ? null : leader.LeaderHero));
                    if (by != null)
                    {
                        Try(o, "byFaction", () => S(by.Name));
                        Try(o, "byFactionId", () => Id(by.StringId));
                    }
                    return o;
                });
            }
            return arr;
        }

        /// <summary>
        /// Helden die de hoofdparty gevangen houdt: { name, faction, ransom? }. ransom (sinds 0.5.0) is
        /// wat het spel de speler voor deze gevangene rekent: 1.5.7
        /// Campaign.Current.Models.RansomValueCalculationModel.PrisonerRansomValue(CharacterObject, Hero
        /// sellerHero) → int, met sellerHero = Hero.MainHero, net als
        /// PlayerTownVisitCampaignBehavior.GetRansomValueOfAllTransferablePrisoners (de losgeldmakelaar) en
        /// PartyScreenLogic.TransferTroop. Zie RansomOrNull voor de IL-controle.
        /// </summary>
        private static JArray PrisonerHeroes()
        {
            var ransomModel = RansomModelOrNull();
            var arr = new JArray();
            foreach (var e in MobileParty.MainParty.PrisonRoster.GetTroopRoster()
                         .Where(e => e.Character != null && e.Character.IsHero && e.Character.HeroObject != null)
                         .Take(40))
            {
                var h = e.Character.HeroObject;
                TryAdd(arr, "prisoner hero", () =>
                {
                    var o = new JObject
                    {
                        ["name"] = S(h.Name),
                        ["faction"] = h.MapFaction == null ? null : S(h.MapFaction.Name)
                    };
                    TryC(o, "ransom", () => RansomOrNull(ransomModel, h, Hero.MainHero));
                    return o;
                });
            }
            return arr;
        }

        /// <summary>
        /// De twee mentoren uit de hoofdquest van de verhaalcampagne (sinds 0.6.1): Istiana
        /// (pro-keizerrijk) en Arzagos (anti-keizerrijk), met de laatst bekende plek (LastSeenPlace,
        /// zelfde regel als de heren). In sandbox bestaan ze niet: Hero.Find geeft null en het blok
        /// blijft leeg (Build laat een lege lijst dan weg).
        ///
        /// Bewust zonder verwijzing naar StoryMode.dll: in sandbox is die module niet geladen en zou het
        /// JIT-en van een methode met StoryModeHeroes buiten elke try/catch om falen. We zoeken op
        /// StringId via Hero.Find(string) (TaleWorlds.CampaignSystem 1.5.7: public static Hero
        /// Find(string stringId)). De ids komen uit Bannerlord.ReferenceAssemblies.StoryMode
        /// 1.5.7.125802, StoryMode.dll: de user-string-heap bevat ze in exact de volgorde van de getters
        /// van StoryModeObjects.StoryModeHeroes (ElderBrother tutorial_npc_brother, LittleBrother,
        /// LittleSister, Tacitus, Radagos, ImperialMentor storymode_imperial_mentor_istiana,
        /// AntiImperialMentor storymode_imperial_mentor_arzagos, RadagosHenchman radagos_henchman).
        /// Let op: ook Arzagos heet in het spel "imperial_mentor". De methodebodies zijn in de
        /// referentiebestanden gestript, dus de koppeling getter-id volgt uit die volgorde, niet uit IL.
        /// </summary>
        private static JArray StoryHeroes()
        {
            var arr = new JArray();
            StoryHero(arr, "imperial", "storymode_imperial_mentor_istiana");
            StoryHero(arr, "antiImperial", "storymode_imperial_mentor_arzagos");
            return arr.Count == 0 ? null : arr;
        }

        private static void StoryHero(JArray arr, string role, string stringId)
        {
            TryAdd(arr, "story hero " + role, () =>
            {
                // Of Hero.Find ook dode helden vindt, is zonder methodebody niet na te gaan; daarom
                // nog een keer in Hero.DeadOrDisabledHeroes (1.5.7: MBReadOnlyList<Hero>).
                var h = Hero.Find(stringId)
                        ?? Hero.DeadOrDisabledHeroes.FirstOrDefault(x => x != null && x.StringId == stringId);
                if (h == null) return null;
                var o = new JObject { ["role"] = role };
                TryC(o, "name", () => S(h.Name));
                TryC(o, "settlement", () => LastSeenPlace(h));
                TryC(o, "isPrisoner", () => h.IsPrisoner);
                TryC(o, "isDead", () => h.IsDead);
                return o;
            });
        }

        private static RansomValueCalculationModel RansomModelOrNull()
        {
            try
            {
                return Campaign.Current.Models.RansomValueCalculationModel;
            }
            catch (Exception e)
            {
                Log.ErrorOnce("ransom model", e);
                return null;
            }
        }

        /// <summary>
        /// Losgeld voor een gevangen held, of null. 1.5.7:
        /// RansomValueCalculationModel.PrisonerRansomValue(CharacterObject prisoner, Hero sellerHero) → int.
        /// DefaultRansomValueCalculationModel (IL nagekeken): PartyWageModel.GetTroopRecruitmentCost (lokaal
        /// ExplainedNumber; Default, StoryMode- en NavalDLC-model ook nagekeken), clan-tier, clanleider,
        /// vorst, Hero.Gold, aantal fiefs van het rijk, en met een sellerHero perks en trekken via
        /// PerkHelper/TraitEffectHelper op een lokaal ExplainedNumber. Geen stfld, geen kaart of afstand
        /// (MobileParty.IsCurrentlyAtSea alleen voor gewone troepen, niet voor helden). Geen model of
        /// waarde 0 → null.
        /// </summary>
        private static JToken RansomOrNull(RansomValueCalculationModel model, Hero h, Hero seller)
        {
            if (model == null || h == null || h.CharacterObject == null) return null;
            var v = model.PrisonerRansomValue(h.CharacterObject, seller);
            return v > 0 ? (JToken)v : null;
        }

        private const int MaxCaptives = 60;
        private static bool _captiveCapLogged;

        /// <summary>
        /// Heren in gevangenschap, van alle rijken (backlog 9e). Wie gevangen zit en bij wie ziet de speler
        /// in de encyclopedie en de tooltip van de held (CampaignUIHelper.GetHeroBehaviorText en
        /// TooltipRefresherCollection.RefreshHeroTooltip lezen Hero.PartyBelongedToAsPrisoner). Vorm per rij:
        /// { name, clan, clanId, kingdomId?, heldBy, heldByFaction?, heldByFactionId?, inSettlement?,
        ///   ownClan?, heldByYou?, ransom? }.
        /// Filter: Hero.AllAliveHeroes met IsPrisoner, IsLord (of lid van de eigen clan, zodat ook gevangen
        /// companions meekomen), geen kind, niet de speler, met
        /// PartyBelongedToAsPrisoner (1.5.7: Hero → PartyBase). Niet de gevangenen van de hoofdparty: die
        /// staan al in prisonerHeroes. heldBy is PartyBase.Name (naam van de party of van de nederzetting),
        /// heldByFaction PartyBase.MapFaction. heldByYou: de nederzetting (Settlement.OwnerClan) of de party
        /// (MobileParty.ActualClan) hoort bij de eigen clan.
        /// ransom alleen waar de speler het bedrag in het spel te zien krijgt: een eigen clanlid (de speler
        /// betaalt; de ruil gaat via SetPrisonerFreeBarterable, die PrisonerRansomValue(prisoner, null)
        /// als basis neemt) of een gevangene van de eigen clan (heldByYou). Dan PrisonerRansomValue met
        /// sellerHero = null, zoals de ruil. Bij de rest geen ransom: dat bedrag ziet de speler niet.
        /// days ontbreekt bewust: Hero.CaptivityStartTime toont het spel nergens (geen gebruik in de
        /// ViewModels).
        /// Eigen clan eerst, dan gevangenen van de eigen clan, dan hoogste clan-tier; hooguit MaxCaptives.
        /// </summary>
        private static JArray Captives()
        {
            var me = Hero.MainHero;
            var own = Clan.PlayerClan;
            PartyBase mainParty = null;
            try
            {
                mainParty = MobileParty.MainParty.Party;
            }
            catch (Exception e)
            {
                Log.ErrorOnce("captives main party", e);
            }
            var list = new List<KeyValuePair<Hero, PartyBase>>();
            foreach (var h in Hero.AllAliveHeroes.ToList())
            {
                try
                {
                    if (h == null || h == me || !h.IsPrisoner || h.IsChild || !(h.IsLord || (own != null && h.Clan == own))) continue;
                    var holder = h.PartyBelongedToAsPrisoner;
                    if (holder == null || holder == mainParty) continue;
                    list.Add(new KeyValuePair<Hero, PartyBase>(h, holder));
                }
                catch (Exception e)
                {
                    Log.ErrorOnce("captive filter", e);
                }
            }
            if (list.Count > MaxCaptives && !_captiveCapLogged)
            {
                _captiveCapLogged = true;
                Log.Info("captives: " + list.Count + " captive lords, only " + MaxCaptives + " are sent");
            }
            var ransomModel = RansomModelOrNull();
            var arr = new JArray();
            foreach (var pair in list
                         .OrderByDescending(x => SafeIsOwnClan(x.Key, own) ? 1 : 0)
                         .ThenByDescending(x => SafeHolderClan(x.Value) == own ? 1 : 0)
                         .ThenByDescending(x => SafeClanTier(x.Key))
                         .Take(MaxCaptives))
            {
                var h = pair.Key;
                var holder = pair.Value;
                TryAdd(arr, "captive", () =>
                {
                    var ownClan = SafeIsOwnClan(h, own);
                    var heldByYou = own != null && SafeHolderClan(holder) == own;
                    var o = new JObject();
                    TryC(o, "name", () => S(h.Name));
                    TryC(o, "clan", () => h.Clan == null ? null : S(h.Clan.Name));
                    TryC(o, "clanId", () => h.Clan == null ? null : Id(h.Clan.StringId));
                    TryC(o, "kingdomId", () => h.Clan == null || h.Clan.Kingdom == null ? null : Id(h.Clan.Kingdom.StringId));
                    TryC(o, "heldBy", () => S(holder.Name));
                    TryC(o, "heldByFaction", () => holder.MapFaction == null ? null : S(holder.MapFaction.Name));
                    TryC(o, "heldByFactionId", () => holder.MapFaction == null ? null : Id(holder.MapFaction.StringId));
                    TryC(o, "inSettlement", () => holder.IsSettlement);
                    TryC(o, "ownClan", () => ownClan);
                    TryC(o, "heldByYou", () => heldByYou);
                    if (ownClan || heldByYou) TryC(o, "ransom", () => RansomOrNull(ransomModel, h, null));
                    return o;
                });
            }
            return arr;
        }

        private static bool SafeIsOwnClan(Hero h, Clan own)
        {
            try { return own != null && h.Clan == own; } catch { return false; }
        }

        /// <summary>De clan die een gevangene vasthoudt: eigenaar van de nederzetting of clan van de party.</summary>
        private static Clan SafeHolderClan(PartyBase holder)
        {
            try
            {
                if (holder.IsSettlement) return holder.Settlement == null ? null : holder.Settlement.OwnerClan;
                if (holder.IsMobile) return holder.MobileParty == null ? null : holder.MobileParty.ActualClan;
                return null;
            }
            catch
            {
                return null;
            }
        }

        private const int MaxLords = 600;
        private const int MaxNotables = 200;
        private const int MaxClans = 200;
        private static bool _lordCapLogged, _clanCapLogged;

        /// <summary>
        /// Relaties met alle levende volwassen heren buiten de eigen clan. "friends" en "enemies" (top 10)
        /// blijven voor oude sites; "lords" is de volledige tabel. relation is de relatie zoals het spel
        /// hem toont: Hero.GetRelationWithPlayer() → GetRelation(MainHero) →
        /// DiplomacyModel.GetEffectiveRelation, dus tussen de clanleiders als een van beide geen
        /// clanleider is.
        /// </summary>
        private static JObject Relations(bool heavy)
        {
            var me = Hero.MainHero;
            var own = Clan.PlayerClan;
            var lords = new List<KeyValuePair<Hero, int>>();
            foreach (var h in Hero.AllAliveHeroes)
            {
                try
                {
                    if (h == null || h == me || !h.IsLord || h.IsChild || h.Clan == own) continue;
                    lords.Add(new KeyValuePair<Hero, int>(h, (int)Math.Round(h.GetRelationWithPlayer())));
                }
                catch (Exception e)
                {
                    Log.ErrorOnce("relation", e);
                }
            }
            var o = new JObject();
            Try(o, "friends", () => RelationList(lords.Where(l => l.Value > 0).OrderByDescending(l => l.Value)));
            Try(o, "enemies", () => RelationList(lords.Where(l => l.Value < 0).OrderBy(l => l.Value)));
            if (heavy) Try(o, "lords", () => LordList(lords));
            // Drempels uit het spel. 1.5.7: Hero.IsFriend(other) is relatie > DiplomacyModel.MaxNeutralRelationLimit,
            // Hero.IsEnemy(other) is relatie < DiplomacyModel.MinNeutralRelationLimit (DefaultDiplomacyModel: 50 en -50).
            // Het spel vergelijkt daar de persoonlijke relatie (CharacterRelationManager.GetHeroRelation); wij
            // tellen met de getoonde relatie uit "lords", zodat de aantallen kloppen met de filters in de site.
            // De site leest de drempels hier, niet uit een vaste waarde.
            int? friendAbove = null, enemyBelow = null;
            try
            {
                var model = Campaign.Current.Models.DiplomacyModel;
                friendAbove = model.MaxNeutralRelationLimit;
                enemyBelow = model.MinNeutralRelationLimit;
            }
            catch (Exception e)
            {
                Log.ErrorOnce("relation limits", e);
            }
            if (friendAbove.HasValue && enemyBelow.HasValue)
            {
                var hi = friendAbove.Value;
                var lo = enemyBelow.Value;
                o["limits"] = new JObject { ["friendAbove"] = hi, ["enemyBelow"] = lo };
                var friends = lords.Count(l => l.Value > hi);
                var enemies = lords.Count(l => l.Value < lo);
                o["counts"] = new JObject
                {
                    ["friends"] = friends,
                    ["neutral"] = lords.Count - friends - enemies,
                    ["enemies"] = enemies
                };
            }
            if (heavy) Try(o, "notables", () => Notables());
            Try(o, "localNotables", () => LocalNotables());
            return o;
        }

        /// <summary>Alle heren uit Relations(), hoogste relatie eerst, hooguit MaxLords.</summary>
        private static JArray LordList(List<KeyValuePair<Hero, int>> lords)
        {
            if (lords.Count > MaxLords && !_lordCapLogged)
            {
                _lordCapLogged = true;
                Log.Info("relations: " + lords.Count + " lords, only the first " + MaxLords + " by relation are sent");
            }
            var myFaction = Hero.MainHero.MapFaction;
            var knowModel = KnowModelOrNull();
            var arr = new JArray();
            foreach (var l in lords.OrderByDescending(x => x.Value).Take(MaxLords))
            {
                var h = l.Key;
                var rel = l.Value;
                var o = new JObject();
                TryC(o, "name", () => S(h.Name));
                TryC(o, "clan", () => h.Clan == null ? null : S(h.Clan.Name));
                TryC(o, "clanId", () => h.Clan == null ? null : Id(h.Clan.StringId));
                // Het koninkrijk van de clan; bij een huurling het rijk waarvoor hij vecht.
                TryC(o, "kingdom", () => h.Clan == null || h.Clan.Kingdom == null ? null : S(h.Clan.Kingdom.Name));
                TryC(o, "kingdomId", () => h.Clan == null || h.Clan.Kingdom == null ? null : Id(h.Clan.Kingdom.StringId));
                o["relation"] = rel;
                TryC(o, "isClanLeader", () => h.Clan != null && h.Clan.Leader == h);
                TryC(o, "atWarWithYou", () => myFaction != null && h.MapFaction != null && FactionManager.IsAtWarAgainstFaction(h.MapFaction, myFaction));
                TryC(o, "isRuler", () => h.Clan != null && h.Clan.Kingdom != null && h.Clan.Kingdom.Leader == h);
                // Ook hier de effectieve relatie (tussen clanleider en vorst). Weg zonder rijk of als hij zelf vorst is.
                TryC(o, "relationWithRuler", () =>
                {
                    var k = h.Clan == null ? null : h.Clan.Kingdom;
                    if (k == null || k.Leader == null || k.Leader == h) return null;
                    return h.GetRelation(k.Leader);
                });
                TryC(o, "isPrisoner", () => h.IsPrisoner);
                TryC(o, "isMercenary", () => h.Clan != null && h.Clan.IsUnderMercenaryService);
                TryC(o, "clanTier", () => h.Clan == null ? null : (JToken)h.Clan.Tier);
                // Leeftijd zoals de encyclopedie hem toont (Hero.Age → float, afgerond naar beneden zoals
                // bij hero en members). Rond 10 B per heer, bij 550 heren zo'n 5,5 kB.
                TryC(o, "age", () => (int)h.Age);
                // Sinds 0.6.0: waar de heer het laatst gezien is, zelfde regel als world.wanderers en
                // world.clans[].leaderSettlement (LastSeenPlace). Ontbreekt zonder plek. Grootte:
                // ,"settlement":"Pravend" is 23 B, met een gewone naam (5 tot 20 tekens) 21 tot 36 B,
                // bij een naam van 80 tekens 96 B. Bij 600 heren 13 tot 22 kB, hooguit ongeveer
                // 58 kB; relations.lords staat in HEAVY_PATHS, dus alleen in de nieuwste sessie.
                TryC(o, "settlement", () => LastSeenPlace(h));
                // Rond 40 B per heer met trekken; bij 600 heren hooguit zo'n 24 kB extra.
                if (knowModel != null) TryC(o, "traits", () => KnownTraits(knowModel, h));
                arr.Add(o);
            }
            return arr;
        }

        /// <summary>
        /// Trekken alleen van heren die de speler kent, zoals de encyclopedie: 1.5.7
        /// CampaignUIHelper.IsHeroInformationHidden(Hero, out TextObject) en
        /// EncyclopediaHeroPageVM.IsInformationHidden ("You haven't met this hero yet") leunen op
        /// Campaign.Current.Models.InformationRestrictionModel.DoesPlayerKnowDetailsOf(Hero) → bool.
        /// Zonder model geen trekken: liever een veld minder dan iets wat het spel verbergt.
        /// </summary>
        private static InformationRestrictionModel KnowModelOrNull()
        {
            try
            {
                return Campaign.Current.Models.InformationRestrictionModel;
            }
            catch (Exception e)
            {
                Log.ErrorOnce("information restriction model", e);
                return null;
            }
        }

        private static JObject KnownTraits(InformationRestrictionModel knowModel, Hero h)
        {
            return knowModel != null && knowModel.DoesPlayerKnowDetailsOf(h) ? Traits(h) : null;
        }

        private static int SafeClanTier(Hero h)
        {
            try { return h.Clan == null ? 0 : h.Clan.Tier; } catch { return 0; }
        }

        private const int MaxMarriageCandidates = 40;
        private static bool _marriageCapLogged;

        /// <summary>
        /// Huwelijk (backlog 9a): of de speler getrouwd is en met wie, en de heren of vrouwen met wie een
        /// huwelijk in het spel nu kan. Vorm:
        /// { married, spouse?, candidates?: [{ name, clan, clanId, kingdomId?, age, relation, clanTier, traits? }] }.
        /// Filter vooraf (goedkoop): levende volwassen lord, niet de speler, niet in de eigen clan, met
        /// een clan, andere sekse (Hero.IsFemale), ongetrouwd (Hero.Spouse == null). Daarna de echte toets
        /// van het spel: 1.5.7 Campaign.Current.Models.MarriageModel.IsCoupleSuitableForMarriage(Hero, Hero)
        /// → bool, dezelfde aanroep als RomanceCampaignBehavior.MarriageCourtshipPossibility en
        /// LordConversationsCampaignBehavior. DefaultMarriageModel (IL nagekeken): IsClanSuitableForMarriage
        /// (bandiet, rebel, uitgeschakeld), niet twee clanleiders, andere sekse, AreHeroesRelated (ouders tot
        /// drie generaties, recursief lezen), Romance.GetCourtedHeroInOtherClan (leest
        /// Campaign.Romance.RomanticStateList en Clan.AliveLords) en voor beiden Hero.CanMarry():
        /// MarriageModel.IsSuitableForMarriage (IsActive, Spouse, IsLord, leeftijd, IsHeroEngaged via
        /// IMarriageOfferCampaignBehavior: leest een Dictionary) plus de vraag-gebeurtenis
        /// CampaignEventDispatcher.CanHeroMarry(Hero, ref bool). Die laatste zet alleen de ref-bool
        /// (StoryMode TutorialPhaseCampaignBehavior.CanHeroMarry: false tijdens de tutorial; IssueManager
        /// voor helden in een quest). Geen stfld op het spel, geen lazy creatie (GetRomanticState zoekt
        /// alleen, maakt geen RomanticState aan). Geen kaart of afstand.
        /// Is de speler getrouwd, dan kan het niet (Hero.CanMarry van de speler is false) en valt
        /// candidates weg. Hoogste clan-tier eerst, dan hoogste relatie, hooguit MaxMarriageCandidates.
        /// Trekken alleen als de speler de heer kent (KnownTraits, zoals in relations.lords).
        /// </summary>
        private static JObject Marriage()
        {
            var me = Hero.MainHero;
            var own = Clan.PlayerClan;
            var o = new JObject();
            Try(o, "married", () => me.Spouse != null);
            Try(o, "spouse", () => me.Spouse == null ? null : S(me.Spouse.Name));
            if (me.Spouse != null) return o;
            MarriageModel model = null;
            try
            {
                model = Campaign.Current.Models.MarriageModel;
            }
            catch (Exception e)
            {
                Log.ErrorOnce("marriage model", e);
            }
            if (model == null) return o;
            var list = new List<Hero>();
            foreach (var h in Hero.AllAliveHeroes.ToList())
            {
                try
                {
                    if (h == null || h == me || !h.IsLord || h.IsChild || h.Clan == null || h.Clan == own) continue;
                    if (h.IsFemale == me.IsFemale || h.Spouse != null) continue;
                    if (!model.IsCoupleSuitableForMarriage(me, h)) continue;
                    list.Add(h);
                }
                catch (Exception e)
                {
                    Log.ErrorOnce("marriage candidate", e);
                }
            }
            if (list.Count > MaxMarriageCandidates && !_marriageCapLogged)
            {
                _marriageCapLogged = true;
                Log.Info("marriage: " + list.Count + " candidates, only the first " + MaxMarriageCandidates + " by clan tier and relation are sent");
            }
            var know = KnowModelOrNull();
            var arr = new JArray();
            foreach (var h0 in list.OrderByDescending(x => SafeClanTier(x)).ThenByDescending(x => SafeRelationWithPlayer(x)).Take(MaxMarriageCandidates))
            {
                var h = h0;
                TryAdd(arr, "marriage candidate row", () =>
                {
                    var c = new JObject();
                    TryC(c, "name", () => S(h.Name));
                    TryC(c, "clan", () => S(h.Clan.Name));
                    TryC(c, "clanId", () => Id(h.Clan.StringId));
                    TryC(c, "kingdomId", () => h.Clan.Kingdom == null ? null : Id(h.Clan.Kingdom.StringId));
                    TryC(c, "age", () => (int)h.Age);
                    // Try, niet TryC: relatie 0 is een echte waarde.
                    Try(c, "relation", () => (int)Math.Round(h.GetRelationWithPlayer()));
                    TryC(c, "clanTier", () => h.Clan.Tier);
                    if (know != null) TryC(c, "traits", () => KnownTraits(know, h));
                    return c;
                });
            }
            o["candidates"] = arr;
            return o;
        }

        /// <summary>
        /// Notabelen in de eigen fiefs: de stad of het kasteel zelf en de dorpen eronder.
        /// occupation is de naam uit de enum Occupation (Merchant, Artisan, GangLeader, Headman,
        /// RuralNotable, Preacher, ...), niet vertaald.
        /// recruits gaat mee voor hooguit MaxRecruitNotables notabelen: die met de hoogste relatie met de
        /// speler, want daar mag hij werven; canRecruit staat bij iedereen.
        /// </summary>
        private static JArray Notables()
        {
            var found = new List<KeyValuePair<Hero, Settlement>>();
            foreach (var t in Clan.PlayerClan.Fiefs)
            {
                if (found.Count >= MaxNotables) break;
                var places = new List<Settlement>();
                try
                {
                    places.Add(t.Settlement);
                    foreach (var v in t.Settlement.BoundVillages) if (v != null && v.Settlement != null) places.Add(v.Settlement);
                }
                catch (Exception e)
                {
                    Log.ErrorOnce("notable settlements", e);
                }
                foreach (var s in places)
                {
                    var place = s;
                    List<Hero> notables;
                    try
                    {
                        notables = place == null || place.Notables == null ? new List<Hero>() : place.Notables.ToList();
                    }
                    catch (Exception e)
                    {
                        Log.ErrorOnce("notables", e);
                        continue;
                    }
                    foreach (var n in notables)
                    {
                        if (found.Count >= MaxNotables) break;
                        var hero = n;
                        if (hero == null || !hero.IsAlive) continue;
                        found.Add(new KeyValuePair<Hero, Settlement>(hero, place));
                    }
                }
            }
            var withRecruits = new HashSet<Hero>(found
                .OrderByDescending(x => SafeRelationWithPlayer(x.Key))
                .Take(MaxRecruitNotables)
                .Select(x => x.Key));
            if (found.Count > MaxRecruitNotables && !_recruitCapLogged)
            {
                _recruitCapLogged = true;
                Log.Info("notables: " + found.Count + " notables, recruits only for the " + MaxRecruitNotables + " with the best relation");
            }
            var volunteers = VolunteerModelOrNull();
            var arr = new JArray();
            foreach (var pair in found)
            {
                var hero = pair.Key;
                var place = pair.Value;
                arr.Add(NotableRow(hero, place, volunteers, withRecruits.Contains(hero)));
            }
            return arr;
        }

        /// <summary>
        /// Rond 250 B aan rekruten per notable (vier tot zes gevulde slots). Bij 200 notabelen (30 fiefs)
        /// zou dat 50 kB zijn; zo blijft het rond 15 kB.
        /// </summary>
        private const int MaxRecruitNotables = 60;
        private static bool _recruitCapLogged;

        private static float SafeRelationWithPlayer(Hero h)
        {
            try { return h.GetRelationWithPlayer(); } catch { return -1000f; }
        }

        /// <summary>
        /// Notabelen in de nederzetting waar de hoofdparty nu is (MobileParty.CurrentSettlement), in
        /// dezelfde vorm als relations.notables. Ook als het een eigen fief is (dan staan ze in beide
        /// lijsten). Niet in een nederzetting, of geen notabelen → null (veld valt weg).
        /// </summary>
        private static JArray LocalNotables()
        {
            var place = MobileParty.MainParty.CurrentSettlement;
            if (place == null || place.Notables == null) return null;
            var volunteers = VolunteerModelOrNull();
            var arr = new JArray();
            foreach (var n in place.Notables.ToList())
            {
                var hero = n;
                if (hero == null || !hero.IsAlive) continue;
                TryAdd(arr, "local notable", () => NotableRow(hero, place, volunteers, true));
            }
            return arr.Count == 0 ? null : arr;
        }

        private static JObject NotableRow(Hero hero, Settlement place, VolunteerModel volunteers, bool withRecruits)
        {
            var o = new JObject();
            Try(o, "name", () => S(hero.Name));
            Try(o, "settlement", () => S(place.Name));
            Try(o, "relation", () => (int)Math.Round(hero.GetRelationWithPlayer()));
            Try(o, "power", () => I(hero.Power));
            Try(o, "occupation", () => hero.Occupation.ToString());
            if (withRecruits) TryC(o, "recruits", () => Recruits(hero));
            if (volunteers != null) TryC(o, "canRecruit", () => CanRecruit(hero, volunteers));
            return o;
        }

        private static VolunteerModel VolunteerModelOrNull()
        {
            try
            {
                return Campaign.Current.Models.VolunteerModel;
            }
            catch (Exception e)
            {
                Log.ErrorOnce("volunteer model", e);
                return null;
            }
        }

        /// <summary>
        /// De rekruten die nu bij deze notable klaarstaan, zoals het wervingsscherm ze toont:
        /// [{ name, tier, index }], alleen gevulde slots. 1.5.7: Hero.VolunteerTypes is een openbaar
        /// veld CharacterObject[] (lengte Hero.MaximumNumberOfVolunteers); een leeg slot is null.
        /// index is de plek in die rij (0 = links); CharacterObject.Tier → int. Geen rekruten → null.
        /// </summary>
        private static JArray Recruits(Hero hero)
        {
            var types = hero.VolunteerTypes;
            if (types == null) return null;
            var arr = new JArray();
            for (var i = 0; i < types.Length; i++)
            {
                var c = types[i];
                if (c == null) continue;
                var index = i;
                TryAdd(arr, "recruit", () =>
                {
                    var r = new JObject();
                    Try(r, "name", () => S(c.Name));
                    Try(r, "tier", () => c.Tier);
                    r["index"] = index;
                    return r;
                });
            }
            return arr.Count == 0 ? null : arr;
        }

        /// <summary>
        /// Hoeveel slots (van links af) de speler bij deze notable mag nemen. 1.5.7: het wervingsscherm
        /// (RecruitVolunteerVM) vraagt per slot Helpers.HeroHelper.HeroCanRecruitFromHero(buyer, seller,
        /// index), en dat is index &lt;= VolunteerModel.MaximumIndexHeroCanRecruitFromHero(buyer, seller,
        /// -101); -101 betekent "gebruik de echte relatie" (alles onder -100). Dus aantal = maximum + 1,
        /// begrensd op 0 en de lengte van VolunteerTypes. DefaultVolunteerModel rekent met relatie,
        /// perks, moeilijkheid, of de notable in een vijandige nederzetting zit en of de speler de
        /// eigenaar of governor is; het leest alleen (IL nagekeken). Geen kaart of afstand nodig.
        /// </summary>
        private static JToken CanRecruit(Hero hero, VolunteerModel model)
        {
            var max = model.MaximumIndexHeroCanRecruitFromHero(Hero.MainHero, hero, -101);
            var slots = hero.VolunteerTypes == null ? 0 : hero.VolunteerTypes.Length;
            return Math.Max(0, Math.Min(max + 1, slots));
        }

        /// <summary>
        /// Wereldgegevens voor de clanadviseur: alle rijken, alle clans die meedoen in de politiek, en
        /// de drempels voor een eigen rijk uit het spel.
        /// </summary>
        private static JObject World()
        {
            var o = new JObject();
            Try(o, "kingdoms", () => WorldKingdoms());
            Try(o, "clans", () => WorldClans());
            Try(o, "rules", () => WorldRules());
            Try(o, "wanderers", () => Wanderers());
            Try(o, "trade", () => Trade());
            Try(o, "tournaments", () => Tournaments());
            Try(o, "issues", () => Issues());
            Try(o, "towns", () => Towns());
            Try(o, "places", () => Places());
            Try(o, "workshopSlots", () => WorkshopSlots());
            Try(o, "workshopTypes", () => WorkshopTypes());
            RememberPositions();
            return o;
        }

        /// <summary>
        /// Onthoudt de positie van elke nederzetting die nog niet gelezen is (ook dorpen: daar kan een
        /// clanleider het laatst gezien zijn). Lichte uploads lezen geen posities; zonder dit miste de
        /// laatste upload bij het afsluiten, als de kaart al weg is, een plek die er sinds de vorige volle
        /// upload bij kwam. Een nederzetting verplaatst niet, dus één keer lezen is genoeg.
        /// </summary>
        private static void RememberPositions()
        {
            if (!MapReady) return;
            try
            {
                foreach (var s in Settlement.All.ToList())
                {
                    if (s == null || s.StringId == null || Remembered.ContainsKey(PositionKey(s))) continue;
                    TryPlacePos(new JObject(), s, "settlement position");
                }
            }
            catch (Exception e)
            {
                Log.ErrorOnce("settlement positions", e);
            }
        }

        // ------------------------------------------------------------------ 0.5.0: toernooien, quests, steden

        /// <summary>
        /// De facties waarmee de speler in oorlog is, voor "hostile" in tournaments en towns. 1.5.7:
        /// IFaction.FactionsAtWarWith → MBReadOnlyList&lt;IFaction&gt; (Kingdom en Clan: getter op het veld
        /// _factionsAtWarWith, dat het spel zelf bijhoudt in UpdateFactionsAtWarWith). Bewust niet
        /// FactionManager.IsAtWarAgainstFaction per stad: die kan via GetStanceLinkInternal een StanceLink
        /// aanmaken (AddStance) als die er nog niet is. Zonder eigen factie een lege set.
        /// </summary>
        private static HashSet<IFaction> HostileFactions()
        {
            var set = new HashSet<IFaction>();
            try
            {
                var mine = Hero.MainHero.MapFaction;
                if (mine != null && mine.FactionsAtWarWith != null)
                    foreach (var f in mine.FactionsAtWarWith) if (f != null) set.Add(f);
            }
            catch (Exception e)
            {
                Log.ErrorOnce("hostile factions", e);
            }
            return set;
        }

        private static Settlement CurrentSettlementOrNull()
        {
            try
            {
                return MobileParty.MainParty.CurrentSettlement;
            }
            catch (Exception e)
            {
                Log.ErrorOnce("current settlement", e);
                return null;
            }
        }

        private const int MaxTournaments = 30;

        /// <summary>
        /// Steden met een lopend toernooi (backlog 9e): [{ town, townId, hostile?, prize?, prizeValue? }].
        /// Dat er een toernooi is, ziet de speler op de kaart: SettlementNameplateEventsVM.PopulateEventList
        /// zet een icoon bij de naam via Campaign.TournamentManager.GetTournamentGame(town). De prijs ziet hij
        /// pas in de arena van die stad (alleen TournamentVM leest TournamentGame.Prize). Daarom: prize en
        /// prizeValue alleen voor het toernooi in de stad waar de hoofdparty nu is, en daarna voor hetzelfde
        /// toernooi (zelfde CreationTime) uit het geheugen (Remembered, wordt bij een nieuwe sessie leeg;
        /// niets in de save). Begint er een nieuw toernooi in die stad, dan valt de prijs weg tot de speler
        /// er weer is.
        /// 1.5.7: Campaign.TournamentManager (openbaar veld, ITournamentManager);
        /// ITournamentManager.GetTournamentGame(Town) → TournamentGame (TournamentManager: List.Find op
        /// _activeTournaments, leest alleen); TournamentGame.Prize → ItemObject (getter op een backing
        /// field) en TournamentGame.CreationTime → CampaignTime; ItemObject.Value → int (backing field).
        /// Niet TournamentGame.GetTournamentPrize of UpdateTournamentPrize: die kiezen of zetten een prijs.
        /// Town.AllTowns (MBReadOnlyList&lt;Town&gt;), alleen IsTown. Duurste bekende prijs eerst, dan op naam;
        /// hooguit MaxTournaments.
        /// </summary>
        private static JArray Tournaments()
        {
            var mgr = Campaign.Current.TournamentManager;
            if (mgr == null) return null;
            var here = CurrentSettlementOrNull();
            var hostileSet = HostileFactions();
            var rows = new List<JObject>();
            foreach (var t0 in Town.AllTowns.ToList())
            {
                var town = t0;
                try
                {
                    if (town == null || !town.IsTown || town.Settlement == null) continue;
                    var game = mgr.GetTournamentGame(town);
                    if (game == null) continue;
                    var id = Id(town.Settlement.StringId);
                    if (id == null) continue;
                    var row = new JObject();
                    Try(row, "town", () => S(town.Name));
                    row["townId"] = id;
                    TryC(row, "hostile", () => town.Settlement.MapFaction != null && hostileSet.Contains(town.Settlement.MapFaction));
                    TryPrize(row, game, town, (string)id, here);
                    rows.Add(row);
                }
                catch (Exception e)
                {
                    Log.ErrorOnce("tournament", e);
                }
            }
            var arr = new JArray();
            foreach (var r in rows
                         .OrderByDescending(x => x["prizeValue"] == null ? -1L : (long)x["prizeValue"])
                         .ThenBy(x => (string)x["town"] ?? "")
                         .Take(MaxTournaments))
                arr.Add(r);
            return arr;
        }

        /// <summary>Zet prize en prizeValue als de speler de prijs van dit toernooi heeft gezien (zie Tournaments).</summary>
        private static void TryPrize(JObject row, TournamentGame game, Town town, string townId, Settlement here)
        {
            try
            {
                var key = "prize:" + townId;
                var created = Math.Round(game.CreationTime.ToDays, 3);
                if (here != null && here == town.Settlement) RememberPrize(key, game, created);
                if (!Remembered.TryGetValue(key, out var seen)) return;
                if ((double)seen["created"] != created)
                {
                    Remembered.Remove(key);
                    return;
                }
                if (seen["prize"] != null && seen["prize"].Type != JTokenType.Null) row["prize"] = seen["prize"].DeepClone();
                row["prizeValue"] = seen["prizeValue"].DeepClone();
            }
            catch (Exception e)
            {
                Log.ErrorOnce("tournament prize", e);
            }
        }

        private static void RememberPrize(string key, TournamentGame game, double created)
        {
            var item = game.Prize;
            if (item != null)
                Remembered[key] = new JObject { ["created"] = created, ["prize"] = S(item.Name), ["prizeValue"] = item.Value };
            else
                Remembered.Remove(key);
        }

        /// <summary>
        /// Bij een lichte upload: de toernooiprijs in de stad waar de speler nu is toch onthouden. Anders
        /// miste de volgende volle upload hem als de speler dan al weer weg is.
        /// </summary>
        private static void RememberPrizeHere()
        {
            try
            {
                var here = CurrentSettlementOrNull();
                var mgr = Campaign.Current.TournamentManager;
                if (here == null || !here.IsTown || here.Town == null || mgr == null) return;
                var game = mgr.GetTournamentGame(here.Town);
                if (game == null) return;
                RememberPrize("prize:" + Id(here.StringId), game, Math.Round(game.CreationTime.ToDays, 3));
            }
            catch (Exception e)
            {
                Log.ErrorOnce("tournament prize here", e);
            }
        }

        private const int MaxIssues = 60;
        private static bool _issueCapLogged;

        /// <summary>
        /// Quests die nog te nemen zijn (backlog 9e): [{ title, giver, settlement?, settlementId?,
        /// relation, isLord? }]. Dat een nederzetting quests heeft, ziet de speler op de kaart
        /// (SettlementNameplateEventsVM.RefreshQuestCounts); welke held en welke quest in de tooltip van de
        /// held (CampaignUIHelper.GetQuestStateOfHero / GetQuestsRelatedToHero lezen Hero.Issue).
        /// 1.5.7: Hero.Issue → IssueBase (getter op een backing field); IssueBase.IsOngoingWithoutQuest →
        /// bool (_issueState == 0: aangeboden, nog door niemand opgepakt; een quest die de speler heeft is
        /// IsSolvingWithQuest en staat in "quests"); IssueBase.IssueOwner → Hero; IssueBase.Title →
        /// TextObject (abstract; alle 43 overrides in CampaignSystem en SandBox nagekeken: alleen nieuwe
        /// TextObjects met SetTextVariable, geen stfld); IssueBase.IssueSettlement → Settlement (bij een
        /// notable zijn CurrentSettlement, anders null; dan Hero.CurrentSettlement). Geen beloning:
        /// IssueBase.RewardGold heeft in 1.5.7 geen openbare getter (en het bedrag noemt de held pas in het
        /// gesprek).
        /// Zelfde uitsluitingen als IssueManager.GetNumOfAvailableIssuesInSettlement (die zelf NIET wordt
        /// aangeroepen: hij rondt quests af die IssueStayAliveConditions niet halen): geen held in de
        /// hoofdparty en geen gevangene van de hoofdparty. Hoogste relatie met de gever eerst, hooguit MaxIssues.
        /// </summary>
        private static JArray Issues()
        {
            var me = Hero.MainHero;
            MobileParty mainParty = null;
            try
            {
                mainParty = MobileParty.MainParty;
            }
            catch (Exception e)
            {
                Log.ErrorOnce("issues main party", e);
            }
            var list = new List<IssueBase>();
            foreach (var h in Hero.AllAliveHeroes.ToList())
            {
                try
                {
                    if (h == null || h == me) continue;
                    var issue = h.Issue;
                    if (issue == null || !issue.IsOngoingWithoutQuest || issue.IssueOwner != h) continue;
                    if (mainParty != null && (h.PartyBelongedTo == mainParty || h.PartyBelongedToAsPrisoner == mainParty.Party)) continue;
                    list.Add(issue);
                }
                catch (Exception e)
                {
                    Log.ErrorOnce("issue filter", e);
                }
            }
            if (list.Count > MaxIssues && !_issueCapLogged)
            {
                _issueCapLogged = true;
                Log.Info("world: " + list.Count + " open issues, only the " + MaxIssues + " with the best relation are sent");
            }
            var arr = new JArray();
            foreach (var i0 in list.OrderByDescending(x => SafeRelationWithPlayer(x.IssueOwner)).Take(MaxIssues))
            {
                var issue = i0;
                TryAdd(arr, "issue", () =>
                {
                    var owner = issue.IssueOwner;
                    var o = new JObject();
                    TryC(o, "title", () => S(issue.Title));
                    TryC(o, "giver", () => S(owner.Name));
                    var place = issue.IssueSettlement ?? owner.CurrentSettlement;
                    if (place != null)
                    {
                        TryC(o, "settlement", () => S(place.Name));
                        TryC(o, "settlementId", () => Id(place.StringId));
                    }
                    // Try, niet TryC: relatie 0 is een echte waarde.
                    Try(o, "relation", () => (int)Math.Round(owner.GetRelationWithPlayer()));
                    TryC(o, "isLord", () => owner.IsLord);
                    return o;
                });
            }
            return arr;
        }

        private const int MaxPlaces = 250;
        private static bool _placeCapLogged;

        /// <summary>
        /// Alle steden en kastelen met plek en eigenaar, voor de kaart op de site (sinds 0.8.0):
        /// [{ id, name, type: "town" | "castle", x, y, kingdomId?, clan?, mine? }]. Alleen wat de
        /// encyclopedie en de kaart iedereen tonen: geen dorpen, schuilplaatsen, garnizoen of sterkte.
        /// 1.5.7 (nagekeken in de referentiebestanden): Settlement.All → MBReadOnlyList&lt;Settlement&gt;;
        /// Settlement.IsTown en IsCastle → bool; Settlement.OwnerClan → Clan; Clan.Kingdom → Kingdom.
        /// id en kingdomId via Id (kleine letters): de dienst laat alleen [a-z0-9_]{1,40} door, en
        /// steden heten town_EN1. kingdomId komt uit OwnerClan.Kingdom, precies zoals in WorldClans,
        /// niet uit Settlement.MapFaction: die is een IFaction en hoeft geen rijk te zijn.
        /// x en y via TryPlacePos, dus dezelfde onthouden positie als trade en clans; per upload alleen
        /// een paar getters per plek, een aparte cache is niet nodig. Zonder positie gaat de plek niet
        /// mee. Voor het eerste uur speeltijd is er nog geen enkele positie; dan ontbreekt het hele
        /// blok (geen lege lijst).
        /// Boven MaxPlaces (mods met een grotere kaart) eerst de eigen plekken, dan steden, dan kastelen.
        /// Grootte: rond 115 B per plek, bij 140 plekken rond 16 kB, bij 250 rond 29 kB (met namen van
        /// 80 tekens en ids van 40 hooguit 84 kB). Wordt de
        /// upload groter dan TrackerBehavior.MaxPayloadBytes (480 kB), dan haalt Trim dit blok als
        /// eerste weg. Zit in world, dus alleen in de nieuwste sessie.
        /// </summary>
        private static JArray Places()
        {
            var own = new List<Settlement>();
            var towns = new List<Settlement>();
            var castles = new List<Settlement>();
            foreach (var s in Settlement.All.ToList())
            {
                try
                {
                    if (s == null || s.StringId == null || !(s.IsTown || s.IsCastle)) continue;
                    if (IsMine(s)) own.Add(s); else if (s.IsTown) towns.Add(s); else castles.Add(s);
                }
                catch (Exception e)
                {
                    Log.ErrorOnce("place filter", e);
                }
            }
            var total = own.Count + towns.Count + castles.Count;
            if (total > MaxPlaces && !_placeCapLogged)
            {
                _placeCapLogged = true;
                Log.Info("world: " + total + " towns and castles, only " + MaxPlaces + " are sent (own first, then towns)");
            }
            var arr = new JArray();
            foreach (var s0 in own.Concat(towns).Concat(castles).Take(MaxPlaces))
            {
                var place = s0;
                TryAdd(arr, "place", () =>
                {
                    var o = new JObject { ["id"] = Id(place.StringId) };
                    TryC(o, "name", () => PlaceName(place));
                    o["type"] = place.IsTown ? "town" : "castle";
                    TryPlacePos(o, place, "place position");
                    if (o["x"] == null || o["y"] == null) return null;
                    TryC(o, "kingdomId", () => place.OwnerClan == null || place.OwnerClan.Kingdom == null ? null : Id(place.OwnerClan.Kingdom.StringId));
                    TryC(o, "clan", () => place.OwnerClan == null ? null : S(place.OwnerClan.Name));
                    TryC(o, "mine", () => IsMine(place));
                    return o;
                });
            }
            return arr.Count == 0 ? null : arr;
        }

        /// <summary>Of de nederzetting van de clan van de speler is. Aanroepen binnen Try/TryC.</summary>
        private static bool IsMine(Settlement s)
        {
            return s.OwnerClan != null && s.OwnerClan == Clan.PlayerClan;
        }

        private const int MaxTowns = 60;
        private const int MaxTownWorkshops = 8;

        /// <summary>
        /// Per stad de dorpen met hun hoofdproduct en de werkplaatsen (backlog 9d). Vorm:
        /// [{ town, townId, villages: [{ name, produces? }], workshops: [{ type, owner?, mine?, forSale?, price? }] }].
        /// townId is dezelfde sleutel als world.trade.towns[].id (Settlement.StringId, kleine letters).
        /// Zichtbaar in het spel: de tooltip van een stad op de kaart (TooltipRefresherCollection.
        /// RefreshSettlementTooltip en CampaignUIHelper.GetSettlementProductionTooltip lezen Town.Workshops en
        /// VillageType.PrimaryProduction).
        /// 1.5.7: Town.AllTowns, alleen IsTown; Settlement.BoundVillages (Village.Name, openbaar veld
        /// Village.VillageType, VillageType.PrimaryProduction → ItemObject: het product met de hoogste
        /// waarde × hoeveelheid, leest alleen _productions); Town.Workshops → Workshop[]; Workshop.WorkshopType
        /// (null = lege werkplaats, valt weg), WorkshopType.IsHidden (het verborgen type "Artisan": geen
        /// bedrijf en niet te koop, WorkshopsCharactersCampaignBehavior slaat het ook over, valt weg),
        /// WorkshopType.Name, Workshop.Owner → Hero.
        /// forSale volgt het gesprek met de eigenaar (WorkshopsCharactersCampaignBehavior
        /// .workshop_notable_owner_begin_*_on_condition en player_war_status_clickable_condition): de
        /// eigenaar is een notable (Hero.IsNotable), niet de speler, en de stad is niet in oorlog met de
        /// speler. Of de speler genoeg goud of nog een vrij slot heeft, staat niet in forSale (zie
        /// world.workshopSlots en hero.gold).
        /// price: 1.5.7 WorkshopModel.GetCostForPlayer(Workshop) → int (Default: EquipmentCost + welvaart
        /// × factor + InitialCapital; NavalDLC roept het basismodel aan; IL nagekeken, leest alleen). Die
        /// prijs noemt de eigenaar pas in het gesprek, dus alleen voor de stad waar de hoofdparty nu is.
        /// Geen kaart of afstand. Hooguit MaxTowns steden en MaxTownWorkshops werkplaatsen per stad.
        /// </summary>
        private static JArray Towns()
        {
            var me = Hero.MainHero;
            var here = CurrentSettlementOrNull();
            var hostileSet = HostileFactions();
            WorkshopModel wm = null;
            try
            {
                wm = Campaign.Current.Models.WorkshopModel;
            }
            catch (Exception e)
            {
                Log.ErrorOnce("workshop model", e);
            }
            var arr = new JArray();
            foreach (var t0 in Town.AllTowns.ToList())
            {
                if (arr.Count >= MaxTowns) break;
                var town = t0;
                TryAdd(arr, "town", () =>
                {
                    if (town == null || !town.IsTown || town.Settlement == null) return null;
                    var id = Id(town.Settlement.StringId);
                    if (id == null) return null;
                    var o = new JObject();
                    Try(o, "town", () => S(town.Name));
                    o["townId"] = id;
                    Try(o, "villages", () => TownVillages(town));
                    var hostile = false;
                    try
                    {
                        hostile = town.Settlement.MapFaction != null && hostileSet.Contains(town.Settlement.MapFaction);
                    }
                    catch (Exception e)
                    {
                        Log.ErrorOnce("town hostile", e);
                    }
                    var priceHere = wm != null && here != null && here == town.Settlement;
                    Try(o, "workshops", () => TownWorkshops(town, me, hostile, priceHere ? wm : null));
                    return o;
                });
            }
            return arr.Count == 0 ? null : arr;
        }

        private static JArray TownVillages(Town town)
        {
            var arr = new JArray();
            foreach (var v0 in town.Settlement.BoundVillages.ToList())
            {
                var village = v0;
                TryAdd(arr, "town village", () =>
                {
                    if (village == null) return null;
                    var o = new JObject();
                    Try(o, "name", () => S(village.Name));
                    TryC(o, "produces", () =>
                    {
                        var type = village.VillageType;
                        var item = type == null ? null : type.PrimaryProduction;
                        return item == null ? null : S(item.Name);
                    });
                    return o;
                });
            }
            return arr;
        }

        private static JArray TownWorkshops(Town town, Hero me, bool hostile, WorkshopModel priceModel)
        {
            var arr = new JArray();
            var ws = town.Workshops;
            if (ws == null) return arr;
            foreach (var w0 in ws)
            {
                if (arr.Count >= MaxTownWorkshops) break;
                var w = w0;
                TryAdd(arr, "town workshop", () =>
                {
                    if (w == null || w.WorkshopType == null || w.WorkshopType.IsHidden) return null;
                    var owner = w.Owner;
                    var forSale = owner != null && owner != me && owner.IsNotable && !hostile;
                    var o = new JObject();
                    Try(o, "type", () => S(w.WorkshopType.Name));
                    TryC(o, "owner", () => owner == null ? null : S(owner.Name));
                    TryC(o, "mine", () => owner != null && owner == me);
                    TryC(o, "forSale", () => forSale);
                    if (forSale && priceModel != null) TryC(o, "price", () => priceModel.GetCostForPlayer(w));
                    return o;
                });
            }
            return arr;
        }

        /// <summary>
        /// Hoeveel werkplaatsen de speler heeft en mag hebben, zoals het clanscherm en het gesprek met de
        /// eigenaar (can_player_buy_workshop_clickable_condition) ze tellen: { owned, max }. 1.5.7:
        /// Hero.OwnedWorkshops.Count en WorkshopModel.GetMaxWorkshopCountForClanTier(Clan.Tier) → int
        /// (Default: vaste tabel; NavalDLC: basismodel).
        /// </summary>
        private static JObject WorkshopSlots()
        {
            var wm = Campaign.Current.Models.WorkshopModel;
            if (wm == null) return null;
            var o = new JObject();
            Try(o, "owned", () => Hero.MainHero.OwnedWorkshops.Count);
            Try(o, "max", () => wm.GetMaxWorkshopCountForClanTier(Clan.PlayerClan.Tier));
            return o.Count == 0 ? null : o;
        }

        private const int MaxWorkshopTypes = 30;
        private const int MaxWorkshopLines = 20;
        private const int MaxWorkshopGoods = 6;
        private const int MaxCategoryItems = 8;

        /// <summary>
        /// De soorten werkplaatsen waaruit de speler kan kiezen (sinds 0.9.1), zodat de site per stad de marge kan
        /// uitrekenen uit de prijzen in world.trade: [{ id, name, cost, lines: [{ speed, inputs, outputs }] }], met
        /// inputs en outputs als [{ category, name, count, items? }]. Zichtbaar in het spel in het venster "Manage" van
        /// een werkplaats (ClanFinanceWorkshopItemVM.GetManageWorkshopItems en GetWorkshopTypeProductionTexts).
        /// 1.5.7: WorkshopType.All (MBReadOnlyList&lt;WorkshopType&gt;), zonder IsHidden (zie Towns);
        /// WorkshopModel.GetConvertProductionCost(WorkshopType) → int, de kosten om naar dit type om te zetten;
        /// WorkshopType.Productions (MBReadOnlyList&lt;WorkshopType.Production&gt;) met ConversionSpeed → float (de
        /// basis, zonder perks en gebouwen) en Inputs en Outputs (MBReadOnlyList&lt;(ItemCategory, int)&gt;).
        /// Een productielijn noemt dus een categorie en geen voorwerp. items is de koppeling met
        /// world.trade.items: de voorwerpen van die categorie, zie ItemsByCategory. Ontbreekt items, dan is
        /// er geen eenduidig handelsgoed (wapens, kleding) en valt er geen marge uit te rekenen.
        /// </summary>
        private static JArray WorkshopTypes()
        {
            var types = WorkshopType.All.Where(t => t != null && !t.IsHidden).Take(MaxWorkshopTypes).ToList();
            var items = ItemsByCategory();
            var arr = new JArray();
            foreach (var t0 in types)
            {
                var type = t0;
                TryAdd(arr, "workshop type", () =>
                {
                    var id = Id(type.StringId);
                    if (id == null) return null;
                    var o = new JObject { ["id"] = id };
                    Try(o, "name", () => S(type.Name));
                    Try(o, "cost", () => Campaign.Current.Models.WorkshopModel.GetConvertProductionCost(type));
                    Try(o, "lines", () =>
                    {
                        var lines = new JArray();
                        foreach (var p0 in type.Productions.Take(MaxWorkshopLines))
                        {
                            var p = p0;
                            // Bewust geen Try per veld: een lijn zonder al zijn grondstoffen geeft een verkeerde marge.
                            TryAdd(lines, "workshop line", () => new JObject
                            {
                                ["speed"] = Math.Round(p.ConversionSpeed, 3),
                                ["inputs"] = WorkshopGoods(p.Inputs, items),
                                ["outputs"] = WorkshopGoods(p.Outputs, items)
                            });
                        }
                        return lines;
                    });
                    return o;
                });
            }
            return arr.Count == 0 ? null : arr;
        }

        private static JArray WorkshopGoods(IEnumerable<ValueTuple<ItemCategory, int>> goods, Dictionary<ItemCategory, List<ItemObject>> items)
        {
            var arr = new JArray();
            foreach (var g in goods)
            {
                // Past een lijn niet binnen de grens, dan valt hij weg (TryAdd in WorkshopTypes), niet half.
                if (arr.Count >= MaxWorkshopGoods) throw new InvalidOperationException("more than " + MaxWorkshopGoods + " goods in one line");
                var o = new JObject { ["category"] = Id(g.Item1.StringId), ["name"] = S(g.Item1.GetName()), ["count"] = g.Item2 };
                if (items.TryGetValue(g.Item1, out var list) && list.Count <= MaxCategoryItems)
                    o["items"] = new JArray(list.OrderByDescending(x => x.Weight).Select(x => Id(x.StringId)));
                arr.Add(o);
            }
            return arr;
        }

        /// <summary>
        /// Per handelscategorie de voorwerpen die in een stad te koop kunnen zijn. Een id van een categorie is niet
        /// altijd het id van het goed (er is een voorwerp "hardwood" en een categorie Wood), dus de koppeling loopt
        /// via ItemObject.ItemCategory, net als in Trade. 1.5.7: TaleWorlds.CampaignSystem.Extensions.Items.All
        /// (MBReadOnlyList&lt;ItemObject&gt;), ItemCategory.IsTradeGood, ItemObject.StringId en Weight.
        /// Multiplayer-voorwerpen, voorwerpen die niet te koop zijn en eigen smeedwerk tellen niet mee.
        /// Zwaarste eerst (in WorkshopGoods): deelt een grondstof zijn categorie met smeedmateriaal (staven, houtskool),
        /// dan staat de grondstof zelf voorop.
        /// </summary>
        private static Dictionary<ItemCategory, List<ItemObject>> ItemsByCategory()
        {
            var map = new Dictionary<ItemCategory, List<ItemObject>>();
            try
            {
                foreach (var x in TaleWorlds.CampaignSystem.Extensions.Items.All)
                {
                    var cat = x == null ? null : x.ItemCategory;
                    if (cat == null || !cat.IsTradeGood || x.StringId == null) continue;
                    if (x.MultiplayerItem || x.NotMerchandise || x.IsCraftedByPlayer) continue;
                    if (!map.TryGetValue(cat, out var list)) map[cat] = list = new List<ItemObject>();
                    list.Add(x);
                }
            }
            catch (Exception e)
            {
                // Een halve koppeling is erger dan geen: zonder items rekent de site niets uit.
                map.Clear();
                Log.ErrorOnce("workshop items", e);
            }
            return map;
        }

        private const int MaxTradeTowns = 60;
        private const int MaxTradeGoods = 40;

        /// <summary>
        /// Prijzen per stad zoals de speler ze kent: de trade rumors van het spel, dezelfde lijst als de
        /// tooltip "Trade rumors" in het inventarisscherm. Vorm:
        /// { items: [{ id, name, weight }], towns: [{ id, name, x, y, hostile, goods: [{ item, buy, sell, until }] }] }.
        /// weight is het gewicht per stuk (ItemObject.Weight, zie Cargo). x en y zijn de positie van de
        /// stad (Settlement.GatePosition, anders Settlement.Position; zie Pos en TryPos), in dezelfde
        /// eenheid als party.x en party.y. hostile alleen als true: de factie van de stad
        /// (Settlement.MapFaction → IFaction) is in oorlog met Hero.MainHero.MapFaction
        /// (FactionManager.IsAtWarAgainstFaction(IFaction, IFaction) → bool), dan kan de speler er niet
        /// handelen.
        /// 1.5.7-signaturen:
        /// - Campaign.GetCampaignBehavior&lt;T&gt;() → T (geen constraint op T);
        /// - TaleWorlds.CampaignSystem.CampaignBehaviors.ITradeRumorCampaignBehavior.TradeRumors →
        ///   IEnumerable&lt;TradeRumor&gt;. Alleen via de interface: de methoden die iets veranderen
        ///   (AddTradeRumors, DeleteExpiredRumors) zitten op de concrete TradeRumorsCampaignBehavior;
        /// - TaleWorlds.CampaignSystem.TradeRumor: velden Settlement (Settlement), ItemCategory
        ///   (ItemObject, ondanks de naam), BuyPrice en SellPrice (int); getter RumorEndTime (CampaignTime);
        /// - ItemObject.ItemCategory → ItemCategory, ItemCategory.IsTradeGood → bool;
        /// - CampaignTime.ToDays → double, CampaignTime.Now (statisch).
        /// Verlopen met een eigen vergelijking (eind &lt;= nu), niet TradeRumor.IsExpired(): dan hangt het
        /// niet af van wat die methode in een volgende versie doet. Per stad en goed de rumor die het
        /// langst geldt. Steden met de nieuwste info eerst, hooguit MaxTradeTowns; per stad hooguit
        /// MaxTradeGoods goederen. items alleen voor goederen die in towns voorkomen. Geen behavior
        /// (of geen geldige rumor) → null, dan valt het blok weg. Elke rumor apart afgeschermd.
        /// </summary>
        private static JObject Trade()
        {
            var behavior = Campaign.Current.GetCampaignBehavior<ITradeRumorCampaignBehavior>();
            if (behavior == null) return null;
            var source = behavior.TradeRumors;
            if (source == null) return null;
            // Eerst kopiëren: TradeRumors is een iterator over de lijst in het behavior.
            var rumors = source.ToList();
            var now = CampaignTime.Now.ToDays;
            var best = new Dictionary<Settlement, Dictionary<ItemObject, TradeRumor>>();
            foreach (var r0 in rumors)
            {
                var r = r0;
                try
                {
                    if (r == null || r.Settlement == null || r.ItemCategory == null) continue;
                    var cat = r.ItemCategory.ItemCategory;
                    if (cat == null || !cat.IsTradeGood) continue;
                    var end = r.RumorEndTime.ToDays;
                    if (end <= now) continue;
                    if (!best.TryGetValue(r.Settlement, out var goods))
                    {
                        goods = new Dictionary<ItemObject, TradeRumor>();
                        best[r.Settlement] = goods;
                    }
                    if (!goods.TryGetValue(r.ItemCategory, out var old) || old.RumorEndTime.ToDays < end)
                        goods[r.ItemCategory] = r;
                }
                catch (Exception e)
                {
                    Log.ErrorOnce("trade rumor", e);
                }
            }
            if (best.Count == 0) return null;
            if (best.Count > MaxTradeTowns && !_tradeCapLogged)
            {
                _tradeCapLogged = true;
                Log.Info("trade: " + best.Count + " towns with rumors, only the " + MaxTradeTowns + " newest are sent");
            }

            IFaction mine = null;
            try
            {
                mine = Hero.MainHero.MapFaction;
            }
            catch (Exception e)
            {
                Log.ErrorOnce("trade own faction", e);
            }

            var items = new Dictionary<ItemObject, JObject>();
            var towns = new JArray();
            foreach (var kv in best.OrderByDescending(x => x.Value.Values.Max(r => SafeEnd(r))).Take(MaxTradeTowns))
            {
                var place = kv.Key;
                var goodsMap = kv.Value;
                TryAdd(towns, "trade town", () =>
                {
                    var townId = Id(place.StringId);
                    if (townId == null) return null;
                    var goods = new JArray();
                    foreach (var g in goodsMap.OrderByDescending(x => SafeEnd(x.Value)).Take(MaxTradeGoods))
                    {
                        var item = g.Key;
                        var r = g.Value;
                        TryAdd(goods, "trade good", () =>
                        {
                            var id = Id(item.StringId);
                            if (id == null) return null;
                            if (!items.ContainsKey(item))
                            {
                                var info = new JObject { ["id"] = id, ["name"] = S(item.Name) };
                                Try(info, "weight", () => Math.Round(item.Weight, 2));
                                items[item] = info;
                            }
                            return new JObject
                            {
                                ["item"] = id,
                                ["buy"] = r.BuyPrice,
                                ["sell"] = r.SellPrice,
                                ["until"] = Math.Round(r.RumorEndTime.ToDays, 1)
                            };
                        });
                    }
                    if (goods.Count == 0) return null;
                    var t = new JObject { ["id"] = townId };
                    Try(t, "name", () => S(place.Name));
                    TryPlacePos(t, place, "trade town position");
                    if (mine != null)
                        TryC(t, "hostile", () => place.MapFaction != null && FactionManager.IsAtWarAgainstFaction(place.MapFaction, mine));
                    t["goods"] = goods;
                    return t;
                });
            }
            if (towns.Count == 0) return null;
            return new JObject { ["items"] = new JArray(items.Values), ["towns"] = towns };
        }

        private static bool _tradeCapLogged;

        private static double SafeEnd(TradeRumor r)
        {
            try { return r.RumorEndTime.ToDays; } catch { return 0; }
        }

        /// <summary>
        /// Rond 440 B per wanderer (6 skills met id, name en value), dus hooguit ongeveer 26 kB.
        /// Gekozen door de regisseur (5 december): 60 in plaats van 150, name blijft in de skills.
        /// </summary>
        private const int MaxWanderers = 60;
        private static bool _wandererCapLogged;

        /// <summary>
        /// Wanderers die nog niemand heeft geworven, voor de clanadviseur (wie past waar). Filter:
        /// Hero.AllAliveHeroes met IsWanderer, zonder clan (een geworven wanderer hoort bij een clan),
        /// niet gevangen, geen kind, en niet NotSpawned of Disabled (die staan nog niet of niet meer
        /// in de wereld en zijn dus niet te vinden). Hoogste level eerst, hooguit MaxWanderers.
        /// Alle velden via TryC: false en null vallen weg, dat houdt een rij klein.
        /// </summary>
        private static JArray Wanderers()
        {
            var list = new List<Hero>();
            foreach (var h in Hero.AllAliveHeroes)
            {
                try
                {
                    if (h == null || !h.IsWanderer || h.Clan != null || h.IsPrisoner || h.IsChild) continue;
                    if (h.HeroState == Hero.CharacterStates.NotSpawned || h.HeroState == Hero.CharacterStates.Disabled) continue;
                    list.Add(h);
                }
                catch (Exception e)
                {
                    Log.ErrorOnce("wanderer filter", e);
                }
            }
            if (list.Count > MaxWanderers && !_wandererCapLogged)
            {
                _wandererCapLogged = true;
                Log.Info("world: " + list.Count + " wanderers, only the " + MaxWanderers + " highest level are sent");
            }
            var priceModel = MapReady ? Campaign.Current.Models.CompanionHiringPriceCalculationModel : null;
            var arr = new JArray();
            foreach (var h0 in list.OrderByDescending(x => SafeLevel(x)).Take(MaxWanderers))
            {
                var h = h0;
                var o = new JObject();
                TryC(o, "name", () => S(h.Name));
                TryC(o, "cultureId", () => h.Culture == null ? null : Id(h.Culture.StringId));
                TryC(o, "culture", () => h.Culture == null ? null : S(h.Culture.Name));
                TryC(o, "level", () => h.Level);
                TryC(o, "age", () => (int)h.Age);
                TryC(o, "settlement", () => LastSeenPlace(h));
                TryC(o, "skills", () => TopSkills(h, 6));
                // De wervingsprijs zoals het gesprek in de taverne hem noemt: 1.5.7
                // CompanionHiringPriceCalculationModel.GetCompanionHiringPrice(Hero) → int. Het model
                // rekent met de waarde van de uitrusting op de markt van de stad en de perks van de
                // speler, en zet niets. Zonder stad zoekt het de dichtstbijzijnde, en dat leunt op de
                // afstandscache van de kaart; daarom pas na MapReady (zie daar).
                if (priceModel != null) TryC(o, "price", () => priceModel.GetCompanionHiringPrice(h));
                arr.Add(o);
            }
            return arr;
        }

        /// <summary>
        /// De plek die de encyclopedie toont: HeroHelper.GetLastSeenText(Hero) bouwt "last seen
        /// near ..." uit Hero.LastKnownClosestSettlement (1.5.7: openbare getter, Settlement).
        /// Dat is wat de speler in het spel ziet, ook als de held intussen verder is getrokken. Is die
        /// nog leeg (nooit gezien), dan CurrentSettlement (openbare getter), zodat de site toch een
        /// plek heeft; zonder beide null (het veld valt dan weg). Voor world.wanderers en world.clans.
        /// Geeft een echte null terug (geen string-JValue zonder waarde), zodat TryC het veld weglaat.
        /// Aanroepen binnen Try/TryC.
        /// </summary>
        private static JToken LastSeenPlace(Hero h)
        {
            return PlaceName(LastSeenSettlement(h));
        }

        /// <summary>De nederzetting achter LastSeenPlace, zodat naam en positie altijd dezelfde plek zijn.</summary>
        private static Settlement LastSeenSettlement(Hero h)
        {
            return h == null ? null : h.LastKnownClosestSettlement ?? h.CurrentSettlement;
        }

        private static JToken PlaceName(Settlement place)
        {
            var name = place == null ? null : S(place.Name);
            return name == null ? null : (JToken)name;
        }

        /// <summary>
        /// Waar je een clan het eerst zoekt: de eerste stad uit Clan.Fiefs (1.5.7: MBReadOnlyList van
        /// Town), anders het eerste kasteel, anders Clan.HomeSettlement (openbare getter, Settlement).
        /// Null als er niets is. Aanroepen binnen Try/TryC.
        /// </summary>
        private static Settlement SeatOf(Clan c)
        {
            var fiefs = c.Fiefs.Where(t => t != null && t.Settlement != null).ToList();
            var fief = fiefs.FirstOrDefault(t => t.IsTown) ?? fiefs.FirstOrDefault(t => t.IsCastle);
            return fief != null ? fief.Settlement : c.HomeSettlement;
        }

        /// <summary>
        /// x en y van een clan in world.clans: de laatst bekende plek van de leider (dezelfde als
        /// leaderSettlement), anders de zetel. Altijd de positie van een nederzetting, nooit die van
        /// de leider of zijn party: dat is meer dan de speler weet. Sleutel per nederzetting, gelijk
        /// aan world.trade, zodat MapValue nooit de vorige plek van een leider teruggeeft.
        /// </summary>
        private static void TryClanPos(JObject o, Clan c)
        {
            try
            {
                var place = LastSeenSettlement(c.Leader) ?? SeatOf(c);
                if (place == null || place.StringId == null) return;
                TryPlacePos(o, place, "world clan position");
            }
            catch (Exception e)
            {
                Log.ErrorOnce("field world clan place", e);
            }
        }

        private static int SafeLevel(Hero h)
        {
            try { return h.Level; } catch { return 0; }
        }

        private static JArray WorldKingdoms()
        {
            var kingdoms = Kingdom.All.Where(x => x != null && !x.IsEliminated).ToList();
            var arr = new JArray();
            foreach (var k0 in kingdoms)
            {
                var k = k0;
                var o = new JObject();
                Try(o, "name", () => S(k.Name));
                Try(o, "id", () => Id(k.StringId));
                Try(o, "rulerName", () => k.Leader == null ? null : S(k.Leader.Name));
                Try(o, "rulingClan", () => k.RulingClan == null ? null : S(k.RulingClan.Name));
                Try(o, "strength", () => Math.Round(k.CurrentTotalStrength));
                Try(o, "fiefs", () => k.Fiefs.Count);
                Try(o, "clans", () => k.Clans.Count);
                Try(o, "wars", () =>
                {
                    var wars = new JArray();
                    foreach (var other in kingdoms)
                    {
                        var x = other;
                        if (x == k) continue;
                        TryAdd(wars, "kingdom war", () => FactionManager.IsAtWarAgainstFaction(k, x) ? Id(x.StringId) : null);
                    }
                    return wars;
                });
                arr.Add(o);
            }
            return arr;
        }

        /// <summary>
        /// Clans met minstens één levend lid, zonder bandieten en zonder minor factions die bij geen rijk
        /// horen (die doen niet mee in de politiek). Minor factions in dienst van een rijk tellen wel mee.
        /// De eigen clan staat erin met isPlayer. Sterkste eerst, hooguit MaxClans.
        /// </summary>
        private static JArray WorldClans()
        {
            var clans = new List<Clan>();
            foreach (var c in Clan.All)
            {
                try
                {
                    if (c == null || c.IsEliminated || c.IsBanditFaction) continue;
                    if (c.IsMinorFaction && c.Kingdom == null) continue;
                    if (!c.Heroes.Any(h => h != null && h.IsAlive)) continue;
                    clans.Add(c);
                }
                catch (Exception e)
                {
                    Log.ErrorOnce("world clan filter", e);
                }
            }
            if (clans.Count > MaxClans && !_clanCapLogged)
            {
                _clanCapLogged = true;
                Log.Info("world: " + clans.Count + " clans, only the " + MaxClans + " strongest are sent");
            }
            var me = Hero.MainHero;
            Kingdom myKingdom = null;
            try
            {
                myKingdom = Clan.PlayerClan == null ? null : Clan.PlayerClan.Kingdom;
            }
            catch (Exception e)
            {
                Log.ErrorOnce("world clans own kingdom", e);
            }
            var defectModel = myKingdom == null ? null : DefectionModelOrNull();
            var knowModel = KnowModelOrNull();
            var arr = new JArray();
            foreach (var c0 in clans.OrderByDescending(x => SafeStrength(x)).Take(MaxClans))
            {
                var c = c0;
                var o = new JObject();
                TryC(o, "name", () => S(c.Name));
                TryC(o, "id", () => Id(c.StringId));
                TryC(o, "kingdomId", () => c.Kingdom == null ? null : Id(c.Kingdom.StringId));
                TryC(o, "tier", () => c.Tier);
                TryC(o, "strength", () => Math.Round(c.CurrentTotalStrength));
                TryC(o, "fiefs", () => c.Fiefs.Count);
                TryC(o, "leader", () => c.Leader == null ? null : S(c.Leader.Name));
                TryC(o, "leaderRelation", () => c.Leader == null || c.Leader == me ? null : (JToken)(int)Math.Round(c.Leader.GetRelationWithPlayer()));
                TryC(o, "leaderRelationWithRuler", () =>
                {
                    var k = c.Kingdom;
                    if (c.Leader == null || k == null || k.Leader == null || k.Leader == c.Leader) return null;
                    return c.Leader.GetRelation(k.Leader);
                });
                TryC(o, "isMercenary", () => c.IsUnderMercenaryService);
                TryC(o, "isMinorFaction", () => c.IsMinorFaction);
                TryC(o, "isPlayer", () => c == Clan.PlayerClan);
                // Sinds 0.6.0: waar je de leider vindt om over werven te praten. Zelfde plek als bij
                // world.wanderers (LastSeenPlace, de "last seen near" van de encyclopedie), en of hij
                // gevangen zit (Hero.IsPrisoner, bool-getter, al gebruikt bij hero en relations.lords).
                // Voor elke clan, ook de eigen (KISS). Grootte: ,"leaderSettlement":"Pravend" is rond
                // 35 B, bij een naam van 80 tekens rond 100 B; ,"leaderIsPrisoner":true 24 B, alleen
                // als het waar is (TryC laat false weg). Bij 200 clans rond 7 kB, hooguit ongeveer
                // 25 kB. Zit in world, dus alleen in de nieuwste sessie.
                TryC(o, "leaderSettlement", () => LastSeenPlace(c.Leader));
                TryC(o, "leaderIsPrisoner", () => c.Leader != null && c.Leader.IsPrisoner);
                // Sinds 0.6.0: of het spel de leider van deze clan nu naar het rijk van de speler laat
                // overlopen. 1.5.7: Campaign.Current.Models.DefectionModel (GameModels, openbare getter)
                // -> bool CanHeroDefectToFaction(Hero hero, Kingdom kingdom); vanilla is dat
                // DefaultDefectionModel. Wat het model precies controleert weten we niet: de
                // referentiebestanden hebben geen methodebodies. Het is een voorwaarde van het spel,
                // geen kans dat de leider ja zegt. Alleen als de speler een rijk heeft (ook als
                // huurling: de site beslist of hij vorst is), de clan een leider heeft en niet al in
                // dat rijk zit; anders, of als de aanroep faalt, weg. Via Try (niet TryC), zodat false
                // ook meegaat. Grootte: ,"leaderCanDefect":false is 24 B, bij 200 clans hooguit
                // ongeveer 5 kB; zit in world, dus alleen in de nieuwste sessie.
                if (defectModel != null)
                    Try(o, "leaderCanDefect", () =>
                    {
                        if (c.Leader == null || c.Kingdom == myKingdom) return null;
                        return defectModel.CanHeroDefectToFaction(c.Leader, myKingdom);
                    });
                // Sinds 0.10.2: wat de leider wil hebben om over te stappen, in denar (0 = wil al). Zelfde som als
                // het spel in het gesprek maakt (LordDefectionCampaignBehavior, 1.5.8): de waarde van
                // JoinKingdomAsClanBarterable voor zijn clan, met het teken om. De constructor bewaart alleen zijn
                // argumenten en GetValueForFaction leest alleen; Apply, dat de clan echt laat overstappen, wordt
                // nooit aangeroepen. Alleen als het spel overstappen toelaat. Rekent met afstanden, dus via MapValue.
                // Grootte: ,"leaderJoinPrice":1234567 is 26 B per clan.
                if (defectModel != null)
                    Try(o, "leaderJoinPrice", () =>
                    {
                        if (c.Leader == null || c.Kingdom == myKingdom || !defectModel.CanHeroDefectToFaction(c.Leader, myKingdom)) return null;
                        return MapValue("joinPrice:" + c.StringId, () =>
                            Math.Max(0L, -(long)new JoinKingdomAsClanBarterable(c.Leader, myKingdom, true).GetValueForFaction(c)));
                    });
                // Sinds 0.7.0, voor elke clan behalve de eigen: of de speler de leider kent
                // (InformationRestrictionModel.DoesPlayerKnowDetailsOf(Hero), zie KnowModelOrNull; via
                // Try, zodat false ook meegaat), de zetel (SeatOf; de encyclopedie toont de fiefs van
                // een clan) en x en y (TryClanPos). Grootte: ,"leaderMet":false 18 B,
                // ,"seat":"Pravend" 17 B (bij 80 tekens 90 B), ,"x":512.3,"y":431.7 20 B (hooguit 22 B).
                // Rond 55 B per clan, bij 200 clans 11 kB, hooguit 130 B en 26 kB; ruim binnen de
                // ongeveer 125 kB tot de afkapgrens. Zit in world, dus alleen in de nieuwste sessie.
                if (c != Clan.PlayerClan)
                {
                    if (knowModel != null)
                        Try(o, "leaderMet", () => c.Leader == null ? null : (JToken)knowModel.DoesPlayerKnowDetailsOf(c.Leader));
                    TryC(o, "seat", () => PlaceName(SeatOf(c)));
                    TryClanPos(o, c);
                }
                arr.Add(o);
            }
            return arr;
        }

        /// <summary>
        /// Campaign.Current.Models.DefectionModel (1.5.7: GameModels.DefectionModel, openbare getter,
        /// type TaleWorlds.CampaignSystem.ComponentInterfaces.DefectionModel). Eén keer per snapshot
        /// opgehaald, net als KnowModelOrNull. Zonder model geen leaderCanDefect.
        /// </summary>
        private static DefectionModel DefectionModelOrNull()
        {
            try
            {
                return Campaign.Current.Models.DefectionModel;
            }
            catch (Exception e)
            {
                Log.ErrorOnce("defection model", e);
                return null;
            }
        }

        private static float SafeStrength(Clan c)
        {
            try { return c.CurrentTotalStrength; } catch { return 0f; }
        }

        /// <summary>
        /// Drempels voor een eigen rijk uit Campaign.Current.Models.KingdomCreationModel (1.5.7:
        /// MinimumClanTierToCreateKingdom, MinimumNumberOfSettlementsOwnedToCreateKingdom,
        /// MinimumTroopCountToCreateKingdom; alle drie int-getters). Zo staan ze niet vast in de site.
        /// </summary>
        private static JObject WorldRules()
        {
            var m = Campaign.Current.Models.KingdomCreationModel;
            if (m == null) return null;
            var o = new JObject();
            Try(o, "kingdomMinTier", () => m.MinimumClanTierToCreateKingdom);
            Try(o, "kingdomMinFiefs", () => m.MinimumNumberOfSettlementsOwnedToCreateKingdom);
            Try(o, "kingdomMinTroops", () => m.MinimumTroopCountToCreateKingdom);
            return o;
        }

        /// <summary>
        /// Elk beleid in het spel (PolicyObject.All = Campaign.Current.AllPolicies, ook dat van War Sails),
        /// met de tekst uit het spel en of het actief is in het rijk van de speler. Naast de oude lijst
        /// "policies" (alleen namen), zodat oude sites blijven werken. id is de StringId in kleine letters
        /// (War Sails heeft "policy_Kings_pardon_for_pirates"). De drie gewichten zijn de voorkeur van
        /// clans per regeringsstijl in de stemming (PolicyObject.AuthoritarianWeight, OligarchicWeight,
        /// EgalitarianWeight, float, -1 tot 1). De beschrijving (PropertyObject.Description) gaat bewust
        /// niet mee: alleen sfeertekst, en het scheelt ~12 kB per upload (keuze regisseur, 3 december).
        /// </summary>
        private static JArray PolicyInfo()
        {
            var k = Clan.PlayerClan.Kingdom;
            var active = new HashSet<PolicyObject>();
            if (k != null)
            {
                try
                {
                    foreach (var p in k.ActivePolicies) if (p != null) active.Add(p);
                }
                catch (Exception e)
                {
                    Log.ErrorOnce("active policies", e);
                }
            }
            var arr = new JArray();
            foreach (var p in PolicyObject.All)
            {
                if (p == null) continue;
                var policy = p;
                var o = new JObject();
                Try(o, "id", () => Id(policy.StringId));
                Try(o, "name", () => S(policy.Name));
                Try(o, "secondaryEffects", () => S(policy.SecondaryEffects));
                o["active"] = active.Contains(policy);
                Try(o, "authoritarianWeight", () => Math.Round(policy.AuthoritarianWeight, 2));
                Try(o, "oligarchicWeight", () => Math.Round(policy.OligarchicWeight, 2));
                Try(o, "egalitarianWeight", () => Math.Round(policy.EgalitarianWeight, 2));
                arr.Add(o);
            }
            return arr;
        }

        private static JArray RelationList(IEnumerable<KeyValuePair<Hero, int>> lords)
        {
            var arr = new JArray();
            foreach (var l in lords.Take(10))
            {
                var h = l.Key;
                TryAdd(arr, "relation", () => new JObject
                {
                    ["name"] = S(h.Name),
                    ["faction"] = h.MapFaction == null ? null : S(h.MapFaction.Name),
                    ["value"] = l.Value
                });
            }
            return arr;
        }

        /// <summary>Actief beleid van het eigen koninkrijk; leeg zonder koninkrijk.</summary>
        private static JArray Policies()
        {
            var arr = new JArray();
            var k = Clan.PlayerClan.Kingdom;
            if (k == null) return arr;
            foreach (var p in k.ActivePolicies)
            {
                var policy = p;
                TryAdd(arr, "policy", () => policy == null ? null : S(policy.Name));
            }
            return arr;
        }

        /// <summary>Lopende besluiten in het eigen koninkrijk, als korte titel.</summary>
        private static JArray Decisions()
        {
            var arr = new JArray();
            var k = Clan.PlayerClan.Kingdom;
            if (k == null) return arr;
            foreach (var d in k.UnresolvedDecisions.Take(10))
            {
                var decision = d;
                TryAdd(arr, "decision", () => decision == null ? null : S(decision.GetGeneralTitle()));
            }
            return arr;
        }

        private static JArray Quests()
        {
            var arr = new JArray();
            foreach (var q in Campaign.Current.QuestManager.Quests.Where(q => q.IsOngoing).Take(30))
            {
                var quest = q;
                var o = new JObject();
                Try(o, "title", () => S(quest.Title));
                Try(o, "giver", () => quest.QuestGiver == null ? null : S(quest.QuestGiver.Name));
                Try(o, "daysLeft", () => quest.IsRemainingTimeHidden ? null : (JToken)Math.Round(quest.QuestDueTime.RemainingDaysFromNow, 1));
                arr.Add(o);
            }
            return arr;
        }
    }
}
