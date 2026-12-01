# The Nail Club — bedrijfsdashboard

Dashboard voor The Nail Club (Paramaribo) om de nagelsalon bij te houden: afspraken, kassa, kosten, voorraad, klanten, personeel/commissie en de prijslijst. Alle bedragen in SRD.

Gebouwd door Zenta Creative met React, TypeScript, Vite, Tailwind CSS v4 en [BoardUI](https://boardui.com)-componenten.

## Opslag van gegevens

Er is geen server of database. Alle gegevens staan in de `localStorage` van de browser waarin het dashboard draait (sleutel `nailclub-dashboard-v1`).

- Gegevens zijn per browser en per webadres. Een ander adres of een andere browser begint leeg.
- Browsergegevens wissen = alles kwijt. Maak daarom elke week een back-up via **Back-up & instellingen → Back-up downloaden** (JSON-bestand). Terugzetten kan op dezelfde pagina.
- Kassa en kosten kunnen als CSV worden geëxporteerd (puntkomma, decimale komma: opent direct in Nederlandstalige Excel).

## Ontwikkelen

```bash
npm install
npm run dev       # lokale ontwikkelserver
npm run build     # productiebuild in dist/
npm run preview   # build lokaal bekijken
```

De build in `dist/` bestaat uit losse bestanden (`index.html` + `assets/`). Die moet via een webserver geopend worden (GitHub Pages, Cloudflare Pages, Netlify of `npm run preview`); dubbelklikken op `dist/index.html` werkt niet, omdat browsers JavaScript-modules via `file://` blokkeren.

## Structuur

```
src/
  main.tsx            # opstart, Nederlandse vertalingen voor BoardUI-teksten
  App.tsx             # zijbalk en navigatie (hash-routes: #/kassa, #/kosten, …)
  lib/
    store.ts          # datamodel, opslag, back-up, CSV-export
    format.ts         # SRD-bedragen, Nederlandse datums, periodes
  ui/
    kit.tsx           # formuliervelden, kaarten, statuslabels
    shared.tsx        # periodeschakelaar, bevestigingsdialoog, WhatsApp-links
  pages/
    Overzicht.tsx     # kerncijfers, grafieken, meldingen
    Afspraken.tsx     # agenda, inplannen, afrekenen, no-shows
    Kassa.tsx         # inkomsten (cash / bank)
    Kosten.tsx        # uitgaven, vaste lasten
    Voorraad.tsx      # producten, minimumvoorraad, inkoop
    Klanten.tsx       # klantenbestand, voorkeuren, verjaardagen
    Personeel.tsx     # medewerkers en commissie
    Behandelingen.tsx # prijslijst
    Instellingen.tsx  # back-up, terugzetten, salongegevens
components/, hooks/, utils/, styles/   # BoardUI-componenten (eigen broncode, aangepast: zijbalk en grafieken in NL/SRD)
```

## Hoe de cijfers berekend worden

- **Omzet**: som van alle kassaverkopen in de periode (cash + bank).
- **Winst**: omzet min geboekte kosten in dezelfde periode. Commissie telt pas mee als de uitbetaling bij Kosten is geboekt.
- **No-shows**: no-shows ÷ (afgerekende afspraken + no-shows).
- **Gem. per bezoek**: omzet uit behandelingen ÷ aantal afgerekende afspraken.
- **Commissie**: omzet van de medewerker × commissiepercentage.
