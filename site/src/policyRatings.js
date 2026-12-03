// Oordeel per beleid voor de positie van de speler: vorst (ruler), vazal (vassal), huurling
// (mercenary) of geen rijk (none). Met de hand geschreven uit de effecttekst van het spel
// (docs/beleid.md, Bannerlord 1.5.7 plus War Sails). score loopt van -2 (heel slecht voor jou) tot
// +2 (heel goed); why is één korte Engelse zin voor de speler.
//
// Uitgangspunten:
// - Vorst: de heersende clan, met de meeste fiefs van het rijk.
// - Vazal: een gewone clan in het rijk, meestal met een paar fiefs en werkplaatsen.
// - Huurling: geen fiefs en geen stem; invloed telt weinig (die wordt uitbetaald). Alleen wat je als
//   handelaar of vechter in het rijk raakt, krijgt een oordeel.
// - Geen rijk: geen enkel beleid geldt voor jou. De site toont dan geen oordeel.
// - minTier: het voordeel geldt pas vanaf die clantier. Ligt je tier lager, dan wordt het oordeel
//   neutraal (zie ratePolicy).
// Een id die hier niet staat (beleid uit een mod) krijgt geen oordeel.

const NONE = { score: 0, why: 'Policies only apply once your clan joins a kingdom.' };
const r = (ruler, vassal, mercenary) => ({ ruler, vassal, mercenary, none: NONE });
const s = (score, why, minTier) => (minTier ? { score, why, minTier } : { score, why });

export const POLICY_RATINGS = {
  /* ---------------------------------------------------------------- basisspel */
  policy_land_tax: r(
    s(1, 'You collect 5% of every village’s income across the kingdom.'),
    s(-1, 'Your villages pay 5% of their income to the ruler.'),
    s(0, 'You hold no villages, so it does not touch you.'),
  ),
  policy_state_monopolies: r(
    s(1, 'Tax from every town flows to you; workshops do produce 10% less.'),
    s(-1, 'Workshops produce 10% less and the ruler pockets town tax.'),
    s(0, 'Only hurts if you own workshops in this kingdom’s towns.'),
  ),
  policy_sacred_majesty: r(
    s(2, 'You gain 3 influence a day while every other clan loses some.'),
    s(-2, 'Your clan loses influence daily while the ruler gains plenty to override votes.'),
    s(0, 'Drains vassal influence; as a mercenary that matters little to you.'),
  ),
  policy_magistrates: r(
    s(0, 'Safer towns, but 5% less tax from your many towns.'),
    s(0, 'Towns you hold get safer, but pay 5% less tax.'),
    s(0, 'No real effect on a mercenary.'),
  ),
  policy_debasement_of_the_currency: r(
    s(1, '100 denars a day per town, but loyalty drops everywhere, your towns too.'),
    s(-2, 'Your fiefs lose loyalty every day and you get nothing back.'),
    s(0, 'You hold no fiefs, so the loyalty loss does not touch you.'),
  ),
  policy_precarial_land_tenure: r(
    s(1, 'Annexing fiefs for your clan costs half the influence.'),
    s(-1, 'Makes it cheaper for the ruler to take fiefs into the crown.'),
    s(0, 'You hold no fiefs to lose.'),
  ),
  policy_crown_duty: r(
    s(0, 'Tariff income for you, but every town loses prosperity and trade suffers.'),
    s(-1, 'Your towns lose prosperity and trade gets worse; the ruler takes the duty.'),
    s(-1, 'Worse prices when you trade in this kingdom’s towns.'),
  ),
  policy_imperial_towns: r(
    s(2, 'Your towns gain loyalty and prosperity every day.'),
    s(-1, 'Towns you hold slowly lose loyalty; only the ruler’s towns gain.'),
    s(0, 'You hold no towns.'),
  ),
  policy_royal_commissions: r(
    s(1, 'Your armies are cheaper to raise and keep together.'),
    s(-1, 'Your own armies cost 10% more influence; the ruler’s get cheaper.'),
    s(0, 'Mercenaries do not raise armies.'),
  ),
  policy_royal_guard: r(
    s(2, 'Your party can hold 60 more troops.'),
    s(-1, 'Your clan loses influence every day to pay for the ruler’s guard.'),
    s(0, 'Mainly costs vassals influence.'),
  ),
  policy_war_tax: r(
    s(1, 'You take 5% tax from all settlements, but wars cost you double influence.'),
    s(-1, 'Part of your settlement tax goes to the ruler and towns shrink.'),
    s(0, 'No direct effect; new wars become costlier for the ruler.'),
  ),
  policy_royal_privilege: r(
    s(1, 'Overruling a vote costs you 20% less influence.'),
    s(-1, 'Makes it cheaper for the ruler to overrule the vote you won.'),
    s(0, 'Mercenaries do not vote.'),
  ),
  policy_senate: r(
    s(-1, 'You gain a little influence, but so does every strong vassal voting against you.'),
    s(1, 'Your clan gains 0.5 influence a day and the crown’s grip loosens.', 3),
    s(0, 'Meant for vassals; influence matters little to a mercenary.'),
  ),
  policy_lords_privy_council: r(
    s(0, 'You gain influence, but so do your biggest vassals.'),
    s(1, 'Your clan gains 0.5 influence a day.', 5),
    s(0, 'Meant for vassals; influence matters little to a mercenary.'),
  ),
  policy_military_coronae: r(
    s(0, 'More influence from battles, but you pay the most in 10% higher wages.'),
    s(0, 'More influence from battles, but 10% higher troop wages.'),
    s(0, 'Higher wages for your troops, little gain in return.'),
  ),
  policy_feudal_inheritance: r(
    s(0, 'Influence for each fief you hold, but taking fiefs back costs double.'),
    s(2, 'Influence for each fief you hold, and the ruler can hardly take them away.'),
    s(0, 'You hold no fiefs.'),
  ),
  policy_serfdom: r(
    s(1, 'Your many villages each yield influence every day.'),
    s(1, 'Your villages yield influence every day; towns lose some militia.'),
    s(0, 'You hold no villages.'),
  ),
  policy_noble_retinues: r(
    s(1, '40 more troops in your party for 1 influence a day.'),
    s(1, '40 more troops in your party for 1 influence a day.', 5),
    s(0, 'Barely matters to a mercenary.'),
  ),
  policy_castle_charters: r(
    s(1, 'Building in your castles costs 20% less.'),
    s(1, 'Building in castles you hold costs 20% less.'),
    s(0, 'You hold no castles.'),
  ),
  policy_bailiffs: r(
    s(1, 'Safe towns earn you influence; costs 5% town tax.'),
    s(1, 'Safe towns you hold earn influence; costs 5% town tax.'),
    s(0, 'You hold no towns.'),
  ),
  policy_hunting_rights: r(
    s(0, 'More food in your fiefs, slightly lower town loyalty.'),
    s(0, 'More food in your fiefs, slightly lower town loyalty.'),
    s(0, 'No real effect on a mercenary.'),
  ),
  policy_road_tolls: r(
    s(1, 'More trade tax from your towns; prosperity dips a little.'),
    s(1, 'More trade tax if you hold a town; prosperity dips a little.'),
    s(0, 'You hold no towns.'),
  ),
  policy_marshals: r(
    s(-1, 'Your clan loses 1 influence every day.'),
    s(1, 'Cheaper armies for big clans, and the ruler loses influence daily.'),
    s(0, 'Mercenaries do not raise armies.'),
  ),
  policy_council_of_the_commons: r(
    s(0, 'Notables bring influence, but fortress tax drops 5%.'),
    s(1, 'Notables in your fiefs bring influence every day; costs a little tax.'),
    s(0, 'You hold no fiefs.'),
  ),
  policy_forgiveness_of_debts: r(
    s(1, 'Strong loyalty boost for conquered towns; production drops 5%.'),
    s(1, 'Strong loyalty boost for your fiefs; production drops 5%.'),
    s(0, 'You hold no fiefs.'),
  ),
  policy_citizenship: r(
    s(0, 'Good if your fiefs share your culture, bad if they do not.'),
    s(0, 'Good if your fiefs share your culture, bad if they do not.'),
    s(0, 'You hold no fiefs.'),
  ),
  policy_tribunes_of_the_people: r(
    s(-1, 'You get 5% less tax from towns.'),
    s(1, 'Your towns gain loyalty and the ruler’s tax share shrinks.'),
    s(0, 'You hold no towns.'),
  ),
  policy_grazing_rights: r(
    s(0, 'A little loyalty for slower village growth.'),
    s(0, 'A little loyalty for slower village growth.'),
    s(0, 'You hold no fiefs.'),
  ),
  policy_lawspeakers: r(
    s(0, 'Good if you have high Charm, bad if low; strong talkers gain on you.'),
    s(1, 'Good if your leader has high Charm (+1 influence a day), bad if low.'),
    s(0, 'Influence matters little to a mercenary.'),
  ),
  policy_trial_by_jury: r(
    s(-1, 'Every clan, yours too, loses 1 influence a day.'),
    s(-2, 'Your clan loses 1 influence every day for a little loyalty.'),
    s(0, 'Influence matters little to a mercenary.'),
  ),
  policy_cantons: r(
    s(-1, 'Tax from all your settlements drops 10%.'),
    s(0, 'Faster recruits and more militia, but 10% less tax.'),
    s(1, 'Recruits refill faster in this kingdom, at no cost to you.'),
  ),
  policy_land_grands_for_veteran: r(
    s(0, 'Better militia for slightly less village tax.'),
    s(0, 'Better militia for slightly less village tax.'),
    s(0, 'You hold no villages.'),
  ),

  /* ---------------------------------------------------------------- War Sails */
  policy_fraternal_fleet_doctrine: r(
    s(-1, 'Troops level 15% slower; only worth it if you fight at sea.'),
    s(-1, 'Troops level 15% slower; only worth it if you fight at sea.'),
    s(-1, 'Troops level 15% slower; only worth it if you fight at sea.'),
  ),
  policy_kings_tithe_on_keels: r(
    s(1, 'You get 15% of every ship other clans sell.'),
    s(-1, 'The ruler takes 15% when you sell a ship.'),
    s(0, 'Only matters if you sell ships.'),
  ),
  policy_royal_ransom_claim: r(
    s(1, 'You take 15% of every ransom other clans receive.'),
    s(-1, 'The ruler takes 15% of the ransom for your prisoners.'),
    s(-1, 'The ruler takes 15% of the ransom for your prisoners.'),
  ),
  policy_royal_navy_prerogative: r(
    s(1, 'Your ships are 10% cheaper to buy and upgrade.'),
    s(0, 'Small hit only if you own a wood or smithy workshop.'),
    s(0, 'Small hit only if you own a wood or smithy workshop.'),
  ),
  policy_maritime_weal_edict: r(
    s(0, 'Good for coastal towns, bad for inland ones.'),
    s(0, 'Good if your fiefs and workshops are on the coast, bad inland.'),
    s(0, 'Only matters for workshops on the coast.'),
  ),
  policy_kings_pardon_for_pirates: r(
    s(0, 'Fewer pirates and free ships, but coastal towns lose security.'),
    s(0, 'Fewer pirates, but coastal towns lose security.'),
    s(0, 'No real effect on a mercenary.'),
  ),
  policy_raiders_spoils: r(
    s(-1, 'Your towns lose security for every lord party staying inside.'),
    s(1, 'Each village you raid earns 5 influence.'),
    s(0, 'Influence matters little to a mercenary.'),
  ),
  policy_coastal_guard_edict: r(
    s(0, 'Help in sea battles near your towns, but coastal garrisons cost more.'),
    s(0, 'Help in sea battles near coastal towns, but their garrisons cost more.'),
    s(0, 'Some help in sea battles near the kingdom’s towns.'),
  ),
  policy_bolster_the_fyrd: r(
    s(0, 'More militia for slightly less village production.'),
    s(0, 'More militia for slightly less village production.'),
    s(0, 'No real effect on a mercenary.'),
  ),
  policy_naval_conjoining_statute: r(
    s(0, 'Good if you own a heavy ship, bad without medium or heavy ships.'),
    s(0, 'Good if you own a heavy ship (+1 influence a day), bad without medium or heavy ships.'),
    s(0, 'Influence matters little to a mercenary.'),
  ),
  policy_arsenal_depository_act: r(
    s(-1, 'You lose 10% tariff income from all your towns.'),
    s(0, 'Cheaper ships, but less tariff income if you hold towns.'),
    s(1, 'Ships are 15% cheaper in this kingdom’s ports.'),
  ),
};

export const ROLES = ['ruler', 'vassal', 'mercenary', 'none'];

// Oordeel voor één beleid en rol, of null als het id onbekend is. Onder minTier wordt het neutraal.
// tooLow(minTier, tier) maakt de zin daarvoor (uit text.js).
export function ratePolicy(id, role, tier, tooLow) {
  if (typeof id !== 'string' || !Object.hasOwn(POLICY_RATINGS, id) || !ROLES.includes(role)) return null;
  const x = POLICY_RATINGS[id][role];
  if (x.minTier && typeof tier === 'number' && tier < x.minTier) return { score: 0, why: tooLow(x.minTier, tier) };
  return { score: x.score, why: x.why };
}
