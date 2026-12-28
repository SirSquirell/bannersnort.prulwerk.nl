-- BannerSnort opslag (Cloudflare D1, gratis plan).
-- Eén pagina per speler-pc. Geen namen, e-mailadressen of ruwe IP-adressen.

CREATE TABLE IF NOT EXISTS pages (
  id              TEXT PRIMARY KEY,      -- openbare paginacode, door de mod gegenereerd
  upload_hash     TEXT NOT NULL,         -- sha256 van de uploadsleutel (sleutel zelf is 40 willekeurige tekens)
  view_hash       TEXT NOT NULL,         -- sha256("bannersnort:" + id + ":" + wachtwoord)
  created_at      INTEGER NOT NULL,
  last_upload_at  INTEGER NOT NULL,
  latest_session  TEXT,
  notes           TEXT NOT NULL DEFAULT '',
  share_hash      TEXT,                  -- sha256 van het deellink-token (token zelf wordt niet bewaard); NULL = deellink uit
  share_created_at INTEGER,
  portrait        TEXT,                  -- base64 van één JPEG (hooguit 60 kB), door de dienst zelf gemaakt
  portrait_campaign TEXT,                -- campagne waar het portret bij hoort
  portrait_at     INTEGER,               -- tijdstip van de laatste portretupload (rem: 1 per 10 minuten)
  blocked         INTEGER NOT NULL DEFAULT 0  -- 1 = door de beheerder geblokkeerd (docs/veiligheid.md)
);

CREATE INDEX IF NOT EXISTS pages_by_share ON pages (share_hash);

CREATE TABLE IF NOT EXISTS sessions (
  page_id     TEXT NOT NULL,
  id          TEXT NOT NULL,
  started_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL,
  summary     TEXT NOT NULL,             -- klein JSON-object voor de sessielijst
  data        TEXT NOT NULL,             -- volledige laatste upload van deze sessie
  PRIMARY KEY (page_id, id)
);

CREATE INDEX IF NOT EXISTS sessions_by_page ON sessions (page_id, started_at DESC);

-- Tellers voor de rem op inlogpogingen en nieuwe pagina's. Sleutels bevatten een gehashte IP, nooit de ruwe.
CREATE TABLE IF NOT EXISTS limits (
  key       TEXT PRIMARY KEY,
  count     INTEGER NOT NULL,
  reset_at  INTEGER NOT NULL
);
