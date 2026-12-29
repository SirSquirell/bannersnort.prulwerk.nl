namespace BannerSnort
{
    /// <summary>
    /// Beslist of een upload licht mag: zonder de vijf grote blokken (world, policyInfo, captives,
    /// relations.lords, relations.notables). Kent het spel, het netwerk en de klok niet: de tijd komt
    /// als seconden binnen (Uploader, Stopwatch). De game-thread vraagt en begint een upload, de
    /// uploadthread meldt het antwoord; alles gaat onder één lock.
    /// </summary>
    internal sealed class HeavyGate
    {
        internal const double MaxFullAgeSeconds = 600;

        private readonly object _lock = new object();
        private int _upload;      // nummer van de laatst begonnen upload; een antwoord op een oudere telt niet
        private bool _kept;       // de dienst heeft de zware blokken van een complete volle upload in deze sessie
        private bool _complete;   // de laatste volle upload is gemaakt toen de kaart klaar was
        private double _fullAt;   // begin van de laatste volle upload

        /// <summary>Andere sessie of campagne, of een geladen save: de volgende upload is vol.</summary>
        public void Reset()
        {
            lock (_lock) { _upload++; _kept = false; }
        }

        public bool LightAllowed(double now)
        {
            lock (_lock) return _kept && now - _fullAt < MaxFullAgeSeconds;
        }

        /// <summary>
        /// Een upload begint. Een volle geldt als mislukt tot het antwoord er is, dus een fout, weigering
        /// of timeout hoeft niet gemeld te worden. complete is false zolang de kaart niet klaar is: de
        /// zware blokken missen dan posities, world.places en prijzen, en mogen geen 10 minuten blijven staan.
        /// </summary>
        public int Begin(bool light, bool complete, double now)
        {
            lock (_lock)
            {
                if (!light) { _kept = false; _complete = complete; _fullAt = now; }
                return ++_upload;
            }
        }

        /// <summary>
        /// Upload geslaagd. heavy: de dienst heeft nu alle zware blokken. Bij een upload in één keer zegt de dienst
        /// dat zelf ("heavy": true), bij een stand in delen telt alleen dat alle vier de delen zijn aangenomen.
        /// </summary>
        public void Answered(int upload, bool heavy)
        {
            lock (_lock) { if (upload == _upload) _kept = heavy && _complete; }
        }
    }
}
