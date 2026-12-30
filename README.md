# bannersnort

De stand van je Bannerlord-clan, voor als je niet achter het spel zit.

Een mod stuurt tijdens het spelen de stand van je clan door. Op
[bannersnort.prulwerk.nl](https://bannersnort.prulwerk.nl/) zie je die terug: wat er nu aandacht
vraagt, wat er de vorige sessie gebeurde, en een plek om je volgende moves te noteren.

Het is nog in opbouw. De mod draait in het spel, maar staat nog niet op de Steam Workshop.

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
| `site/` | de site (Vite, React, Material UI) |
| `mod/` | de mod (C#) |
| `worker/` | de opslagdienst (Cloudflare Worker + D1) |
| `docs/` | plan en veiligheidsontwerp |

Voorbeeld zonder inloggen: open de site met `?demo=1` erachter (`?demo=old` toont een upload van
een oudere mod, `?demo=bad` een upload vol verkeerde types die niets mag laten omvallen).
De knop "Show as a visitor" in het voorbeeld toont wat iemand met een deellink ziet.

## Bouwen en testen

```bash
node worker/test.mjs
```

De site (Node 22.12 of nieuwer):

```bash
cd site
npm ci --ignore-scripts
npm run dev       # ontwikkelen, daarna /?demo=1
npm run build     # bouwt naar site/dist, met de CSP erin
npm run preview   # de gebouwde site op http://localhost:4173/?demo=1
npm run check     # contrast van elke look en de lookkeuze
```

De workflow `site` bouwt en controleert de site bij elke wijziging in `site/` en zet hem vanaf `main`
op GitHub Pages. Hij vergelijkt de CSP in de gebouwde `index.html` letterlijk met de verwachte
(`scripts/check-dist.mjs`); komt het adres van de dienst erbij, pas dan `vite.config.js` en de workflow
allebei aan.

De mod bouwt in GitHub Actions (workflow `build mod`); het artefact is de map die in `Modules` van
het spel hoort.

Geen onderdeel van, en niet verbonden aan, TaleWorlds Entertainment.
