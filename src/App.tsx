import { useEffect, useState } from "react";
import {
  RiArchiveLine, RiCalendarLine, RiFundsLine, RiCashLine, RiDashboardLine, RiPriceTag3Line, RiReceiptLine,
  RiGlobalLine, RiLockLine, RiMenuLine, RiSettings4Line, RiTeamLine, RiUserHeartLine, RiWallet3Line,
} from "@remixicon/react";
import { DashboardSidebar, type DashboardNavItem } from "@/components/application/dashboard/dashboard-sidebar";
import { Drawer } from "@/components/base/drawer/drawer";
import { useData } from "./lib/store";
import { lockNow } from "./lib/vault";
import { useCloudStatus } from "./lib/autobackup";
import { today } from "./lib/format";
import { Overzicht } from "./pages/Overzicht";
import { Afspraken } from "./pages/Afspraken";
import { Kassa } from "./pages/Kassa";
import { Kosten } from "./pages/Kosten";
import { Voorraad, isLow } from "./pages/Voorraad";
import { Klanten } from "./pages/Klanten";
import { Personeel } from "./pages/Personeel";
import { Behandelingen } from "./pages/Behandelingen";
import { Prive } from "./pages/Prive";
import { Financien } from "./pages/Financien";
import { QuickAddButton } from "./ui/QuickAdd";
import { Aanvragen, pendingCount } from "./pages/Aanvragen";
import { fetchWebBookings, isLinked } from "./lib/web";
import { getData } from "./lib/store";
import { Instellingen, backupAge, hasData } from "./pages/Instellingen";

const PAGES: Record<string, () => React.ReactElement> = {
  overzicht: Overzicht,
  afspraken: Afspraken,
  kassa: Kassa,
  kosten: Kosten,
  voorraad: Voorraad,
  klanten: Klanten,
  personeel: Personeel,
  behandelingen: Behandelingen,
  prive: Prive,
  financien: Financien,
  aanvragen: Aanvragen,
  instellingen: Instellingen,
};

const route = () => {
  const k = window.location.hash.replace(/^#\/?/, "");
  return k in PAGES ? k : "overzicht";
};

export default function App() {
  const d = useData();
  useCloudStatus(); // badge bijwerken na een online back-up
  const [page, setPage] = useState(route());
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const on = () => {
      if (window.location.hash === "#/slot") {
        void lockNow();
        return;
      }
      setPage(route());
      setMenuOpen(false);
      document.getElementById("main")?.scrollTo({ top: 0 });
    };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);

  useEffect(() => {
    document.title = `${d.settings.salonName || "Salon"} · Dashboard`;
  }, [d.settings.salonName]);

  // Badge met openstaande website-aanvragen, elke 2 minuten bijgewerkt.
  const [webPending, setWebPending] = useState(0);
  const linked = isLinked(d);
  useEffect(() => {
    if (!linked) return;
    let live = true;
    const tick = () => fetchWebBookings(getData()).then((l) => live && setWebPending(pendingCount(l, getData()))).catch(() => undefined);
    void tick();
    const id = setInterval(tick, 120_000);
    return () => {
      live = false;
      clearInterval(id);
    };
  }, [linked, page]);

  const t = today();
  const todayCount = d.appointments.filter((a) => a.date === t && a.status === "gepland").length;
  const lowCount = d.stock.filter(isLow).length;
  const backupDue = hasData(d) && backupAge(d) > 7;

  const nav: DashboardNavItem[] = [
    { key: "overzicht", label: "Overzicht", icon: RiDashboardLine, href: "#/overzicht" },
    { key: "afspraken", label: "Afspraken", icon: RiCalendarLine, href: "#/afspraken", badge: todayCount || undefined },
    { key: "aanvragen", label: "Online aanvragen", icon: RiGlobalLine, href: "#/aanvragen", badge: webPending || undefined },
    { key: "financien", label: "Financiën", icon: RiFundsLine, href: "#/financien" },
    { key: "kassa", label: "Kassa", icon: RiCashLine, href: "#/kassa" },
    { key: "kosten", label: "Kosten", icon: RiReceiptLine, href: "#/kosten" },
    { key: "voorraad", label: "Voorraad", icon: RiArchiveLine, href: "#/voorraad", badge: lowCount || undefined },
    { key: "klanten", label: "Klanten", icon: RiUserHeartLine, href: "#/klanten" },
    { key: "personeel", label: "Personeel", icon: RiTeamLine, href: "#/personeel" },
    { key: "behandelingen", label: "Behandelingen", icon: RiPriceTag3Line, href: "#/behandelingen" },
    { key: "prive", label: "Salaris & privé", icon: RiWallet3Line, href: "#/prive" },
  ];
  const secondary: DashboardNavItem[] = [
    { key: "instellingen", label: "Back-up & instellingen", icon: RiSettings4Line, href: "#/instellingen", badge: backupDue ? "!" : undefined },
    { key: "slot", label: "Vergrendelen", icon: RiLockLine, href: "#/slot" },
  ];

  const Page = PAGES[page];
  const pageLabel = [...nav, ...secondary].find((n) => n.key === page)?.label ?? "";
  // Iets dat aandacht vraagt (aanvragen, back-up): stip op de menuknop op mobiel.
  const attention = webPending > 0 || backupDue;
  const sidebarProps = {
    items: nav,
    secondary,
    selected: page,
    brandName: d.settings.salonName || "Salon",
    brandCaption: "Bedrijfsdashboard · v2.4",
  };

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-background-full lg:flex-row lg:gap-4 lg:p-3">
      {/* Desktop: vaste zijbalk */}
      <div className="hidden lg:flex">
        <DashboardSidebar {...sidebarProps} />
      </div>

      {/* Telefoon en tablet: bovenbalk met menu-lade */}
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-separator-border px-4 py-2.5 lg:hidden">
        <a href="#/overzicht" className="flex min-w-0 items-center gap-2.5 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring">
          <span aria-hidden className="flex h-10 w-8 shrink-0 items-center justify-center rounded-full border border-brand-gold-muted font-display text-[13px] font-semibold italic text-brand-gold">NC</span>
          <span className="flex min-w-0 flex-col">
            <span className="brand-caps truncate text-[11px] leading-tight text-brand-gold-strong">{d.settings.salonName || "Salon"}</span>
            <span className="truncate text-body-medium text-text-primary">{pageLabel}</span>
          </span>
        </a>
        <button
          type="button"
          aria-label={attention ? "Menu openen (er is iets nieuws)" : "Menu openen"}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen(true)}
          className="relative flex size-11 shrink-0 items-center justify-center rounded-xl text-foreground-icon-primary outline-none hover:bg-background-secondary-hover focus-visible:ring-2 focus-visible:ring-border-focus-ring"
        >
          <RiMenuLine className="size-6" aria-hidden />
          {attention && <span aria-hidden className="absolute end-2 top-2 size-2.5 rounded-full bg-brand-gold ring-2 ring-background-full" />}
        </button>
      </header>
      <Drawer isOpen={menuOpen} onOpenChange={setMenuOpen} placement="start" size="sm" aria-label="Menu" className="p-0">
        <DashboardSidebar {...sidebarProps} mobile onClose={() => setMenuOpen(false)} className="h-full w-full" />
      </Drawer>

      <main id="main" className="min-w-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex max-w-[1400px] flex-col gap-6 px-4 pt-4 pb-24 lg:px-4">
          <Page />
        </div>
      </main>
      <QuickAddButton />
    </div>
  );
}
