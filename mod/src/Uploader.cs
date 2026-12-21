using System;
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

        private static int _busy;
        private static int _failures;
        private static DateTime _nextAllowedUtc = DateTime.MinValue;
        // Moment van de laatst gestarte upload (ook als die mislukte). De dienst rekent zijn 25 s vanaf
        // de laatst geaccepteerde upload; die ligt nooit later, dus dit is de veilige kant.
        private static DateTime _lastSendUtc = DateTime.MinValue;
        // minInterval (seconden) uit het laatste geslaagde antwoord van de dienst ({ ok: true, minInterval: N });
        // 0 als hij ontbrak. Geschreven op de uploadthread, gelezen op de game-thread.
        private static int _serverMinInterval;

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

        public static void Send(string json, bool waitBriefly)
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

            var task = Task.Run(() =>
            {
                try
                {
                    // Comprimeren hier op de uploadthread, niet op de game-thread.
                    var gz = Gzip(json);
                    if (gz.Length > MaxCompressedBytes)
                    {
                        // Komt bij ~7x compressie niet voor; de dienst zou hem toch weigeren.
                        Log.Info("upload skipped: " + gz.Length / 1024 + " kB compressed, limit " + MaxCompressedBytes / 1024 + " kB");
                        return;
                    }
                    var body = Request("POST", url, key, "application/json", gz, waitBriefly ? 3000 : 10000, "gzip");
                    _failures = 0;
                    var server = MinInterval(body);
                    Volatile.Write(ref _serverMinInterval, server);
                    // Meteen ook voor de volgende upload, niet pas voor die daarna.
                    var until = sentAt.AddSeconds(server);
                    if (until > _nextAllowedUtc) _nextAllowedUtc = until;
                }
                catch (WebException e)
                {
                    var http = e.Response as HttpWebResponse;
                    int parsed = 0;
                    var hasRetry = http != null && int.TryParse(http.Headers["Retry-After"], out parsed) && parsed >= 0;
                    int seconds;
                    if (http != null && (int)http.StatusCode == 429 && hasRetry)
                    {
                        // Te snel: geen storing. Precies zo lang wachten als de dienst zegt, plus 2 s marge.
                        seconds = Math.Min(parsed, 86400) + 2;
                    }
                    else
                    {
                        _failures = Math.Min(_failures + 1, 6);
                        seconds = 60 * (1 << _failures); // 2 min, 4, 8 ... max ruim een uur
                        if (hasRetry) seconds = Math.Max(seconds, Math.Min(parsed, 86400));
                    }
                    if (http != null)
                    {
                        Log.Info("upload refused: HTTP " + (int)http.StatusCode + ", retrying in " + seconds + " s");
                    }
                    else
                    {
                        Log.Info("upload failed: " + e.Status + ", retrying in " + seconds + " s");
                    }
                    _nextAllowedUtc = DateTime.UtcNow.AddSeconds(seconds);
                }
                catch (Exception e)
                {
                    Log.ErrorOnce("upload", e);
                    _nextAllowedUtc = DateTime.UtcNow.AddMinutes(10);
                }
                finally
                {
                    Interlocked.Exchange(ref _busy, 0);
                }
            });

            if (waitBriefly)
            {
                try { task.Wait(3500); } catch { /* afsluiten gaat voor */ }
            }
        }

        /// <summary>De JSON als UTF-8, gzip-gecomprimeerd. Nooit op de game-thread aanroepen.</summary>
        private static byte[] Gzip(string json)
        {
            var raw = Encoding.UTF8.GetBytes(json);
            using (var ms = new MemoryStream())
            {
                using (var gz = new GZipStream(ms, CompressionLevel.Optimal, true)) gz.Write(raw, 0, raw.Length);
                return ms.ToArray();
            }
        }

        /// <summary>
        /// minInterval uit het antwoord van de dienst, in seconden (hooguit een dag). Ontbreekt het, of
        /// is het antwoord geen JSON-object met een getal, dan 0: dan geldt alleen de eigen instelling.
        /// Draait op de uploadthread, nooit op de game-thread.
        /// </summary>
        private static int MinInterval(string body)
        {
            try
            {
                if (string.IsNullOrEmpty(body)) return 0;
                var o = JObject.Parse(body);
                var v = o["minInterval"];
                if (v == null || (v.Type != JTokenType.Integer && v.Type != JTokenType.Float)) return 0;
                var seconds = (double)v;
                if (double.IsNaN(seconds) || seconds <= 0) return 0;
                return (int)Math.Ceiling(Math.Min(seconds, 86400));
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
            using (var reader = new StreamReader(resp.GetResponseStream()))
            {
                return reader.ReadToEnd();
            }
        }
    }
}
