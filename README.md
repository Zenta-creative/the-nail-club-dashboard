# The Nail Club — bedrijfsdashboard (v2.4)

Dashboard voor The Nail Club (Paramaribo) om de nagelsalon bij te houden: afspraken, kassa, kosten, voorraad, klanten, financiën en de prijslijst. Alle bedragen in SRD. Gebouwd door Zenta Creative met React, TypeScript, Vite, Tailwind CSS v4 en [BoardUI](https://boardui.com)-componenten.

**v2.4:** *Financiën*: alles samen (zaak en privé) per periode, saldo van kas en bank vanaf een beginsaldo (kas ↔ bank verplaatsen), maandbudget per categorie met waarschuwing, uitsplitsing per categorie met de losse aankopen, de laatste 12 maanden, en alle boekingen doorzoeken en exporteren. Op elke pagina een knop *Uitgave* om snel iets te loggen (standaard privé); het dashboard onthoudt per omschrijving zaak/privé, categorie en betaalwijze. Datamodel (alleen toevoegingen): `settings.openingBalance`, `settings.budgets`, `cashMoves`.

**v2.3:** *Online aanvragen*: boekingen van de website accepteren, een ander tijdstip voorstellen of weigeren; geaccepteerd komt in de agenda (klant wordt op telefoonnummer herkend of aangemaakt). Herstel-links voor klanten die hun wachtwoord kwijt zijn.

**v2.2:** inloggen met wachtwoord; alle gegevens versleuteld in de browser; automatisch slot na 15 minuten.

**v2.1:** light mode (wissel in de zijbalk, donker blijft standaard), *Salaris & privé* (salaris eigenaresse, zaak en privé gescheiden, privébudget) en de duur per afspraak in plaats van per behandeling.

**v2:** huisstijl van The Nail Club (zwart/goud, Playfair Display + Cormorant Garamond), de prijslijst voorgeladen (met toeslagen, per-nagelprijzen en prijsranges), het salonbeleid in de app (aanbetaling, toeslag te laat, annuleringstermijn, WhatsApp-bevestiging met de regels) en een versleutelde online back-up.

## Online

- **Dashboard:** https://the-nail-club-dashboard.onrender.com (Render, statische site via `render.yaml`, gratis; elke push naar `main` wordt automatisch gepubliceerd).
- **Back-upserver:** https://nailclub-backup.indersonlatrell7.workers.dev (Cloudflare Worker + KV).
- De back-upcode staat níét in deze repo. Zie *Back-upserver installeren* hieronder voor waar hij bewaard wordt.

**Dit adres ligt vast (de eigenaresse begint op 1 december 2026). Verander het niet meer: de gegevens horen bij dit adres.** De gegevens staan in de browser, gekoppeld aan het webadres. Verandert het adres later, dan moet alles via een back-up worden overgezet.

`dist/index.html` dubbelklikken werkt niet: browsers blokkeren JavaScript-modules via `file://`. Lokaal bekijken kan met `npm run preview`.

## Website-boekingen (v2.3)

- Koppelen: *Back-up & instellingen → Website-boekingen* met het adres van de website en de salon-code (`OWNER_TOKEN` van de website-Worker). Adres en code staan in de (versleutelde) gegevens.
- *Online aanvragen* toont: nieuw, klant akkoord met je voorstel (nog in de agenda zetten), wacht op de klant, en door de klant geannuleerd. Bij een botsing met een bestaande afspraak verschijnt een waarschuwing.
- Accepteren zet de afspraak in de agenda (kanaal *Website*, prijs na korting, korting en notitie in de notities) en opent de WhatsApp-bevestiging.
- Datamodel (alleen toevoegingen): `appointment.webBookingId`, `settings.webUrl`, `settings.webToken`, kanaal `"Website"`.

## Inloggen en versleuteling (v2.2)

- Bij het openen vraagt het dashboard om het wachtwoord. **Eén wachtwoord** voor inloggen en de online back-up.
- De gegevens staan **versleuteld** in de browser (AES-GCM 256; sleutel via PBKDF2-SHA256, 310.000 rondes, uit het wachtwoord). Ook de back-upkoppeling (adres, back-upcode) is versleuteld. De sleutel staat alleen in het geheugen.
- **Automatisch slot** na 15 minuten zonder gebruik, bij herladen, en via *Vergrendelen* in de zijbalk.
- **Eerste keer na de update:** een apparaat met een gekoppelde online back-up vraagt het wachtwoord van die back-up. De gegevens worden pas overschreven als de versleutelde versie gecontroleerd te openen is. Weet ze het back-upwachtwoord niet meer: *Back-upwachtwoord vergeten?* ontkoppelt de back-up (gegevens blijven), ze kiest een nieuw wachtwoord en koppelt opnieuw.
- **Wachtwoord wijzigen:** *Back-up & instellingen → Wachtwoord*. Nieuwe back-ups gebruiken het nieuwe wachtwoord; oudere dagkopieën blijven bij het oude.
- **Wachtwoord kwijt** = gegevens op het apparaat én online back-ups onleesbaar. Alleen een gedownload back-upbestand (niet versleuteld, dus veilig bewaren) kan dan nog worden teruggezet.
- Het wachtwoord staat nergens in de code; iedereen kan de code van een openbare site lezen. Wie het adres opent zonder de gegevens van dit apparaat, ziet alleen een leeg dashboard.

## Gegevens en back-ups

Alle gegevens staan in de `localStorage` van de browser (sleutel `nailclub-dashboard-v1`, sinds v2.2 versleuteld; het datamodel binnenin is ongewijzigd). Er zijn twee soorten back-up:

- **Online back-up (aanbevolen).** Automatisch, hoogstens eens per 10 minuten na een wijziging. Wordt in de browser versleuteld (PBKDF2 → AES-GCM 256) met het wachtwoord van de eigenaresse; de server ziet alleen versleutelde tekst. Dagkopieën blijven 90 dagen bewaard. Wachtwoord kwijt = online back-ups onleesbaar.
- **Back-upbestand.** Handmatig downloaden en terugzetten via *Back-up & instellingen*.

### Back-upserver installeren (eenmalig, Cloudflare, gratis plan)

Render-gratis heeft geen blijvende opslag (tijdelijk bestandssysteem; gratis Postgres verloopt na 30 dagen). Daarom staat de back-upserver op Cloudflare Workers + KV (gratis: 1.000 schrijfacties/dag, 1 GB). Het dashboard doet maximaal ±150 uploads per dag (2 schrijfacties per upload).

```bash
cd backup-worker
npm install
npx wrangler login
npx wrangler kv namespace create BACKUPS        # zet het id in wrangler.toml
# Zet in wrangler.toml bij ALLOWED_ORIGINS het Render-adres van het dashboard
openssl rand -base64 32                         # dit wordt de back-upcode
npx wrangler secret put BACKUP_TOKEN            # plak de back-upcode
# Geïnstalleerd op 30-11-2026. De code staat in macOS Sleutelhanger, onder "The Nail Club back-upcode".
npx wrangler deploy                             # geeft het adres, bv. https://nailclub-backup.<account>.workers.dev
```

Daarna in het dashboard: *Back-up & instellingen → Online back-up* → adres + back-upcode invullen, en de eigenaresse kiest zelf haar wachtwoord.

Endpoints: `GET /status`, `PUT /backup`, `GET /backup`, `GET /backups`, `GET /backup/YYYY-MM-DD` (allemaal met `Authorization: Bearer <BACKUP_TOKEN>`).

## Ontwikkelen

```bash
npm install
npm run dev       # lokale ontwikkelserver
npm run build     # productiebuild in dist/ (losse bestanden)
npm run preview   # build lokaal bekijken

cd backup-worker && npm install && npx wrangler dev   # back-upserver lokaal (zet BACKUP_TOKEN in .dev.vars)
```

## Structuur

```
src/
  main.tsx            # opstart, lettertypes, NL-vertalingen voor BoardUI-teksten, automatische back-up
  App.tsx             # zijbalk en navigatie (hash-routes: #/kassa, #/kosten, …)
  lib/
    store.ts          # datamodel, prijslijst, opslag, aanbetaling/annulering, CSV-export
    format.ts         # SRD-bedragen, Nederlandse datums, periodes
    messages.ts       # WhatsApp-bevestiging (met salonregels) en herinnering, NL/EN
    vault.ts          # versleutelde opslag in de browser, inloggen, wachtwoord wijzigen
    cloud.ts          # versleutelde online back-up (Web Crypto)
    autobackup.ts     # planning van automatische uploads
  ui/
    kit.tsx           # formuliervelden, kaarten, statuslabels
    shared.tsx        # periodeschakelaar, bevestigingsdialoog, WhatsApp-links
  pages/              # Overzicht, Afspraken, Kassa, Kosten, Voorraad, Klanten, Behandelingen, Financiën, Salaris & privé (Prive.tsx), Instellingen (Personeel.tsx staat niet meer in het menu: eenmanszaak)
styles/
  brand.css           # huisstijl The Nail Club (kleuren, lettertypes) bovenop de BoardUI-tokens
components/, hooks/, utils/   # BoardUI-componenten (eigen broncode; zijbalk, grafieken en stat-cards aangepast)
backup-worker/        # Cloudflare Worker voor de online back-up
render.yaml           # Render Blueprint
```

## Light mode

Wissel tussen licht en donker onderaan in de zijbalk. Donker is de standaard; de keuze wordt per apparaat bewaard (`boardui:theme` in localStorage). Een klein script in `index.html` zet het thema vóór React start, zodat er geen witte flits is. De lichte huisstijl staat in `styles/brand.css` onder `:root:not(.dark)`, met gouden tekst in een donkerder goud (accent-800 `#6e5a3a`) om aan WCAG AA te voldoen.

## Salaris & privé (eenmanszaak)

- **Salaris:** de eigenaresse bouwt per afgerekende klant die zij zelf behandelt een percentage van de **behandelprijs** op (standaard 40%; instelbaar via *Salaris & privé → Instellen*). Toeslagen voor te laat komen en productverkoop blijven in de zaak. Klanten van medewerkers vallen onder hun commissie.
- **Uitbetalen** is een **privé-opname**: bij een eenmanszaak verlaagt het de winst niet, wel het geld in de zaak. Boek het eigen salaris dus niet bij *Kosten*.
- **Eén rekening, twee potjes:** *Geld van de zaak* = kassa − kosten − opnames + inbreng; *Geld van jou* = opnames − inbreng + privé-inkomen − privé-uitgaven (sinds de start in de app). Er is een waarschuwing als het opgebouwde salaris hoger is dan wat de zaak over heeft.
- **Privébudget:** eigen inkomsten en uitgaven per categorie, los van de zaakcijfers. Uitbetaald salaris verschijnt er vanzelf als inkomen.
- Datamodel: nieuwe lijsten `transfers` en `personal` en de instellingen `ownerPayPct` en `ownerStaffId`. Oude gegevens en back-ups worden automatisch aangevuld; de sleutel `nailclub-dashboard-v1` en `version: 1` zijn gelijk gebleven.

## Prijslijst en beleid

De prijslijst (Hands, Length, Full Set Designs, Feet, Extras) wordt bij een nieuwe installatie voorgeladen; via *Behandelingen → Prijslijst laden* worden ontbrekende items toegevoegd. De duur hangt af van de combinatie die een klant kiest. Die vul je daarom **per afspraak** in (optioneel). Is de duur ingevuld, dan waarschuwt de app bij een dubbele boeking. Een vaste duur per behandeling kan nog steeds, maar hoeft niet.

Beleid (instelbaar bij *Salonbeleid*): toeslag tot 15 min te laat SRD 150; ruim te laat SRD 200–250; aanbetaling niet terug bij annuleren binnen 24 uur of bij een no-show.

## Hoe de cijfers berekend worden

- **Omzet**: alle kassaregels in de periode (cash + bank), inclusief aanbetalingen en toeslagen.
- **Winst**: omzet min geboekte kosten in dezelfde periode (het salaris van de eigenaresse is een privé-opname en telt hier niet mee).
- **Salaris eigenaresse**: percentage × behandelprijs van haar eigen afgerekende klanten.
- **No-shows**: no-shows ÷ (afgerekende afspraken + no-shows).
- **Gem. per bezoek**: behandelprijs (zonder toeslagen) ÷ aantal afgerekende afspraken.
- **Afrekenen**: behandeling + toeslag te laat − ontvangen aanbetaling.
