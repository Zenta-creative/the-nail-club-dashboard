import { useState } from "react";
import {
  RiAddLine, RiArrowLeftRightLine, RiDeleteBinLine, RiDownloadLine, RiEdit2Line, RiErrorWarningLine,
  RiSettings4Line, RiWallet3Line,
} from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { Modal, ModalBody, ModalFooter, ModalHeader } from "@/components/base/modal/modal";
import { SegmentedControl, SegmentedControlItem } from "@/components/base/segmented-control/segmented-control";
import { Table, TableBody, TableCell, TableColumn, TableHeader, TableRow } from "@/components/base/table/table";
import { Chip } from "@/components/base/badges/chip";
import { toast } from "@/components/base/toast/toast";
import {
  downloadCsv, moneySplit, ownerPayBase, PERSONAL_CATEGORIES, remove, uid, updateSettings, upsert, useData,
  type PersonalEntry, type Transfer, type TransferKind,
} from "../lib/store";
import { inRange, money, nlDate, periodRange, today, type Period } from "../lib/format";
import { Card, DateInput, Empty, FormGrid, MethodChip, MoneyInput, NumInput, PageHeader, Pick } from "../ui/kit";
import { PeriodSwitch, useConfirm } from "../ui/shared";

const KIND_LABEL: Record<TransferKind, string> = {
  salaris: "Salaris uitbetaald",
  opname: "Opname voor privé",
  inbreng: "Privégeld in de zaak",
};

/* ------------------------------------------------------------------ modals */

function TransferModal({ item, kind, suggested, onClose }: { item: Transfer | null; kind: TransferKind; suggested?: number; onClose: () => void }) {
  const [t, setT] = useState<Transfer>(item ?? { id: uid(), date: today(), kind, amount: suggested ?? 0, method: "bank", note: "" });
  const titles: Record<TransferKind, [string, string]> = {
    salaris: ["Salaris uitbetalen", "Van de zaak naar jou. Bij een eenmanszaak is dit een privé-opname: de winst blijft gelijk, het geld in de zaak wordt minder."],
    opname: ["Opname voor privé", "Geld uit de kas of van de rekening voor iets privé, buiten je salaris om. Zo blijft zichtbaar wat van de zaak is."],
    inbreng: ["Privégeld in de zaak", "Jij legt eigen geld in de zaak, bijvoorbeeld om een rustige maand op te vangen."],
  };
  return (
    <Modal isOpen onOpenChange={(o) => !o && onClose()}>
      <ModalHeader title={item ? "Boeking bewerken" : titles[t.kind][0]} description={titles[t.kind][1]} />
      <ModalBody>
        <div className="flex flex-col gap-4">
          <FormGrid>
            <DateInput label="Datum" value={t.date} onChange={(v) => setT({ ...t, date: v })} />
            <MoneyInput label="Bedrag" value={t.amount} onChange={(v) => setT({ ...t, amount: v })} hint={suggested ? `Nog uit te betalen: ${money(suggested)}` : undefined} />
            <Pick label="Soort" value={t.kind} onChange={(v) => setT({ ...t, kind: v })} options={(Object.keys(KIND_LABEL) as TransferKind[]).map((k) => ({ id: k, label: KIND_LABEL[k] }))} />
            <Pick label="Via" value={t.method} onChange={(v) => setT({ ...t, method: v })} options={[{ id: "bank", label: "Bank" }, { id: "cash", label: "Cash" }]} />
          </FormGrid>
          <Input label="Notitie" placeholder="bv. salaris week 49" value={t.note} onChange={(v) => setT({ ...t, note: v })} />
        </div>
      </ModalBody>
      <ModalFooter>
        <Button variant="secondary" onClick={onClose}>Annuleren</Button>
        <Button disabled={!(t.amount > 0)} onClick={() => { upsert("transfers", t); toast.success("Opgeslagen", { description: `${KIND_LABEL[t.kind]} · ${money(t.amount)}` }); onClose(); }}>Opslaan</Button>
      </ModalFooter>
    </Modal>
  );
}

export function PersonalModal({ item, type, onClose }: { item: PersonalEntry | null; type: PersonalEntry["type"]; onClose: () => void }) {
  const [e, setE] = useState<PersonalEntry>(
    item ?? { id: uid(), date: today(), type, category: type === "inkomst" ? "Inkomen" : "Boodschappen", description: "", amount: 0, method: "bank" },
  );
  return (
    <Modal isOpen onOpenChange={(o) => !o && onClose()}>
      <ModalHeader
        title={item ? "Bewerken" : e.type === "uitgave" ? "Privé-uitgave" : "Extra inkomen"}
        description={e.type === "uitgave" ? "Alleen jouw eigen uitgaven. Zaakkosten horen bij Kosten." : "Geld dat jij ontvangt buiten de zaak om, bijvoorbeeld een gift of een bijverdienste. Het komt bij je privé en bij het saldo; de zaak blijft gelijk. Je salaris uit de zaak hoef je hier niet in te vullen."}
      />
      <ModalBody>
        <div className="flex flex-col gap-4">
          <Input label="Omschrijving" value={e.description} onChange={(v) => setE({ ...e, description: v })} autoFocus />
          <FormGrid>
            <DateInput label="Datum" value={e.date} onChange={(v) => setE({ ...e, date: v })} />
            <MoneyInput label="Bedrag" value={e.amount} onChange={(v) => setE({ ...e, amount: v })} />
            {e.type === "uitgave" && (
              <Pick label="Categorie" value={e.category} onChange={(v) => setE({ ...e, category: v })} options={PERSONAL_CATEGORIES.map((c) => ({ id: c, label: c }))} />
            )}
            <Pick label="Via" value={e.method} onChange={(v) => setE({ ...e, method: v })} options={[{ id: "bank", label: "Bank" }, { id: "cash", label: "Cash" }]} />
          </FormGrid>
        </div>
      </ModalBody>
      <ModalFooter>
        <Button variant="secondary" onClick={onClose}>Annuleren</Button>
        <Button disabled={!(e.amount > 0)} onClick={() => { upsert("personal", { ...e, description: e.description.trim() || e.category }); toast.success("Opgeslagen"); onClose(); }}>Opslaan</Button>
      </ModalFooter>
    </Modal>
  );
}

function PayRuleModal({ onClose }: { onClose: () => void }) {
  const d = useData();
  const [pctV, setPct] = useState(d.settings.ownerPayPct);
  const [staffId, setStaffId] = useState(d.settings.ownerStaffId);
  return (
    <Modal isOpen onOpenChange={(o) => !o && onClose()}>
      <ModalHeader title="Salaris instellen" description="Je salaris bouwt op per afgerekende klant die jij zelf behandelt. Toeslagen en productverkoop blijven in de zaak." />
      <ModalBody>
        <div className="flex flex-col gap-4">
          <NumInput label="Percentage van de behandelprijs (%)" value={pctV} min={0} max={100} step={5} onChange={setPct} />
          <Pick label="Dat ben ik (medewerker)" value={staffId} onChange={setStaffId} options={d.staff.map((s) => ({ id: s.id, label: s.name }))} />
        </div>
      </ModalBody>
      <ModalFooter>
        <Button variant="secondary" onClick={onClose}>Annuleren</Button>
        <Button onClick={() => { updateSettings({ ownerPayPct: pctV, ownerStaffId: staffId }); toast.success("Salarisregel opgeslagen"); onClose(); }}>Opslaan</Button>
      </ModalFooter>
    </Modal>
  );
}

/* -------------------------------------------------------------------- page */

function Tile({ label, value, sub, tone }: { label: string; value: number; sub: string; tone?: "warn" }) {
  return (
    <div className="flex flex-col gap-1 rounded-3xl border border-border-button-default bg-background-primary-default p-5">
      <p className="text-body-medium text-text-secondary">{label}</p>
      <p className={tone === "warn" ? "text-title-1-medium text-text-error-primary tabular-nums" : "text-title-1-medium text-text-primary tabular-nums"}>{money(value)}</p>
      <p className="text-caption-1-medium text-text-tertiary">{sub}</p>
    </div>
  );
}

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-separator-border py-2 last:border-b-0">
      <dt className={strong ? "text-body-medium text-text-primary" : "text-body-regular text-text-secondary"}>{label}</dt>
      <dd className={strong ? "text-body-medium tabular-nums text-brand-gold-strong" : "text-body-regular tabular-nums text-text-primary"}>{value}</dd>
    </div>
  );
}

export function Prive() {
  const d = useData();
  const [period, setPeriod] = useState<Period>("maand");
  const [view, setView] = useState<"salaris" | "budget">("salaris");
  const [transfer, setTransfer] = useState<{ item: Transfer | null; kind: TransferKind } | null>(null);
  const [entry, setEntry] = useState<{ item: PersonalEntry | null; type: PersonalEntry["type"] } | null>(null);
  const [rule, setRule] = useState(false);
  const { ask, dialog } = useConfirm();
  const r = periodRange(period);
  const split = moneySplit(d);
  const pay = ownerPayBase(d, r.from, r.to);
  const me = d.staff.find((s) => s.id === d.settings.ownerStaffId);

  const omzet = d.sales.filter((x) => inRange(x.date, r.from, r.to)).reduce((t, x) => t + x.amount, 0);
  const kosten = d.expenses.filter((x) => inRange(x.date, r.from, r.to)).reduce((t, x) => t + x.amount, 0);
  const winst = omzet - kosten;
  const transfers = d.transfers.filter((t) => inRange(t.date, r.from, r.to)).sort((a, b) => b.date.localeCompare(a.date));
  const paidInPeriod = transfers.filter((t) => t.kind === "salaris").reduce((t, x) => t + x.amount, 0);

  // Privébudget: salaris en opnames tellen als inkomen, inbreng als uitgave naar de zaak.
  const personal = d.personal.filter((x) => inRange(x.date, r.from, r.to));
  const fromBusiness = transfers.filter((t) => t.kind !== "inbreng").reduce((t, x) => t + x.amount, 0);
  const toBusiness = transfers.filter((t) => t.kind === "inbreng").reduce((t, x) => t + x.amount, 0);
  const privIn = fromBusiness + personal.filter((x) => x.type === "inkomst").reduce((t, x) => t + x.amount, 0);
  const privOut = toBusiness + personal.filter((x) => x.type === "uitgave").reduce((t, x) => t + x.amount, 0);
  const byCat = PERSONAL_CATEGORIES.map((c) => ({ c, v: personal.filter((x) => x.type === "uitgave" && x.category === c).reduce((t, x) => t + x.amount, 0) }))
    .filter((x) => x.v > 0)
    .sort((a, b) => b.v - a.v);
  const budgetRows = [
    ...personal.map((x) => ({ key: x.id, date: x.date, desc: x.description, cat: x.type === "inkomst" ? "Inkomen" : x.category, method: x.method, amount: x.type === "inkomst" ? x.amount : -x.amount, edit: () => setEntry({ item: x, type: x.type }), del: () => ask({ title: "Verwijderen?", description: `${x.description} · ${money(x.amount)}`, onConfirm: () => remove("personal", x.id) }) })),
    ...transfers.map((t) => ({ key: t.id, date: t.date, desc: t.note || KIND_LABEL[t.kind], cat: t.kind === "inbreng" ? "Naar de zaak" : "Uit de zaak", method: t.method, amount: t.kind === "inbreng" ? -t.amount : t.amount, edit: null, del: null })),
  ].sort((a, b) => b.date.localeCompare(a.date));

  // Kaart "Geld tussen zaak en privé": boekingen plus extra inkomen (komt alleen bij privé).
  const extraIn = personal.filter((x) => x.type === "inkomst");
  const moneyRows = [
    ...transfers.map((t) => ({ key: t.id, date: t.date, label: KIND_LABEL[t.kind], note: t.note, method: t.method, plus: t.kind === "inbreng", amount: t.amount, edit: () => setTransfer({ item: t, kind: t.kind }), del: () => ask({ title: "Boeking verwijderen?", description: `${KIND_LABEL[t.kind]} · ${money(t.amount)}`, onConfirm: () => remove("transfers", t.id) }) })),
    ...extraIn.map((x) => ({ key: x.id, date: x.date, label: "Extra inkomen", note: x.description, method: x.method, plus: true, amount: x.amount, edit: () => setEntry({ item: x, type: x.type }), del: () => ask({ title: "Verwijderen?", description: `${x.description} · ${money(x.amount)}`, onConfirm: () => remove("personal", x.id) }) })),
  ].sort((a, b) => b.date.localeCompare(a.date));

  const short = split.teBetalen > 0 && split.zaak < split.teBetalen;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Salaris & privé"
        description={`Zaak en privé apart, ook al loopt alles via één rekening. Jouw salaris: ${d.settings.ownerPayPct}% van de behandelprijs van je eigen klanten.`}
        actions={
          <>
            <SegmentedControl aria-label="Onderdeel" selectedKeys={[view]} onSelectionChange={(k) => { const v = [...k][0]; if (v) setView(v as "salaris" | "budget"); }}>
              <SegmentedControlItem id="salaris">Salaris</SegmentedControlItem>
              <SegmentedControlItem id="budget">Privébudget</SegmentedControlItem>
            </SegmentedControl>
            <PeriodSwitch value={period} onChange={setPeriod} />
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Tile label="Geld van de zaak" value={split.zaak} sub="Kassa − kosten − opnames + inbreng, sinds de start" tone={split.zaak < 0 ? "warn" : undefined} />
        <Tile label="Geld van jou (privé)" value={split.prive} sub="Opnames + privé-inkomen − privé-uitgaven" />
        <Tile label="Salaris nog uit te betalen" value={split.teBetalen} sub={`Opgebouwd ${money(split.opgebouwd)} · uitbetaald ${money(split.salarisBetaald)}`} />
      </div>

      {short && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-border-error-default bg-background-primary-default px-4 py-3">
          <RiErrorWarningLine className="size-5 shrink-0 text-foreground-icon-error" aria-hidden />
          <p className="flex-1 text-body-medium text-text-primary">
            De zaak heeft nu {money(split.zaak)} over, je opgebouwde salaris is {money(split.teBetalen)}. Betaal niet meer uit dan er is, anders komen huur en inkoop in de knel.
          </p>
        </div>
      )}

      {view === "salaris" ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
          <Card title={`Salaris ${r.label}`} className="lg:col-span-2" action={<Button size="small" variant="secondary" leadingIcon={RiSettings4Line} onClick={() => setRule(true)}>Instellen</Button>}>
            <dl className="flex flex-col">
              <Line label={`Behandelprijs eigen klanten (${pay.count}×${me ? `, ${me.name}` : ""})`} value={money(pay.base)} />
              <Line label={`Jouw deel (${d.settings.ownerPayPct}%)`} value={money(pay.accrued)} strong />
              <Line label="Uitbetaald in deze periode" value={money(paidInPeriod)} />
              <Line label="Winst van de zaak (omzet − kosten)" value={money(winst)} />
              <Line label="Na jouw salaris blijft in de zaak" value={money(winst - pay.accrued)} />
            </dl>
            <p className="mt-4 text-caption-1-medium text-text-tertiary">
              Eenmanszaak: je salaris is een privé-opname, geen kostenpost. De winst blijft daardoor gelijk; daarover gaat de inkomstenbelasting. Boek je eigen salaris dus niet bij Kosten.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button leadingIcon={RiWallet3Line} disabled={split.teBetalen <= 0} onClick={() => setTransfer({ item: null, kind: "salaris" })}>Salaris uitbetalen</Button>
            </div>
          </Card>

          <Card
            title="Geld tussen zaak en privé"
            className="lg:col-span-3"
            action={
              <div className="flex flex-wrap gap-2">
                <Button size="small" variant="secondary" leadingIcon={RiArrowLeftRightLine} onClick={() => setTransfer({ item: null, kind: "opname" })}>Opname</Button>
                <Button size="small" variant="secondary" leadingIcon={RiAddLine} onClick={() => setTransfer({ item: null, kind: "inbreng" })}>Inbreng</Button>
                <Button size="small" variant="secondary" leadingIcon={RiAddLine} onClick={() => setEntry({ item: null, type: "inkomst" })}>Extra inkomen</Button>
              </div>
            }
          >
            {moneyRows.length === 0 ? (
              <Empty icon={RiArrowLeftRightLine} title={`Niets geboekt ${r.label}`} text="Betaal je jezelf uit, of pak je iets uit de kas voor privé? Boek het hier, dan blijft zaak en privé gescheiden." />
            ) : (
              <Table aria-label="Geld tussen zaak en privé">
                <TableHeader>
                  <TableColumn id="date" isRowHeader>Datum</TableColumn>
                  <TableColumn id="kind">Soort</TableColumn>
                  <TableColumn id="m">Via</TableColumn>
                  <TableColumn id="amt">Bedrag</TableColumn>
                  <TableColumn id="act"> </TableColumn>
                </TableHeader>
                <TableBody>
                  {moneyRows.map((t) => (
                    <TableRow key={t.key} id={t.key}>
                      <TableCell>{nlDate(t.date)}</TableCell>
                      <TableCell><span className="flex flex-col"><span>{t.label}</span>{t.note && <span className="text-caption-1-medium text-text-tertiary">{t.note}</span>}</span></TableCell>
                      <TableCell><MethodChip method={t.method} /></TableCell>
                      <TableCell className="whitespace-nowrap tabular-nums">{t.plus ? "+" : "−"} {money(t.amount)}</TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-1">
                          <Button size="small" variant="ghost" iconOnly leadingIcon={RiEdit2Line} aria-label="Bewerken" onClick={t.edit} />
                          <Button size="small" variant="ghost" iconOnly leadingIcon={RiDeleteBinLine} aria-label="Verwijderen" onClick={t.del} />
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Card>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Tile label={`Inkomen ${r.label}`} value={privIn} sub="Salaris, opnames en ander inkomen" />
            <Tile label={`Uitgaven ${r.label}`} value={privOut} sub="Privé-uitgaven en geld naar de zaak" />
            <Tile label="Over" value={privIn - privOut} sub="Inkomen − uitgaven" tone={privIn - privOut < 0 ? "warn" : undefined} />
          </div>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <Card title="Per categorie">
              {byCat.length === 0 ? (
                <p className="text-body-regular text-text-secondary">Nog geen privé-uitgaven in deze periode.</p>
              ) : (
                <ul className="flex flex-col gap-3">
                  {byCat.map(({ c, v }) => (
                    <li key={c} className="flex flex-col gap-1.5">
                      <span className="flex justify-between text-body-regular"><span className="text-text-primary">{c}</span><span className="text-text-secondary tabular-nums">{money(v)}</span></span>
                      <span className="h-2 w-full overflow-hidden rounded-full bg-chart-track"><span className="block h-full rounded-full bg-chart-3" style={{ width: `${(v / byCat[0].v) * 100}%` }} /></span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <Card
              title="Privé"
              className="lg:col-span-2"
              action={
                <div className="flex flex-wrap gap-2">
                  <Button size="small" variant="secondary" leadingIcon={RiDownloadLine} disabled={budgetRows.length === 0} onClick={() => downloadCsv(`prive-${r.from}-${r.to}.csv`, [["Datum", "Omschrijving", "Categorie", "Methode", "Bedrag (SRD)"], ...budgetRows.map((x) => [x.date, x.desc, x.cat, x.method, x.amount])])}>Exporteren</Button>
                  <Button size="small" variant="secondary" leadingIcon={RiAddLine} onClick={() => setEntry({ item: null, type: "inkomst" })}>Inkomst</Button>
                  <Button size="small" leadingIcon={RiAddLine} onClick={() => setEntry({ item: null, type: "uitgave" })}>Uitgave</Button>
                </div>
              }
            >
              {budgetRows.length === 0 ? (
                <Empty icon={RiWallet3Line} title={`Niets ${r.label}`} text="Houd je eigen uitgaven hier bij: wonen, boodschappen, vervoer. Je salaris uit de zaak komt er vanzelf bij." />
              ) : (
                <Table aria-label="Privébudget">
                  <TableHeader>
                    <TableColumn id="date" isRowHeader>Datum</TableColumn>
                    <TableColumn id="desc">Omschrijving</TableColumn>
                    <TableColumn id="cat">Categorie</TableColumn>
                    <TableColumn id="amt">Bedrag</TableColumn>
                    <TableColumn id="act"> </TableColumn>
                  </TableHeader>
                  <TableBody>
                    {budgetRows.map((x) => (
                      <TableRow key={x.key} id={x.key}>
                        <TableCell>{nlDate(x.date)}</TableCell>
                        <TableCell>{x.desc}</TableCell>
                        <TableCell>{x.edit ? x.cat : <Chip variant="caption" color="soft">{x.cat}</Chip>}</TableCell>
                        <TableCell className="whitespace-nowrap tabular-nums">{x.amount >= 0 ? "+" : "−"} {money(Math.abs(x.amount))}</TableCell>
                        <TableCell>
                          {x.edit && x.del && (
                            <div className="flex justify-end gap-1">
                              <Button size="small" variant="ghost" iconOnly leadingIcon={RiEdit2Line} aria-label="Bewerken" onClick={x.edit} />
                              <Button size="small" variant="ghost" iconOnly leadingIcon={RiDeleteBinLine} aria-label="Verwijderen" onClick={x.del} />
                            </div>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </Card>
          </div>
        </>
      )}

      {transfer && <TransferModal item={transfer.item} kind={transfer.kind} suggested={transfer.kind === "salaris" && !transfer.item ? split.teBetalen : undefined} onClose={() => setTransfer(null)} />}
      {entry && <PersonalModal item={entry.item} type={entry.type} onClose={() => setEntry(null)} />}
      {rule && <PayRuleModal onClose={() => setRule(false)} />}
      {dialog}
    </div>
  );
}
