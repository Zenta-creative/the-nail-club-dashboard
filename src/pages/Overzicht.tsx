import { useState, type ReactNode } from "react";
import {
  RiAddLine, RiArchiveLine, RiCakeLine, RiCheckboxCircleLine, RiCoinsLine, RiErrorWarningLine,
  RiLineChartLine, RiScissorsCutLine, RiShieldCheckLine, RiUserForbidLine, RiUserHeartLine, RiWhatsappLine,
  RiPriceTag3Line, RiReceiptLine, RiArrowRightLine,
} from "@remixicon/react";
import { StatCards, type Stat } from "@/components/application/dashboard/stat-cards";
import { RevenueChartCard } from "@/components/application/dashboard/revenue-chart-card";
import { OrdersChartCard } from "@/components/application/dashboard/orders-chart-card";
import { Button, ButtonLink } from "@/components/base/buttons/button";
import { cx } from "@/utils/cx";
import { lineItems, useData, type Data } from "../lib/store";
import {
  daysBetween, daysToBirthday, delta, fromISO, inRange, money, money0, MONTHS_SHORT, nlDate, periodRange, today, type Period,
} from "../lib/format";
import { Card, PageHeader } from "../ui/kit";
import { PeriodSwitch, waLink } from "../ui/shared";
import { ApptCard, useApptFlow } from "./Afspraken";
import { isLow } from "./Voorraad";
import { backupAge, hasData } from "./Instellingen";
import { getCloud } from "../lib/cloud";
import { useCloudStatus } from "../lib/autobackup";

function metrics(d: Data, from: string, to: string) {
  const sales = d.sales.filter((s) => inRange(s.date, from, to));
  const omzet = sales.reduce((t, s) => t + s.amount, 0);
  const kosten = d.expenses.filter((e) => inRange(e.date, from, to)).reduce((t, e) => t + e.amount, 0);
  const appts = d.appointments.filter((a) => inRange(a.date, from, to));
  const done = appts.filter((a) => a.status === "voltooid");
  const noShow = appts.filter((a) => a.status === "no-show").length;
  const treatmentRevenue = done.reduce((t, a) => t + a.price, 0);
  return {
    omzet, kosten, winst: omzet - kosten, done: done.length, noShow,
    noShowRate: done.length + noShow > 0 ? (noShow / (done.length + noShow)) * 100 : 0,
    avgTicket: done.length ? treatmentRevenue / done.length : 0,
    cash: sales.filter((s) => s.method === "cash").reduce((t, s) => t + s.amount, 0),
    bank: sales.filter((s) => s.method === "bank").reduce((t, s) => t + s.amount, 0),
    appts,
  };
}

function BarList({ rows, format, empty, color = "bg-chart-1" }: { rows: { label: string; value: number; sub?: string }[]; format: (n: number) => string; empty: string; color?: string }) {
  if (rows.length === 0) return <p className="text-body-regular text-text-secondary">{empty}</p>;
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <ul className="flex flex-col gap-3">
      {rows.map((r) => (
        <li key={r.label} className="flex flex-col gap-1.5">
          <span className="flex justify-between gap-3 text-body-regular">
            <span className="truncate text-text-primary">{r.label}</span>
            <span className="shrink-0 text-text-secondary tabular-nums">{format(r.value)}{r.sub && <span className="text-text-tertiary"> · {r.sub}</span>}</span>
          </span>
          <span className="h-2 w-full overflow-hidden rounded-full bg-chart-track">
            <span className={cx("block h-full rounded-full", color)} style={{ width: `${(r.value / max) * 100}%` }} />
          </span>
        </li>
      ))}
    </ul>
  );
}

function AlertRow({ icon: Icon, tone, title, text, action }: { icon: typeof RiAddLine; tone: "error" | "warn" | "info"; title: ReactNode; text?: ReactNode; action?: ReactNode }) {
  return (
    <li className="flex items-start gap-3 py-3">
      <span className={cx("flex size-9 shrink-0 items-center justify-center rounded-full",
        tone === "error" ? "bg-background-secondary-default text-foreground-icon-error" : tone === "warn" ? "bg-accent-950 text-accent-400" : "bg-background-secondary-default text-foreground-icon-secondary")}>
        <Icon className="size-5" aria-hidden />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="text-body-medium text-text-primary">{title}</p>
        {text && <p className="text-body-regular text-text-secondary">{text}</p>}
      </div>
      {action}
    </li>
  );
}

export function Overzicht() {
  const d = useData();
  const [period, setPeriod] = useState<Period>("maand");
  const flow = useApptFlow();
  useCloudStatus(); // opnieuw tekenen als de online back-up verandert
  const t = today();
  const r = periodRange(period);
  const cur = metrics(d, r.from, r.to);
  const prev = metrics(d, r.prevFrom, r.prevTo);
  const prevLabel = period === "week" ? "t.o.v. vorige week" : period === "jaar" ? "t.o.v. vorig jaar" : "t.o.v. maand ervoor";

  const nsDiff = Math.round((cur.noShowRate - prev.noShowRate) * 10) / 10;
  const stats: Stat[] = [
    { icon: RiCoinsLine, tone: "gold", label: `Omzet ${r.label}`, value: money0(cur.omzet), ...delta(cur.omzet, prev.omzet), caption: prevLabel, hint: "Alle betalingen in de kassa (cash + bank)." },
    { icon: RiLineChartLine, tone: "gold", label: "Winst", value: money0(cur.winst), ...delta(cur.winst, prev.winst), caption: `kosten ${money0(cur.kosten)}`, hint: "Omzet min geboekte kosten. Zonder alle kosten geboekt is dit te rooskleurig." },
    { icon: RiScissorsCutLine, tone: "gold", label: "Behandelingen", value: String(cur.done), ...delta(cur.done, prev.done), caption: `gem. ${money0(cur.avgTicket)}/bezoek`, hint: "Afgerekende afspraken. Gemiddelde = behandelprijs zonder toeslagen." },
    {
      icon: RiUserForbidLine, tone: "gold", label: "No-shows", value: `${Math.round(cur.noShowRate)}%`,
      delta: nsDiff === 0 ? "0 pp" : `${nsDiff > 0 ? "+" : ""}${nsDiff.toLocaleString("nl-NL")} pp`,
      deltaColor: nsDiff > 0 ? "rose" : nsDiff < 0 ? "lime" : "neutral",
      caption: `${cur.noShow} keer niet gekomen`, hint: "Aandeel van de afspraken waarbij de klant niet kwam. Boven 10%: overweeg een aanbetaling.",
    },
  ];

  // Jaargrafieken
  const y = fromISO(t).getFullYear();
  const month = (yr: number, m: number) => `${yr}-${String(m + 1).padStart(2, "0")}`;
  const rev = MONTHS_SHORT.map((label, m) => ({
    label,
    current: d.sales.filter((s) => s.date.startsWith(month(y, m))).reduce((a, s) => a + s.amount, 0),
    previous: d.sales.filter((s) => s.date.startsWith(month(y - 1, m))).reduce((a, s) => a + s.amount, 0),
  }));
  const cnt = MONTHS_SHORT.map((label, m) => ({
    label,
    current: d.appointments.filter((a) => a.status === "voltooid" && a.date.startsWith(month(y, m))).length,
    previous: d.appointments.filter((a) => a.status === "voltooid" && a.date.startsWith(month(y - 1, m))).length,
  }));

  // Top behandelingen: prijs van de afspraak naar rato verdeeld over de behandelingen
  const svc = new Map<string, { count: number; revenue: number }>();
  for (const a of cur.appts.filter((x) => x.status === "voltooid")) {
    const lines = lineItems(d, a);
    const base = lines.reduce((t2, l) => t2 + l.amount, 0);
    for (const l of lines) {
      const e = svc.get(l.service.name) ?? { count: 0, revenue: 0 };
      e.count += l.qty;
      e.revenue += base > 0 ? (a.price * l.amount) / base : a.price / lines.length;
      svc.set(l.service.name, e);
    }
  }
  const topSvc = [...svc.entries()].map(([label, v]) => ({ label, value: v.revenue, sub: `${v.count}×` })).sort((a, b) => b.value - a.value).slice(0, 6);

  const channels = new Map<string, number>();
  cur.appts.filter((a) => a.status !== "geannuleerd").forEach((a) => channels.set(a.channel, (channels.get(a.channel) ?? 0) + 1));
  const channelRows = [...channels.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);

  // Vandaag
  const todays = d.appointments.filter((a) => a.date === t).sort((a, b) => a.time.localeCompare(b.time));
  const todayExpected = todays.filter((a) => a.status === "gepland" || a.status === "voltooid").reduce((s, a) => s + a.price, 0);

  // Aandacht nodig
  const overdue = d.appointments.filter((a) => a.status === "gepland" && a.date < t);
  const low = d.stock.filter(isLow);
  const bdays = d.clients.map((c) => ({ c, n: daysToBirthday(c.birthday, t) })).filter((x) => x.n <= 7).sort((a, b) => a.n - b.n);
  const lapsed = d.clients
    .map((c) => {
      const done = d.appointments.filter((a) => a.clientId === c.id && a.status === "voltooid").map((a) => a.date).sort();
      const upcoming = d.appointments.some((a) => a.clientId === c.id && a.status === "gepland" && a.date >= t);
      const last = done[done.length - 1];
      return { c, last, away: last ? daysBetween(last, t) : 0, upcoming };
    })
    .filter((x) => x.last && x.away > 42 && !x.upcoming)
    .sort((a, b) => b.away - a.away);
  const age = backupAge(d);

  const setup = [
    { done: d.services.length > 0 && d.services.filter((x) => x.active).every((x) => x.duration > 0), label: "Duur per behandeling invullen", href: "#/behandelingen", icon: RiPriceTag3Line },
    { done: d.expenses.some((e) => e.fixed), label: "Vaste lasten boeken (huur, elektra…)", href: "#/kosten", icon: RiReceiptLine },
    { done: d.stock.length > 0, label: "Voorraad invoeren", href: "#/voorraad", icon: RiArchiveLine },
    { done: d.appointments.length > 0, label: "Eerste afspraak inplannen", href: "#/afspraken", icon: RiAddLine },
    { done: !!getCloud(), label: "Online back-up koppelen", href: "#/instellingen", icon: RiShieldCheckLine },
  ];
  const setupOpen = setup.filter((s) => !s.done).length;

  const alerts: ReactNode[] = [];
  if (hasData(d) && age > 7)
    alerts.push(<AlertRow key="bk" icon={RiShieldCheckLine} tone="error" title={age < Infinity ? `Laatste back-up is ${age} dagen oud` : "Nog geen back-up"} text="Koppel de online back-up, dan gaat dit vanzelf." action={<ButtonLink size="small" variant="secondary" href="#/instellingen">Back-up</ButtonLink>} />);
  if (overdue.length)
    alerts.push(<AlertRow key="od" icon={RiErrorWarningLine} tone="error" title={`${overdue.length} afspraak${overdue.length === 1 ? "" : "en"} niet afgerekend`} text="Staan nog op gepland terwijl de datum voorbij is." action={<Button size="small" variant="secondary" onClick={() => flow.open(overdue[0])}>Bekijk</Button>} />);
  if (low.length)
    alerts.push(<AlertRow key="st" icon={RiArchiveLine} tone="warn" title={`${low.length} product${low.length === 1 ? "" : "en"} bijna op`} text={low.slice(0, 4).map((s) => `${s.name} (${s.qty})`).join(", ") + (low.length > 4 ? "…" : "")} action={<ButtonLink size="small" variant="secondary" href="#/voorraad">Voorraad</ButtonLink>} />);
  for (const { c, n } of bdays.slice(0, 3)) {
    const wa = waLink(c.phone, `Gefeliciteerd ${c.name.split(" ")[0]}! 🎉 Als cadeautje van ${d.settings.salonName}: `);
    alerts.push(<AlertRow key={"bd" + c.id} icon={RiCakeLine} tone="info" title={`${c.name} is ${n === 0 ? "vandaag" : n === 1 ? "morgen" : `over ${n} dagen`} jarig`} text="Een felicitatie of verjaardagskorting brengt klanten terug." action={wa ? <ButtonLink size="small" variant="secondary" leadingIcon={RiWhatsappLine} href={wa} target="_blank" rel="noreferrer">Feliciteer</ButtonLink> : undefined} />);
  }
  if (lapsed.length)
    alerts.push(<AlertRow key="lp" icon={RiUserHeartLine} tone="info" title={`${lapsed.length} klant${lapsed.length === 1 ? "" : "en"} al 6+ weken niet geweest`} text={lapsed.slice(0, 3).map((x) => `${x.c.name} (${x.away} d)`).join(", ") + " · geen nieuwe afspraak"} action={<ButtonLink size="small" variant="secondary" href="#/klanten">Klanten</ButtonLink>} />);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={`Goedendag${d.settings.ownerName ? `, ${d.settings.ownerName}` : ""}`}
        description={nlDate(t)}
        actions={
          <>
            <PeriodSwitch value={period} onChange={setPeriod} />
            <Button leadingIcon={RiAddLine} onClick={() => flow.create()}>Afspraak</Button>
          </>
        }
      />

      {setupOpen > 0 && (
        <Card title="Aan de slag" action={<span className="text-body-regular text-text-secondary">{setup.length - setupOpen} van {setup.length} klaar</span>}>
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-5">
            {setup.map((s) => (
              <li key={s.label}>
                <a href={s.href} className={cx("flex h-full items-center gap-2 rounded-xl border p-3 text-body-medium outline-none transition-colors duration-150 hover:bg-background-secondary-hover focus-visible:ring-2 focus-visible:ring-border-focus-ring", s.done ? "border-separator-border text-text-tertiary line-through" : "border-border-button-default text-text-primary")}>
                  {s.done ? <RiCheckboxCircleLine className="size-5 shrink-0 text-foreground-icon-tertiary" aria-hidden /> : <s.icon className="size-5 shrink-0 text-accent-500" aria-hidden />}
                  <span className="flex-1">{s.label}</span>
                  {!s.done && <RiArrowRightLine className="size-4 text-foreground-icon-tertiary" aria-hidden />}
                </a>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <StatCards variant="footer" stats={stats} />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card
          title="Vandaag"
          action={<span className="text-body-regular text-text-secondary">{todays.length} afspraken · {money0(todayExpected)}</span>}
        >
          {todays.length === 0 ? (
            <div className="flex flex-col items-start gap-3 py-4">
              <p className="text-body-regular text-text-secondary">Geen afspraken vandaag.</p>
              <Button size="small" variant="secondary" leadingIcon={RiAddLine} onClick={() => flow.create(t)}>Inplannen</Button>
            </div>
          ) : (
            <div className="flex flex-col gap-2">{todays.map((a) => <ApptCard key={a.id} a={a} onClick={() => flow.open(a)} />)}</div>
          )}
        </Card>
        <Card title="Aandacht nodig" className="xl:col-span-2">
          {alerts.length === 0 ? (
            <p className="py-4 text-body-regular text-text-secondary">Niets dringends. Alles is bij.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-separator-border">{alerts}</ul>
          )}
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <div className="rounded-3xl border border-border-button-default bg-background-primary-default p-1"><RevenueChartCard data={rev} title={`Omzet ${y}`} className="bg-transparent" /></div>
        <div className="rounded-3xl border border-border-button-default bg-background-primary-default p-1"><OrdersChartCard data={cnt} title={`Behandelingen ${y}`} className="bg-transparent" /></div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card title="Top behandelingen" action={<span className="text-caption-1-medium text-text-tertiary">{r.label}</span>}>
          <BarList rows={topSvc} format={money0} empty="Nog geen afgerekende behandelingen in deze periode." />
        </Card>
        <Card title="Waar komen boekingen vandaan" action={<span className="text-caption-1-medium text-text-tertiary">{r.label}</span>}>
          <BarList rows={channelRows} format={(n) => `${n}`} empty="Nog geen afspraken in deze periode." color="bg-chart-2" />
        </Card>
        <Card title="Cash of bank" action={<span className="text-caption-1-medium text-text-tertiary">{r.label}</span>}>
          <BarList
            rows={[{ label: "Cash", value: cur.cash }, { label: "Bankoverschrijving", value: cur.bank }].filter((x) => x.value > 0)}
            format={money}
            empty="Nog geen inkomsten in deze periode."
            color="bg-chart-4"
          />
        </Card>
      </div>
      {flow.node}
    </div>
  );
}
