# Workshop: regels en release

## Regels (op de pagina's zelf gelezen op 30 december 2026)

| Regel | Wat het voor BannerSnort betekent | Bron |
|---|---|---|
| De voorwaarden van TaleWorlds gelden voor iedereen die een mod maakt, ook zonder de Mod Tools | De regels hieronder gelden dus voor ons | [EULA van de Bannerlord Modding Tools](https://store.steampowered.com/eula/1393600_eula_0), aanhef |
| Een mod alleen niet-commercieel verspreiden, en alleen als onderdeel van het spel | Alles blijft gratis: geen betaalde functies, geen reclame | idem, 3.1 |
| TaleWorlds claimt geen eigendom op je mod | De broncode mag openbaar blijven | idem, 3.2 |
| De mod moet aan de wet voldoen en mag geen rechten van anderen schenden; de maker staat daarvoor in | Toestemming vooraf, uitleg over wat er verstuurd wordt en zelf kunnen wissen horen erbij | idem, 1.3, 4.4 en 4.5 |
| Je garandeert Valve dat je de mod zelf maakte en de rechten hebt | Geen logo's, lettertypes of beelden van TaleWorlds, zoals al afgesproken | [Steam Subscriber Agreement](https://store.steampowered.com/subscriber_agreement/), 6.D |
| Valve mag een item om elke reden weghalen; jij ook, maar wie hem al heeft houdt zijn kopie | Een nette uitleg over wat er verstuurd wordt helpt | idem, 6.B |
| De aparte Workshop-overeenkomst gaat alleen over betaalde items | Geen gevolg: BannerSnort is gratis | [Workshop-overeenkomst](https://steamcommunity.com/workshop/workshoplegalagreement/?appid=0) |
| Een nieuw item blijft verborgen tot de maker de overeenkomst accepteert | Mathijs moet dat zelf doen, met zijn Steam-account | [Steamworks-documentatie](https://partner.steamgames.com/doc/features/workshop/implementation) |

**Mods die gegevens versturen:** in deze teksten en de [gedragsregels van Steam](https://store.steampowered.com/online_conduct/) staat geen
verbod en geen aparte meldplicht. De gedragsregels verbieden wel het verzamelen van informatie over anderen. BannerSnort stuurt alleen na een
ja van de speler, en alleen diens eigen campagne. Dit is onze lezing, geen juridisch advies.

**Besluit over talen:** de vraag in het spel blijft Engels. Bannerlord heeft 13 talen en Nederlands is daar niet tussen gevonden, dus
een Nederlandse vraag zou niemand vanzelf te zien krijgen.

## Besluiten voor de release (29 december)

- **`MAX_PAGES` gaat niet leeg maar in stappen omhoog: 25, dan 50, dan kijken.** De database is 500 MB en een speler gebruikt 3 tot 9 MB, dus
  25 spelers nemen hooguit ongeveer 225 MB. Zo kan niemand met een handvol pagina's de dienst voor iedereen stilleggen en blijft het gratis.
- **Een speler die er niet meer bij past moet dat in het spel lezen.** Nu zegt de mod "now uploading" en staat de weigering alleen in het
  log. Dat moet opgelost zijn voor de release.
- **Zelf hosten:** kan al via `Endpoint` in `config.json`, zonder ondersteuning. Niet noemen in de beschrijving.
- **Beeld:** `docs/ontwerp/workshop-voorvertoning.png` (900×900, onder 1 MB), op 30 december door Codex gemaakt met de Snort uit het embleem.
  Schermafbeeldingen komen uit de demo (`?demo=1`), nooit uit een echte campagne.

## Tekst voor de Workshop-pagina

Klaar om te plakken. Titel: **BannerSnort - your clan on a second screen**. Tags: volgens de keuzelijst van Steam op de dag zelf.

```
[h1]BannerSnort[/h1]
[i]All boar, all moustache.[/i]

BannerSnort shows your campaign on your phone or a second screen while you play. It only reads along: it never changes anything in your game and stores nothing in your save.

[b]What you see[/b]
[list]
[*][b]Now:[/b] what needs attention first, such as a fief running out of food, low loyalty or a governor you still have to appoint.
[*][b]Realm:[/b] war and peace, tribute, your fiefs at risk, and for rulers which clans you could invite and where to find them.
[*][b]Clan:[/b] governors, roles, family and companions.
[*][b]Trade:[/b] a route from where you are now, and why a workshop makes no money.
[*][b]Plans:[/b] your own notes and to-do list.
[*][b]Chronicle:[/b] your battles, trades and births, with charts over the whole campaign.
[/list]
The colours follow the culture of your clan. Cultures from other mods get their own colours too.

[b]How to start[/b]
[olist]
[*]Subscribe and turn the mod on in the launcher.
[*]Load a campaign. BannerSnort asks if it may upload. Choose "Yes, upload".
[*]Play on the campaign map for a moment. The first upload goes out after about an hour on the game's own clock.
[*]Log in at https://bannersnort.prulwerk.nl with the page code and password from config.json, in Documents\Mount and Blade II Bannerlord\Configs\BannerSnort\
[/olist]
Ctrl+Shift+U uploads right away.
Look around first: https://bannersnort.prulwerk.nl/?demo=1

[b]What is sent, and where[/b]
Nothing leaves your PC until you say yes in the game. After that the mod sends the state of your clan, the world around you and events from your campaign to a small service of the maker, hosted on Cloudflare. That includes names from the game, also names you chose yourself, and the times at which you play.
[b]Never sent:[/b] your name, e-mail address, Steam account or anything about your PC.
Only you can see your page, unless you turn on a share link. The service keeps your last 40 sessions and deletes a page without uploads after 120 days. You can delete your page yourself at any time.
To stop: close the game and set Consent to "no" in config.json.

[b]Good to know[/b]
[list]
[*]Made for Bannerlord 1.5.7, with or without War Sails.
[*]Single player campaign only.
[*]You can add it to a campaign you already started.
[*]The site and the mod are in English. Names appear in the language of your game.
[*]The number of players is limited for now, because the service is free. If it is full, the mod still saves a file on your own PC.
[*]Free. The source code is public: https://github.com/SirSquirell/bannersnort.prulwerk.nl
[/list]

Not part of, and not affiliated with, TaleWorlds Entertainment.
```

**Nog na te gaan voordat dit erop gaat**
- "with or without War Sails": alleen gedraaid in het spel van Mathijs, dat schepen heeft. Zonder War Sails is niet getest.
- Of een save blijft laden als je de mod weghaalt. De mod bewaart niets in de save, maar dit is niet geprobeerd en staat er daarom niet in.
- De spelversie op de dag van de release.
- Een licentie: die is er niet, dus de tekst zegt "The source code is public" en niet "open source". Kiest Mathijs er een, dan kan dat terug.

## Het item verborgen aanmaken

Doet Mathijs, op herman, met Steam open en ingelogd. Volgens de
[uitleg van TaleWorlds](https://moddocs.bannerlord.com/steam-workshop/uploading_updating_mod/); zelf nog niet uitgeprobeerd. Private betekent:
alleen de maker ziet het item. `MAX_PAGES` blijft daarbij gewoon op 1.

1. Zet Steam Cloud aan voor Bannerlord (Steam, Properties van het spel).
2. Maak de map `C:\BannerSnort-workshop`. Pak `BannerSnort-<versie>.zip` van de GitHub-release daarin uit, zodat
   `C:\BannerSnort-workshop\BannerSnort\SubModule.xml` bestaat. Zet `docs/ontwerp/workshop-voorvertoning.png` erbij als `Image.png` en ook
   `WorkshopCreate.xml` uit `mod/workshop/`.
3. Open een opdrachtprompt in `...\Mount & Blade II Bannerlord\bin\Win64_Shipping_Client` en draai **één keer**:

   ```bat
   TaleWorlds.MountAndBlade.SteamWorkshop.exe C:\BannerSnort-workshop\WorkshopCreate.xml
   ```

   Blijft er `k_EItemUpdateStatusInvalid 0/0` staan, kijk dan eerst in Steam of het item er al is: opnieuw draaien maakt een tweede item.
4. Open het item in Steam (je profiel, Workshop Items), accepteer de overeenkomst als Steam erom vraagt, en controleer dat de zichtbaarheid
   op verborgen staat. Plak daar de titel en de tekst van hierboven.
5. Abonneer je. Haal daarna `Modules\BannerSnort` uit de spelmap (verplaatsen, niet wissen), anders laadt het spel die kopie. Start het spel
   **via Steam en niet via de snelkoppeling "Bannerlord + BannerSnort"**: die zet de lokale kopie terug.
6. Speel een sessie en kijk of de upload aankomt. `config.json` staat in `Documents` en blijft dezelfde.

**Een nieuwe versie** gaat met `WorkshopUpdate.xml`, nooit met `WorkshopCreate.xml`:

1. Verwijder de oude map `C:\BannerSnort-workshop\BannerSnort` en pak de zip van de nieuwe release daar uit.
2. Kijk of `<Version value>` in `SubModule.xml` de nieuwe versie is; anders gaat de oude mod opnieuw online.
3. Vul in het bestand het nummer van het item en de wijzigingen in, en draai hetzelfde programma met dat bestand.

## De dag zelf

Alleen na akkoord van Mathijs, in deze volgorde.

1. De nieuwste mod heeft bij Mathijs minstens een sessie gedraaid, zonder regels met `field` of `refused` in `bannersnort.log`.
2. De CPU-tijd per verzoek in Cloudflare ligt onder de 10 ms, ook voor de delen van een volle stand.
3. Een deellink is op een echte telefoon geopend, en Enforce HTTPS staat aan.
4. De regels zijn gelezen (30 december, zie boven); alleen opnieuw als de release lang op zich laat wachten.
5. Het verborgen item bestaat al en is door Mathijs getest (zie "Het item verborgen aanmaken"). Bestaat het nog niet, maak het dan nu aan; bestaat
   het wel, gebruik alleen nog `WorkshopUpdate.xml`. De nieuwste versie staat erin.
6. **Test door iemand anders.** Zet `MAX_PAGES` op `"2"` en rol de dienst uit. Zet het item in Steam op alleen vrienden (een verborgen item kan
   niemand anders zien). Een Steam-vriend, het liefst zonder War Sails, doorloopt de vier stappen op een eigen pc.
7. Geslaagd: `T.home.notOpen` in `site/src/text.js` leeg maken, de Workshop-link in stap 1 zetten, en de site uitrollen.
8. Het item openbaar maken.
9. Als laatste `MAX_PAGES = "25"` in `worker/wrangler.toml` en de dienst uitrollen, meteen na stap 8.
10. De eerste week elke dag kijken naar het aantal pagina's, de geschreven rijen en de fouten.

**Loopt het mis:** `PAUSED = "1"` weigert alle uploads, en één pagina blokkeren staat in `docs/veiligheid.md`.
