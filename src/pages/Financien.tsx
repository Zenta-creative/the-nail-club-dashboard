import { useMemo, useState } from "react";
import {
  RiAddLine, RiArrowDownSLine, RiArrowLeftRightLine, RiArrowUpSLine, RiBankLine, RiDeleteBinLine, RiDownloadLine,
  RiEdit2Line, RiErrorWarningLine, RiFundsLine, RiScales3Line,
} from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { Modal, ModalBody, ModalFooter, ModalHeader } from "@/components/base/modal/modal";
import { Table, TableBody, TableCell, TableColumn, TableHeader, TableRow } from "@/components/base/table/table";
import { Chip } from "@/components/base/badges/chip";
import { toast } from "@/components/base/toast/toast";
import { cx } from "@/utils/cx";
import {
  balance, budgetKey, finance, moneySplit, downloadCsv, EXPENSE_CATEGORIES, PERSONAL_CATEGORIES, remove, uid, updateSettings, upsert, useData,
  type CashMove, type Data, type Expense, type PayMethod, type PersonalEntry,
} from "../lib/store";
import { fromISO, inRange, money, money0, MONTHS_SHORT, nlDate, nlDateShort, periodRange, toISO, today, type Period } from "../lib/format";
import { Card, DateInput, Empty, FormGrid, MethodChip, MoneyInput, PageHeader, Pick } from "../ui/kit";
import { PeriodSwitch, useConfirm } from "../ui/shared";
import { QuickAddModal, type Scope } from "../ui/QuickAdd";
import { ExpenseModal } from "./Kosten";
import { PersonalModal } from "./Prive";

/* -------------------------------------------------------------- boekingen */

type Row = {
  key: string;
  date: string;
  desc: string;
  scope: Scope;
  kind: "in" | "uit";
  cat: string;
  method: PayMethod;
  amount: number; // altijd positief
  expense?: Expense;
  personal?: PersonalEntry;
};

function allRows(d: Data): Row[] {
  return [
    ...d.sales.map((x): Row => ({ key: `s-${x.id}`, date: x.date, desc: x.description, scope: "zaak", kind: "in", cat: x.category, method: x.method, amount: x.amount })),
    ...d.expenses.map((x): Row => ({ key: `e-${x.id}`, date: x.date, desc: x.description, scope: "zaak", kind: "uit", cat: x.category, method: x.method, amount: x.amount, expense: x })),
    ...d.personal.map((x): Row => ({ key: `p-${x.id}`, date: x.date, desc: x.description, scope: "prive", kind: x.type === "inkomst" ? "in" : "uit", cat: x.type === "inkomst" ? "Inkomen" : x.category, method: x.method, amount: x.amount, personal: x })),
  ].sort((a, b) => b.date.localeCompare(a.date));
}

const sum = (rows: Row[]) => rows.reduce((t, r) => t + r.amount, 0);
const SCOPE_LABEL: Record<Scope, string> = { prive: "Privé", zaak: "Zaak" };

/* ----------------------------------------------------------------- modals */

function OpeningModal({ onClose }: { onClose: () => void }) {
  const d = useData();
  const ob = d.settings.openingBalance;
  const [date, setDate] = useState(ob?.date ?? periodRange("maand").from);
  const [cash, setCash] = useState(ob?.cash ?? 0);
  const [bank, setBank] = useState(ob?.bank ?? 0);
  return (
    <Modal isOpen onOpenChange={(o) => !o && onClose()}>
      <ModalHeader title="Beginsaldo" description="Wat er op deze datum, aan het begin van de dag, in de kas en op de bank stond. Alles wat je vanaf die dag boekt, telt het dashboard erbij op of trekt het eraf." />
      <ModalBody>
        <div className="flex flex-col gap-4">
          <DateInput label="Datum" value={date} onChange={setDate} />
          <FormGrid>
            <MoneyInput label="Kas (cash)" value={cash} onChange={setCash} />
            <MoneyInput label="Bank" value={bank} onChange={setBank} />
          </FormGrid>
          <p className="text-caption-1-medium text-text-tertiary">
            Zaak en privé samen: het geld dat je echt hebt. Klopt het saldo later niet met de kas of je bankapp, dan is er iets niet geboekt.
          </p>
        </div>
      </ModalBody>
      <ModalFooter>
        <Button variant="secondary" onClick={onClose}>Annuleren</Button>
        <Button disabled={!date} onClick={() => { updateSettings({ openingBalance: { date, cash, bank } }); toast.success("Beginsaldo opgeslagen"); onClose(); }}>Opslaan</Button>
      </ModalFooter>
    </Modal>
  );
}

function MoveModal({ onClose }: { onClose: () => void }) {
  const [m, setM] = useState<CashMove>({ id: uid(), date: today(), from: "cash", amount: 0, note: "" });
  return (
    <Modal isOpen onOpenChange={(o) => !o && onClose()}>
      <ModalHeader title="Kas ↔ bank" description="Geld storten op de bank of opnemen voor de kas. Het totaal blijft gelijk." />
      <ModalBody>
        <div className="flex flex-col gap-4">
          <FormGrid>
            <Pick label="Richting" value={m.from} onChange={(v) => setM({ ...m, from: v })} options={[{ id: "cash", label: "Kas → bank (storten)" }, { id: "bank", label: "Bank → kas (opnemen)" }]} />
            <MoneyInput label="Bedrag" value={m.amount} onChange={(v) => setM({ ...m, amount: v })} />
            <DateInput label="Datum" value={m.date} onChange={(v) => setM({ ...m, date: v })} />
          </FormGrid>
          <Input label="Notitie" placeholder="optioneel" value={m.note} onChange={(v) => setM({ ...m, note: v })} />
        </div>
      </ModalBody>
      <ModalFooter>
        <Button variant="secondary" onClick={onClose}>Annuleren</Button>
        <Button disabled={!(m.amount > 0)} onClick={() => { upsert("cashMoves", m); toast.success("Opgeslagen"); onClose(); }}>Opslaan</Button>
      </ModalFooter>
    </Modal>
  );
}

function BudgetModal({ onClose }: { onClose: () => void }) {
  const d = useData();
  const [b, setB] = useState<Record<string, number>>({ ...d.settings.budgets });
  const group = (scope: Scope, cats: readonly string[]) => (
    <div className="flex flex-col gap-3">
      <p className="text-headline-medium text-text-primary">{SCOPE_LABEL[scope]}</p>
      <FormGrid>
        {cats.map((c) => {
          const k = budgetKey(scope, c);
          return <MoneyInput key={k} label={c} value={b[k] ?? 0} onChange={(v) => setB({ ...b, [k]: v })} />;
        })}
      </FormGrid>
    </div>
  );
  return (
    <Modal isOpen onOpenChange={(o) => !o && onClose()}>
      <ModalHeader title="Budget per maand" description="Laat een categorie op 0 staan als je er geen budget voor wilt. Kom je erboven, dan zie je een waarschuwing." />
      <ModalBody>
        <div className="flex flex-col gap-6">
          {group("prive", PERSONAL_CATEGORIES)}
          {group("zaak", EXPENSE_CATEGORIES)}
        </div>
      </ModalBody>
      <ModalFooter>
        <Button variant="secondary" onClick={onClose}>Annuleren</Button>
        <Button
          onClick={() => {
            const clean = Object.fromEntries(Object.entries(b).filter(([, v]) => v > 0));
            updateSettings({ budgets: clean });
            toast.success("Budgetten opgeslagen");
            onClose();
          }}
        >
          Opslaan
        </Button>
      </ModalFooter>
    </Modal>
  );
}

/* ------------------------------------------------------------------- delen */

function Tile({ label, value, sub, tone }: { label: string; value: number; sub: string; tone?: "warn" }) {
  return (
    <div className="flex flex-col gap-1 rounded-3xl border border-border-button-default bg-background-primary-default p-5">
      <p className="text-body-medium text-text-secondary">{label}</p>
      <p className={cx("text-title-1-medium tabular-nums", tone === "warn" ? "text-text-error-primary" : "text-text-primary")}>{money(value)}</p>
      <p className="text-caption-1-medium text-text-tertiary">{sub}</p>
    </div>
  );
}

/** Inkomsten en uitgaven over de laatste 12 maanden. */
function YearChart({ rows }: { rows: Row[] }) {
  const months = useMemo(() => {
    const now = fromISO(today());
    return Array.from({ length: 12 }, (_, i) => {
      const first = new Date(now.getFullYear(), now.getMonth() - 11 + i, 1);
      const from = toISO(first);
      const to = toISO(new Date(first.getFullYear(), first.getMonth() + 1, 0));
      const inM = rows.filter((r) => inRange(r.date, from, to));
      return { label: MONTHS_SHORT[first.getMonth()], year: first.getFullYear(), in: sum(inM.filter((r) => r.kind === "in")), uit: sum(inM.filter((r) => r.kind === "uit")) };
    });
  }, [rows]);
  const max = Math.max(1, ...months.flatMap((m) => [m.in, m.uit]));
  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-4 text-caption-1-medium text-text-secondary">
        <span className="flex items-center gap-1.5"><span aria-hidden className="size-2.5 rounded-full bg-chart-1" />Inkomsten</span>
        <span className="flex items-center gap-1.5"><span aria-hidden className="size-2.5 rounded-full bg-chart-3" />Uitgaven (zaak + privé)</span>
      </div>
      <ul className="grid h-48 grid-cols-12 items-end gap-1 sm:gap-2">
        {months.map((m) => (
          <li key={`${m.year}-${m.label}`} className="flex h-full flex-col items-center justify-end gap-1" aria-label={`${m.label} ${m.year}: inkomsten ${money(m.in)}, uitgaven ${money(m.uit)}`} title={`${m.label} ${m.year}\nInkomsten ${money(m.in)}\nUitgaven ${money(m.uit)}`}>
            <div className="flex h-full w-full items-end justify-center gap-0.5">
              <span className="w-1/2 max-w-3 rounded-t bg-chart-1" style={{ height: `${(m.in / max) * 100}%` }} />
              <span className="w-1/2 max-w-3 rounded-t bg-chart-3" style={{ height: `${(m.uit / max) * 100}%` }} />
            </div>
            <span className="text-caption-1-medium text-text-tertiary">{m.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* -------------------------------------------------------------------- page */

export function Financien() {
  const d = useData();
  const [period, setPeriod] = useState<Period>("maand");
  const [modal, setModal] = useState<"opening" | "move" | "budget" | "add" | null>(null);
  const [editExp, setEditExp] = useState<Expense | null>(null);
  const [editPers, setEditPers] = useState<PersonalEntry | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [kind, setKind] = useState<"alles" | "in" | "zaak" | "prive">("alles");
  const [meth, setMeth] = useState<"alles" | PayMethod>("alles");
  const [shown, setShown] = useState(100);
  const { ask, dialog } = useConfirm();

  const r = periodRange(period);
  const isMonth = period === "maand" || period === "vorigemaand";
  const all = useMemo(() => allRows(d), [d]);
  const rows = all.filter((x) => inRange(x.date, r.from, r.to));
  const bal = balance(d);

  // Haar eigen deel: salaris (percentage van haar eigen klanten) + overige privé-inkomsten − privé-uitgaven.
  const f = finance(d, r.from, r.to);
  const split = moneySplit(d);
  const uitZaak = f.kosten;

  // Uitsplitsing per categorie, met budget (per maand).
  const budgets = d.settings.budgets ?? {};
  const cats = (scope: Scope, list: readonly string[]) =>
    list
      .map((c) => {
        const items = rows.filter((x) => x.kind === "uit" && x.scope === scope && x.cat === c);
        const byDesc = new Map<string, { desc: string; n: number; v: number }>();
        for (const it of items) {
          const k = it.desc.trim().toLowerCase();
          const cur = byDesc.get(k) ?? { desc: it.desc.trim(), n: 0, v: 0 };
          byDesc.set(k, { ...cur, n: cur.n + 1, v: cur.v + it.amount });
        }
        return { key: budgetKey(scope, c), scope, c, v: sum(items), n: items.length, budget: budgets[budgetKey(scope, c)] ?? 0, top: [...byDesc.values()].sort((a, b) => b.v - a.v) };
      })
      .filter((x) => x.v > 0 || (isMonth && x.budget > 0))
      .sort((a, b) => b.v - a.v);
  const catRows = [...cats("prive", PERSONAL_CATEGORIES), ...cats("zaak", EXPENSE_CATEGORIES)];
  const catMax = Math.max(1, ...catRows.map((x) => Math.max(x.v, isMonth ? x.budget : 0)));
  const over_ = isMonth ? catRows.filter((x) => x.budget > 0 && x.v > x.budget) : [];

  // Alle boekingen met filters.
  const ql = q.trim().toLowerCase();
  const list = rows.filter((x) =>
    (kind === "alles" || (kind === "in" ? x.kind === "in" : x.kind === "uit" && x.scope === kind)) &&
    (meth === "alles" || x.method === meth) &&
    (!ql || x.desc.toLowerCase().includes(ql) || x.cat.toLowerCase().includes(ql)),
  );
  const moves = (d.cashMoves ?? []).filter((m) => !bal || m.date >= bal.since).sort((a, b) => b.date.localeCompare(a.date));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Financiën"
        description={`Alles samen: zaak en privé, ${r.label}.`}
        actions={
          <>
            <PeriodSwitch value={period} onChange={(p) => { setPeriod(p); setShown(100); }} />
            <span className="max-lg:hidden"><Button leadingIcon={RiAddLine} onClick={() => setModal("add")}>Uitgave</Button></span>
          </>
        }
      />

      {/* Saldo */}
      <Card
        title="Saldo nu"
        action={
          <div className="flex flex-wrap gap-2">
            {bal && <Button size="small" variant="secondary" leadingIcon={RiArrowLeftRightLine} onClick={() => setModal("move")}>Kas ↔ bank</Button>}
            <Button size="small" variant="secondary" leadingIcon={RiEdit2Line} onClick={() => setModal("opening")}>{bal ? "Beginsaldo" : "Beginsaldo invullen"}</Button>
          </div>
        }
      >
        {!bal ? (
          <div className="flex flex-col gap-4">
            <Empty icon={RiBankLine} title="Nog geen beginsaldo" text="Vul in wat er in de kas en op de bank stond aan het begin van de maand. Daarna houdt het dashboard het saldo zelf bij." action={<Button onClick={() => setModal("opening")}>Beginsaldo invullen</Button>} />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Tile label="Uitgaven zaak" value={uitZaak} sub={`Kosten van de salon, ${r.label}`} />
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Tile label="Kas (cash)" value={bal.cash} sub="Tel de kas om te controleren" tone={bal.cash < 0 ? "warn" : undefined} />
              <Tile label="Bank" value={bal.bank} sub="Vergelijk met je bankapp" tone={bal.bank < 0 ? "warn" : undefined} />
              <Tile label="Totaal" value={bal.total} sub={`Sinds ${nlDate(bal.since)}, zaak en privé samen`} tone={bal.total < 0 ? "warn" : undefined} />
              <Tile label="Uitgaven zaak" value={uitZaak} sub={`Kosten van de salon, ${r.label}`} />
            </div>
            {moves.length > 0 && (
              <ul className="flex flex-col">
                {moves.slice(0, 5).map((m) => (
                  <li key={m.id} className="flex items-center justify-between gap-3 border-b border-separator-border py-2 last:border-b-0">
                    <span className="text-body-regular text-text-secondary">
                      {nlDateShort(m.date)} · {m.from === "cash" ? "Kas → bank" : "Bank → kas"}{m.note ? ` · ${m.note}` : ""}
                    </span>
                    <span className="flex items-center gap-2">
                      <span className="text-body-regular tabular-nums text-text-primary">{money(m.amount)}</span>
                      <Button size="small" variant="ghost" iconOnly leadingIcon={RiDeleteBinLine} aria-label="Verwijderen" onClick={() => ask({ title: "Verplaatsing verwijderen?", description: money(m.amount), onConfirm: () => remove("cashMoves", m.id) })} />
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </Card>

      {/* Periode */}
      <h2 className="brand-title -mb-2 text-[20px] leading-7">De zaak, {r.label}</h2>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Tile label="Omzet" value={f.omzet} sub="Alles in de kassa" />
        <Tile label="Winst" value={f.winst} sub="Omzet − kosten, vóór jouw salaris" tone={f.winst < 0 ? "warn" : undefined} />
        <Tile label="Naar jou" value={f.vanZaak} sub={f.opnames || f.inbreng ? `Salaris ${money0(f.salarisBetaald)} + opnames ${money0(f.opnames)} − inbreng ${money0(f.inbreng)}` : "Uitbetaald salaris"} />
        <Tile label="Over in de zaak" value={f.zaakOver} sub={`Winst − wat naar jou ging. Totaal sinds de start: ${money0(split.zaak)}`} tone={f.zaakOver < 0 ? "warn" : undefined} />
      </div>

      <h2 className="brand-title -mb-2 text-[20px] leading-7">Jij (privé), {r.label}</h2>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Tile label="Ontvangen van de zaak" value={f.vanZaak} sub={`Verdiend ${money0(f.verdiend)} (${d.settings.ownerPayPct}%) · nog uit te betalen ${money0(split.teBetalen)}`} />
        <Tile label="Overige privé-inkomsten" value={f.extraIn} sub="Extra inkomen buiten de zaak" />
        <Tile label="Uitgaven privé" value={f.priveUit} sub="Jouw eigen uitgaven" />
        <Tile label="Over" value={f.priveOver} sub="Ontvangen + extra inkomen − uitgaven" tone={f.priveOver < 0 ? "warn" : undefined} />
      </div>

      {over_.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-border-error-default bg-background-primary-default px-4 py-3">
          <RiErrorWarningLine className="size-5 shrink-0 text-foreground-icon-error" aria-hidden />
          <p className="flex-1 text-body-medium text-text-primary">
            Boven budget {r.label}: {over_.map((x) => `${x.c} (${money0(x.v)} van ${money0(x.budget)})`).join(", ")}.
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-5">
        <Card title="Per categorie" className="xl:col-span-2" action={<Button size="small" variant="secondary" leadingIcon={RiScales3Line} onClick={() => setModal("budget")}>Budgetten</Button>}>
          {catRows.length === 0 ? (
            <p className="text-body-regular text-text-secondary">Nog geen uitgaven {r.label}.</p>
          ) : (
            <ul className="flex flex-col gap-1">
              {catRows.map((x) => {
                const isOpen = open === x.key;
                const overB = isMonth && x.budget > 0 && x.v > x.budget;
                return (
                  <li key={x.key} className="flex flex-col">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpen(isOpen ? null : x.key)}
                      className="flex flex-col gap-1.5 rounded-xl px-2 py-2 text-start outline-none hover:bg-background-secondary-hover focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                    >
                      <span className="flex w-full items-center justify-between gap-3 text-body-regular">
                        <span className="flex min-w-0 items-center gap-2">
                          {isOpen ? <RiArrowUpSLine className="size-4 shrink-0 text-foreground-icon-tertiary" aria-hidden /> : <RiArrowDownSLine className="size-4 shrink-0 text-foreground-icon-tertiary" aria-hidden />}
                          <span className="truncate text-text-primary">{x.c}</span>
                          <Chip variant="caption" color="soft">{SCOPE_LABEL[x.scope]}</Chip>
                        </span>
                        <span className={cx("shrink-0 tabular-nums", overB ? "text-text-error-primary" : "text-text-secondary")}>
                          {money(x.v)}{isMonth && x.budget > 0 ? ` / ${money0(x.budget)}` : ""}
                        </span>
                      </span>
                      <span className="h-2 w-full overflow-hidden rounded-full bg-chart-track">
                        <span className={cx("block h-full rounded-full", overB ? "bg-foreground-icon-error" : "bg-chart-3")} style={{ width: `${(Math.min(x.v, catMax) / catMax) * 100}%` }} />
                      </span>
                    </button>
                    {isOpen && (
                      <ul className="mb-2 ms-8 flex flex-col">
                        {x.top.length === 0 ? (
                          <li className="py-1 text-caption-1-medium text-text-tertiary">Nog niets uitgegeven.</li>
                        ) : x.top.map((t) => (
                          <li key={t.desc} className="flex justify-between gap-3 py-1 text-caption-1-medium">
                            <span className="truncate text-text-secondary">{t.desc}{t.n > 1 ? ` · ${t.n}×` : ""}</span>
                            <span className="tabular-nums text-text-primary">{money(t.v)}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {!isMonth && <p className="mt-3 text-caption-1-medium text-text-tertiary">Budgetten zijn per maand: kies Deze maand of Vorige maand om ze te zien.</p>}
        </Card>

        <Card title="Laatste 12 maanden" className="xl:col-span-3">
          <YearChart rows={all} />
        </Card>
      </div>

      <Card
        title="Alle boekingen"
        action={
          <Button
            size="small" variant="secondary" leadingIcon={RiDownloadLine} disabled={list.length === 0}
            onClick={() => downloadCsv(`financien-${r.from}-${r.to}.csv`, [
              ["Datum", "Zaak/privé", "In/uit", "Categorie", "Omschrijving", "Methode", "Bedrag (SRD)"],
              ...list.map((x) => [x.date, SCOPE_LABEL[x.scope], x.kind === "in" ? "in" : "uit", x.cat, x.desc, x.method, x.kind === "in" ? x.amount : -x.amount]),
            ])}
          >
            Exporteren
          </Button>
        }
      >
        <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Input label="Zoeken" placeholder="bv. sap" value={q} onChange={(v) => { setQ(v); setShown(100); }} />
          <Pick label="Soort" value={kind} onChange={(v) => { setKind(v); setShown(100); }} options={[{ id: "alles", label: "Alles" }, { id: "in", label: "Inkomsten" }, { id: "prive", label: "Uitgaven privé" }, { id: "zaak", label: "Uitgaven zaak" }]} />
          <Pick label="Betaald met" value={meth} onChange={(v) => { setMeth(v); setShown(100); }} options={[{ id: "alles", label: "Cash en bank" }, { id: "cash", label: "Cash" }, { id: "bank", label: "Bank" }]} />
        </div>
        {list.length === 0 ? (
          <Empty icon={RiFundsLine} title="Niets gevonden" text={rows.length === 0 ? `Nog geen boekingen ${r.label}.` : "Pas het zoeken of de filters aan."} />
        ) : (
          <>
            <p className="mb-2 text-caption-1-medium text-text-tertiary">
              {list.length} boeking{list.length === 1 ? "" : "en"} · in {money(sum(list.filter((x) => x.kind === "in")))} · uit {money(sum(list.filter((x) => x.kind === "uit")))}
            </p>
            <Table aria-label="Alle boekingen">
              <TableHeader>
                <TableColumn id="date" isRowHeader>Datum</TableColumn>
                <TableColumn id="desc">Omschrijving</TableColumn>
                <TableColumn id="cat" className="max-sm:hidden">Categorie</TableColumn>
                <TableColumn id="m" className="max-sm:hidden">Methode</TableColumn>
                <TableColumn id="amt">Bedrag</TableColumn>
                <TableColumn id="act"> </TableColumn>
              </TableHeader>
              <TableBody>
                {list.slice(0, shown).map((x) => (
                  <TableRow key={x.key} id={x.key}>
                    <TableCell><span className="sm:hidden">{nlDateShort(x.date)}</span><span className="max-sm:hidden">{nlDate(x.date)}</span></TableCell>
                    <TableCell><span className="flex items-center gap-2">{x.desc}<Chip variant="caption" color="soft">{SCOPE_LABEL[x.scope]}</Chip></span></TableCell>
                    <TableCell className="max-sm:hidden">{x.cat}</TableCell>
                    <TableCell className="max-sm:hidden"><MethodChip method={x.method} /></TableCell>
                    <TableCell className={cx("whitespace-nowrap tabular-nums", x.kind === "in" ? "text-text-primary" : "text-text-secondary")}>{x.kind === "in" ? "+" : "−"} {money(x.amount)}</TableCell>
                    <TableCell>
                      {(x.expense || x.personal) && (
                        <div className="flex justify-end gap-1">
                          <Button size="small" variant="ghost" iconOnly leadingIcon={RiEdit2Line} aria-label="Bewerken" onClick={() => (x.expense ? setEditExp(x.expense) : setEditPers(x.personal!))} />
                          <Button
                            size="small" variant="ghost" iconOnly leadingIcon={RiDeleteBinLine} aria-label="Verwijderen"
                            onClick={() => ask({ title: "Boeking verwijderen?", description: `${x.desc} · ${money(x.amount)}`, onConfirm: () => (x.expense ? remove("expenses", x.expense.id) : remove("personal", x.personal!.id)) })}
                          />
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {list.length > shown && (
              <div className="mt-4 flex justify-center">
                <Button variant="secondary" onClick={() => setShown((n) => n + 100)}>Meer tonen ({list.length - shown} over)</Button>
              </div>
            )}
            <p className="mt-3 text-caption-1-medium text-text-tertiary">Kassaregels pas je aan bij Kassa. Salaris en opnames staan bij Salaris &amp; privé: dat is geld tussen zaak en privé, geen uitgave.</p>
          </>
        )}
      </Card>

      {modal === "opening" && <OpeningModal onClose={() => setModal(null)} />}
      {modal === "move" && <MoveModal onClose={() => setModal(null)} />}
      {modal === "budget" && <BudgetModal onClose={() => setModal(null)} />}
      {modal === "add" && <QuickAddModal onClose={() => setModal(null)} />}
      {editExp && <ExpenseModal item={editExp} onClose={() => setEditExp(null)} />}
      {editPers && <PersonalModal item={editPers} type={editPers.type} onClose={() => setEditPers(null)} />}
      {dialog}
    </div>
  );
}
