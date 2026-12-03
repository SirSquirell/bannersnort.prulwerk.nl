# Ontwerp

De site moet voelen als een scherm uit Bannerlord zelf: het clanscherm, maar dan in je browser.
Niet futuristisch, en vooral niet "AI-middeleeuws". Het volgt uitdrukkelijk niet de
prulwerk-huisstijl.

Dit is een richting, geen eindontwerp. De site-bouwer werkt het uit en de regisseur beoordeelt het
tegen de schermen uit het spel die onder Bronnen staan.

## Waar dit op gebaseerd is

Op echte schermafbeeldingen van het spel, bekeken op 3 december 2026: clan, koninkrijk, party,
quests, inventaris en handel, nederzettingsmenu, gevechtsuitslag, campagnekaart, dialoog en het
cultuurscherm van de karaktercreatie. De links staan onderaan. De beelden zelf staan niet in deze
repo: ze zijn van TaleWorlds en van de makers van de gidsen. Open de links naast je werk.

Wat niet is bevestigd:

- **De kleuren** hieronder zijn gemeten in JPEG's van 720 pixels breed. Ze kloppen op de tint,
  niet op het cijfer achter de komma.
- **De lettertypes van het spel** zijn niet nagekeken. Uit het geheugen: Galahad voor titels. Dat
  doet er weinig toe, want we nemen ze toch niet over.
- **Encyclopedie** en de tabs Parties, Fiefs en Other van het clanscherm zijn niet gezien.

## Wat het spel doet

### Opbouw van een scherm

Elk beheerscherm (clan, koninkrijk, party, quests) heeft dezelfde drie lagen:

- **Bovenrand.** In het midden een donkere naamplaat met de schermtitel ("Quests", "Party") of de
  naam van clan of rijk, in de gekalligrafeerde letter. Die plaat hangt als een schild iets onder
  de rand uit en heeft links en rechts één klein knoopornament. Dat is het enige ornament op het
  scherm. Links van de plaat een wapenschild, rechts het portret van de leider met "Leader"
  eronder, of de clantier met een voortgangsbalk.
- **Midden.** Links een smalle kolom met een lijst, rechts het detail van wat je links hebt
  gekozen. De achtergrond is bijna zwart, met rechts soms een vaag, donker geschilderd beeld
  erachter dat nauwelijks opvalt.
- **Onderrand.** Een doorlopende donkere balk: links een rij vierkante icoonknoppen (het actieve
  scherm goud opgelicht), in het midden de knop "Done", rechts een strook met kleine iconen en
  getallen: goud, invloed, gezondheid, troepen, voedsel, moraal. Die strook staat op elk scherm.

### Lijsten

- Een lijst is een stapel brede, effen rijen in een donker paneel met een dunne, iets lichtere
  rand. Geen lijnen tussen kolommen, geen afgeronde kaarten.
- **De gekozen rij is oranjebruin** (gebrand amber, rond `#7D4402`), niet goud en niet omlijnd.
  Niet-gekozen rijen zijn een donkerder bruin van dezelfde familie (rond `#462601`) of grijsbruin.
- **Een tussenkop is zelf een rij**: donkerder, tekst gecentreerd, iets groter
  ("Active Quests", "Companions (7/7)", "Troops (16 / 23)"). In het partyscherm staat er een
  driehoekje voor om in te klappen.
- In een rij: links een klein portret of een merkteken (een uitroepteken bij een lopende quest),
  dan de naam, rechts de status of het getal.
- Een tabel (koninkrijk, tab Clans) heeft één smalle koprij met kleine labels ("Banner", "Type",
  "Name", "Influence", "Members", "Fiefs") en daaronder gewone rijen.

### Tabs en knoppen

- **Tabs** zijn brede, lage, vlakke platen naast elkaar onder de naamplaat. Inactief grijsbruin
  (rond `#554D3C`) met lichte tekst; actief warm goudbruin, duidelijk lichter. Geen streepje
  eronder.
- **Bevestigen** ("Done", "Next") is dof olijfgroen (rond `#43431C`), breed, onderaan in het
  midden, met een puntig uiteinde links en rechts. "Cancel" is dezelfde vorm in bruin.
- **Ingrijpend** ("Leave Kingdom") is dof rood (rond `#683731`), klein, bovenin.

### Detailkant

- Titel gecentreerd in de gekalligrafeerde letter, eronder een regel klein ("Clan Tier 4").
- **Sectiekoppen** ("Members", "Fiefs") staan links, in de gekalligrafeerde letter, met een dunne
  lijn over de volle breedte eronder. Geen kader om de sectie.
- **Logboek** (quests): een kolom regels met elk een rond bolletje ervoor, de tekst in een smalle
  schreefloze, en rechtsboven elke regel klein en gedempt hoe lang geleden ("378 days ago").
  Namen in de lopende tekst zijn blauw, als links.
- **Voortgang** is een rij losse blokjes of een effen balk in een dunne rand, met het getal
  eronder ("Nobles to Talk to 5/10").
- **Cijferpaneel** ("Finance"): klein donker paneel met dunne rand, titel gecentreerd, regels met
  links het label en rechts het getal met een muntje.

### Uitslag van een gevecht

- Een brede **groene band** met "Victory" bovenaan (rond `#476640`), met aan weerszijden het
  wapenschild van beide partijen.
- Daaronder drie gestapelde, halfdoorzichtige regels: "You gained 29.4 renown.",
  "You gained 24.7 influence.", "You gained 15.2 morale."
- Onderaan twee tabellen naast elkaar, "Attacker Army" en "Defender Army": een rij iconen als
  kolomkoppen (gezond, gewond, gedood en zo verder), dan per partij een rij getallen.
- Links en rechts hangt een lange banier in de kleur van de partij.

Dit is het voorbeeld voor de sessiesamenvatting op de site.

### Kaart en menu's

- **Naamlabels** op de kaart: een donkere, halfdoorzichtige plaat die rechts in een punt
  uitloopt, met links een wapenschild in de kleur van de factie en de naam in de
  gekalligrafeerde letter in crème.
- **Nederzettingsmenu**: een paneel in gedempt staalblauw, het enige koele vlak in het spel. Een
  korte beschrijving bovenaan, dan een lijst acties met elk een klein icoon ervoor, en onderaan
  een geschilderde afbeelding van de plaats.
- **Tooltip**: klein, bijna zwart, labels in goudgeel en waarden in wit, dicht op elkaar.
- **Dialoog**: crème tekst op een donkere halfdoorzichtige balk met links één kleine gouden krul.

### Karaktercreatie

Het enige scherm met textuur: een paneel in donker olijf dat op steen lijkt, met een
gecentreerde kopband, dunne lichtere lijnen als rand, geschilderde kaarten in een raster met de
naam eronder, en een gouden rand om de gekozen kaart. Links een schildering met zachte, rafelige
randen op bijna zwart. Bonusregels staan in groen.

### Kleur en letter

- **Aards en donker.** Bijna zwart als ondergrond, donker olijfgrijs voor balken, bruin en
  oranjebruin voor rijen. Verzadigde kleur zit alleen in wapenschilden en banieren.
- **Kleur heeft een taak.** Oranjebruin is "gekozen", olijfgroen is "bevestigen", groen is
  winst, rood is ingrijpend, goudgeel is geld en labels in een tooltip, blauw is een naam waar je
  op kunt klikken.
- **Twee letters.** Een gekalligrafeerde, met een brede pen geschreven letter in crème voor
  titels, namen, koppen en knoppen: kleine letters met hoofdletters, nooit alles in kapitalen.
  Een smalle schreefloze voor lopende tekst, getallen en kleine labels.
- **Dicht.** Rijen van ongeveer anderhalve regel hoog, weinig wit, veel op één scherm.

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

- **Bovenrand.** Embleem links, in het midden de naamplaat met "Adwa" of de clannaam, rechts de
  clantier met voortgangsbalk. De stand ("dag 631, bijgewerkt 10 minuten geleden") klein onder
  de naam, zoals "Clan Tier 4" in het spel.
- **Tabs** nu, sessies, plannen en historie als vlakke platen onder de naamplaat.
- **Onderrand.** Een vaste balk onderaan met de strook uit het spel: goud, invloed, troepen,
  voedsel, moraal, elk met een klein icoon. Zo zie je de kerncijfers op elke tab. Op een
  telefoon mag de strook twee regels worden; de getallen blijven leesbaar.
- **Tab nu.** Links de lijst (clanleden, parties, fiefs) met tussenkoppen als rij, rechts het
  detail. Onder 800 pixels komen de kolommen onder elkaar. Cijfers in één of twee panelen zoals
  "Finance", niet als losse tegels.
- **Waarschuwingen** als rijen bovenaan de lijst, met een merkteken links zoals het uitroepteken
  bij een quest. Rood of amber alleen in dat merkteken.
- **Tab sessies.** Elk gevecht in de vorm van het uitslagscherm: een band in groen (gewonnen) of
  rood (verloren), de winst in drie korte regels, en twee kolommen met getallen onder iconen.
  De rest van de sessie als logboek met bolletjes en rechts het tijdstip.
- **Tab plannen.** Notities als logboek; de invoer in een donker paneel met dunne rand.
- **Tab historie.** De grafiek sober: één lijn in crème of goud op de donkere ondergrond, dunne
  hulplijnen, labels in de smalle schreefloze.
- **Kleur.** Uitgangswaarden, afgeleid van de metingen:

  | Rol | Waarde |
  |---|---|
  | Ondergrond | `#0B0A08` |
  | Paneel | `#191611` |
  | Balk, tussenkop | `#2B2620` |
  | Bovenrand, koprij | `#3A3729` |
  | Rij | `#3B2A14` |
  | Rij gekozen | `#7D4402` |
  | Tab inactief | `#554D3C` |
  | Tab actief | `#A9793A` met tekst `#14100A` |
  | Rand | `#4A4334` |
  | Tekst | `#E8DDC0` |
  | Tekst gedempt | `#A39779` |
  | Bevestigen | `#4A4C1F` |
  | Winst | `#476640` |
  | Ingrijpend | `#7A3A32` |
  | Geld | `#D9B24C` |
  | Naam als link | `#7FA6C9` |

  Reken het contrast na voor elke combinatie die je gebruikt. Crème op "rij gekozen" en op de
  groene band zijn de krappe.
- **Lichte modus.** Het spel heeft er geen. De site blijft in beide modi donker van opzet; in
  licht mag de ondergrond een tint omhoog, maar het wordt geen perkament.
- **Letter.** Van Google Fonts. Voor titels, namen, koppen en knoppen een met de brede pen
  geschreven letter: zet **Fondamento** en **Marcellus** naast het clanscherm en kies wie het
  dichtst in de buurt komt en op 14 pixels leesbaar blijft. Voor de rest **Fira Sans Condensed**.
  Geen Cinzel, geen gotisch schrift, geen "oud perkament"-letter, en nergens een hele regel in
  kapitalen.
- **Textuur.** Hooguit een nauwelijks zichtbare korrel op de ondergrond. Rijen, panelen en
  knoppen blijven effen.
- **Beeld.** Het embleem (everzwijnkop op het rode schild, `docs/ontwerp/embleem.png`) links
  bovenin, met een vereenvoudigde versie voor 32 pixels. Verder mag er één geschilderd beeld met
  zachte randen op de inlogpagina staan, van de beeldmaker. De kleine iconen in de onderrand
  tekent de site-bouwer zelf als eenvoudige vormen in één kleur.

## Zo herken je dat het te veel "AI" wordt

Stuur terug als je een van deze ziet:

- hoekornamenten of dubbele gouden randen om gewone blokken;
- meer dan één ornament per scherm;
- goud als kleur voor tekst die geen geld of label is;
- een gekozen rij met een gloed of een gouden rand in plaats van een effen andere kleur;
- kleurverloop, gloed, schaduw onder kaarten, afgeronde hoeken groter dan een paar pixels;
- perkamentrollen, lakzegels, brandende randen, drop caps;
- alles gecentreerd, of een regel in hoofdletters;
- een leeg, luchtig scherm: het spel is dicht, deze pagina mag dat ook zijn.

## Taal

Nederlands, gewone zinnen, droog en feitelijk. Statussen kort, zoals het spel doet
("onderweg naar Sargot", "in garnizoen").

## Wat blijft

De vier tabs (nu, sessies, plannen, historie), de voorbeeldmodus `?demo=1`, de strenge CSP, en de
regel dat gamedata alleen via `textContent` de pagina in gaat. Onderaan mag een kleine verwijzing
naar prulwerk.nl staan.

## Grenzen

In de sfeer van, niet gekopieerd uit. Geen logo, lettertypebestand, icoon, portret of schermbeeld
van TaleWorlds op de site of in deze repo.

## Bronnen

Schermen uit de gids van gamepressure (720 pixels breed):

- Clan, met "Finance" en de uitslag van een gevecht: <https://www.gamepressure.com/mount-blade-ii-bannerlord/clan/zdd3cc>
- Party en rekruteren: <https://www.gamepressure.com/mount-blade-ii-bannerlord/party-management/zdd0ed>
- Quests en koninkrijk (tab Clans): <https://www.gamepressure.com/mount-blade-ii-bannerlord/how-to-create-your-own-kingdom/zed3fa>
- Inventaris en handel: <https://www.gamepressure.com/mount-blade-ii-bannerlord/how-to-trade-profitably/zad213>
- Nederzettingsmenu en tooltip: <https://www.gamepressure.com/mount-blade-ii-bannerlord/how-to-buy-workshop/z1d34f>
- Dialoog: <https://www.gamepressure.com/mount-blade-ii-bannerlord/faction/zdd351>

Op volle resolutie, uit gidsen op Steam:

- Campagnekaart met naamlabels en onderbalk: <https://steamcommunity.com/sharedfiles/filedetails/?id=2042902036>
- Karaktercreatie, cultuurscherm: <https://steamcommunity.com/sharedfiles/filedetails/?id=2079773855>
- Dialoogregels: <https://steamcommunity.com/sharedfiles/filedetails/?id=3204038800>

Achtergrond:

- TaleWorlds dev blog over het koninkrijkscherm, <https://www.taleworlds.com/en/Games/Bannerlord/Blog/72>
- TaleWorlds dev blog over Gauntlet, <https://www.taleworlds.com/en/Games/Bannerlord/Blog/81>
