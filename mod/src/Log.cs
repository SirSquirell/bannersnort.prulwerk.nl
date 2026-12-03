using System;
using System.Collections.Generic;
using System.IO;

namespace BannerSnort
{
    /// <summary>
    /// Logt naar Configs\BannerSnort\bannersnort.log. Mag nooit zelf een fout naar de game laten lekken.
    /// </summary>
    public static class Log
    {
        private static readonly object Gate = new object();
        private static readonly HashSet<string> Seen = new HashSet<string>();

        private static string FilePath { get { return Path.Combine(Config.Dir, "bannersnort.log"); } }

        public static void Info(string message) { Write("INFO  " + message); }

        public static void Error(string where, Exception e)
        {
            Write("ERROR " + where + ": " + e.GetType().Name + ": " + e.Message);
        }

        /// <summary>Zelfde fout op dezelfde plek maar één keer per spelsessie loggen.</summary>
        public static void ErrorOnce(string where, Exception e)
        {
            lock (Gate) { if (!Seen.Add(where + e.GetType().Name)) return; }
            Error(where, e);
        }

        private static void Write(string line)
        {
            try
            {
                lock (Gate)
                {
                    Directory.CreateDirectory(Config.Dir);
                    var path = FilePath;
                    if (File.Exists(path) && new FileInfo(path).Length > 1024 * 1024) File.Delete(path);
                    File.AppendAllText(path, DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss") + " " + line + Environment.NewLine);
                }
            }
            catch
            {
                // loggen mag het spel nooit raken
            }
        }
    }
}
