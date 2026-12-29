# Workshop: regels en release

## Regels (nagezocht op 29 december 2026)

Gelezen via zoekresultaten: de pagina's zelf waren vanuit de cloud niet te openen. Lees ze vóór de release nog één keer helemaal.

| Regel | Wat het voor BannerSnort betekent | Bron |
|---|---|---|
| Mods gemaakt met de Mod Tools alleen niet-commercieel, en alleen als onderdeel van het spel | Alles blijft gratis: geen betaalde functies, geen reclame | [EULA van de Bannerlord Modding Tools](https://store.steampowered.com/eula/1393600_eula_0) |
| TaleWorlds claimt geen eigendom op je mod | De broncode mag openbaar blijven | idem |
| Mod Tools niet onder de 18, of vanaf 14 met toestemming van een ouder | Geen gevolg voor de maker | idem |
| Je garandeert Valve dat je de rechten hebt op wat je uploadt | Geen logo's, lettertypes of beelden van TaleWorlds, zoals al afgesproken | [Steam Workshop-overeenkomst](https://steamcommunity.com/workshop/workshoplegalagreement/?appid=0) |
| Valve mag een item om elke reden weghalen | Niets aan te doen; een nette uitleg over wat er verstuurd wordt helpt | idem |
| Een nieuw item blijft verborgen tot de maker de overeenkomst accepteert | Mathijs moet dat zelf doen, met zijn Steam-account | [Steamworks-documentatie](https://partner.steamgames.com/doc/features/workshop/implementation) |

**Open vragen**
- Niets gevonden, voor of tegen, over een mod die met toestemming gegevens naar een eigen dienst stuurt. Dat is geen bewijs dat het mag.
- BannerSnort bouwt tegen openbare referentiebestanden en gebruikt de Mod Tools niet, behalve mogelijk het hulpprogramma waarmee je
  uploadt. Of de EULA van die tools dan geldt, is niet uitgezocht; we houden ons er sowieso aan.

**Besluit over talen:** de vraag in het spel blijft Engels. Bannerlord heeft 13 talen en Nederlands is daar niet tussen gevonden, dus
een Nederlandse vraag zou niemand vanzelf te zien krijgen.

## Besluiten voor de release (29 december)

- **`MAX_PAGES` gaat niet leeg maar in stappen omhoog: 25, dan 50, dan kijken.** De database is 500 MB en een speler gebruikt 3 tot 9 MB, dus
  25 spelers nemen hooguit ongeveer 225 MB. Zo kan niemand met een handvol pagina's de dienst voor iedereen stilleggen en blijft het gratis.
- **Een speler die er niet meer bij past moet dat in het spel lezen.** Nu zegt de mod "now uploading" en staat de weigering alleen in het
  log. Dat moet opgelost zijn voor de release.
- **Zelf hosten:** kan al via `Endpoint` in `config.json`, zonder ondersteuning. Niet noemen in de beschrijving.
- **Beeld:** `docs/ontwerp/workshop-voorvertoning.png` heeft nog een ander zwijn dan de Snort. Een nieuw beeld komt van Codex, op de pc
  van Mathijs. Schermafbeeldingen komen uit de demo (`?demo=1`), nooit uit een echte campagne.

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
[*]Free and open source: https://github.com/SirSquirell/bannersnort.prulwerk.nl
[/list]

Not part of, and not affiliated with, TaleWorlds Entertainment.
```

**Nog na te gaan voordat dit erop gaat**
- "with or without War Sails": alleen gedraaid in het spel van Mathijs, dat schepen heeft. Zonder War Sails is niet getest.
- Of een save blijft laden als je de mod weghaalt. De mod bewaart niets in de save, maar dit is niet geprobeerd en staat er daarom niet in.
- De spelversie op de dag van de release.

## De dag zelf

Alleen na akkoord van Mathijs, in deze volgorde.

1. De nieuwste mod heeft bij Mathijs minstens een sessie gedraaid, zonder regels met `field` of `refused` in `bannersnort.log`.
2. De CPU-tijd per verzoek in Cloudflare ligt onder de 10 ms, ook voor de delen van een volle stand.
3. Een deellink is op een echte telefoon geopend, en Enforce HTTPS staat aan.
4. De regels van Steam en TaleWorlds nog één keer op de pagina's zelf gelezen.
5. Mathijs maakt het Workshop-item aan, eerst verborgen, en accepteert de Workshop-overeenkomst. Daarna abonneert hij zich zelf en start
   het spel met die versie.
6. `MAX_PAGES = "25"` in `worker/wrangler.toml` en de dienst uitrollen.
7. `T.home.notOpen` in `site/src/text.js` leeg maken, de Workshop-link in stap 1 zetten, en de site uitrollen.
8. Iemand anders dan Mathijs doorloopt de vier stappen op een eigen pc.
9. Het item zichtbaar maken.
10. De eerste week elke dag kijken naar het aantal pagina's, de geschreven rijen en de fouten.

**Loopt het mis:** `PAUSED = "1"` weigert alle uploads, en één pagina blokkeren staat in `docs/veiligheid.md`.
