using System;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Net;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using Newtonsoft.Json.Linq;

namespace BannerSnort
{
    /// <summary>
    /// Stuurt een payload naar de opslagdienst. Altijd buiten de game-thread, behalve bij afsluiten
    /// (dan kort en met een harde timeout). Bij fouten wacht hij steeds langer, zodat een kapotte of
    /// volle dienst nooit door duizenden spelers tegelijk wordt bestookt.
    /// </summary>
    public static class Uploader
    {
        // De dienst weigert een upload boven 400 kB gecomprimeerd; met marge blijven we daaronder.
        // De ruwe JSON houdt TrackerBehavior.Trim onder MaxPayloadBytes.
        private const int MaxCompressedBytes = 380 * 1024;

        // Hooguit zo lang mag de dienst uploads uit elkaar houden (minInterval), in seconden: ongeveer de langste
        // wachttijd na fouten. Een kapot antwoord kost zo hooguit een uur, en een nieuwe spelstart begint op nul.
        private const int MaxServerInterval = 3600;

        private static int _busy;
        private static int _failures;
        // De vorige ronde stopte ook al bij een geweigerd deel (zie de afhandeling van WebException).
        private static bool _partRefused;
        private static DateTime _nextAllowedUtc = DateTime.MinValue;
        // Moment van de laatst gestarte upload (ook als die mislukte). De dienst rekent zijn 25 s vanaf
        // de laatst geaccepteerde upload; die ligt nooit later, dus dit is de veilige kant.
        private static DateTime _lastSendUtc = DateTime.MinValue;
        // minInterval (seconden) uit het laatste geslaagde antwoord van de dienst ({ ok: true, minInterval: N });
        // 0 als hij ontbrak. Geschreven op de uploadthread, gelezen op de game-thread.
        private static int _serverMinInterval;
        // Vol of licht; regelt zijn eigen lock.
        private static readonly HeavyGate Gate = new HeavyGate();

        // Zo lang mag het afsluiten op een upload wachten.
        private const int ExitWaitMs = 3500;
        private static Task _task;       // de laatst gestarte upload; alleen op de game-thread gezet en gelezen
        private static bool _wholeOnly;  // zie WholeOnly
        private static bool _fullOwed;   // zie FullOwed
        private static int _result;      // zie TakeResult: 0 niets, 1 gelukt, 2 niet gelukt
        private static int _problem;     // zie Current
        private static bool _pageLive;   // zie PageLive

        // Moet er na fouten zo lang gewacht worden, dan mag de speler het weten: vier fouten op rij (samen ongeveer een
        // kwartier), of een dienst die zelf om een lange pauze vraagt.
        private const int TroubleSeconds = 900;

        /// <summary>Waarom uploaden nu niet lukt. Alles behalve None en Unreachable is een weigering (401 of 403).</summary>
        internal enum Problem { None, Unreachable, Refused, Full, Blocked, Key }

        /// <summary>De laatste uitkomst voor de speler; None zodra de dienst weer een stand aanneemt.</summary>
        internal static Problem Current { get { return (Problem)Volatile.Read(ref _problem); } }

        /// <summary>De dienst nam in deze spelstart een stand aan en weigerde daarna niet: de pagina bestaat.</summary>
        internal static bool PageLive { get { return Volatile.Read(ref _pageLive); } }

        /// <summary>Of de volgende upload zonder de zware blokken mag (zie HeavyGate).</summary>
        public static bool LightAllowed { get { return Gate.LightAllowed(Now()); } }

        /// <summary>Bij het laden van een campagne of save: de volgende upload is weer vol.</summary>
        public static void ResetHeavy() { Gate.Reset(); }

        /// <summary>Seconden op een klok die niet meespringt met de pc-klok.</summary>
        private static double Now() { return Stopwatch.GetTimestamp() / (double)Stopwatch.Frequency; }

        public static bool CanSend
        {
            get { return _busy == 0 && DateTime.UtcNow >= _nextAllowedUtc; }
        }

        /// <summary>
        /// Hele seconden tot de rem weer een upload toelaat (eigen minimum, minInterval van de dienst of
        /// de wachttijd na een fout); 0 als dat nu al mag. Voor de melding van de sneltoets.
        /// </summary>
        public static int SecondsUntilAllowed
        {
            get { return (int)Math.Ceiling(Math.Max(0, (_nextAllowedUtc - DateTime.UtcNow).TotalSeconds)); }
        }

        /// <summary>Seconden sinds de laatst gestarte upload; heel groot als er nog geen was.</summary>
        public static double SecondsSinceLastSend
        {
            get { return (DateTime.UtcNow - _lastSendUtc).TotalSeconds; }
        }

        /// <summary>
        /// Stuur een volle stand in één keer: de dienst neemt geen delen aan (oudere dienst, eigen Endpoint) of
        /// weigerde een deel als te groot. Elk geslaagd antwoord op /v1/ingest beslist opnieuw.
        /// </summary>
        public static bool WholeOnly { get { return Volatile.Read(ref _wholeOnly); } }

        /// <summary>De dienst mist nog (een deel van) de volle stand; de eerstvolgende uur-tick na de rem probeert het opnieuw.</summary>
        public static bool FullOwed { get { return Volatile.Read(ref _fullOwed); } }

        /// <summary>
        /// Uitkomst van een upload met announce, één keer: true als alles binnen is, false als dat niet lukte, null als
        /// er niets te melden is. Voor de game-thread, die mag een melding tonen.
        /// </summary>
        public static bool? TakeResult()
        {
            var r = Interlocked.Exchange(ref _result, 0);
            return r == 0 ? (bool?)null : r == 1;
        }

        /// <summary>
        /// Bij afsluiten: loopt er nog een upload, geef die dan even de tijd. Een stand in delen zou anders half
        /// blijven steken.
        /// </summary>
        public static bool FinishRunning()
        {
            var task = _task;
            if (_busy == 0 || task == null) return false;
            try { task.Wait(ExitWaitMs); } catch { /* afsluiten gaat voor */ }
            return true;
        }

        /// <summary>
        /// light: de payload mist de zware blokken. complete: hij is gemaakt toen de kaart klaar was.
        /// parts: json is dan de kern en dit zijn de grote blokken van dezelfde stand; ze gaan er alleen achteraan
        /// als de dienst dat in het antwoord op de kern aanbiedt. Alles in één taak, dus nooit een andere upload ertussen.
        /// </summary>
        internal static void Send(string json, bool light, bool complete, bool waitBriefly, UploadParts parts = null, bool announce = false)
        {
            var cfg = Config.Current;
            if (!cfg.UploadEnabled) return;
            if (Interlocked.Exchange(ref _busy, 1) == 1) return;

            _lastSendUtc = DateTime.UtcNow;
            // De dienst mag de rem verlengen, nooit verkorten.
            _nextAllowedUtc = _lastSendUtc.AddSeconds(Math.Max(cfg.MinSecondsBetweenUploads, Volatile.Read(ref _serverMinInterval)));
            var url = cfg.Endpoint.TrimEnd('/') + "/v1/ingest";
            var key = cfg.UploadKey;
            var sentAt = _lastSendUtc;
            var upload = Gate.Begin(light, complete, Now());

            _task = Task.Run(() =>
            {
                var what = light ? "light" : parts != null ? "full, core" : "full";
                string part = null; // het deel dat onderweg is; null bij de kern en bij een upload in één keer
                var all = light;    // heeft de dienst nu alles? Een mislukte lichte verandert daar niets aan
                try
                {
                    // Comprimeren hier op de uploadthread, niet op de game-thread.
                    var raw = Encoding.UTF8.GetBytes(json);
                    what += ", " + raw.Length / 1024 + " kB";
                    var gz = Gzip(raw);
                    if (gz.Length > MaxCompressedBytes)
                    {
                        // Komt bij ~7x compressie niet voor; de dienst zou hem toch weigeren.
                        Log.Info("upload skipped (" + what + "): " + gz.Length / 1024 + " kB compressed, limit " + MaxCompressedBytes / 1024 + " kB");
                        return;
                    }
                    var sent = gz.Length;
                    var timeout = waitBriefly ? 3000 : 10000;
                    var answer = ParseAnswer(Request("POST", url, key, "application/json", gz, timeout, "gzip"));
                    // Zonder ok: true kwam het niet van de dienst (omleiding, pagina van een proxy ertussen). Eerst dit, dan
                    // pas de rest: zo'n antwoord mag niets veranderen.
                    if (!IsTrue(answer, "ok")) throw new InvalidDataException();
                    Volatile.Write(ref _pageLive, true);
                    Volatile.Write(ref _problem, (int)Problem.None);
                    var takesParts = IsTrue(answer, "parts");
                    Volatile.Write(ref _wholeOnly, !takesParts);
                    var server = MinInterval(answer);
                    Volatile.Write(ref _serverMinInterval, server);
                    // Meteen ook voor de volgende upload, niet pas voor die daarna. Ook als het nu korter is: anders
                    // werkt een eerder te hoog getal nog een upload lang door.
                    _nextAllowedUtc = sentAt.AddSeconds(Math.Max(cfg.MinSecondsBetweenUploads, server));

                    // "heavy": true: de dienst heeft de zware blokken van deze sessie. Ontbreekt het (oudere dienst), dan
                    // blijft elke upload vol. Bij een kern zegt het niets: het is ook true als een vorige reeks delen
                    // halverwege bleef steken. Daar tellen alleen vier geslaagde delen.
                    var heavy = IsTrue(answer, "heavy");
                    if (parts == null)
                    {
                        all = !light || heavy;
                    }
                    else
                    {
                        heavy = false;
                        if (takesParts)
                        {
                            for (var i = 0; i < UploadParts.Names.Length; i++)
                            {
                                part = UploadParts.Names[i];
                                var body = Gzip(Encoding.UTF8.GetBytes(parts.Bodies[i]));
                                var reply = ParseAnswer(Request("POST", url + "/part" + parts.Query + "&part=" + part, key, "application/json", body, timeout, "gzip"));
                                if (!IsTrue(reply, "ok")) throw new InvalidDataException();
                                sent += body.Length;
                                what += " + " + parts.Bodies[i].Length / 1024;
                            }
                            part = null;
                            heavy = all = true;
                        }
                    }
                    Gate.Answered(upload, heavy);
                    _failures = 0;
                    _partRefused = false;
                    Log.Info("upload ok (" + what + ", " + sent / 1024 + " kB compressed), service has the large lists: " + (heavy ? "yes" : "no"));
                }
                catch (WebException e)
                {
                    var http = e.Response as HttpWebResponse;
                    var code = http == null ? 0 : (int)http.StatusCode;
                    int parsed = 0;
                    var hasRetry = http != null && int.TryParse(http.Headers["Retry-After"], out parsed) && parsed >= 0;
                    if (part != null) what += ", stopped at part " + part;
                    // De volgorde of de vorm van de delen klopt niet voor de dienst; dat is geen storing. 409 en 429: de
                    // volgende ronde begint weer bij de kern. Elke andere weigering (413 te groot, 400, 404): die stand
                    // gaat in één keer. 401, 403 en 5xx gelden als bij een gewone upload. Weigert de dienst twee rondes
                    // achter elkaar een deel, dan gaat het niet vanzelf over: vanaf dan de oplopende wachttijd, anders
                    // zou FullOwed elke minuut een volle stand maken en versturen.
                    if (part != null && code >= 400 && code < 500 && code != 401 && code != 403)
                    {
                        if (code != 409 && code != 429) Volatile.Write(ref _wholeOnly, true);
                        if (!_partRefused)
                        {
                            _partRefused = true;
                            Log.Info("upload incomplete (" + what + "): HTTP " + code + ", next time " + (WholeOnly ? "in one piece" : "from the start"));
                            http.Close();
                            return;
                        }
                    }
                    int seconds;
                    if (code == 429 && hasRetry && part == null)
                    {
                        // Te snel: geen storing. Precies zo lang wachten als de dienst zegt, plus 2 s marge.
                        seconds = Math.Min(parsed, 86400) + 2;
                    }
                    else
                    {
                        seconds = LongerWait();
                        if (hasRetry) seconds = Math.Max(seconds, Math.Min(parsed, 86400));
                    }
                    var why = Problem.None;
                    if (code == 401 || code == 403)
                    {
                        why = Refusal(code, http);
                        what += ", " + why;
                        Volatile.Write(ref _pageLive, false);
                    }
                    Failed(http != null ? "upload refused (" + what + "): HTTP " + code : "upload failed (" + what + "): " + e.Status, seconds, why);
                    if (http != null) http.Close();
                }
                catch (Exception e)
                {
                    // Afgebroken tijdens het lezen, of een antwoord zonder ok: net zo goed een dienst die niet te
                    // bereiken is. Alleen de soort fout in het log, nooit tekst uit het antwoord.
                    if (part != null) what += ", stopped at part " + part;
                    Failed("upload failed (" + what + "): " + (e is InvalidDataException ? "unexpected answer" : e.GetType().Name), LongerWait());
                }
                finally
                {
                    Volatile.Write(ref _fullOwed, !all);
                    if (announce) Volatile.Write(ref _result, all ? 1 : 2);
                    Interlocked.Exchange(ref _busy, 0);
                }
            });

            if (waitBriefly)
            {
                try { _task.Wait(ExitWaitMs); } catch { /* afsluiten gaat voor */ }
            }
        }

        /// <summary>Telt een fout en geeft de wachttijd in seconden: 2 minuten, 4, 8 ... hooguit ruim een uur.</summary>
        private static int LongerWait()
        {
            _failures = Math.Min(_failures + 1, 6);
            return 60 * (1 << _failures);
        }

        /// <summary>
        /// Een mislukte poging: regel in het log, wachten, en bij een weigering (why) of een lange wachttijd weet
        /// de speler het.
        /// </summary>
        private static void Failed(string line, int seconds, Problem why = Problem.None)
        {
            if (why == Problem.None && seconds >= TroubleSeconds) why = Problem.Unreachable;
            if (why != Problem.None) Volatile.Write(ref _problem, (int)why);
            Log.Info(line + ", retrying in " + seconds + " s");
            _nextAllowedUtc = DateTime.UtcNow.AddSeconds(seconds);
        }

        /// <summary>De JSON (UTF-8), gzip-gecomprimeerd. Nooit op de game-thread aanroepen.</summary>
        private static byte[] Gzip(byte[] raw)
        {
            using (var ms = new MemoryStream())
            {
                using (var gz = new GZipStream(ms, CompressionLevel.Optimal, true)) gz.Write(raw, 0, raw.Length);
                return ms.ToArray();
            }
        }

        /// <summary>Het antwoord van de dienst, of null als het geen JSON-object is.</summary>
        private static JObject ParseAnswer(string body)
        {
            try { return string.IsNullOrEmpty(body) ? null : JObject.Parse(body); }
            catch { return null; }
        }

        /// <summary>
        /// Welke weigering het is, uit het vaste veld code in het antwoord op een 403: "full", "blocked" of "key".
        /// Ontbreekt het of is het iets anders (oudere dienst, eigen Endpoint, een proxy ertussen), dan Refused. Alleen
        /// de soort telt: tekst uit het antwoord komt nooit in beeld of in het log.
        /// </summary>
        private static Problem Refusal(int code, HttpWebResponse http)
        {
            if (code == 401) return Problem.Key;
            try
            {
                bool whole;
                var answer = ParseAnswer(ReadShort(http, out whole));
                var v = answer == null ? null : answer["code"];
                switch (v != null && v.Type == JTokenType.String ? (string)v : null)
                {
                    case "full": return Problem.Full;
                    case "blocked": return Problem.Blocked;
                    case "key": return Problem.Key;
                }
            }
            catch { /* onleesbaar antwoord: de algemene melding */ }
            return Problem.Refused;
        }

        /// <summary>Alleen letterlijk true telt; ontbreekt het veld of is het iets anders, dan false.</summary>
        private static bool IsTrue(JObject answer, string field)
        {
            var v = answer == null ? null : answer[field];
            return v != null && v.Type == JTokenType.Boolean && (bool)v;
        }

        /// <summary>
        /// minInterval uit het antwoord van de dienst, in seconden (hooguit MaxServerInterval). Ontbreekt het, of
        /// is het antwoord geen JSON-object met een getal, dan 0: dan geldt alleen de eigen instelling.
        /// Draait op de uploadthread, nooit op de game-thread.
        /// </summary>
        private static int MinInterval(JObject answer)
        {
            try
            {
                var v = answer == null ? null : answer["minInterval"];
                if (v == null || (v.Type != JTokenType.Integer && v.Type != JTokenType.Float)) return 0;
                var seconds = (double)v;
                if (double.IsNaN(seconds) || seconds <= 0) return 0;
                return (int)Math.Ceiling(Math.Min(seconds, MaxServerInterval));
            }
            catch
            {
                return 0;
            }
        }

        /// <summary>
        /// Eén verzoek met de uploadsleutel. Nooit op de game-thread aanroepen. Gooit WebException
        /// bij een fout of een antwoord buiten 2xx; de aanroeper beslist over opnieuw proberen.
        /// Geeft de tekst van het antwoord terug.
        /// </summary>
        internal static string Request(string method, string url, string uploadKey, string contentType, byte[] body, int timeoutMs, string contentEncoding = null)
        {
            ServicePointManager.SecurityProtocol |= SecurityProtocolType.Tls12;
            var req = (HttpWebRequest)WebRequest.Create(url);
            req.Method = method;
            req.ContentType = contentType;
            req.UserAgent = "BannerSnort/" + SubModule.ModVersion;
            req.Timeout = timeoutMs;
            req.ReadWriteTimeout = timeoutMs;
            req.AllowAutoRedirect = false; // de sleutel mag nooit naar een ander adres meereizen
            req.Headers["Authorization"] = "Bearer " + uploadKey;
            if (contentEncoding != null) req.Headers["Content-Encoding"] = contentEncoding;
            req.ContentLength = body.Length;
            using (var s = req.GetRequestStream()) s.Write(body, 0, body.Length);
            using (var resp = (HttpWebResponse)req.GetResponse())
            {
                bool whole;
                var text = ReadShort(resp, out whole);
                // Zonder dit leest het sluiten de rest misschien alsnog, om de verbinding te kunnen hergebruiken.
                if (!whole) req.Abort();
                return text;
            }
        }

        // De dienst antwoordt met minder dan 200 bytes. Een vreemd Endpoint kan eindeloos of druppelsgewijs sturen.
        private const int MaxAnswerBytes = 4096;
        private const int MaxAnswerMs = 10000;

        /// <summary>
        /// Het begin van een antwoord: hooguit MaxAnswerBytes, en na MaxAnswerMs begint er geen nieuwe leesbeurt meer
        /// (één beurt duurt hooguit ReadWriteTimeout). whole: het antwoord is helemaal gelezen.
        /// </summary>
        private static string ReadShort(HttpWebResponse resp, out bool whole)
        {
            var buffer = new byte[MaxAnswerBytes];
            var n = 0;
            whole = false;
            var clock = Stopwatch.StartNew();
            var s = resp.GetResponseStream(); // de aanroeper sluit het antwoord, na een eventuele Abort
            while (n < buffer.Length && clock.ElapsedMilliseconds < MaxAnswerMs)
            {
                var read = s.Read(buffer, n, buffer.Length - n);
                if (read <= 0) { whole = true; break; }
                n += read;
            }
            return Encoding.UTF8.GetString(buffer, 0, n);
        }
    }
}
