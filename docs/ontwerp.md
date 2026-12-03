# Ontwerp

De site moet voelen als een scherm uit Bannerlord zelf: het clanscherm, maar dan in je browser.
Niet futuristisch, en vooral niet "AI-middeleeuws". Het volgt uitdrukkelijk niet de
prulwerk-huisstijl.

Dit is een richting, geen eindontwerp. De site-bouwer werkt het uit en de regisseur beoordeelt het
tegen echte schermen uit het spel.

## Waar dit op gebaseerd is

Eerlijk over de bron: online is weinig te vinden over de visuele stijl van de Bannerlord-interface.
De dev blogs van TaleWorlds gaan over het framework (Gauntlet) en over leesbaarheid, niet over
kleur of letters, en de site van TaleWorlds zelf liet zich niet uitlezen. Wat hieronder staat komt
uit een beeld van het clanscherm in een gids van gamepressure (klein, 720 pixels breed) en uit
wat de blogs zeggen over het doel: informatie snel en duidelijk overbrengen.

**Eerste taak voor het ontwerp: echte schermafbeeldingen.** Mathijs heeft het spel. Vier
schermen op volle resolutie zijn een betere bron dan alles hieronder: het clanscherm (alle vier
de tabs), het koninkrijkscherm, het partyscherm en een pagina uit de encyclopedie. Zet ze in
`docs/ontwerp/spel/` en werk dit document daarna bij. Ze dienen als referentie; er wordt niets
uit overgenomen als beeld.

## Wat het spel doet

Gezien in het clanscherm:

- **Vlak en gedempt.** Grote effen vlakken in aardetinten: bijna-zwart als ondergrond, donker
  olijfbruin voor balken, zandkleur en leerbruin voor rijen. Geen kleurverloop dat opvalt, geen
  glans, geen gloed.
- **Balken, geen kaders.** Een lijst is een stapel brede, effen rijen, licht van elkaar
  gescheiden. Links een klein portret of wapenschild, dan de naam, rechts de status in kleine
  vette hoofdletters ("HOLDING", "Travelling to …").
- **Kopjes zitten in de lijst.** Een tussenkop ("Companions (7/7)") is zelf een donkerdere rij met
  gecentreerde tekst.
- **Tabs zijn knoppen.** Rechthoekige vlakke plaatjes naast elkaar bovenin; de actieve is lichter,
  zandgoud met donkere tekst. Geen streepje eronder.
- **Bovenbalk met naamplaat.** Links het wapenschild en het portret van de leider, in het midden
  de clannaam op een donkere plaat, rechts de clantier met een voortgangsbalk.
- **Kleine cijferpanelen.** "Finance" is een donker paneel met een dunne rand: titel gecentreerd,
  daaronder regels met links het label en rechts het getal met een muntje.
- **Kleur heeft een taak.** Rood alleen voor iets ingrijpends ("Leave Kingdom"), olijfgroen voor
  de bevestigknop ("Done"), goud voor geld. De rest is aardetint.
- **Ornament is schaars.** Eén versiering rond de naamplaat bovenin. De rijen, panelen en knoppen
  hebben er geen.
- **Letter.** Een gekalligrafeerde letter met licht uitlopende stokken in crème, voor titels en
  namen; cijfers en kleine labels in een smalle schreefloze. Uit het geheugen, niet bevestigd:
  het spel gebruikt Galahad en Fira Sans Extra Condensed. Na te kijken in de lettertypemap van
  het spel.

## Waarom de eerste schets ernaast zit

`docs/ontwerp/referentie-dashboard.png` is door Codex gemaakt en laat zien wat we níet willen.
Het is het gemiddelde van elk "fantasy dashboard":

- gouden haarlijnkaders met krullen in alle vier de hoeken, om elk blok;
- overal dezelfde leerstructuur, overal dezelfde tint;
- elk getal in een eigen omlijste plaquette;
- een klassieke boekschreef in hoofdletters voor alles;
- alles even belangrijk, niets dat de blik stuurt.

Bannerlord doet het omgekeerde: bijna geen ornament, wel grote vlakken met verschil in toon, en
dichte lijsten. Het bestand blijft staan als afschrikvoorbeeld, niet als doel.

## Vertaling naar de site

- **Opbouw.** Bovenbalk zoals het spel: embleem links, clannaam op een plaat in het midden, de
  stand ("dag 631, bijgewerkt 10 minuten geleden") rechts. Daaronder de vier tabs als knoppen.
- **Lijsten in plaats van tabellen waar het kan.** Clanleden, fiefs, oorlogen en quests als
  brede rijen met de naam links en de status rechts. Een tabel alleen waar je kolommen echt wilt
  vergelijken (fiefs met vijf getallen).
- **Cijfers in één paneel.** Goud, troepen, voedsel, moraal, renown en influence niet als acht
  losse tegels maar als één of twee panelen met regels, zoals "Finance".
- **Waarschuwingen** als rijen bovenaan, rood of amber alleen in een smalle strook of merkje links.
- **Kleur.** Uitgangswaarden, te ijken op de echte schermen: ondergrond `#0F0E0B`, balk
  `#2B2A1E`, rij `#4A3F2A`, rij licht `#6B5A3A`, actieve tab `#B79C5C` met tekst `#1A160E`, tekst
  `#E6DAB8`, tekst gedempt `#A89A78`, rand `#5A5038`, rood `#8E2F25`, groen `#56602E`, goud
  `#D0A84A`. Reken het contrast na: crème op de lichtste rij is krap.
- **Letter.** Vrij beschikbaar en dicht bij het spel: Marcellus voor titels en namen (licht
  uitlopend, Romeins), Fira Sans Condensed voor cijfers, labels en lopende tekst. Geen Cinzel,
  geen gotisch schrift, geen "oud perkament"-letter.
- **Textuur.** Hooguit een nauwelijks zichtbare korrel op de ondergrond. De rijen en panelen
  blijven effen.
- **Embleem.** De everzwijnkop op het rode schild (`docs/ontwerp/embleem.png`) is het ene
  beeldelement. Voor 32 pixels is een vereenvoudigde versie nodig.

## Zo herken je dat het te veel "AI" wordt

Stuur terug als je een van deze ziet:

- hoekornamenten of dubbele gouden randen om gewone blokken;
- meer dan één ornament per scherm;
- goud als kleur voor tekst die geen geld of nadruk is;
- kleurverloop, gloed, schaduw onder kaarten, afgeronde hoeken groter dan een paar pixels;
- perkamentrollen, lakzegels, brandende randen, drop caps;
- alles gecentreerd, of alles in hoofdletters;
- een leeg, luchtig scherm: het spel is dicht, deze pagina mag dat ook zijn.

## Taal

Nederlands, gewone zinnen, droog en feitelijk. Statussen kort, in kleine hoofdletters, zoals het
spel doet.

## Wat blijft

De vier tabs (nu, sessies, plannen, historie), de voorbeeldmodus `?demo=1`, de strenge CSP, en de
regel dat gamedata alleen via `textContent` de pagina in gaat. Onderaan mag een kleine verwijzing
naar prulwerk.nl staan.

## Grenzen

In de sfeer van, niet gekopieerd uit. Geen logo, lettertypebestand, icoon, portret of schermbeeld
van TaleWorlds op de site. Galahad is een betaald lettertype van Adobe en wordt niet gebruikt.

## Bronnen

- Clanscherm: gids van gamepressure, <https://www.gamepressure.com/mount-blade-ii-bannerlord/clan/zdd3cc>
- TaleWorlds dev blog over het koninkrijkscherm, <https://www.taleworlds.com/en/Games/Bannerlord/Blog/72>
- TaleWorlds dev blog over Gauntlet, <https://www.taleworlds.com/en/Games/Bannerlord/Blog/81>
