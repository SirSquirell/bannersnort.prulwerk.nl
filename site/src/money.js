// Waar gaat je goud heen (mod 0.9.0): wat elk leengoed onder de streep oplevert, en wat elk garnizoen, elke party en elke
// karavaan aan loon kost. Pure functies zonder React; Now > Money, de dialoog van het leengoed en de briefing lezen deze uitkomst.
//
// Het dagtotaal komt van het spel (snapshot.finance). De bedragen hier komen uit dezelfde modellen, maar hoe het spel verrekent
// met het goud dat een party zelf draagt weten we niet: de lonen samen hoeven dus niet op de regel in finance uit te komen.
// Geen advies om een garnizoen te verkleinen: of het nodig is (oorlog, loyaliteit, wie er in de buurt is) staat niet in de data.
import { obj, arr, str, plot } from './format.js';

const num = (v) => (plot(v) ? v : null);
const wage = (v) => (plot(v) && v >= 0 ? v : null);
// Som, of null als er één deel ontbreekt: een half bedrag zou een leengoed ten onrechte rood maken.
const total = (list) => (list.some((v) => v === null) ? null : list.reduce((t, v) => t + v, 0));

// { tax, tariffs, projects, villages, income, wage, net }, elk een bedrag per dag of null. null zonder een van de nieuwe velden.
export function fiefMoney(f) {
  const i = obj(f.income);
  const [tax, tariffs, projects] = [num(i.tax), num(i.tariffs), num(i.projects)];
  const villages = Array.isArray(f.villages) ? total(arr(f.villages).map((v) => num(v.income))) : null;
  const w = wage(f.garrisonWage);
  if (w === null && tax === null && tariffs === null && projects === null) return null;
  const income = total([tax, tariffs, projects, villages]);
  return { tax, tariffs, projects, villages, income, wage: w, net: total([income, w === null ? null : -w]) };
}

// null zonder de nieuwe velden. rows: [{ kind, name, men, wage, income, net, fief }], duurste eerst; kind is 'garrison', 'you',
// 'party' of 'caravan'. fiefs telt alleen de leengoederen waarvan het hele bedrag bekend is. losing: die geld kosten, ergste eerst.
export function costsView(snap) {
  const s = obj(snap);
  const fiefs = arr(s.fiefs).map((f) => ({ f, m: fiefMoney(f) })).filter((x) => x.m)
    .map(({ f, m }) => ({ kind: 'garrison', name: str(f.name), men: num(f.garrison), wage: m.wage, income: m.income, net: m.net, money: m, fief: f }));
  const paid = (kind) => (p) => ({ kind, name: str(p.name), men: num(p.troops), wage: wage(p.wage), income: null, net: null, money: null, fief: null });
  const others = [...arr(s.clanParties).map(paid('party')), ...arr(s.caravans).map(paid('caravan'))].filter((r) => r.wage);
  if (!fiefs.length && !others.length) return null;
  const you = paid('you')(obj(s.party));
  const rows = [...fiefs, ...(you.wage ? [{ ...you, name: null }] : []), ...others];
  rows.sort((a, b) => (b.wage ?? -1) - (a.wage ?? -1) || (a.net ?? 0) - (b.net ?? 0));
  const known = fiefs.filter((r) => r.net !== null);
  const sum = (list, k) => list.reduce((t, r) => t + (r[k] ?? 0), 0);
  return {
    rows,
    wages: sum(rows, 'wage'),
    fiefs: known.length ? { count: known.length, income: sum(known, 'income'), net: sum(known, 'net') } : null,
    losing: known.filter((r) => r.net < 0).sort((a, b) => a.net - b.net),
  };
}
