using System;
using System.IO;
using System.Security.Cryptography;
using System.Text;
using Newtonsoft.Json;

namespace BannerSnort
{
    /// <summary>
    /// Instellingen per pc, in Documents\Mount and Blade II Bannerlord\Configs\BannerSnort\config.json.
    /// Alle sleutels worden lokaal gegenereerd; er zit geen geheim in de mod zelf.
    /// </summary>
    public class Config
    {
        /// <summary>
        /// Het adres van de uitgerolde opslagdienst, zonder slash erachter. Zet je Endpoint in
        /// config.json leeg, dan schrijft de mod alleen lokaal weg en uploadt niets.
        /// Spelers kunnen hier hun eigen dienst zetten.
        /// </summary>
        public const string DefaultEndpoint = "https://bannersnort-api.prijswacht-worker.workers.dev";

        public const string SiteUrl = "https://bannersnort.prulwerk.nl/";

        public string Endpoint = DefaultEndpoint;

        /// <summary>"unset", "yes" of "no". Uploaden gebeurt alleen bij "yes".</summary>
        public string Consent = "unset";

        /// <summary>Openbare code van jouw pagina. Geen geheim.</summary>
        public string PageId = "";

        /// <summary>Geheim. Bewijst aan de dienst dat een upload van deze pc komt.</summary>
        public string UploadKey = "";

        /// <summary>Het wachtwoord waarmee je op de site inlogt. Mag je zelf wijzigen, minimaal 10 tekens.</summary>
        public string ViewPassword = "";

        public int MinSecondsBetweenUploads = 60;

        /// <summary>
        /// Laat het spel één keer per sessie een portret van je personage renderen. Komt altijd als
        /// portrait.jpg naast last-upload.json, en wordt meegestuurd als uploaden aan staat.
        /// Standaard uit: nog niet in het spel getest, en een crash in de engine valt buiten elke try/catch.
        /// </summary>
        public bool Portrait = false;

        // ------------------------------------------------------------------

        private static Config _current;

        public static string Dir
        {
            get
            {
                return Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments),
                    "Mount and Blade II Bannerlord", "Configs", "BannerSnort");
            }
        }

        public static string FilePath { get { return Path.Combine(Dir, "config.json"); } }

        public static Config Current
        {
            get
            {
                if (_current == null) _current = Load();
                return _current;
            }
        }

        public bool UploadEnabled
        {
            get
            {
                return Consent == "yes"
                    && !string.IsNullOrWhiteSpace(Endpoint)
                    && IsSafeEndpoint(Endpoint)
                    && ViewPassword != null && ViewPassword.Length >= 10;
            }
        }

        public string PageUrl { get { return SiteUrl + "#c=" + PageId; } }

        /// <summary>
        /// Het wachtwoord zelf verlaat de pc nooit via de mod: de dienst krijgt alleen deze hash.
        /// </summary>
        public string ViewHash
        {
            get
            {
                using (var sha = SHA256.Create())
                {
                    var bytes = sha.ComputeHash(Encoding.UTF8.GetBytes("bannersnort:" + PageId + ":" + ViewPassword));
                    var sb = new StringBuilder(64);
                    foreach (var b in bytes) sb.Append(b.ToString("x2"));
                    return sb.ToString();
                }
            }
        }

        /// <summary>Alleen https, behalve naar de eigen pc (voor lokaal testen).</summary>
        public static bool IsSafeEndpoint(string url)
        {
            Uri u;
            if (!Uri.TryCreate(url, UriKind.Absolute, out u)) return false;
            if (u.Scheme == Uri.UriSchemeHttps) return true;
            return u.Scheme == Uri.UriSchemeHttp && (u.Host == "localhost" || u.Host == "127.0.0.1");
        }

        private static Config Load()
        {
            Config c = null;
            string text = null;
            try
            {
                if (File.Exists(FilePath))
                {
                    text = File.ReadAllText(FilePath);
                    c = JsonConvert.DeserializeObject<Config>(text);
                }
            }
            catch (Exception e)
            {
                Log.Error("reading config", e);
            }
            if (c == null) c = new Config();

            var changed = false;
            // Een nieuwe instelling zichtbaar maken in een bestaand bestand, met de standaardwaarde.
            if (text != null && text.IndexOf("\"Portrait\"", StringComparison.Ordinal) < 0) changed = true;
            if (string.IsNullOrWhiteSpace(c.PageId)) { c.PageId = RandomCode(16, 0); changed = true; }
            if (string.IsNullOrWhiteSpace(c.UploadKey)) { c.UploadKey = RandomCode(40, 0); changed = true; }
            if (string.IsNullOrWhiteSpace(c.ViewPassword)) { c.ViewPassword = RandomCode(16, 4); changed = true; }
            if (c.MinSecondsBetweenUploads < 30) { c.MinSecondsBetweenUploads = 30; changed = true; }
            if (changed || !File.Exists(FilePath)) c.Save();
            return c;
        }

        public void Save()
        {
            try
            {
                Directory.CreateDirectory(Dir);
                File.WriteAllText(FilePath, JsonConvert.SerializeObject(this, Formatting.Indented));
            }
            catch (Exception e)
            {
                Log.Error("writing config", e);
            }
        }

        /// <summary>Willekeurige code zonder tekens die op elkaar lijken (geen 0/O, 1/I/L).</summary>
        private static string RandomCode(int length, int groupSize)
        {
            const string alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // 31 tekens
            var sb = new StringBuilder();
            using (var rng = new RNGCryptoServiceProvider())
            {
                var one = new byte[1];
                while (sb.Length < length + (groupSize > 0 ? (length - 1) / groupSize : 0))
                {
                    rng.GetBytes(one);
                    if (one[0] >= 248) continue; // 248 = 8 * 31, voorkomt scheve verdeling
                    if (groupSize > 0 && sb.Length > 0 && (sb.Length + 1) % (groupSize + 1) == 0) sb.Append('-');
                    sb.Append(alphabet[one[0] % 31]);
                }
            }
            return sb.ToString();
        }
    }
}
