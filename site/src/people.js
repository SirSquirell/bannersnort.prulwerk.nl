// De volwassen clanleden met wat ze nu van je vragen, voor Clan > People en de clankaart op Now. Zonder React.
import { arr, isNum, pct, str, yes } from './format.js';

const HURT = 40; // procent van de volle gezondheid; daaronder telt een lid als gewond

// Wie iets nodig heeft staat vooraan: gevangen, dan gewond, dan zonder party of leengoed, verder in de volgorde van de upload.
// `key` blijft gelijk na een verversing, ook bij dubbele namen.
export function peopleView(snap) {
  const fiefs = arr(snap.fiefs);
  // Een oude mod zet governorOf niet bij het lid; dan telt de naam bij het leengoed. Weten we geen van beide, dan heet niemand vrij.
  const governors = new Set(fiefs.map((f) => str(f.governor)).filter(Boolean));
  const known = fiefs.every((f) => 'governor' in f);
  const seen = new Map();
  const rows = arr(snap.members).filter((m) => !yes(m.isChild)).map((m) => {
    const name = str(m.name) || '';
    const nr = seen.get(name) || 0;
    seen.set(name, nr + 1);
    const hp = isNum(m.hp) && isNum(m.maxHp) && m.maxHp > 0 ? pct(Math.round((m.hp / m.maxHp) * 100)) : null;
    const held = yes(m.prisoner);
    const alive = m.state !== 'Dead';
    return {
      m,
      key: `${name}#${nr}`,
      hp,
      held,
      hurt: alive && !held && hp !== null && hp < HURT,
      // In een plaats, zonder party en zonder leengoed. Onderweg zonder party telt niet: dan is er al iets gaande.
      free: alive && !held && !yes(m.isMain) && Boolean(str(m.settlement)) && !str(m.party) && !yes(m.leadsParty)
        && !str(m.governorOf) && !governors.has(name) && ('governorOf' in m || known),
    };
  });
  const rank = (r) => (r.held ? 0 : r.hurt ? 1 : r.free ? 2 : 3);
  return rows.sort((a, b) => rank(a) - rank(b));
}
