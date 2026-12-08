import { useState } from "react";
import {
  RiAddLine, RiArrowLeftRightLine, RiDeleteBinLine, RiEdit2Line, RiErrorWarningLine,
  RiSettings4Line, RiWallet3Line,
} from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { Modal, ModalBody, ModalFooter, ModalHeader } from "@/components/base/modal/modal";
import { Table, TableBody, TableCell, TableColumn, TableHeader, TableRow } from "@/components/base/table/table";
import { toast } from "@/components/base/toast/toast";
import {
  finance, moneySplit, ownerPayBase, PERSONAL_CATEGORIES, remove, uid, updateSettings, upsert, useData,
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
  return (
    <Modal isOpen onOpenChange={(o) => !o && onClose()}>
      <ModalHeader title="Salaris instellen" description="Je salaris bouwt op per afgerekende klant. Toeslagen en productverkoop blijven in de zaak." />
      <ModalBody>
        <div className="flex flex-col gap-4">
          <NumInput label="Percentage van de behandelprijs (%)" value={pctV} min={0} max={100} step={5} onChange={setPct} />
        </div>
      </ModalBody>
      <ModalFooter>
        <Button variant="secondary" onClick={onClose}>Annuleren</Button>
        <Button onClick={() => { updateSettings({ ownerPayPct: pctV }); toast.success("Salarisregel opgeslagen"); onClose(); }}>Opslaan</Button>
      </ModalFooter>
    </Modal>
  );
}

/* -------------------------------------------------------------------- page */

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
  const [transfer, setTransfer] = useState<{ item: Transfer | null; kind: TransferKind } | null>(null);
  const [entry, setEntry] = useState<{ item: PersonalEntry | null; type: PersonalEntry["type"] } | null>(null);
  const [rule, setRule] = useState(false);
  const { ask, dialog } = useConfirm();
  const r = periodRange(period);
  const split = moneySplit(d);
  const pay = ownerPayBase(d, r.from, r.to);
  const f = finance(d, r.from, r.to);
  const transfers = d.transfers.filter((t) => inRange(t.date, r.from, r.to));
  const extraIn = d.personal.filter((x) => x.type === "inkomst" && inRange(x.date, r.from, r.to));

  // Geld tussen zaak en privé: boekingen plus extra inkomen (komt alleen bij privé).
  const moneyRows = [
    ...transfers.map((t) => ({ key: t.id, date: t.date, label: KIND_LABEL[t.kind], note: t.note, method: t.method, plus: t.kind === "inbreng", amount: t.amount, edit: () => setTransfer({ item: t, kind: t.kind }), del: () => ask({ title: "Boeking verwijderen?", description: `${KIND_LABEL[t.kind]} · ${money(t.amount)}`, onConfirm: () => remove("transfers", t.id) }) })),
    ...extraIn.map((x) => ({ key: x.id, date: x.date, label: "Extra inkomen", note: x.description, method: x.method, plus: true, amount: x.amount, edit: () => setEntry({ item: x, type: x.type }), del: () => ask({ title: "Verwijderen?", description: `${x.description} · ${money(x.amount)}`, onConfirm: () => remove("personal", x.id) }) })),
  ].sort((a, b) => b.date.localeCompare(a.date));

  const short = split.teBetalen > 0 && split.zaak < split.teBetalen;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Salaris & privé"
        description={`Jouw salaris: ${d.settings.ownerPayPct}% van de behandelprijs van je klanten.`}
        actions={<PeriodSwitch value={period} onChange={setPeriod} />}
      />

      {short && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-border-error-default bg-background-primary-default px-4 py-3">
          <RiErrorWarningLine className="size-5 shrink-0 text-foreground-icon-error" aria-hidden />
          <p className="flex-1 text-body-medium text-text-primary">
            De zaak heeft nu {money(split.zaak)} over, je salaris nog uit te betalen is {money(split.teBetalen)}. Betaal niet meer uit dan er is.
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        <Card title={`Salaris ${r.label}`} className="lg:col-span-2" action={<Button size="small" variant="secondary" leadingIcon={RiSettings4Line} onClick={() => setRule(true)}>Instellen</Button>}>
          <dl className="flex flex-col">
            <Line label={`Jouw deel (${d.settings.ownerPayPct}%)`} value={money(pay.accrued)} strong />
            <Line label="Uitbetaald" value={money(f.salarisBetaald)} />
            <Line label="Nog uit te betalen (totaal)" value={money(split.teBetalen)} />
          </dl>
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
            <Empty icon={RiArrowLeftRightLine} title={`Niets geboekt ${r.label}`} text="Salaris, opnames, inbreng en extra inkomen komen hier te staan." />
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

      {transfer && <TransferModal item={transfer.item} kind={transfer.kind} suggested={transfer.kind === "salaris" && !transfer.item ? split.teBetalen : undefined} onClose={() => setTransfer(null)} />}
      {entry && <PersonalModal item={entry.item} type={entry.type} onClose={() => setEntry(null)} />}
      {rule && <PayRuleModal onClose={() => setRule(false)} />}
      {dialog}
    </div>
  );
}
