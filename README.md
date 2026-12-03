# bannersnort

De stand van je Bannerlord-clan, voor als je niet achter het spel zit.

Een mod stuurt tijdens het spelen de stand van je clan door. Op
[bannersnort.prulwerk.nl](https://bannersnort.prulwerk.nl/) zie je die terug: wat er nu aandacht
vraagt, wat er de vorige sessie gebeurde, en een plek om je volgende moves te noteren.

Het is nog in opbouw. De mod is nog niet in het spel getest.

## Wat het doet

- Leest mee met je campagne: clan, party, fiefs, clanleden, oorlogen, quests.
- Legt gevechten, handel en andere gebeurtenissen vast per speelsessie.
- Uploadt alleen als je daar in het spel ja op zegt. Zonder ja schrijft het alleen een bestand op je eigen pc.

## Wat het niet doet

- Het verandert niets aan je spel en zet niets in je save.
- Het stuurt geen Steam-naam, e-mailadres of informatie over je pc mee.
- Het toont geen live beeld. Je ziet de stand van je laatste speelmoment.

## Indeling

| Map | Inhoud |
|---|---|
| root | de site |
| `mod/` | de mod (C#) |
| `worker/` | de opslagdienst (Cloudflare Worker + D1) |
| `docs/` | plan en veiligheidsontwerp |

Voorbeeld zonder inloggen: open de site met `?demo=1` erachter.

## Bouwen en testen

```bash
node worker/test.mjs
```

De mod bouwt in GitHub Actions (workflow `build-mod`); het artefact is de map die in `Modules` van
het spel hoort.

Geen onderdeel van, en niet verbonden aan, TaleWorlds Entertainment.
