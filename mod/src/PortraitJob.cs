using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;
using System.Linq;
using System.Net;
using System.Security.Cryptography;
using System.Text;

namespace BannerSnort
{
    /// <summary>
    /// Het deel van het portret buiten de game-thread: de render van het spel inlezen, op een
    /// effen donkere achtergrond schalen naar hooguit 256 px, als JPEG van hooguit 60 kB coderen,
    /// lokaal als portrait.jpg wegschrijven en zo nodig één keer uploaden. Raakt geen speltypen aan.
    /// </summary>
    internal sealed class PortraitJob
    {
        public const int MaxSide = 256;
        public const int MaxBytes = 61440;
        private const long MaxRawBytes = 32L * 1024 * 1024;
        private const int UploadTimeoutMs = 15000;

        // Vaste, neutrale bijna-zwarte achtergrond: JPEG kent geen doorzichtigheid.
        private static readonly Color Background = Color.FromArgb(18, 18, 18);

        // SHA-256 van campagne en bytes van de laatste geslaagde upload. Alleen in het geheugen.
        private static readonly object Gate = new object();
        private static string _lastUploaded;

        public string RawPath;
        public string JpegPath;
        public bool Upload;
        public string Endpoint;
        public string PageId;
        public string UploadKey;
        public string CampaignId;

        public void Run()
        {
            try { RunInner(); }
            catch (Exception e) { Log.Error("portrait image", e); }
        }

        private void RunInner()
        {
            // Een oud portret mag bij het nakijken niet voor een nieuw doorgaan.
            TryDelete(JpegPath);

            byte[] raw;
            try
            {
                var length = new FileInfo(RawPath).Length;
                if (length > MaxRawBytes)
                {
                    Log.Info("portrait: the game's render is " + length + " bytes, too large, no portrait");
                    return;
                }
                raw = File.ReadAllBytes(RawPath);
            }
            finally
            {
                TryDelete(RawPath);
            }

            int width, height, srcWidth, srcHeight;
            long quality;
            byte[] jpeg;
            try
            {
                jpeg = Encode(raw, out width, out height, out srcWidth, out srcHeight, out quality);
            }
            catch (ArgumentException)
            {
                // System.Drawing herkent het bestand niet als afbeelding (bv. als het spel DDS schrijft).
                Log.Info("portrait: the game's render could not be read as an image (" + raw.Length +
                         " bytes, starts with " + Head(raw) + "), no portrait");
                return;
            }
            if (jpeg == null)
            {
                Log.Info("portrait: could not get the JPEG under " + MaxBytes + " bytes, no portrait");
                return;
            }

            File.WriteAllBytes(JpegPath, jpeg);
            Log.Info("portrait: wrote portrait.jpg, " + srcWidth + "x" + srcHeight + " -> " + width + "x" + height +
                     ", " + jpeg.Length + " bytes, quality " + quality +
                     (Upload ? "" : ", not uploaded (uploading is off)"));

            if (Upload) SendOnce(jpeg);
        }

        /// <summary>Tekent de render op de achtergrond, schaalt en codeert met dalende kwaliteit.</summary>
        private static byte[] Encode(byte[] raw, out int width, out int height, out int srcWidth, out int srcHeight, out long quality)
        {
            width = height = srcWidth = srcHeight = 0;
            quality = 0;
            using (var input = new MemoryStream(raw))
            using (var src = Image.FromStream(input, false, true))
            {
                srcWidth = src.Width;
                srcHeight = src.Height;
                if (srcWidth < 1 || srcHeight < 1 || srcWidth > 8192 || srcHeight > 8192) return null;

                var scale = Math.Min(1.0, (double)MaxSide / Math.Max(srcWidth, srcHeight));
                width = Math.Max(1, (int)Math.Round(srcWidth * scale));
                height = Math.Max(1, (int)Math.Round(srcHeight * scale));

                using (var dst = new Bitmap(width, height, PixelFormat.Format24bppRgb))
                {
                    using (var g = Graphics.FromImage(dst))
                    using (var attrs = new ImageAttributes())
                    {
                        g.Clear(Background);
                        g.CompositingMode = CompositingMode.SourceOver;
                        g.CompositingQuality = CompositingQuality.HighQuality;
                        g.InterpolationMode = InterpolationMode.HighQualityBicubic;
                        g.PixelOffsetMode = PixelOffsetMode.HighQuality;
                        attrs.SetWrapMode(WrapMode.TileFlipXY); // geen lichte rand bij het schalen
                        g.DrawImage(src, new Rectangle(0, 0, width, height), 0, 0, srcWidth, srcHeight, GraphicsUnit.Pixel, attrs);
                    }

                    var codec = ImageCodecInfo.GetImageEncoders().FirstOrDefault(c => c.FormatID == ImageFormat.Jpeg.Guid);
                    if (codec == null) return null;
                    for (long q = 90; q >= 30; q -= 10)
                    {
                        using (var output = new MemoryStream())
                        using (var ps = new EncoderParameters(1))
                        {
                            ps.Param[0] = new EncoderParameter(System.Drawing.Imaging.Encoder.Quality, q);
                            dst.Save(output, codec, ps);
                            if (output.Length <= MaxBytes)
                            {
                                quality = q;
                                return output.ToArray();
                            }
                        }
                    }
                }
            }
            return null;
        }

        /// <summary>Eén poging per sessie, alleen als de bytes anders zijn dan de vorige geslaagde upload.</summary>
        private void SendOnce(byte[] jpeg)
        {
            if (string.IsNullOrWhiteSpace(Endpoint) || string.IsNullOrWhiteSpace(PageId) || string.IsNullOrWhiteSpace(CampaignId))
            {
                Log.Info("portrait: not uploaded, endpoint, page or campaign is missing");
                return;
            }
            var url = Endpoint.TrimEnd('/') + "/v1/portrait?page=" + Uri.EscapeDataString(PageId) +
                      "&campaign=" + Uri.EscapeDataString(CampaignId);
            if (!Config.IsSafeEndpoint(url))
            {
                Log.Info("portrait: not uploaded, the endpoint is not https");
                return;
            }

            var hash = Hash(CampaignId, jpeg);
            lock (Gate)
            {
                if (hash == _lastUploaded)
                {
                    Log.Info("portrait: unchanged since the last upload, not sent");
                    return;
                }
            }

            try
            {
                Uploader.Request("PUT", url, UploadKey, "image/jpeg", jpeg, UploadTimeoutMs);
                lock (Gate) _lastUploaded = hash;
                Log.Info("portrait: uploaded");
            }
            catch (WebException e)
            {
                var http = e.Response as HttpWebResponse;
                Log.Info(http != null
                    ? "portrait upload refused: HTTP " + (int)http.StatusCode + ", not retried this session"
                    : "portrait upload failed: " + e.Status + ", not retried this session");
                if (e.Response != null) e.Response.Close();
            }
        }

        private static string Hash(string campaignId, byte[] bytes)
        {
            using (var sha = SHA256.Create())
            {
                var prefix = Encoding.UTF8.GetBytes((campaignId ?? "") + "\n");
                sha.TransformBlock(prefix, 0, prefix.Length, null, 0);
                sha.TransformFinalBlock(bytes, 0, bytes.Length);
                return BitConverter.ToString(sha.Hash);
            }
        }

        private static string Head(byte[] bytes)
        {
            var n = Math.Min(8, bytes.Length);
            return n == 0 ? "nothing" : BitConverter.ToString(bytes, 0, n);
        }

        private static void TryDelete(string path)
        {
            try { if (File.Exists(path)) File.Delete(path); }
            catch (Exception e) { Log.ErrorOnce("portrait delete", e); }
        }
    }
}
