using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using Newtonsoft.Json.Linq;
using TaleWorlds.CampaignSystem;
using TaleWorlds.CampaignSystem.Naval;
using TaleWorlds.CampaignSystem.Party;
using TaleWorlds.CampaignSystem.Settlements;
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
            Try(o, "wage", () => party.TotalWage);
            Try(o, "food", () => I(party.Food));
            Try(o, "morale", () => I(party.Morale));
            Try(o, "prosperity", () => I(clan.Fiefs.Sum(t => (double)t.Prosperity)));
            Try(o, "netWorth", () => (long)hero.Gold + party.ItemRoster.TotalValue);
            Try(o, "workshopIncome", () => hero.OwnedWorkshops.Sum(w => (long)w.ProfitMade));
            Try(o, "caravanGold", () => hero.OwnedCaravans.Sum(c => (long)c.MobileParty.PartyTradeGold));
            return o;
        }

        public static JObject Build()
        {
            var o = new JObject();
            Try(o, "key", () => Key());
            Try(o, "hero", () => HeroBlock());
            Try(o, "clan", () => ClanBlock());
            Try(o, "party", () => PartyBlock());
            Try(o, "members", () => Members());
            Try(o, "fiefs", () => Fiefs());
            Try(o, "workshops", () => Workshops());
            Try(o, "caravans", () => Caravans());
            Try(o, "fleet", () => Fleet());
            Try(o, "kingdom", () => KingdomBlock());
            Try(o, "wars", () => Wars());
            Try(o, "quests", () => Quests());
            Try(o, "prisonerHeroes", () => PrisonerHeroes());
            Try(o, "relations", () => Relations());
            Try(o, "policies", () => Policies());
            Try(o, "decisions", () => Decisions());
            Try(o, "warPairs", () => WarPairs());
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
            return o;
        }

        private static JArray TopSkills(Hero h, int count)
        {
            var arr = new JArray();
            // 1.5.7: Skills staat in de namespace TaleWorlds.CampaignSystem.Extensions.
            var top = TaleWorlds.CampaignSystem.Extensions.Skills.All
                .Select(s => new { Name = S(s.Name), Value = h.GetSkillValue(s) })
                .Where(s => s.Value > 0)
                .OrderByDescending(s => s.Value)
                .Take(count);
            foreach (var s in top) arr.Add(new JObject { ["name"] = s.Name, ["value"] = s.Value });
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
                .Select(s => new { Name = S(s.Name), Value = dev.GetFocus(s) })
                .Where(s => s.Value > 0)
                .OrderByDescending(s => s.Value);
            foreach (var s in all) arr.Add(new JObject { ["name"] = s.Name, ["value"] = s.Value });
            return arr;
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
            Try(o, "foodChange", () => Math.Round(p.FoodChange, 2));
            Try(o, "foodDays", () => p.GetNumDaysForFoodToLast());
            Try(o, "wage", () => p.TotalWage);
            Try(o, "speed", () => Math.Round(p.Speed, 2));
            Try(o, "army", () => p.Army == null ? null : S(p.Army.Name));
            Try(o, "inSettlement", () => p.CurrentSettlement == null ? null : S(p.CurrentSettlement.Name));
            Try(o, "lastSettlement", () => p.LastVisitedSettlement == null ? null : S(p.LastVisitedSettlement.Name));
            Try(o, "roster", () =>
            {
                var arr = new JArray();
                foreach (var e in p.MemberRoster.GetTroopRoster()
                             .Where(e => e.Character != null && !e.Character.IsHero)
                             .OrderByDescending(e => e.Character.Tier).ThenByDescending(e => e.Number)
                             .Take(60))
                {
                    arr.Add(new JObject
                    {
                        ["name"] = S(e.Character.Name),
                        ["tier"] = e.Character.Tier,
                        ["count"] = e.Number,
                        ["wounded"] = e.WoundedNumber,
                        ["mounted"] = e.Character.IsMounted,
                        ["ranged"] = e.Character.IsRanged
                    });
                }
                return arr;
            });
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
                arr.Add(o);
            }
            return arr;
        }

        private static JArray Fiefs()
        {
            var arr = new JArray();
            foreach (var t in Clan.PlayerClan.Fiefs)
            {
                var town = t;
                var o = new JObject();
                Try(o, "name", () => S(town.Name));
                Try(o, "type", () => town.IsTown ? "town" : "castle");
                Try(o, "prosperity", () => R(town.Prosperity));
                Try(o, "prosperityChange", () => Math.Round(town.ProsperityChange, 2));
                Try(o, "loyalty", () => R(town.Loyalty));
                Try(o, "loyaltyChange", () => Math.Round(town.LoyaltyChange, 2));
                Try(o, "security", () => R(town.Security));
                Try(o, "securityChange", () => Math.Round(town.SecurityChange, 2));
                Try(o, "food", () => R(town.FoodStocks));
                Try(o, "foodChange", () => Math.Round(town.FoodChange, 2));
                Try(o, "militia", () => R(town.Militia));
                Try(o, "garrison", () => town.GarrisonParty == null ? 0 : town.GarrisonParty.MemberRoster.TotalManCount);
                Try(o, "governor", () => town.Governor == null ? null : S(town.Governor.Name));
                Try(o, "building", () => town.CurrentBuilding == null ? null : S(town.CurrentBuilding.Name));
                Try(o, "underSiege", () => town.Settlement.IsUnderSiege);
                Try(o, "villages", () =>
                {
                    var v = new JArray();
                    foreach (var village in town.Settlement.BoundVillages)
                    {
                        v.Add(new JObject
                        {
                            ["name"] = S(village.Name),
                            ["hearth"] = Math.Round(village.Hearth),
                            ["state"] = S(village.VillageState)
                        });
                    }
                    return v;
                });
                arr.Add(o);
            }
            return arr;
        }

        private static JArray Workshops()
        {
            var arr = new JArray();
            foreach (var w in Hero.MainHero.OwnedWorkshops)
            {
                var ws = w;
                var o = new JObject();
                Try(o, "type", () => S(ws.WorkshopType.Name));
                Try(o, "town", () => S(ws.Settlement.Name));
                Try(o, "profit", () => ws.ProfitMade);
                Try(o, "capital", () => ws.Capital);
                arr.Add(o);
            }
            return arr;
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
                Try(o, "gold", () => caravan.MobileParty.PartyTradeGold);
                Try(o, "troops", () => caravan.MobileParty.MemberRoster.TotalManCount);
                Try(o, "target", () => caravan.MobileParty.TargetSettlement == null ? null : S(caravan.MobileParty.TargetSettlement.Name));
                arr.Add(o);
            }
            return arr;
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
            return o;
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

        /// <summary>Elk paar koninkrijken dat met elkaar in oorlog is, elk paar één keer.</summary>
        private static JArray WarPairs()
        {
            var arr = new JArray();
            var kingdoms = Kingdom.All.Where(k => k != null && !k.IsEliminated).ToList();
            for (var i = 0; i < kingdoms.Count; i++)
            {
                for (var j = i + 1; j < kingdoms.Count; j++)
                {
                    var a = kingdoms[i];
                    var b = kingdoms[j];
                    TryAdd(arr, "war pair", () => FactionManager.IsAtWarAgainstFaction(a, b)
                        ? new JObject { ["a"] = S(a.Name), ["b"] = S(b.Name) }
                        : null);
                }
            }
            return arr;
        }

        /// <summary>Helden die de hoofdparty gevangen houdt.</summary>
        private static JArray PrisonerHeroes()
        {
            var arr = new JArray();
            foreach (var e in MobileParty.MainParty.PrisonRoster.GetTroopRoster()
                         .Where(e => e.Character != null && e.Character.IsHero && e.Character.HeroObject != null)
                         .Take(40))
            {
                var h = e.Character.HeroObject;
                TryAdd(arr, "prisoner hero", () => new JObject
                {
                    ["name"] = S(h.Name),
                    ["faction"] = h.MapFaction == null ? null : S(h.MapFaction.Name)
                });
            }
            return arr;
        }

        /// <summary>Levende heren buiten de eigen clan, de beste vrienden en de ergste vijanden.</summary>
        private static JObject Relations()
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
            return o;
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
