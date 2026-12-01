import { useEffect, useState } from "react";
import {
  RiArchiveLine, RiCalendarLine, RiCashLine, RiDashboardLine, RiPriceTag3Line, RiReceiptLine,
  RiGlobalLine, RiLockLine, RiSettings4Line, RiTeamLine, RiUserHeartLine, RiWallet3Line,
} from "@remixicon/react";
import { DashboardSidebar, type DashboardNavItem } from "@/components/application/dashboard/dashboard-sidebar";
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

  useEffect(() => {
    const on = () => {
      if (window.location.hash === "#/slot") {
        void lockNow();
        return;
      }
      setPage(route());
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

  return (
    <div className="flex h-screen gap-4 overflow-hidden bg-background-full p-3">
      <DashboardSidebar
        items={nav}
        secondary={secondary}
        selected={page}
        brandName={d.settings.salonName || "Salon"}
        brandCaption="Bedrijfsdashboard · v2.3"
      />
      <main id="main" className="min-w-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex max-w-[1400px] flex-col gap-6 px-2 py-4 lg:px-4">
          <Page />
        </div>
      </main>
    </div>
  );
}
