using System;
using System.Linq;
using Newtonsoft.Json.Linq;
using TaleWorlds.CampaignSystem;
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
                Log.ErrorOnce("veld " + key, e);
            }
        }

        private static JToken R(float v) { return Math.Round(v, 1); }

        private static string S(object o) { return o == null ? null : o.ToString(); }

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
            Try(o, "kingdom", () => KingdomBlock());
            Try(o, "wars", () => Wars());
            Try(o, "quests", () => Quests());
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
                Try(o, "skills", () => TopSkills(hero, 3));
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
