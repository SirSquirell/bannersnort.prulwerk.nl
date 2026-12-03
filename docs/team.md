# Team en werkwijze

Wie wat doet, op welk model, en hoe werk van hand tot hand gaat. De agents staan als bestanden in
`.claude/agents/`; Claude Code laadt ze vanzelf als je de repo opent.

## Rollen

| Rol | Model | Doet | Doet niet |
|---|---|---|---|
| **Regisseur** (de hoofdsessie) | Fable 5.2 | Plant, knipt werk in pakketten, schrijft de briefs, leest elke diff, draait de checks, beslist wat erin gaat, commit en pusht, rolt uit samen met Mathijs | Code schrijven, beelden maken |
| **mod-bouwer** | Opus 5.5 | De C#-mod in `mod/`: compileerfouten, snapshot, gebeurtenissen, alles wat de game-API raakt | Het spel starten, iets buiten `mod/` |
| **dienst-bouwer** | Sonnet 5.5 | De Worker en D1 in `worker/`, altijd met tests | Uitrollen bij Cloudflare |
| **site-bouwer** | Opus 5.5 | De site in `site/` (Vite, React, MUI): de looks per cultuur, tabs, grafieken | Beelden genereren |
| **beeldmaker** | Sonnet 5.5, stuurt Codex aan | Prompts schrijven en Codex laten genereren: embleem, Workshop-beeld, referenties | Zelf tekenen met code, beelden in de repo zetten |
| **veiligheidsreviewer** | Opus 5.5 | Onafhankelijke review van een diff, alleen lezen | Bestanden wijzigen |
| **controleur** | Haiku 5.5 | Tests draaien, buildlogs en modlogs uitlezen, letterlijke fouten melden | Oplossen of adviseren |
| **Mathijs** | – | Speelt en test in het spel, logt in bij Cloudflare en GitHub, keurt uitrol en alles wat naar buiten gaat goed | – |

## Waarom deze modellen

- **Opus voor mod en site.** De mod vraagt om het opzoeken en begrijpen van een API die per
  gameversie verschuift; een fout daar is een crash bij een speler. De site vraagt ontwerpgevoel
  en precisie tegelijk. Beide zijn het duurdere model waard.
- **Sonnet voor de dienst.** Klein, goed afgebakend, en elke stap wordt door tests afgedekt.
- **Sonnet voor de beeldmaker.** Het denkwerk zit in de prompt en in het kritisch bekijken van
  het resultaat; het genereren doet Codex.
- **Opus voor de veiligheidsreview.** Een tweede paar ogen heeft alleen zin als het zelf scherp
  kan redeneren, en het krijgt bewust niet de uitleg van de bouwer mee.
- **Haiku voor de controleur.** Logs uitlezen en tests draaien is veel tekst en weinig oordeel.
- **Fable bouwt niet.** De regisseur houdt het overzicht en beoordeelt werk dat hij niet zelf
  heeft geschreven. Dat houdt de review eerlijk.

## Zo loopt een werkpakket

1. **Regisseur** schrijft een brief: doel, bestanden, wat al vaststaat, wat klaar betekent.
2. **Bouwer** (mod, dienst of site) doet het werk en levert een verslag. Hij commit niet.
3. **Controleur** draait de checks die bij het pakket horen.
4. **Regisseur** leest de diff zelf, regel voor regel. Een verslag is geen bewijs.
5. Raakt het inloggen, uploaden, toestemming, de CSP of een uitrol: **veiligheidsreviewer** erbij.
6. **Regisseur** commit en pusht, of stuurt het terug met concrete punten.
7. Alles wat naar buiten gaat (uitrol dienst, DNS, Pages, Workshop) wacht op een ja van **Mathijs**.

Bouwers werken nooit tegelijk in dezelfde bestanden. Mod, dienst en site kunnen wel naast elkaar.

## Waar het draait

- **Op de Mac of in de cloud:** alles behalve het spel. De mod compileert in GitHub Actions, dus
  daar is geen game-pc voor nodig.
- **Op de game-pc (Windows):** het spel starten, de echte game-DLL's raadplegen met de skill
  `bannerlord-mod-fix`, en het logbestand van de mod lezen. Daar staat geen .NET SDK.
