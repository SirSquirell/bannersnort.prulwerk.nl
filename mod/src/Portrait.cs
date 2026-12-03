using System;
using System.IO;
using System.Runtime.CompilerServices;
using System.Threading.Tasks;
using TaleWorlds.CampaignSystem;
using TaleWorlds.CampaignSystem.GameState;
using TaleWorlds.CampaignSystem.ViewModelCollection;
using TaleWorlds.Core;
using TaleWorlds.Engine;
using TaleWorlds.MountAndBlade;
using TaleWorlds.MountAndBlade.View.Tableaus;
using TaleWorlds.MountAndBlade.View.Tableaus.Thumbnails;

namespace BannerSnort
{
    /// <summary>
    /// Laat het spel één keer per sessie een portret van de hoofdheld renderen, via dezelfde
    /// thumbnail-cache waar het clanscherm zijn portretten vandaan haalt. Draait alleen op de
    /// game-thread (vanuit SubModule.OnApplicationTick); het omzetten naar JPEG en het uploaden
    /// gebeurt daarna in PortraitJob op een achtergrondthread.
    ///
    /// Alle typen uit TaleWorlds.MountAndBlade.View staan alleen in deze klasse, en alleen in
    /// methodelichamen en lokale variabelen. Velden die naar speltypen wijzen zijn bewust object:
    /// zo laadt deze klasse ook als zo'n type na een game-update anders heet, en ontstaat de fout
    /// pas bij de eerste aanroep, binnen de try/catch van de aanroeper.
    ///
    /// Regels voor het teruggeven aan de cache:
    /// - Precies één DestroyTexture per geslaagde CreateTexture. Na IsFail, of als CreateTexture
    ///   zelf een fout gooit, is er niets verkregen en gaan alleen de eigen velden leeg.
    /// - Nooit DestroyTexture als het spel zijn cache al heeft gewist (IsNativeMemoryCleared) of
    ///   vervangen; dan gaan ook alleen de eigen velden leeg. Dat geldt voor elke weg naar Release.
    /// - Requested en Ready: verdwijnt de kaart (missie, laadscherm, ander scherm), dan meteen
    ///   vrijgeven en later opnieuw proberen.
    /// - Saving: het spel schrijft misschien nog. Dan blijft het verzoek staan, ook buiten de kaart,
    ///   tot het bestand klaar is of FileTimeout om is, en pas daarna DestroyTexture. Alleen
    ///   OnGameEnd geeft tijdens Saving eerder vrij.
    /// </summary>
    internal static class Portrait
    {
        private enum Stage { Off, Waiting, Requested, Ready, Saving, Done }

        private const int MaxAttempts = 3;
        private const float WaitCheckInterval = 0.25f;
        private static readonly TimeSpan MapDelay = TimeSpan.FromSeconds(5);
        private static readonly TimeSpan RenderTimeout = TimeSpan.FromSeconds(15);
        private static readonly TimeSpan FileTimeout = TimeSpan.FromSeconds(10);
        private static readonly TimeSpan FileSettle = TimeSpan.FromMilliseconds(300);
        private static readonly TimeSpan CacheWaitLogAfter = TimeSpan.FromSeconds(30);

        private static Stage _stage = Stage.Off;
        private static string _sessionId;
        private static string _campaignId;
        private static int _attempts;
        private static int _generation;
        private static float _sinceCheck;
        private static DateTime _onMapSince = DateTime.MinValue;
        private static DateTime _cacheMissingSince = DateTime.MinValue;
        private static bool _cacheWaitLogged;
        private static DateTime _requestedAt;
        private static DateTime _deadline;
        private static long _lastSize;
        private static DateTime _sizeSince;
        private static bool _cancelled;
        private static string _source;

        private static object _request; // CharacterThumbnailCreationData van het open verzoek
        private static object _manager; // de ThumbnailCacheManager waar het verzoek ligt
        private static object _texture; // Texture van het spel; eigendom van de cache, nooit zelf vrijgeven
        private static bool _acquired;  // CreateTexture slaagde: er is iets terug te geven

        private static string RawPath { get { return System.IO.Path.Combine(Config.Dir, "portrait-render.png"); } }
        internal static string JpegPath { get { return System.IO.Path.Combine(Config.Dir, "portrait.jpg"); } }

        // ------------------------------------------------------------------ ingangen

        /// <summary>
        /// Vanuit OnSessionLaunched. Zet alleen velden; raakt geen speltypen aan. Herladen binnen
        /// dezelfde sessie start niets nieuws.
        /// </summary>
        public static void Arm(string sessionId, string campaignId)
        {
            if (!Config.Current.Portrait) return;
            if (_request != null) CloseRequest("a new session started");
            if (sessionId == _sessionId && _stage != Stage.Off) return;
            _sessionId = sessionId;
            _campaignId = campaignId;
            _attempts = 0;
            _cacheWaitLogged = false;
            ResetWait();
            _stage = Stage.Waiting;
        }

        /// <summary>Elke frame vanuit SubModule.OnApplicationTick. Snel klaar als er niets te doen is.</summary>
        public static void Tick(float dt)
        {
            if (_stage == Stage.Off || _stage == Stage.Done) return;
            if (_stage == Stage.Waiting)
            {
                _sinceCheck += dt;
                if (_sinceCheck < WaitCheckInterval) return;
                _sinceCheck = 0f;
            }
            Step();
        }

        /// <summary>
        /// Vanuit SubModule.OnGameEnd: een open verzoek meteen teruggeven, in elke stap, ook tijdens
        /// Saving. Release slaat DestroyTexture over als het spel zijn cache al heeft gewist.
        /// </summary>
        public static void OnGameEnd()
        {
            if (_request != null) CloseRequest("the campaign ended");
            if (_stage != Stage.Off && _stage != Stage.Done) ResetWait();
        }

        // ------------------------------------------------------------------ stappen

        [MethodImpl(MethodImplOptions.NoInlining)]
        private static void Step()
        {
            try
            {
                switch (_stage)
                {
                    case Stage.Waiting: TryStart(); break;
                    case Stage.Requested: WatchRequest(); break;
                    case Stage.Ready: SaveTexture(); break;
                    case Stage.Saving: WatchFile(); break;
                }
            }
            catch (Exception e)
            {
                Log.Error("portrait", e);
                try { Abort("error: " + e.GetType().Name, false); }
                catch (Exception e2) { Log.ErrorOnce("portrait abort", e2); _stage = Stage.Done; }
            }
        }

        [MethodImpl(MethodImplOptions.NoInlining)]
        private static void CloseRequest(string reason)
        {
            try { Abort(reason, true); }
            catch (Exception e) { Log.ErrorOnce("portrait close", e); _stage = Stage.Done; }
        }

        private static void TryStart()
        {
            var now = DateTime.UtcNow;
            var cacheMissing = false;
            if (!Allowed() || !OnMap(out cacheMissing))
            {
                _onMapSince = DateTime.MinValue;
                NoteCacheMissing(cacheMissing, now);
                return;
            }
            NoteCacheMissing(false, now);
            if (_onMapSince == DateTime.MinValue) { _onMapSince = now; return; }
            if (now - _onMapSince < MapDelay) return;
            Request(now);
        }

        private static void Request(DateTime now)
        {
            var code = CampaignUIHelper.GetCharacterCode(Hero.MainHero.CharacterObject, false);
            if (code == null || code.IsEmpty)
            {
                Log.Info("portrait: the game gave no character code for the main hero, no portrait this session");
                _stage = Stage.Done;
                return;
            }

            var manager = ThumbnailCacheManager.Current;
            var gen = ++_generation;
            var data = new CharacterThumbnailCreationData(code, t => OnTexture(gen, t), () => OnCancel(gen), true, -1, -1);

            _attempts++;
            _request = data;
            _manager = manager;
            _acquired = false; // pas waar als CreateTexture slaagt; een fout erin laat hem false
            _texture = null;
            _cancelled = false;
            _source = null;
            _requestedAt = now;
            _deadline = now + RenderTimeout;
            _stage = Stage.Requested; // vóór CreateTexture: de callback kan meteen komen

            var info = manager.CreateTexture(data);
            if (info.IsFail)
            {
                // Niets verkregen, dus ook geen DestroyTexture.
                Abort("the game could not start the render", false);
                return;
            }
            _acquired = true;
            if (_stage == Stage.Requested && info.UsingExistingTexture && info.Texture != null)
            {
                _texture = info.Texture;
                _source = "existing texture";
                _stage = Stage.Ready;
            }
        }

        private static void WatchRequest()
        {
            if (_cancelled) { Abort("the game cancelled the render", false); return; }
            if (!StillOnMap()) { Abort("left the map before the render was done", true); return; }
            if (DateTime.UtcNow > _deadline) Abort("no render after " + RenderTimeout.TotalSeconds + " s", false);
        }

        private static void SaveTexture()
        {
            if (_cancelled) { Abort("the game cancelled the render", false); return; }
            if (!StillOnMap()) { Abort("left the map before the portrait was saved", true); return; }

            var texture = _texture as Texture;
            if (texture == null || texture.IsReleased) { Abort("the texture was already released", false); return; }

            Log.Info("portrait: texture " + texture.Width + "x" + texture.Height +
                     ", render target: " + texture.IsRenderTarget +
                     ", memory: " + texture.MemorySize + " bytes, via " + _source +
                     " after " + Math.Round((DateTime.UtcNow - _requestedAt).TotalSeconds, 1) + " s");

            var path = RawPath;
            Directory.CreateDirectory(Config.Dir);
            if (File.Exists(path)) File.Delete(path);
            texture.SaveToFile(path, false);

            _stage = Stage.Saving;
            _deadline = DateTime.UtcNow + FileTimeout;
            _lastSize = -1;
        }

        /// <summary>
        /// Bewust zonder kaartcontrole: het spel schrijft misschien nog. Alleen een klaar bestand of
        /// FileTimeout beëindigt deze stap (en OnGameEnd van buitenaf).
        /// </summary>
        private static void WatchFile()
        {
            var now = DateTime.UtcNow;
            if (!FileReady(RawPath, now))
            {
                if (now > _deadline) Abort("no file after " + FileTimeout.TotalSeconds + " s at " + RawPath, false);
                return;
            }

            var released = Release();
            Log.Info("portrait: render saved, DestroyTexture: " + released);
            _stage = Stage.Done;
            HandOff();
        }

        // ------------------------------------------------------------------ callbacks van de cache

        // Deze draaien binnen de code van het spel: nooit een fout teruggeven.

        private static void OnTexture(int gen, Texture texture)
        {
            try
            {
                if (gen != _generation || _stage != Stage.Requested) return;
                if (texture == null) { _cancelled = true; return; }
                _texture = texture;
                _source = "callback";
                _stage = Stage.Ready;
            }
            catch
            {
                // bewust stil
            }
        }

        private static void OnCancel(int gen)
        {
            try
            {
                if (gen == _generation && (_stage == Stage.Requested || _stage == Stage.Ready)) _cancelled = true;
            }
            catch
            {
                // bewust stil
            }
        }

        // ------------------------------------------------------------------ hulp

        private static bool Allowed()
        {
            var cfg = Config.Current;
            return cfg.Portrait && (cfg.UploadEnabled || string.IsNullOrWhiteSpace(cfg.Endpoint));
        }

        /// <summary>Op de campagnekaart, geen missie of laadscherm, held leeft, cache van het spel beschikbaar.</summary>
        private static bool OnMap(out bool cacheMissing)
        {
            cacheMissing = false;
            if (Campaign.Current == null || Mission.Current != null) return false;
            if (LoadingWindow.IsLoadingWindowActive) return false;
            var states = GameStateManager.Current;
            if (states == null || !(states.ActiveState is MapState)) return false;
            var hero = Hero.MainHero;
            if (hero == null || !hero.IsAlive || hero.CharacterObject == null) return false;
            if (ThumbnailCacheManager.Current == null || ThumbnailCacheManager.IsNativeMemoryCleared())
            {
                cacheMissing = true;
                return false;
            }
            return true;
        }

        private static bool StillOnMap()
        {
            bool cacheMissing;
            return OnMap(out cacheMissing) && ReferenceEquals(ThumbnailCacheManager.Current, _manager);
        }

        /// <summary>Eén logregel per sessie als de cache van het spel lang wegblijft terwijl de rest klopt.</summary>
        private static void NoteCacheMissing(bool missing, DateTime now)
        {
            if (!missing) { _cacheMissingSince = DateTime.MinValue; return; }
            if (_cacheMissingSince == DateTime.MinValue) { _cacheMissingSince = now; return; }
            if (_cacheWaitLogged || now - _cacheMissingSince < CacheWaitLogAfter) return;
            _cacheWaitLogged = true;
            Log.Info("portrait: still waiting, the game's thumbnail cache is not available on the map " +
                     "(ThumbnailCacheManager.Current is null or IsNativeMemoryCleared is true)");
        }

        /// <summary>Het bestand staat er, is niet leeg, groeit niet meer en is niet meer open bij het spel.</summary>
        /// <remarks>Een fout bij het kijken telt als "nog niet klaar", zodat Saving alleen via klaar of FileTimeout eindigt.</remarks>
        private static bool FileReady(string path, DateTime now)
        {
            try
            {
                var file = new FileInfo(path);
                if (!file.Exists || file.Length == 0) { _lastSize = -1; return false; }
                if (file.Length != _lastSize) { _lastSize = file.Length; _sizeSince = now; return false; }
                if (now - _sizeSince < FileSettle) return false;
                using (new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.None)) { }
                return true;
            }
            catch (Exception)
            {
                return false;
            }
        }

        /// <summary>
        /// De enige plek met DestroyTexture. Hooguit één keer per geslaagde CreateTexture: de velden
        /// gaan eerst leeg, zodat ook een fout hier geen tweede aanroep oplevert. Heeft het spel zijn
        /// cache al gewist of vervangen, of slaagde CreateTexture niet, dan alleen de eigen velden.
        /// </summary>
        private static string Release()
        {
            var data = _request as CharacterThumbnailCreationData;
            var manager = _manager as ThumbnailCacheManager;
            var acquired = _acquired;
            _request = null;
            _manager = null;
            _texture = null;
            _acquired = false;
            if (data == null) return "nothing open";
            if (!acquired) return "not called, the game did not accept the request";
            if (manager == null || !ReferenceEquals(manager, ThumbnailCacheManager.Current))
                return "skipped, the game replaced its thumbnail cache";
            if (ThumbnailCacheManager.IsNativeMemoryCleared()) return "skipped, the game cleared its cache";
            return manager.DestroyTexture(data) ? "true" : "false";
        }

        private static void Abort(string reason, bool retry)
        {
            string released;
            try { released = Release(); }
            catch (Exception e) { released = "error " + e.GetType().Name; }

            _generation++; // late callbacks van dit verzoek vallen weg
            _cancelled = false;
            ResetWait();
            var again = retry && _attempts < MaxAttempts;
            _stage = again ? Stage.Waiting : Stage.Done;

            // Een half geschreven render opruimen; mag mislukken als het spel hem nog open heeft.
            try { if (File.Exists(RawPath)) File.Delete(RawPath); } catch { }

            Log.Info("portrait: attempt " + _attempts + " stopped (" + reason + "), DestroyTexture: " + released +
                     (again ? ", will try again later" : ", no portrait this session"));
        }

        private static void ResetWait()
        {
            _onMapSince = DateTime.MinValue;
            _cacheMissingSince = DateTime.MinValue;
            _sinceCheck = 0f;
        }

        /// <summary>Verder op een achtergrondthread: geen speltypen meer, alleen het bestand en de instellingen.</summary>
        private static void HandOff()
        {
            var cfg = Config.Current;
            var job = new PortraitJob
            {
                RawPath = RawPath,
                JpegPath = JpegPath,
                Upload = cfg.UploadEnabled,
                Endpoint = cfg.Endpoint,
                PageId = cfg.PageId,
                UploadKey = cfg.UploadKey,
                CampaignId = _campaignId
            };
            Task.Run(new Action(job.Run));
        }
    }
}
