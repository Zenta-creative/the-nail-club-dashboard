# The Nail Club — bedrijfsdashboard (v2)

Dashboard voor The Nail Club (Paramaribo) om de nagelsalon bij te houden: afspraken, kassa, kosten, voorraad, klanten, personeel/commissie en de prijslijst. Alle bedragen in SRD. Gebouwd door Zenta Creative met React, TypeScript, Vite, Tailwind CSS v4 en [BoardUI](https://boardui.com)-componenten.

**v2:** huisstijl van The Nail Club (zwart/goud, Playfair Display + Cormorant Garamond), de prijslijst voorgeladen (met toeslagen, per-nagelprijzen en prijsranges), het salonbeleid in de app (aanbetaling, toeslag te laat, annuleringstermijn, WhatsApp-bevestiging met de regels) en een versleutelde online back-up.

## Online zetten (Render)

`render.yaml` is een Render Blueprint voor een gratis statische site.

1. Render → **New → Blueprint** → kies deze repo. Render bouwt met `npm ci && npm run build` en publiceert `dist/`.
2. Noteer het adres (bv. `https://the-nail-club-dashboard.onrender.com`) of koppel een eigen domein.
3. **Leg het adres vast vóór de eerste echte invoer.** De gegevens staan in de browser, gekoppeld aan het webadres. Verandert het adres later, dan moet alles via een back-up worden overgezet.

`dist/index.html` dubbelklikken werkt niet: browsers blokkeren JavaScript-modules via `file://`. Lokaal bekijken kan met `npm run preview`.

## Gegevens en back-ups

Alle gegevens staan in de `localStorage` van de browser (sleutel `nailclub-dashboard-v1`). Er zijn twee soorten back-up:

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
    cloud.ts          # versleutelde online back-up (Web Crypto)
    autobackup.ts     # planning van automatische uploads
  ui/
    kit.tsx           # formuliervelden, kaarten, statuslabels
    shared.tsx        # periodeschakelaar, bevestigingsdialoog, WhatsApp-links
  pages/              # Overzicht, Afspraken, Kassa, Kosten, Voorraad, Klanten, Personeel, Behandelingen, Instellingen
styles/
  brand.css           # huisstijl The Nail Club (kleuren, lettertypes) bovenop de BoardUI-tokens
components/, hooks/, utils/   # BoardUI-componenten (eigen broncode; zijbalk, grafieken en stat-cards aangepast)
backup-worker/        # Cloudflare Worker voor de online back-up
render.yaml           # Render Blueprint
```

## Prijslijst en beleid

De prijslijst (Hands, Length, Full Set Designs, Feet, Extras) wordt bij een nieuwe installatie voorgeladen; via *Behandelingen → Prijslijst laden* worden ontbrekende items toegevoegd. De **duur per behandeling** staat op 0 (onbekend) en moet nog door de eigenaresse worden ingevuld; zonder duur werkt de waarschuwing voor dubbele boekingen niet.

Beleid (instelbaar bij *Salonbeleid*): toeslag tot 15 min te laat SRD 150; ruim te laat SRD 200–250; aanbetaling niet terug bij annuleren binnen 24 uur of bij een no-show.

## Hoe de cijfers berekend worden

- **Omzet**: alle kassaregels in de periode (cash + bank), inclusief aanbetalingen en toeslagen.
- **Winst**: omzet min geboekte kosten in dezelfde periode.
- **No-shows**: no-shows ÷ (afgerekende afspraken + no-shows).
- **Gem. per bezoek**: behandelprijs (zonder toeslagen) ÷ aantal afgerekende afspraken.
- **Afrekenen**: behandeling + toeslag te laat − ontvangen aanbetaling.
