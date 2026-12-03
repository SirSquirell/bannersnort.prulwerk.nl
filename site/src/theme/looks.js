// Welke look een speler krijgt. De look volgt altijd de data, nooit iets vasts.
// Ids uit het spel zijn alleen sleutels in deze tabel; ze komen nooit in een pad of URL.
import { KITS, kitFor, kitFromColors } from './kits.js';
import { safeHex } from './color.js';

// De tabel. Klopt een aangenomen id niet, dan is herstellen één regel.
export const LOOK_TABLE = {
  // clan.cultureId (Culture.StringId) -> look
  cultureId: {
    aserai: 'aserai',
    battania: 'battania',
    empire: 'empire',
    khuzait: 'khuzait',
    nord: 'nord', // aangenomen, nog niet nagekeken (War Sails)
    sturgia: 'sturgia',
    vlandia: 'vlandia',
  },
  // clan.kingdomId bij cultuur Empire -> rijk. Elk ander rijk, of geen rijk: gewone Empire-look.
  empireKingdomId: {
    empire: 'empire-north', // aangenomen
    empire_w: 'empire-west', // aangenomen
    empire_s: 'empire-south', // aangenomen
  },
  // hero.culture als Engelse naam (oudere mod zonder cultureId), zonder op hoofdletters te letten.
  // Geen rijkvariant op naam.
  cultureName: {
    aserai: 'aserai',
    battania: 'battania',
    empire: 'empire',
    khuzait: 'khuzait',
    nord: 'nord',
    nords: 'nord',
    sturgia: 'sturgia',
    vlandia: 'vlandia',
  },
};

const RE_ID = /^[a-z0-9_]{1,40}$/;
const id = (v) => (typeof v === 'string' && RE_ID.test(v) ? v : null);
const lookup = (table, k) => (k != null && Object.hasOwn(table, k) ? table[k] : null);

// clan: snapshot.clan (of een sessiesamenvatting met cultureId/kingdomId), hero: snapshot.hero.
// Geeft { kit, key, via } met via = 'cultureId' | 'cultureName' | 'colors' | 'generic'.
export function pickLook(clan, hero) {
  const c = clan && typeof clan === 'object' ? clan : {};
  const h = hero && typeof hero === 'object' ? hero : {};
  const cultureId = id(c.cultureId);

  if (cultureId) {
    let key = lookup(LOOK_TABLE.cultureId, cultureId);
    if (key) {
      if (key === 'empire') key = lookup(LOOK_TABLE.empireKingdomId, id(c.kingdomId)) || 'empire';
      return { kit: kitFor(key), key, via: 'cultureId' };
    }
  } else if (typeof h.culture === 'string') {
    const key = lookup(LOOK_TABLE.cultureName, h.culture.trim().toLowerCase());
    if (key) return { kit: kitFor(key), key, via: 'cultureName' };
  }

  // Onbekende cultuur: eerst de cultuurkleuren, dan de clankleuren.
  const cc = safeHex(c.cultureColor);
  if (cc) return { kit: kitFromColors(cc, safeHex(c.cultureColor2)), key: 'unknown', via: 'colors' };
  const cl = safeHex(c.color);
  if (cl) return { kit: kitFromColors(cl, safeHex(c.color2)), key: 'unknown', via: 'colors' };

  return { kit: KITS.generic, key: 'generic', via: 'generic' };
}
