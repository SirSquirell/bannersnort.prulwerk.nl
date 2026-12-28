// Welke onderdelen een tab voor deze speler heeft (zie Sections.jsx), en of een doel van een melding of
// advies (`go`) te openen is. Een onderdeel zonder data (oude mod, geen rijk) staat niet in de schakelaar.
import { isNum, has, obj, arr, strs, str } from './format.js';
import { warInfo, warStatusView, policyView } from './model.js';
import { captivesView, marriageView, issuesView } from './extras.js';
import { warTargets } from './wartargets.js';
import { warMap } from './places.js';
import { armiesView, siegesView } from './armies.js';

const PARTY_KEYS = ['troops', 'healthy', 'wounded', 'prisoners', 'food', 'foodDays', 'morale', 'wage', 'speed'];

export const NOW_PARTS = {
  overview: () => true,
  // Het goud in de buidel telt niet mee voor Money: dat staat al bij de kerncijfers.
  money: (snap) => isNum(obj(snap.finance).dailyChange) || isNum(obj(snap.key).bank) || isNum(obj(snap.party).wage)
    || arr(snap.workshops).length > 0 || arr(snap.caravans).length > 0,
  party: (snap) => PARTY_KEYS.some((k) => isNum(obj(snap.party)[k])) || arr(obj(snap.party).roster).length > 0
    || Boolean(snap.fleet && typeof snap.fleet === 'object' && !Array.isArray(snap.fleet)),
};

export const REALM_PARTS = {
  overview: () => true,
  // Een kijker krijgt de oorlogsdoelen niet te zien (Realm.jsx).
  war: (snap, visitor) => {
    const ws = warStatusView(snap);
    const cv = captivesView(snap);
    return Boolean(ws && (ws.wars.length || ws.peaces.length)) || warInfo(snap).others.length > 0
      || arr(snap.prisonerHeroes).length > 0 || Boolean(cv && cv.total) || (!visitor && Boolean(warTargets(snap))) || Boolean(warMap(snap))
      || siegesView(snap).length > 0 || Boolean((armiesView(snap) || []).length);
  },
  clans: (snap) => arr(obj(snap.world).clans).some((c) => str(c.name)),
  people: (snap) => has(snap.relations) || obj(marriageView(snap)).married === false || Boolean(issuesView(snap)),
  policies: (snap) => {
    const pv = policyView(snap);
    if (pv) return pv.role !== 'none' || pv.active.length > 0;
    return has(snap.policies) && (Boolean(warInfo(snap).kname) || strs(snap.policies).length > 0);
  },
};

const anyAdult = (snap) => arr(snap.members).some((m) => m.isChild !== true);
export const CLAN_PARTS = {
  governors: (snap) => arr(snap.fiefs).length > 0,
  people: anyAdult,
  roles: (snap) => anyAdult(snap) || arr(obj(snap.world).wanderers).length > 0,
  family: () => true,
};

const PARTS = { now: NOW_PARTS, realm: REALM_PARTS, clan: CLAN_PARTS };

// go: { page, part, focus, pick } of { dialog, item }; focus is de id van een kop op die plek, pick een plek op de kaart. De adviezen over
// Trade bestaan alleen als het onderdeel er is, dus daar valt niets na te kijken.
export function canOpen(snap, go) {
  if (!go) return false;
  const parts = PARTS[go.page];
  return !parts || !go.part || parts[go.part](snap);
}
