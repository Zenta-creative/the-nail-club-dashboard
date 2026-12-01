import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { I18nProvider } from "react-aria-components";
import "@fontsource-variable/inter";
import "@fontsource/playfair-display/latin-600-italic.css";
import "@fontsource/cormorant-garamond/latin-500.css";
import "@fontsource/cormorant-garamond/latin-600.css";
import "@/styles/globals.css";
import { Toaster } from "@/components/base/toast/toast";
import { TemplateCopyProvider } from "@/components/foundations/template-copy/template-copy";
import App from "./App";
import { startAutoBackup } from "./lib/autobackup";

startAutoBackup();

// Vertaling van de vaste Engelse teksten in BoardUI-componenten.
const NL: Record<string, string> = {
  Close: "Sluiten",
  Cancel: "Annuleren",
  Apply: "Toepassen",
  Confirm: "Bevestigen",
  "Select date": "Kies datum",
  Date: "Datum",
  "Collapse sidebar": "Zijbalk inklappen",
  "Expand sidebar": "Zijbalk uitklappen",
  "From last month": "t.o.v. vorige maand",
  Light: "Licht",
  Dark: "Donker",
  System: "Systeem",
  Theme: "Thema",
  "Use light mode": "Lichte modus gebruiken",
  "Use dark mode": "Donkere modus gebruiken",
  "Light mode": "Lichte modus",
  "Dark mode": "Donkere modus",
  "No results": "Geen resultaten",
};
const translate = (s: string) => NL[s] ?? s;

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <I18nProvider locale="nl-NL">
      <TemplateCopyProvider translate={translate}>
        <App />
        <Toaster />
      </TemplateCopyProvider>
    </I18nProvider>
  </StrictMode>,
);
