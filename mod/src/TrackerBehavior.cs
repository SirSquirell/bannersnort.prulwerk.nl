using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;
using TaleWorlds.CampaignSystem;
using TaleWorlds.CampaignSystem.Actions;
using TaleWorlds.CampaignSystem.GameState;
using TaleWorlds.CampaignSystem.MapEvents;
using TaleWorlds.CampaignSystem.Naval;
using TaleWorlds.CampaignSystem.Party;
using TaleWorlds.CampaignSystem.Roster;
using TaleWorlds.CampaignSystem.Settlements;
using TaleWorlds.Core;
using TaleWorlds.InputSystem;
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
        // Grens voor de ruwe JSON, vóór gzip: onder MAX_RAW (512 kB) van de dienst; de grens is
        // rekentijd, niet bandbreedte. De gecomprimeerde grens bewaakt Uploader (MaxCompressedBytes).
        private const int MaxPayloadBytes = 480 * 1024;
        // Grens per deel van een stand in delen: de dienst neemt 200 kB (MAX_PART), met wat marge.
        private const int MaxPartBytes = 190 * 1024;
        private static bool _partTrimLogged;
        // Bij afsluiten alleen versturen als de vorige upload minstens zo lang geleden is (dienst: 25 s).
        private const int ExitMinSecondsSinceSend = 30;
        private static string _trimLoggedFor; // sessie-id: één logregel per sessie

        /// <summary>
        /// Optionele snapshot-lijsten die Trim weghaalt als de payload boven MaxPayloadBytes zit, minst
        /// belangrijk eerst. DropFirst gaat vóór de events en dagpunten (die zijn bij de dienst weg als ze
        /// eruit gaan), DropLast pas daarna (sinds 0.5.0).
        /// </summary>
        private static readonly string[] DropFirst =
        {
            "snapshot.world.places", // de site werkt zonder; alleen de kaart valt weg
            // De site werkt zonder; alleen de marge per soort werkplaats valt weg. Normaal rond 5 kB, maar met een mod
            // die veel soorten toevoegt veel groter: daarom vroeg in de rij, vóór de events eraan moeten (0.9.1).
            "snapshot.world.workshopTypes",
            "snapshot.world.towns",
            "snapshot.world.issues",
            "snapshot.world.tournaments",
            "snapshot.captives",
            "snapshot.marriage.candidates"
        };

        private static readonly string[] DropLast =
        {
            "snapshot.world.wanderers",
            "snapshot.policyInfo",
            "snapshot.world.trade"
        };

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
        // Of er sinds het laden van deze save een event bij kwam. _session.Events zegt dat niet: na herladen
        // binnen dezelfde sessie staan daar ook de events van daarvoor nog in.
        private static bool _eventSinceLoad;

        // Meldingen die maar één keer mogen: de twee soorten problemen per spelstart, het adres van de pagina per
        // geladen save. Alleen op de game-thread.
        private static bool _refusalTold;
        private static bool _troubleTold;
        private static bool _pageTold;

        // Het toernooi waarin de hoofdheld zich inschreef. Alleen in het geheugen.
        private static Settlement _joinedTournament;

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
            CampaignEvents.OnPlayerJoinedTournamentEvent.AddNonSerializedListener(this, OnPlayerJoinedTournament);
            CampaignEvents.OnGivenBirthEvent.AddNonSerializedListener(this, OnGivenBirth);
            CampaignEvents.BeforeHeroesMarried.AddNonSerializedListener(this, OnBeforeHeroesMarried);
            CampaignEvents.HeroGainedSkill.AddNonSerializedListener(this, OnHeroGainedSkill);
            CampaignEvents.OnNewItemCraftedEvent.AddNonSerializedListener(this, OnNewItemCrafted);
            // Apart afgeschermd: valt dit weg, dan blijven de events hierboven staan.
            Guard("ship events", RegisterShipEvents);
        }

        /// <summary>
        /// War Sails. De scheepsevents staan in 1.5.7 in de kern (CampaignEvents in
        /// TaleWorlds.CampaignSystem), niet in de DLC. Zonder War Sails vuren ze gewoon nooit.
        /// </summary>
        private void RegisterShipEvents()
        {
            CampaignEvents.OnShipOwnerChangedEvent.AddNonSerializedListener(this, OnShipOwnerChanged);
            CampaignEvents.OnShipDestroyedEvent.AddNonSerializedListener(this, OnShipDestroyed);
        }

        // ------------------------------------------------------------------ sessie

        private void OnSessionLaunched(CampaignGameStarter starter)
        {
            Guard("session start", () =>
            {
                // De kaart is nog niet klaar; zie SnapshotBuilder.MapReady. Onthouden waarden van een
                // vorige save gelden niet meer.
                SnapshotBuilder.ResetMap();
                Uploader.ResetHeavy();
                _eventSinceLoad = false;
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

                // Apart afgeschermd: het portret mag de sessie zelf nooit raken.
                Guard("portrait", () => Portrait.Arm(_session.Id, _session.CampaignId));

                if (cfg.Consent == "unset" && !string.IsNullOrWhiteSpace(cfg.Endpoint))
                {
                    AskConsent(cfg);
                }
                else if (cfg.UploadEnabled)
                {
                    // Het adres pas als de dienst in deze spelstart iets aannam; anders volgt het in Notices.
                    _pageTold = Uploader.PageLive;
                    Say("BannerSnort is tracking this session." + (_pageTold ? " Your page: " + cfg.PageUrl : ""));
                }
                else
                {
                    Say("BannerSnort is only saving locally (uploading is off).");
                }
                // Met uploaden aan wacht de eerste upload tot de eerste uur-tick (_dirty staat al aan): dan is
                // de kaart klaar en is hij meteen compleet. Tot 0.8.1 ging er hier ook een, zonder posities
                // en world.places, met een minuut later nog een volle. De site toont zolang wat er stond,
                // meestal precies de save die net geladen is. Alleen een gevecht, de sneltoets of afsluiten na
                // een event kan eerder komen; EnsureMap maakt ook die compleet.
                if (!cfg.UploadEnabled) Flush(false);
            });
        }

        private static void AskConsent(Config cfg)
        {
            // Het standaardadres van de dienst tonen we niet; een eigen Endpoint wel, want dan gaat
            // de data naar een andere server en moet de speler dat zien.
            var isDefault = string.Equals(
                (cfg.Endpoint ?? "").Trim().TrimEnd('/'),
                Config.DefaultEndpoint.TrimEnd('/'),
                StringComparison.OrdinalIgnoreCase);
            var where =
                "BannerSnort can send the state of your clan (gold, troops, fiefs, battles, trade) and of the world around you " +
                "(lords and their relation with you, clans, kingdoms, armies, towns and castles)" +
                (isDefault ? "" : " to " + cfg.Endpoint) + ", so you can view it at " + Config.SiteUrl + ".";
            var text =
                where +
                // Echte tijd: sentAt, session.startedAt (en de sessie-id) en at bij elk event.
                " It includes names from your game and the times at which you play." +
                (cfg.Portrait ? " It also sends an image of your character, as the game renders it." : "") + "\n\n" +
                "No Steam name, e-mail address or information about your PC is sent. " +
                "Your password and page code are stored in:\n" + Config.FilePath + "\n\n" +
                "Do you want to turn on uploading? You can change this later in that file.";
            InformationManager.ShowInquiry(new InquiryData(
                "BannerSnort", text, true, true, "Yes, upload", "No, local only",
                () =>
                {
                    cfg.Consent = "yes"; cfg.Save(); _dirty = true;
                    Say("BannerSnort: uploading is on. You get the link to your page after the first upload.");
                },
                () => { cfg.Consent = "no"; cfg.Save(); }));
        }

        private void OnHourlyTick()
        {
            // De tijd loopt, dus de kaart draait.
            SnapshotBuilder.MapReady = true;
            Guard("notices", Notices);
            // FullOwed: de vorige volle stand kwam niet of maar half aan. Flush wacht zelf op de rem.
            if (_dirty || Uploader.FullOwed) Guard("hourly tick", () => Flush(false));
        }

        private void OnDailyTick()
        {
            Guard("daily tick", () =>
            {
                if (_session == null) return;
                var point = SnapshotBuilder.Key();
                // Om de drie dagen ook de stand per leengoed; apart afgeschermd.
                Guard("fief stats", () =>
                {
                    if (((long)Math.Floor(CampaignTime.Now.ToDays)) % 3 == 0) point["fiefStats"] = SnapshotBuilder.FiefStats();
                });
                _session.Series.Add(point);
                if (_session.Series.Count > MaxSeries) _session.Series.RemoveAt(0);
                _dirty = true;
            });
        }

        /// <summary>
        /// Aangeroepen bij het verlaten van de campagne: laatste stand nog één keer versturen.
        /// De kaart wordt dan al afgebroken (MobileParty.Speed en Town.SecurityChange gaven een
        /// NullReferenceException), dus eerst MapReady uit: velden die de kaart raken krijgen hun
        /// laatst gelezen waarde.
        /// Met uploaden aan gaat er niets weg als er sinds het laden geen uur verliep en niets gebeurde: die
        /// stand mist de posities en world.places, en de dienst zou er de complete van de vorige keer voor
        /// weggooien. Na een event (een handel) wel, anders is dat event kwijt; EnsureMap las de posities toen
        /// al. De lokale kopie zonder uploaden wordt altijd bijgewerkt.
        /// </summary>
        public static void FlushOnExit()
        {
            var played = SnapshotBuilder.MapReady;
            SnapshotBuilder.MapReady = false;
            if (_session == null || Campaign.Current == null) return;
            if (!played && !_eventSinceLoad && Config.Current.UploadEnabled) return;
            try { Flush(true); } catch (Exception e) { Log.Error("exit", e); }
        }

        /// <summary>
        /// Voor een event of de sneltoets vóór het eerste uur speeltijd (sinds 0.10.0): de speler doet al iets, dus
        /// de kaart draait. Leest meteen wat bij het afsluiten niet meer te lezen is; zonder dit stuurde
        /// handelen en dan afsluiten een volle stand zonder posities. Alleen als de kaart (MapState) er is: bij het
        /// maken van een personage kunnen er al events zijn, maar nog geen kaart. 1.5.7:
        /// GameStateManager.LastOrDefault&lt;T&gt;() zoekt in alle open schermen, niet alleen het bovenste.
        /// </summary>
        private static void EnsureMap()
        {
            if (SnapshotBuilder.MapReady) return;
            var states = GameStateManager.Current;
            if (states == null || states.LastOrDefault<MapState>() == null) return;
            SnapshotBuilder.MapReady = true;
            SnapshotBuilder.RememberMap();
        }

        /// <summary>
        /// Bouwt de stand, schrijft de lokale kopie en verstuurt hem. Bij afsluiten en bij full (de
        /// sneltoets) altijd vol; anders licht als de dienst de zware blokken nog heeft (HeavyGate).
        /// Een volle gaat in delen (UploadParts), allemaal uit deze ene momentopname. Niet bij afsluiten: daar is
        /// hooguit een paar seconden, en één verzoek komt heel of niet aan.
        /// </summary>
        private static void Flush(bool onExit, bool full = false)
        {
            if (_session == null) return;
            var cfg = Config.Current;
            if (!onExit && cfg.UploadEnabled && !Uploader.CanSend) return; // wacht op de rem; _dirty blijft staan

            // Zonder uploaden altijd vol: de lokale kopie is dan alles wat er is.
            var light = !onExit && !full && cfg.UploadEnabled && Uploader.LightAllowed;
            var complete = SnapshotBuilder.MapReady;
            var payload = new JObject
            {
                ["schema"] = SchemaVersion,
                ["mod"] = SubModule.ModVersion,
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
                ["snapshot"] = SnapshotBuilder.Build(!light)
            };
            var inParts = !light && !onExit && cfg.UploadEnabled && !Uploader.WholeOnly;
            if (light || inParts) payload["heavy"] = false; // een volle upload in één keer heeft dit veld niet
            var blocks = inParts ? UploadParts.Split(payload) : null;
            var json = Trim(payload);
            UploadParts parts = null;
            if (inParts)
            {
                parts = new UploadParts
                {
                    Query = UploadParts.QueryFor(cfg.PageId, _session.Id, _session.CampaignId),
                    Bodies = blocks.Select(TrimPart).ToArray()
                };
                // Voor de lokale kopie weer één geheel, precies wat er verstuurd wordt.
                UploadParts.Join(payload, blocks);
                payload.Remove("heavy");
            }
            // Was de kaart nog niet klaar, dan maakt de eerste uur-tick hem alsnog compleet. Dat herhaalt niet:
            // alleen OnHourlyTick kijkt naar _dirty, en die zet MapReady eerst aan.
            _dirty = !complete;

            try
            {
                Directory.CreateDirectory(Config.Dir);
                // Lokale kopie zonder de hash, om te kunnen nakijken wat er verstuurd wordt. Een lichte
                // krijgt een eigen bestand: last-upload.json is zo altijd de laatste volledige stand.
                payload.Remove("viewHash");
                File.WriteAllText(Path.Combine(Config.Dir, light ? "last-upload-light.json" : "last-upload.json"), payload.ToString(Formatting.Indented));
            }
            catch (Exception e)
            {
                Log.ErrorOnce("local copy", e);
            }

            // Loopt er bij afsluiten nog een upload, dan mag die eerst even af. Verder geldt de gewone rem dan niet,
            // maar de dienst weigert een upload binnen 25 s na de vorige (MIN_UPLOAD_INTERVAL) met 429. In beide
            // gevallen blijft het bij de lokale kopie hierboven, zonder log.
            if (onExit && (Uploader.FinishRunning() || Uploader.SecondsSinceLastSend < ExitMinSecondsSinceSend)) return;
            Uploader.Send(json, light, complete, onExit, parts, full);
        }

        /// <summary>
        /// Houdt de upload onder MaxPayloadBytes: eerst de lichte optionele lijsten (DropFirst), dan de
        /// oudste events, de oudste dagpunten en tot slot DropLast. Raakt alleen de payload, niet de sessie
        /// in het geheugen. Bij een stand in delen is dit de kern: de grote blokken tellen dan niet mee, dus die kosten
        /// nooit meer events. Elk deel heeft zijn eigen grens (TrimPart).
        /// </summary>
        private static string Trim(JObject payload)
        {
            var json = payload.ToString(Formatting.None);
            var size = Encoding.UTF8.GetByteCount(json);
            if (size <= MaxPayloadBytes) return json;

            var original = size;
            var session = (JObject)payload["session"];
            var events = (JArray)session["events"];
            var series = (JArray)session["series"];
            int droppedEvents = 0, droppedPoints = 0;
            var droppedBlocks = new List<string>();
            // Eerst de optionele snapshot-lijsten die bij de volgende upload toch opnieuw komen; de events
            // en dagpunten zijn de geschiedenis van de sessie en verdwijnen bij de dienst voorgoed.
            DropBlocks(payload, DropFirst, droppedBlocks, ref size, MaxPayloadBytes);
            while (size > MaxPayloadBytes && events.Count > 0)
            {
                size -= Encoding.UTF8.GetByteCount(events[0].ToString(Formatting.None)) + 1;
                events.RemoveAt(0);
                droppedEvents++;
            }
            while (size > MaxPayloadBytes && series.Count > 0)
            {
                size -= Encoding.UTF8.GetByteCount(series[0].ToString(Formatting.None)) + 1;
                series.RemoveAt(0);
                droppedPoints++;
            }
            // Nog steeds te groot: de zwaardere lijsten die de site wel mist (wanderers, beleid, handel).
            DropBlocks(payload, DropLast, droppedBlocks, ref size, MaxPayloadBytes);

            // Eén keer serialiseren aan het eind (niet per stap: dat is tot ~480 kB per keer op de game-thread).
            json = payload.ToString(Formatting.None);
            var final = Encoding.UTF8.GetByteCount(json);
            var line = "payload trimmed from " + original / 1024 + " kB to " + final / 1024 +
                       " kB: dropped " + droppedEvents + " oldest events and " + droppedPoints + " oldest daily points" +
                       (droppedBlocks.Count > 0 ? " and " + string.Join(", ", droppedBlocks) : "");
            var sid = (string)session["id"];
            if (sid != _trimLoggedFor) { _trimLoggedFor = sid; Log.Info(line); }
            if (final > MaxPayloadBytes) Log.Info("payload still " + final / 1024 + " kB after trimming; the service may refuse it");
            return json;
        }

        /// <summary>
        /// De JSON van één deel, onder MaxPartBytes: zelfde volgorde als Trim, maar alleen met de lijsten van dit
        /// deel. Blijft het te groot, dan weigert de dienst het (413) en gaat de volgende stand in één keer.
        /// </summary>
        private static string TrimPart(JObject part)
        {
            var json = part.ToString(Formatting.None);
            var size = Encoding.UTF8.GetByteCount(json);
            if (size <= MaxPartBytes) return json;
            var original = size;
            var dropped = new List<string>();
            DropBlocks(part, DropFirst, dropped, ref size, MaxPartBytes);
            DropBlocks(part, DropLast, dropped, ref size, MaxPartBytes);
            if (!_partTrimLogged)
            {
                _partTrimLogged = true;
                Log.Info("part trimmed from " + original / 1024 + " kB to " + size / 1024 + " kB: dropped " +
                         (dropped.Count > 0 ? string.Join(", ", dropped) : "nothing"));
            }
            return part.ToString(Formatting.None);
        }

        /// <summary>
        /// Haalt de genoemde snapshot-lijsten weg zolang size boven max zit, en trekt hun
        /// grootte (plus de komma) af. De schatting is per blok, de echte grootte telt Trim aan het eind.
        /// </summary>
        private static void DropBlocks(JObject payload, string[] paths, List<string> dropped, ref int size, int max)
        {
            foreach (var path in paths)
            {
                if (size <= max) return;
                var token = payload.SelectToken(path);
                if (token == null || !(token.Parent is JProperty prop)) continue;
                size -= Encoding.UTF8.GetByteCount(prop.ToString(Formatting.None)) + 1;
                prop.Remove();
                dropped.Add(path.Substring("snapshot.".Length));
            }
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
            _eventSinceLoad = true;
            Guard("map after event", EnsureMap);
        }

        private void OnMapEventEnded(MapEvent mapEvent)
        {
            Guard("battle", () =>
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

                // Op zee (War Sails): apart afgeschermd, zodat het gevecht zelf altijd blijft staan.
                Guard("battle naval", () =>
                {
                    if (!mapEvent.IsNavalMapEvent) return;
                    data["naval"] = true;
                    ((JObject)data["own"])["shipCasualties"] = ownSide.ShipCasualties;
                    ((JObject)data["enemy"])["shipCasualties"] = enemySide.ShipCasualties;
                });

                var enemyName = (string)data["enemy"]["leader"] ?? "unknown";
                var verb = result == "won" ? "Won against " : result == "lost" ? "Lost against " : "Draw against ";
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
            Guard("trade", () =>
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
                AddEvent("trade", "Trade" + (where != null ? " in " + where.Name : "") + ": +" + earned + " / -" + spent, data);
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
                AddEvent("level", hero.Name + " is now level " + hero.Level,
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
                    (gained ? "Gained: " : "Lost: ") + settlement.Name,
                    new JObject { ["settlement"] = settlement.Name.ToString(), ["detail"] = detail.ToString() });
            });
        }

        private void OnWarDeclared(IFaction a, IFaction b, DeclareWarAction.DeclareWarDetail detail)
        {
            Guard("war", () =>
            {
                var mine = Clan.PlayerClan.MapFaction;
                if (a != mine && b != mine) return;
                var other = a == mine ? b : a;
                AddEvent("war", "War with " + other.Name, new JObject { ["faction"] = other.Name.ToString() });
            });
        }

        private void OnMakePeace(IFaction a, IFaction b, MakePeaceAction.MakePeaceDetail detail)
        {
            Guard("peace", () =>
            {
                var mine = Clan.PlayerClan.MapFaction;
                if (a != mine && b != mine) return;
                var other = a == mine ? b : a;
                AddEvent("peace", "Peace with " + other.Name, new JObject { ["faction"] = other.Name.ToString() });
            });
        }

        private void OnPlayerJoinedTournament(Town town, bool isParticipant)
        {
            Guard("tournament join", () =>
            {
                if (isParticipant && town != null) _joinedTournament = town.Settlement;
            });
        }

        private void OnTournamentFinished(CharacterObject winner, MBReadOnlyList<CharacterObject> participants, Town town, ItemObject prize)
        {
            Guard("tournament", () =>
            {
                if (town == null) return;
                var player = CharacterObject.PlayerCharacter;
                var won = winner != null && winner == player;
                var joined = _joinedTournament != null && _joinedTournament == town.Settlement;
                if (joined) _joinedTournament = null;
                var tookPart = won || joined || (participants != null && participants.Contains(player));
                if (!tookPart) return;

                var winnerName = S(winner?.Name);
                var data = new JObject
                {
                    ["town"] = S(town.Name),
                    ["won"] = won,
                    ["winner"] = winnerName
                };
                if (won && prize != null) data["prize"] = S(prize.Name);
                AddEvent("tournament",
                    won ? "Tournament won in " + S(town.Name)
                        : "Tournament in " + S(town.Name) + ": won by " + (winnerName ?? "unknown"),
                    data);
            });
        }

        private void OnGivenBirth(Hero mother, List<Hero> aliveChildren, int stillbornCount)
        {
            Guard("birth", () =>
            {
                if (aliveChildren == null) return;
                foreach (var child in aliveChildren)
                {
                    if (child == null) continue;
                    var clan = child.Clan ?? (mother == null ? null : mother.Clan);
                    if (clan != Clan.PlayerClan) continue;
                    AddEvent("birth", S(child.Name) + " was born", new JObject
                    {
                        ["hero"] = S(child.Name),
                        ["mother"] = S(mother?.Name),
                        ["father"] = S(child.Father?.Name)
                    });
                }
            });
        }

        private void OnBeforeHeroesMarried(Hero a, Hero b, bool showNotification)
        {
            Guard("marriage", () =>
            {
                if (a == null || b == null) return;
                // Vóór het huwelijk: beide clans zijn nog de oude.
                if (a.Clan != Clan.PlayerClan && b.Clan != Clan.PlayerClan) return;
                AddEvent("marriage", S(a.Name) + " married " + S(b.Name),
                    new JObject { ["a"] = S(a.Name), ["b"] = S(b.Name) });
            });
        }

        private void OnHeroGainedSkill(Hero hero, SkillObject skill, int change, bool shouldNotify)
        {
            Guard("skill", () =>
            {
                if (hero == null || skill == null || change <= 0 || hero.Clan != Clan.PlayerClan) return;
                // Het event komt na het ophogen: de waarde is al de nieuwe.
                var value = hero.GetSkillValue(skill);
                var before = value - change;
                if (before < 0 || value / 25 <= before / 25) return;
                AddEvent("skill", S(hero.Name) + ": " + S(skill.Name) + " " + value, new JObject
                {
                    ["hero"] = S(hero.Name),
                    ["skill"] = S(skill.Name),
                    ["value"] = value
                });
            });
        }

        private void OnNewItemCrafted(ItemObject item, ItemModifier modifier, bool isCraftingOrderItem)
        {
            Guard("crafted", () =>
            {
                if (item == null) return;
                var data = new JObject { ["item"] = S(item.Name) };
                try { data["value"] = item.Value; } catch (Exception e) { Log.ErrorOnce("crafted value", e); }
                AddEvent("crafted", "Crafted: " + S(item.Name), data);
            });
        }

        private void OnHeroKilled(Hero victim, Hero killer, KillCharacterAction.KillCharacterActionDetail detail, bool showNotification)
        {
            Guard("death", () =>
            {
                if (victim == null || victim.Clan != Clan.PlayerClan) return;
                AddEvent("death", victim.Name + " has died",
                    new JObject { ["hero"] = victim.Name.ToString(), ["detail"] = detail.ToString() });
            });
        }

        private void OnHeroPrisonerTaken(PartyBase capturer, Hero prisoner)
        {
            Guard("captured", () =>
            {
                if (prisoner == null || prisoner.Clan != Clan.PlayerClan) return;
                AddEvent("captured", prisoner.Name + " was taken prisoner",
                    new JObject { ["hero"] = prisoner.Name.ToString(), ["by"] = capturer == null ? null : capturer.Name.ToString() });
            });
        }

        private void OnQuestCompleted(QuestBase quest, QuestBase.QuestCompleteDetails detail)
        {
            Guard("quest", () =>
            {
                if (quest == null) return;
                AddEvent("quest", "Quest completed: " + quest.Title,
                    new JObject { ["title"] = quest.Title.ToString(), ["detail"] = detail.ToString() });
            });
        }

        // De twee scheepshandlers gebruiken een gewone try/catch in plaats van Guard(() => ...).
        // Een lambda zou ship en detail vangen als velden van een gegenereerde klasse; een veld van
        // een enumtype (ShipOwnerChangeDetail, ShipDestroyDetail) moet geladen worden om die klasse
        // te kunnen laden. Op een spelversie zonder die typen zou een Assembly.GetTypes() van het
        // spel of een andere mod dan buiten elke Guard om falen. Zonder closure kan dat niet.

        private void OnShipOwnerChanged(Ship ship, PartyBase oldOwner, ChangeShipOwnerAction.ShipOwnerChangeDetail detail)
        {
            try
            {
                if (ship == null) return;
                // In een haven leggen of ophalen, en het tijdelijk afnemen en teruggeven in het
                // verhaal, zijn geen echte winst of verlies.
                if (detail == ChangeShipOwnerAction.ShipOwnerChangeDetail.ApplyByStashing
                    || detail == ChangeShipOwnerAction.ShipOwnerChangeDetail.ApplyByUnstashing
                    || detail == ChangeShipOwnerAction.ShipOwnerChangeDetail.ApplyByTemporarilyRemovingShipsFromPlayer
                    || detail == ChangeShipOwnerAction.ShipOwnerChangeDetail.ApplyByGivingBackShipsToPlayer) return;

                var main = PartyBase.MainParty;
                // oldOwner is de vorige eigenaar; ship.Owner is dan al de nieuwe.
                var gained = ship.Owner == main && oldOwner != main;
                var lost = oldOwner == main && ship.Owner != main;
                if (!gained && !lost) return;

                var other = gained ? oldOwner : ship.Owner;
                var name = S(ship.Name) ?? "a ship";
                var looted = detail == ChangeShipOwnerAction.ShipOwnerChangeDetail.ApplyByLooting;
                var traded = detail == ChangeShipOwnerAction.ShipOwnerChangeDetail.ApplyByTrade;
                var text = gained
                    ? (looted ? "Captured ship: " : traded ? "Bought ship: " : "Ship joined the fleet: ") + name
                    : (looted ? "Ship taken by the enemy: " : traded ? "Sold ship: " : "Ship left the fleet: ") + name;
                var data = ShipData(ship);
                data["detail"] = detail.ToString();
                if (other != null) data["party"] = S(other.Name);
                AddEvent(gained ? "shipGained" : "shipLost", text, data);
            }
            catch (Exception e)
            {
                Log.ErrorOnce("ship owner", e);
            }
        }

        private void OnShipDestroyed(PartyBase owner, Ship ship, DestroyShipAction.ShipDestroyDetail detail)
        {
            try
            {
                if (ship == null || owner == null || owner != PartyBase.MainParty) return;
                var name = S(ship.Name) ?? "a ship";
                var data = ShipData(ship);
                data["detail"] = detail.ToString();
                AddEvent("shipLost",
                    (detail == DestroyShipAction.ShipDestroyDetail.ApplyByDiscard ? "Ship discarded: " : "Ship lost: ") + name,
                    data);
            }
            catch (Exception e)
            {
                Log.ErrorOnce("ship destroyed", e);
            }
        }

        /// <summary>Naam en romp van een schip voor een event; elk veld apart afgeschermd.</summary>
        private static JObject ShipData(Ship ship)
        {
            var o = new JObject();
            try { o["ship"] = S(ship.Name); } catch (Exception e) { Log.ErrorOnce("ship name", e); }
            try
            {
                if (ship.ShipHull != null)
                {
                    o["hullId"] = ship.ShipHull.StringId == null ? null : ship.ShipHull.StringId.ToLowerInvariant();
                    o["hull"] = S(ship.ShipHull.Name);
                }
            }
            catch (Exception e) { Log.ErrorOnce("ship hull", e); }
            return o;
        }

        private void OnClanTierIncrease(Clan clan, bool shouldNotify)
        {
            Guard("clan tier", () =>
            {
                if (clan != Clan.PlayerClan) return;
                AddEvent("tier", "Clan is now tier " + clan.Tier, new JObject { ["tier"] = clan.Tier });
            });
        }

        // ------------------------------------------------------------------ meldingen over het uploaden

        /// <summary>
        /// Wat de speler moet weten over het uploaden, elk hooguit één keer (zie _refusalTold). Vanuit de uur-tick: dan
        /// staat hij op de kaart, dus niet tijdens een gevecht of een laadscherm. Onafhankelijk van de sneltoets.
        /// </summary>
        private static void Notices()
        {
            if (!Config.Current.UploadEnabled) return;
            var problem = Uploader.Current;
            if (problem == Uploader.Problem.Unreachable)
            {
                if (_troubleTold) return;
                _troubleTold = true;
                Say(ProblemText(problem));
            }
            else if (problem != Uploader.Problem.None)
            {
                if (_refusalTold) return;
                _refusalTold = true;
                Say(ProblemText(problem));
            }
            else if (Uploader.PageLive && !_pageTold)
            {
                _pageTold = true;
                Say("BannerSnort: upload received. Your page: " + Config.Current.PageUrl);
            }
        }

        /// <summary>Vaste eigen teksten: wat een (vreemde) dienst antwoordt, komt nooit in beeld.</summary>
        private static string ProblemText(Uploader.Problem problem)
        {
            switch (problem)
            {
                case Uploader.Problem.Full:
                    return "BannerSnort: the service is full, so you do not have a page yet. It tries again while you play; until then your clan is only saved on this PC.";
                case Uploader.Problem.Blocked:
                    return "BannerSnort: your page has been blocked by the service owner. Your clan is only saved on this PC.";
                case Uploader.Problem.Key:
                    return "BannerSnort: your upload key is not accepted. Close the game and put back your old config.json. For a new page: first make a copy of that file, then remove PageId and UploadKey from it.";
                case Uploader.Problem.Unreachable:
                    return "BannerSnort cannot upload right now, so your page is not up to date. It keeps trying while you play.";
                default:
                    return "BannerSnort: the service refused the upload. Until that changes, your clan is only saved on this PC.";
            }
        }

        // ------------------------------------------------------------------ sneltoets

        // Ctrl+Shift+U: meteen uploaden (sinds 0.6.1), bijvoorbeeld na een belangrijke gebeurtenis.
        // Waar zolang de toets vast zit, zodat ingedrukt houden niet herhaalt. Alleen op de game-thread.
        private static bool _hotkeyHeld;

        /// <summary>
        /// Elke frame vanuit SubModule.OnApplicationTick (game-thread). 1.5.7: TaleWorlds.InputSystem
        /// Input.IsKeyDown(InputKey) → bool; InputKey.U, LeftControl, RightControl, LeftShift, RightShift.
        /// Een fout bij het lezen van de toetsen komt bij de aanroeper (alleen een laadfout zet de sneltoets uit);
        /// een fout bij het uploaden blijft in de Guard hieronder.
        /// </summary>
        internal static void HotkeyTick()
        {
            // Uitkomst van een eerdere sneltoets: pas gelukt als de dienst de hele stand heeft.
            var result = Uploader.TakeResult();
            if (result.HasValue) Guard("hotkey result", () => HotkeyResult(result.Value));
            var down = Input.IsKeyDown(InputKey.U)
                && (Input.IsKeyDown(InputKey.LeftControl) || Input.IsKeyDown(InputKey.RightControl))
                && (Input.IsKeyDown(InputKey.LeftShift) || Input.IsKeyDown(InputKey.RightShift));
            if (!down)
            {
                _hotkeyHeld = false;
                return;
            }
            if (_hotkeyHeld) return;
            _hotkeyHeld = true;
            Guard("hotkey upload", ForceUpload);
        }

        /// <summary>Wie zelf om een upload vraagt, krijgt altijd antwoord, ook als de weigering al eens gemeld is.</summary>
        private static void HotkeyResult(bool complete)
        {
            var problem = Uploader.Current;
            if (complete)
            {
                Say("BannerSnort: upload complete.");
            }
            else if (problem == Uploader.Problem.None || problem == Uploader.Problem.Unreachable)
            {
                Say("BannerSnort: not everything was uploaded. It tries again by itself while you play.");
            }
            else
            {
                _refusalTold = true;
                Say(ProblemText(problem));
            }
        }

        /// <summary>
        /// Dezelfde Flush als de uur-tick (Trim, lokale kopie, Uploader.Send op een eigen thread), maar
        /// nu meteen en altijd vol. Alleen op de campagnekaart (MapState, net als Portrait.OnMap),
        /// alleen met toestemming, en de rem van Uploader geldt gewoon.
        /// </summary>
        private static void ForceUpload()
        {
            if (_session == null || Campaign.Current == null) return;
            var states = GameStateManager.Current;
            if (states == null || !(states.ActiveState is MapState)) return;
            var cfg = Config.Current;
            if (!cfg.UploadEnabled)
            {
                Say("BannerSnort: uploading is off.");
                return;
            }
            if (!Uploader.CanSend)
            {
                var wait = Uploader.SecondsUntilAllowed;
                if (wait <= 0) Say("BannerSnort: an upload is already running.");
                else if (wait < 120) Say("BannerSnort: wait " + wait + " s before the next upload.");
                else Say("BannerSnort: wait " + (wait + 59) / 60 + " min before the next upload.");
                return;
            }
            Say("BannerSnort: uploading...");
            Guard("map before hotkey", EnsureMap);
            Flush(false, true);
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
            catch (Exception e) { Log.ErrorOnce("message", e); }
        }

        private static string S(object o) { return SnapshotBuilder.S(o); }

        private static long Unix()
        {
            return (long)(DateTime.UtcNow - new DateTime(1970, 1, 1, 0, 0, 0, DateTimeKind.Utc)).TotalSeconds;
        }
    }
}
