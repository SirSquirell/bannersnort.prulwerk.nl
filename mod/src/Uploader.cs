using System;
using System.IO;
using System.Net;
using System.Text;
using System.Threading;
using System.Threading.Tasks;

namespace BannerSnort
{
    /// <summary>
    /// Stuurt een payload naar de opslagdienst. Altijd buiten de game-thread, behalve bij afsluiten
    /// (dan kort en met een harde timeout). Bij fouten wacht hij steeds langer, zodat een kapotte of
    /// volle dienst nooit door duizenden spelers tegelijk wordt bestookt.
    /// </summary>
    public static class Uploader
    {
        private static int _busy;
        private static int _failures;
        private static DateTime _nextAllowedUtc = DateTime.MinValue;
        // Moment van de laatst gestarte upload (ook als die mislukte). De dienst rekent zijn 25 s vanaf
        // de laatst geaccepteerde upload; die ligt nooit later, dus dit is de veilige kant.
        private static DateTime _lastSendUtc = DateTime.MinValue;

        public static bool CanSend
        {
            get { return _busy == 0 && DateTime.UtcNow >= _nextAllowedUtc; }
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
            _nextAllowedUtc = _lastSendUtc.AddSeconds(cfg.MinSecondsBetweenUploads);
            var url = cfg.Endpoint.TrimEnd('/') + "/v1/ingest";
            var key = cfg.UploadKey;

            var task = Task.Run(() =>
            {
                try
                {
                    Post(url, key, json, waitBriefly ? 3000 : 10000);
                    _failures = 0;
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

        private static void Post(string url, string uploadKey, string json, int timeoutMs)
        {
            Request("POST", url, uploadKey, "application/json", Encoding.UTF8.GetBytes(json), timeoutMs);
        }

        /// <summary>
        /// Eén verzoek met de uploadsleutel. Nooit op de game-thread aanroepen. Gooit WebException
        /// bij een fout of een antwoord buiten 2xx; de aanroeper beslist over opnieuw proberen.
        /// </summary>
        internal static void Request(string method, string url, string uploadKey, string contentType, byte[] body, int timeoutMs)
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
            req.ContentLength = body.Length;
            using (var s = req.GetRequestStream()) s.Write(body, 0, body.Length);
            using (var resp = (HttpWebResponse)req.GetResponse())
            using (var reader = new StreamReader(resp.GetResponseStream()))
            {
                reader.ReadToEnd();
            }
        }
    }
}
