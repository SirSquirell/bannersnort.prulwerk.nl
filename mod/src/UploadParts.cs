using System;
using System.Collections.Generic;
using System.Linq;
using Newtonsoft.Json.Linq;

namespace BannerSnort
{
    /// <summary>
    /// Een volle stand in delen (sinds 0.10.0): een kern, gelijk aan een lichte upload, en vier delen met de grote
    /// blokken. Zo blijft elk verzoek bij de dienst onder de rekentijd van het gratis plan. Het contract staat in
    /// docs/veiligheid.md, "Volle upload in delen". Kent het spel en het netwerk niet.
    /// </summary>
    internal sealed class UploadParts
    {
        /// <summary>In deze volgorde versturen; de dienst weigert een andere.</summary>
        internal static readonly string[] Names = { "lords-a", "lords-b", "world-a", "world-b" };

        // Per deel de blokken in snapshot, behalve relations.lords: die gaat in twee helften over de eerste twee.
        // Een blok dat hier niet staat, kent de dienst niet en gaat niet mee: vul dit aan bij een nieuw blok in world.
        private static readonly string[][] Blocks =
        {
            new[] { "policyInfo" },
            new[] { "captives" },
            new[] { "world.trade", "world.wanderers", "world.towns" },
            new[]
            {
                "world.kingdoms", "world.clans", "world.places", "world.rules", "world.workshopTypes",
                "world.tournaments", "world.issues", "world.workshopSlots", "relations.notables"
            }
        };

        /// <summary>De query voor elk deel, zonder het deel zelf: page, session en campaign.</summary>
        internal string Query;

        /// <summary>De JSON per deel, zelfde volgorde als Names.</summary>
        internal string[] Bodies;

        internal static string QueryFor(string page, string session, string campaign)
        {
            return "?page=" + Uri.EscapeDataString(page ?? "") + "&session=" + Uri.EscapeDataString(session ?? "") +
                   "&campaign=" + Uri.EscapeDataString(campaign ?? "");
        }

        /// <summary>
        /// Haalt de grote blokken uit de payload en geeft de vier delen terug; wat in de payload overblijft is de
        /// kern. Een blok dat ontbreekt, ontbreekt ook in het deel: de dienst haalt het dan weg, net als bij een
        /// volle upload.
        /// </summary>
        internal static JObject[] Split(JObject payload)
        {
            var from = (JObject)payload["snapshot"];
            var parts = Names.Select(n => new JObject { ["schema"] = payload["schema"].DeepClone(), ["snapshot"] = new JObject() }).ToArray();
            var lords = Take(from, "relations.lords") as JArray;
            if (lords != null)
            {
                var all = lords.ToList();
                lords.RemoveAll();
                var half = (all.Count + 1) / 2;
                Put((JObject)parts[0]["snapshot"], "relations.lords", new JArray(all.Take(half)));
                Put((JObject)parts[1]["snapshot"], "relations.lords", new JArray(all.Skip(half)));
            }
            for (var i = 0; i < Blocks.Length; i++)
                foreach (var path in Blocks[i])
                    Put((JObject)parts[i]["snapshot"], path, Take(from, path));
            from.Remove("world");
            return parts;
        }

        /// <summary>Het omgekeerde van Split, voor de lokale kopie. De delen zijn daarna leeg.</summary>
        internal static void Join(JObject payload, JObject[] parts)
        {
            var to = (JObject)payload["snapshot"];
            var a = Take((JObject)parts[0]["snapshot"], "relations.lords") as JArray;
            var b = Take((JObject)parts[1]["snapshot"], "relations.lords") as JArray;
            if (a != null && b != null)
            {
                var rest = b.ToList();
                b.RemoveAll();
                foreach (var x in rest) a.Add(x);
                Put(to, "relations.lords", a);
            }
            for (var i = 0; i < Blocks.Length; i++)
                foreach (var path in Blocks[i])
                    Put(to, path, Take((JObject)parts[i]["snapshot"], path));
        }

        /// <summary>Haalt een blok eruit, zonder kopie; null als het er niet is.</summary>
        private static JToken Take(JObject o, string path)
        {
            var dot = path.IndexOf('.');
            var parent = dot < 0 ? o : o[path.Substring(0, dot)] as JObject;
            var prop = parent == null ? null : parent.Property(path.Substring(dot + 1));
            if (prop == null) return null;
            var value = prop.Value;
            prop.Value = null; // maakt de waarde los, zodat Put hem niet hoeft te kopiëren
            prop.Remove();
            return value;
        }

        private static void Put(JObject o, string path, JToken value)
        {
            if (value == null) return;
            var dot = path.IndexOf('.');
            if (dot >= 0)
            {
                var name = path.Substring(0, dot);
                if (!(o[name] is JObject)) o[name] = new JObject();
                o = (JObject)o[name];
            }
            o[path.Substring(dot + 1)] = value;
        }
    }
}
