# Ontwerp

De site past bij de sfeer van Bannerlord en vergelijkbare middeleeuwse strategiegames: aards,
warm, ambachtelijk. Niet futuristisch. Wel een gewone, goed bruikbare webpagina: veel lucht,
duidelijke rangorde, leesbare cijfers. Het volgt uitdrukkelijk niet de prulwerk-huisstijl.

Dit is een richting, geen eindontwerp. De site-bouwer werkt het uit en de regisseur beoordeelt het
tegen de referentiebeelden.

## Referentie

| Bestand | Wat | Gebruik |
|---|---|---|
| `docs/ontwerp/referentie-dashboard.png` | Schets van het dashboard | Sfeer, verhoudingen, paneelvorm. Nabouwen in HTML en CSS, niet als plaatje gebruiken. De teksten en tabnamen erin zijn verzonnen |
| `docs/ontwerp/embleem.png` | Everzwijnkop op een rood schild | Embleem linksboven en op het inlogscherm, bron voor de favicons |
| `docs/ontwerp/workshop-voorvertoning.png` | Vaandel bij schemering | Voorvertoning op de Steam Workshop. Moet daarvoor nog onder 1 MB |

Alle drie zijn door Codex gegenereerd en door de regisseur bekeken. Het embleem staat op een
effen achtergrond in de paginakleur, zodat het zonder uitsnijden op de pagina kan.

## Bouwstenen

- **Kleur.** Donker is de basis: warm bijna-zwart bruin als pagina, panelen een tint lichter,
  tekst in perkament, lijnen en accenten in oud goud. Ossenbloedrood voor gevaar, amber voor
  "let op". Een lichte modus op perkament mag, maar donker moet eerst goed zijn. Uitgangswaarden:
  pagina `#14110D`, paneel `#1E1912`, tweede laag `#29221A`, lijn `#3D3225`, tekst `#E9DCC0`,
  tekst secundair `#B3A487`, goud `#C9A24B`, rood `#C0503F`, amber `#D99A3A`. Reken het contrast
  na en schuif waar nodig.
- **Letters.** Een schreefletter met karakter voor koppen en cijfers, een rustige leesletter voor
  de rest, kleinkapitalen voor labels. Voorstel: Alegreya voor koppen en cijfers (met tabelcijfers
  in tabellen), Alegreya Sans voor lopende tekst, Alegreya SC voor labels. Geen Cinzel: te veel
  filmposter.
- **Panelen.** Dunne gouden haarlijn, kleine hoekornamenten in CSS, geen ronde kaarten met
  schaduw. Hoeken recht of nauwelijks afgerond.
- **Tegels met cijfers.** Label in kleinkapitalen erboven, groot cijfer eronder, gecentreerd,
  zoals de plaquettes in de referentie.
- **Tabs.** Kleinkapitalen, de actieve met een gouden streep eronder.
- **Waarschuwingen.** Een ruitvormig merkje in rood of amber voor de tekst, lijnen tussen de regels.
- **Achtergrond.** Een heel lichte korrel of leerstructuur mag, in CSS of als klein naadloos
  beeld van de beeldmaker. Het mag de leesbaarheid niet raken.
- **Grafiek.** Lijn in perkament, laatste punt in goud. Labels moeten ook op een telefoon
  leesbaar zijn; dat zijn ze nu niet.

## Taal

Nederlands, gewone zinnen. De kleine-letter-stijl van prulwerk vervalt hier; koppen en labels
mogen in kleinkapitalen. Droog en feitelijk blijft: de pagina zegt wat er aan de hand is.

## Wat blijft

De indeling in vier tabs (nu, sessies, plannen, historie), de voorbeeldmodus `?demo=1`, de strenge
CSP, en de regel dat gamedata alleen via `textContent` de pagina in gaat. Onderaan mag een kleine
verwijzing naar prulwerk.nl staan; het wordmark linksboven vervalt en maakt plaats voor het embleem.

## Niet doen

Geen logo, lettertype of beeld van TaleWorlds. Geen gloed, neon of glaseffecten. Geen
perkamentrol als achtergrond voor lange tekst. Geen ornament dat ruimte van de inhoud afpakt.
