using System;
using System.Linq;
using System.Reflection;

namespace BannerSnort
{
    /// <summary>
    /// Leest het saldo uit de bankmod Simple Bank (module-id SimpleBank, assembly SimpleBank), alleen
    /// via reflectie: geen harde verwijzing en geen Harmony. Nagekeken op 3 december in SimpleBank.dll
    /// v1.5.7.0: Birke.BankCampaignBehavior.Bank is een publieke statische property (type Birke.Bank),
    /// daarin Saldo (publiek, int). Een lening maakt Saldo naar verwachting negatief.
    /// Ontbreekt de mod of iets daarin, dan geeft Read null en komt er één regel in de log.
    /// </summary>
    internal static class BankReader
    {
        private const string AssemblyName = "SimpleBank";
        private const string TypeName = "Birke.BankCampaignBehavior";

        private static bool _lookedUp;
        private static PropertyInfo _bankProp;
        private static bool _missingLogged;

        /// <summary>Het saldo, of null als Simple Bank er niet is of de vorm niet klopt.</summary>
        public static int? Read()
        {
            try
            {
                if (!_lookedUp)
                {
                    _lookedUp = true;
                    _bankProp = FindBankProperty();
                }
                if (_bankProp == null) return null;

                // Let op: de getter van Simple Bank maakt zelf een lege Bank aan als zijn veld nog null
                // is. Simple Bank roept hem ook zelf aan in zijn finance-model; bij het laden van een
                // save overschrijft zijn SyncData het veld weer.
                var bank = _bankProp.GetValue(null, null);
                if (bank == null) return null;
                var saldo = bank.GetType().GetProperty("Saldo", BindingFlags.Public | BindingFlags.Instance);
                if (saldo == null || saldo.PropertyType != typeof(int))
                {
                    Missing("Birke.Bank.Saldo (int) not found");
                    return null;
                }
                return (int)saldo.GetValue(bank, null);
            }
            catch (Exception e)
            {
                Log.ErrorOnce("bank", e);
                return null;
            }
        }

        /// <summary>
        /// Zoekt in de al geladen assemblies op naam, niet met Type.GetType("..., SimpleBank"): dat laatste
        /// kan een assembly van schijf proberen te laden en faalt als de mod uit een andere map komt
        /// (Workshop-mods staan buiten Modules\).
        /// </summary>
        private static PropertyInfo FindBankProperty()
        {
            var asm = AppDomain.CurrentDomain.GetAssemblies()
                .FirstOrDefault(a => string.Equals(a.GetName().Name, AssemblyName, StringComparison.OrdinalIgnoreCase));
            if (asm == null)
            {
                Missing("Simple Bank is not loaded");
                return null;
            }
            var type = asm.GetType(TypeName, false);
            var prop = type == null ? null : type.GetProperty("Bank", BindingFlags.Public | BindingFlags.Static);
            if (prop == null || prop.GetIndexParameters().Length != 0)
            {
                Missing(TypeName + ".Bank not found");
                return null;
            }
            return prop;
        }

        private static void Missing(string why)
        {
            if (_missingLogged) return;
            _missingLogged = true;
            Log.Info("bank balance not sent: " + why);
        }
    }
}
