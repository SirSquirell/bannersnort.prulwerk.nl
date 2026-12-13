// Handel: per goed de goedkoopste stad om te kopen en de duurste om te verkopen, uit de prijzen die de
// speler in het spel kent (trade rumors). Pure functie zonder React; de tab Trade en de briefing lezen
// allebei deze uitkomst.
//
// Invoer (optioneel, schema 1): snapshot.world.trade =
//   { items: [{ id, name }], towns: [{ id, name, goods: [{ item, buy, sell, until }] }] }
// `item` verwijst naar items[].id; `until` is de speldag waarop de prijs verloopt. De huidige dag is
// snapshot.key.day. Alles kan ontbreken of van het verkeerde type zijn:
//   - geen trade-blok (oude mod): null;
//   - een goed zonder naam in items (mod): de id als tekst;
//   - een stad zonder naam: overgeslagen (een prijs zonder plaats helpt niemand);
//   - een prijs die geen positief getal is: overgeslagen;
//   - een prijs met until vóór vandaag: overgeslagen (verlopen);
//   - een stad met hostile: true (in oorlog met de speler, sinds 13 december): overgeslagen, want daar
//     kan hij niet handelen. Zelfde regel als in route.js.
// Ids zijn alleen sleutels in een Map; ze komen nooit in het DOM, een pad of een class.
//
// Per goed met prijzen in minstens twee steden: het beste paar van twee verschillende steden
// (hoogste verkoop min laagste koop). In één stad is kopen in het spel altijd duurder dan verkopen,
// maar dat vertrouwen we niet: de marge telt alleen tussen twee steden. Geldig is de krapste van de
// twee: zo lang klopt de marge nog.
import { obj, arr, str, plot, yes } from './format.js';

const price = (v) => (plot(v) && v > 0 ? v : null);

export function tradeView(snap) {
  const s = obj(snap);
  const trade = obj(obj(s.world).trade);
  if (!Array.isArray(trade.towns)) return null;
  const today = plot(obj(s.key).day) ? obj(s.key).day : null;

  const names = new Map();
  arr(trade.items).forEach((it) => { if (str(it.id) && str(it.name) && !names.has(it.id)) names.set(it.id, it.name); });

  // goed-id → [{ town, buy, sell, until }]
  const byItem = new Map();
  const towns = new Set();
  arr(trade.towns).forEach((t) => {
    const town = str(t.name);
    if (!town || yes(t.hostile)) return;
    arr(t.goods).forEach((g) => {
      const id = str(g.item);
      if (!id) return;
      const until = plot(g.until) ? g.until : null;
      if (until !== null && today !== null && until < today) return;
      const buy = price(g.buy);
      const sell = price(g.sell);
      if (buy === null && sell === null) return;
      if (!byItem.has(id)) byItem.set(id, []);
      byItem.get(id).push({ town, buy, sell, until });
      towns.add(town);
    });
  });

  const left = (a, b) => {
    const u = [a, b].filter((x) => x !== null);
    if (!u.length || today === null) return null;
    return Math.max(0, Math.floor(Math.min(...u) - today));
  };

  const rows = [];
  byItem.forEach((list, id) => {
    if (new Set(list.map((x) => x.town)).size < 2) return;
    let best = null;
    list.forEach((b) => {
      if (b.buy === null) return;
      list.forEach((v) => {
        if (v.sell === null || v.town === b.town) return;
        const margin = v.sell - b.buy;
        if (!best || margin > best.margin) best = { b, v, margin };
      });
    });
    if (!best) return;
    rows.push({
      name: names.get(id) || id,
      buyTown: best.b.town,
      buy: best.b.buy,
      sellTown: best.v.town,
      sell: best.v.sell,
      margin: best.margin,
      days: left(best.b.until, best.v.until),
    });
  });
  rows.sort((a, b) => b.margin - a.margin || a.name.localeCompare(b.name));
  return { rows, towns: towns.size };
}
