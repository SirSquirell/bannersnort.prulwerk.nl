using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;
using TaleWorlds.CampaignSystem;
using TaleWorlds.CampaignSystem.Actions;
using TaleWorlds.CampaignSystem.MapEvents;
using TaleWorlds.CampaignSystem.Party;
using TaleWorlds.CampaignSystem.Roster;
using TaleWorlds.CampaignSystem.Settlements;
using TaleWorlds.Core;
using TaleWorlds.Library;

namespace BannerSnort
{
    /// <summary>
    /// Houdt per spelsessie bij wat er gebeurt en stuurt periodiek de stand door.
    /// Een sessie loopt van het laden van een campagne tot het afsluiten van het spel.
    /// De sessie leeft alleen in het geheugen; er wordt niets in de save gezet.
    /// </summary>
    public class TrackerBehavior : CampaignBehaviorBase
    {
        private const int SchemaVersion = 1;
        private const int MaxEvents = 400;
        private const int MaxSeries = 400;

        private class Session
        {
            public string Id;
            public string CampaignId;
            public long StartedAt;
            public JObject Start;
            public List<JObject> Events = new List<JObject>();
            public List<JObject> Series = new List<JObject>();
        }

        // Statisch: herladen van dezelfde campagne binnen één spelstart blijft dezelfde sessie.
        private static Session _session;
        private static bool _dirty;

        public override void SyncData(IDataStore dataStore)
        {
            // bewust leeg: niets in de save
        }

        public override void RegisterEvents()
        {
            CampaignEvents.OnSessionLaunchedEvent.AddNonSerializedListener(this, OnSessionLaunched);
            CampaignEvents.HourlyTickEvent.AddNonSerializedListener(this, OnHourlyTick);
            CampaignEvents.DailyTickEvent.AddNonSerializedListener(this, OnDailyTick);

            CampaignEvents.MapEventEnded.AddNonSerializedListener(this, OnMapEventEnded);
            CampaignEvents.PlayerInventoryExchangeEvent.AddNonSerializedListener(this, OnInventoryExchange);
            CampaignEvents.HeroLevelledUp.AddNonSerializedListener(this, OnHeroLevelledUp);
            CampaignEvents.OnSettlementOwnerChangedEvent.AddNonSerializedListener(this, OnSettlementOwnerChanged);
            CampaignEvents.WarDeclared.AddNonSerializedListener(this, OnWarDeclared);
            CampaignEvents.MakePeace.AddNonSerializedListener(this, OnMakePeace);
            CampaignEvents.TournamentFinished.AddNonSerializedListener(this, OnTournamentFinished);
            CampaignEvents.HeroKilledEvent.AddNonSerializedListener(this, OnHeroKilled);
            CampaignEvents.HeroPrisonerTaken.AddNonSerializedListener(this, OnHeroPrisonerTaken);
            CampaignEvents.OnQuestCompletedEvent.AddNonSerializedListener(this, OnQuestCompleted);
            CampaignEvents.ClanTierIncrease.AddNonSerializedListener(this, OnClanTierIncrease);
        }

        // ------------------------------------------------------------------ sessie

        private void OnSessionLaunched(CampaignGameStarter starter)
        {
            Guard("sessie starten", () =>
            {
                var cfg = Config.Current;
                var campaignId = Campaign.Current.UniqueGameId;
                var now = SnapshotBuilder.Key();
                var day = (double?)now["day"] ?? 0;

                var sameRun = _session != null
                    && _session.CampaignId == campaignId
                    && day >= ((double?)_session.Start["day"] ?? 0);

                if (sameRun)
                {
                    // Een eerdere save herladen: wat daarna gebeurde is nooit gebeurd.
                    _session.Events.RemoveAll(e => ((double?)e["day"] ?? 0) > day + 0.01);
                    _session.Series.RemoveAll(e => ((double?)e["day"] ?? 0) > day + 0.01);
                }
                else
                {
                    _session = new Session
                    {
                        Id = DateTime.UtcNow.ToString("yyyyMMdd-HHmmss") + "-" + Guid.NewGuid().ToString("N").Substring(0, 6),
                        CampaignId = campaignId,
                        StartedAt = Unix(),
                        Start = now
                    };
                }
                _dirty = true;

                if (cfg.Consent == "unset" && !string.IsNullOrWhiteSpace(cfg.Endpoint))
                {
                    AskConsent(cfg);
                }
                else if (cfg.UploadEnabled)
                {
                    Say("BannerSnort volgt deze sessie. Je pagina: " + cfg.PageUrl);
                }
                else
                {
                    Say("BannerSnort schrijft alleen lokaal weg (uploaden staat uit).");
                }
                Flush(false);
            });
        }

        private static void AskConsent(Config cfg)
        {
            var text =
                "BannerSnort kan de stand van je clan (goud, troepen, fiefs, gevechten, handel) naar " +
                cfg.Endpoint + " sturen, zodat je die op " + Config.SiteUrl + " kunt bekijken.\n\n" +
                "Er gaat geen Steam-naam, e-mailadres of informatie over je pc mee. " +
                "Je wachtwoord en paginacode staan in:\n" + Config.FilePath + "\n\n" +
                "Wil je uploaden aanzetten? Je kunt dit later in dat bestand wijzigen.";
            InformationManager.ShowInquiry(new InquiryData(
                "BannerSnort", text, true, true, "Ja, uploaden", "Nee, alleen lokaal",
                () =>
                {
                    cfg.Consent = "yes"; cfg.Save(); _dirty = true;
                    Say("BannerSnort uploadt nu. Je pagina: " + cfg.PageUrl);
                },
                () => { cfg.Consent = "no"; cfg.Save(); }));
        }

        private void OnHourlyTick()
        {
            if (_dirty) Guard("uur-tick", () => Flush(false));
        }

        private void OnDailyTick()
        {
            Guard("dag-tick", () =>
            {
                if (_session == null) return;
                _session.Series.Add(SnapshotBuilder.Key());
                if (_session.Series.Count > MaxSeries) _session.Series.RemoveAt(0);
                _dirty = true;
            });
        }

        /// <summary>Aangeroepen bij het verlaten van de campagne: laatste stand nog één keer versturen.</summary>
        public static void FlushOnExit()
        {
            if (_session == null || Campaign.Current == null) return;
            try { Flush(true); } catch (Exception e) { Log.Error("afsluiten", e); }
        }

        private static void Flush(bool onExit)
        {
            if (_session == null) return;
            var cfg = Config.Current;
            if (!onExit && cfg.UploadEnabled && !Uploader.CanSend) return; // wacht op de rem; _dirty blijft staan

            var payload = new JObject
            {
                ["schema"] = SchemaVersion,
                ["mod"] = "0.1.0",
                ["page"] = cfg.PageId,
                ["viewHash"] = cfg.ViewHash,
                ["sentAt"] = Unix(),
                ["session"] = new JObject
                {
                    ["id"] = _session.Id,
                    ["campaignId"] = _session.CampaignId,
                    ["startedAt"] = _session.StartedAt,
                    ["start"] = _session.Start,
                    ["events"] = new JArray(_session.Events),
                    ["series"] = new JArray(_session.Series)
                },
                ["snapshot"] = SnapshotBuilder.Build()
            };
            var json = payload.ToString(Formatting.None);
            _dirty = false;

            try
            {
                Directory.CreateDirectory(Config.Dir);
                // Lokale kopie zonder de hash, om te kunnen nakijken wat er verstuurd wordt.
                payload.Remove("viewHash");
                File.WriteAllText(Path.Combine(Config.Dir, "last-upload.json"), payload.ToString(Formatting.Indented));
            }
            catch (Exception e)
            {
                Log.ErrorOnce("lokale kopie", e);
            }

            Uploader.Send(json, onExit);
        }

        // ------------------------------------------------------------------ gebeurtenissen

        private static void AddEvent(string type, string text, JObject data = null)
        {
            if (_session == null) return;
            var e = data ?? new JObject();
            e["type"] = type;
            e["text"] = text;
            e["day"] = Math.Round(CampaignTime.Now.ToDays, 2);
            e["date"] = CampaignTime.Now.ToString();
            e["at"] = Unix();
            _session.Events.Add(e);
            if (_session.Events.Count > MaxEvents) _session.Events.RemoveAt(0);
            _dirty = true;
        }

        private void OnMapEventEnded(MapEvent mapEvent)
        {
            Guard("gevecht", () =>
            {
                if (mapEvent == null || !mapEvent.IsPlayerMapEvent) return;

                var playerSide = mapEvent.PlayerSide;
                var result = mapEvent.WinningSide == BattleSideEnum.None ? "draw"
                    : mapEvent.WinningSide == playerSide ? "won" : "lost";
                var enemySide = mapEvent.GetMapEventSide(playerSide == BattleSideEnum.Attacker ? BattleSideEnum.Defender : BattleSideEnum.Attacker);
                var ownSide = mapEvent.GetMapEventSide(playerSide);

                var data = new JObject
                {
                    ["result"] = result,
                    ["kind"] = mapEvent.EventType.ToString(),
                    ["playerAttacked"] = playerSide == BattleSideEnum.Attacker,
                    ["own"] = SideInfo(ownSide),
                    ["enemy"] = SideInfo(enemySide)
                };
                if (mapEvent.MapEventSettlement != null) data["settlement"] = mapEvent.MapEventSettlement.Name.ToString();

                foreach (var p in ownSide.Parties)
                {
                    if (p.Party != PartyBase.MainParty) continue;
                    data["renown"] = Math.Round(p.GainedRenown, 1);
                    data["influence"] = Math.Round(p.GainedInfluence, 1);
                    data["plunder"] = p.PlunderedGold;
                    if (p.DiedInBattle != null) data["died"] = p.DiedInBattle.TotalManCount;
                    if (p.WoundedInBattle != null) data["woundedInBattle"] = p.WoundedInBattle.TotalManCount;
                }

                var enemyName = (string)data["enemy"]["leader"] ?? "onbekend";
                var verb = result == "won" ? "Gewonnen van " : result == "lost" ? "Verloren van " : "Onbeslist tegen ";
                AddEvent("battle", verb + enemyName, data);
                Flush(false);
            });
        }

        private static JObject SideInfo(MapEventSide side)
        {
            var o = new JObject();
            if (side == null) return o;
            if (side.LeaderParty != null) o["leader"] = side.LeaderParty.Name.ToString();
            o["remaining"] = side.TroopCount;
            o["casualties"] = side.TroopCasualties; // 1.5.7: Casualties is gesplitst in TroopCasualties en ShipCasualties
            var names = new JArray();
            foreach (var p in side.Parties.Take(8)) names.Add(p.Party.Name.ToString());
            o["parties"] = names;
            return o;
        }

        private void OnInventoryExchange(List<(ItemRosterElement, int)> purchased, List<(ItemRosterElement, int)> sold, bool isTrading)
        {
            Guard("handel", () =>
            {
                if (!isTrading) return;
                var bought = TradeLines(purchased);
                var soldLines = TradeLines(sold);
                if (bought.Count == 0 && soldLines.Count == 0) return;

                var spent = bought.Sum(l => (int)l["gold"]);
                var earned = soldLines.Sum(l => (int)l["gold"]);
                var data = new JObject
                {
                    ["spent"] = spent,
                    ["earned"] = earned,
                    ["bought"] = new JArray(bought.Take(12)),
                    ["sold"] = new JArray(soldLines.Take(12))
                };
                var where = Settlement.CurrentSettlement;
                if (where != null) data["settlement"] = where.Name.ToString();
                AddEvent("trade", "Handel" + (where != null ? " in " + where.Name : "") + ": +" + earned + " / -" + spent, data);
            });
        }

        private static List<JObject> TradeLines(List<(ItemRosterElement, int)> lines)
        {
            var result = new List<JObject>();
            if (lines == null) return result;
            foreach (var line in lines)
            {
                var item = line.Item1.EquipmentElement.Item;
                if (item == null) continue;
                result.Add(new JObject
                {
                    ["item"] = item.Name.ToString(),
                    ["count"] = line.Item1.Amount,
                    ["gold"] = line.Item2
                });
            }
            return result.OrderByDescending(l => (int)l["gold"]).ToList();
        }

        private void OnHeroLevelledUp(Hero hero, bool shouldNotify)
        {
            Guard("level", () =>
            {
                if (hero == null || hero.Clan != Clan.PlayerClan) return;
                AddEvent("level", hero.Name + " is nu level " + hero.Level,
                    new JObject { ["hero"] = hero.Name.ToString(), ["level"] = hero.Level });
            });
        }

        private void OnSettlementOwnerChanged(Settlement settlement, bool openToClaim, Hero newOwner, Hero oldOwner,
            Hero capturerHero, ChangeOwnerOfSettlementAction.ChangeOwnerOfSettlementDetail detail)
        {
            Guard("fief", () =>
            {
                var gained = newOwner != null && newOwner.Clan == Clan.PlayerClan;
                var lost = oldOwner != null && oldOwner.Clan == Clan.PlayerClan;
                if (gained == lost) return;
                AddEvent(gained ? "fiefGained" : "fiefLost",
                    (gained ? "Gekregen: " : "Kwijt: ") + settlement.Name,
                    new JObject { ["settlement"] = settlement.Name.ToString(), ["detail"] = detail.ToString() });
            });
        }

        private void OnWarDeclared(IFaction a, IFaction b, DeclareWarAction.DeclareWarDetail detail)
        {
            Guard("oorlog", () =>
            {
                var mine = Clan.PlayerClan.MapFaction;
                if (a != mine && b != mine) return;
                var other = a == mine ? b : a;
                AddEvent("war", "Oorlog met " + other.Name, new JObject { ["faction"] = other.Name.ToString() });
            });
        }

        private void OnMakePeace(IFaction a, IFaction b, MakePeaceAction.MakePeaceDetail detail)
        {
            Guard("vrede", () =>
            {
                var mine = Clan.PlayerClan.MapFaction;
                if (a != mine && b != mine) return;
                var other = a == mine ? b : a;
                AddEvent("peace", "Vrede met " + other.Name, new JObject { ["faction"] = other.Name.ToString() });
            });
        }

        private void OnTournamentFinished(CharacterObject winner, MBReadOnlyList<CharacterObject> participants, Town town, ItemObject prize)
        {
            Guard("toernooi", () =>
            {
                if (winner == null || winner != CharacterObject.PlayerCharacter) return;
                var data = new JObject { ["town"] = town.Name.ToString() };
                if (prize != null) data["prize"] = prize.Name.ToString();
                AddEvent("tournament", "Toernooi gewonnen in " + town.Name, data);
            });
        }

        private void OnHeroKilled(Hero victim, Hero killer, KillCharacterAction.KillCharacterActionDetail detail, bool showNotification)
        {
            Guard("sterfgeval", () =>
            {
                if (victim == null || victim.Clan != Clan.PlayerClan) return;
                AddEvent("death", victim.Name + " is overleden",
                    new JObject { ["hero"] = victim.Name.ToString(), ["detail"] = detail.ToString() });
            });
        }

        private void OnHeroPrisonerTaken(PartyBase capturer, Hero prisoner)
        {
            Guard("gevangene", () =>
            {
                if (prisoner == null || prisoner.Clan != Clan.PlayerClan) return;
                AddEvent("captured", prisoner.Name + " is gevangengenomen",
                    new JObject { ["hero"] = prisoner.Name.ToString(), ["by"] = capturer == null ? null : capturer.Name.ToString() });
            });
        }

        private void OnQuestCompleted(QuestBase quest, QuestBase.QuestCompleteDetails detail)
        {
            Guard("quest", () =>
            {
                if (quest == null) return;
                AddEvent("quest", "Quest afgerond: " + quest.Title,
                    new JObject { ["title"] = quest.Title.ToString(), ["detail"] = detail.ToString() });
            });
        }

        private void OnClanTierIncrease(Clan clan, bool shouldNotify)
        {
            Guard("clantier", () =>
            {
                if (clan != Clan.PlayerClan) return;
                AddEvent("tier", "Clan is nu tier " + clan.Tier, new JObject { ["tier"] = clan.Tier });
            });
        }

        // ------------------------------------------------------------------ hulp

        /// <summary>Niets uit deze mod mag ooit het spel laten crashen.</summary>
        private static void Guard(string where, Action action)
        {
            try { action(); }
            catch (Exception e) { Log.ErrorOnce(where, e); }
        }

        private static void Say(string message)
        {
            try { InformationManager.DisplayMessage(new InformationMessage(message)); }
            catch (Exception e) { Log.ErrorOnce("melding", e); }
        }

        private static long Unix()
        {
            return (long)(DateTime.UtcNow - new DateTime(1970, 1, 1, 0, 0, 0, DateTimeKind.Utc)).TotalSeconds;
        }
    }
}
