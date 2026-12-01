import { useState } from "react";
import { RiAddLine, RiDeleteBinLine, RiDownloadLine, RiEdit2Line, RiFileCopyLine, RiReceiptLine } from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { Modal, ModalBody, ModalFooter, ModalHeader } from "@/components/base/modal/modal";
import { Table, TableBody, TableCell, TableColumn, TableHeader, TableRow } from "@/components/base/table/table";
import { Chip } from "@/components/base/badges/chip";
import { toast } from "@/components/base/toast/toast";
import { downloadCsv, EXPENSE_CATEGORIES, remove, uid, update, upsert, useData, type Expense } from "../lib/store";
import { inRange, money, nlDate, nlDateShort, periodRange, today, type Period } from "../lib/format";
import { Card, DateInput, Empty, FormGrid, MethodChip, MoneyInput, PageHeader, Pick, Toggle } from "../ui/kit";
import { PeriodSwitch, useConfirm } from "../ui/shared";

export function ExpenseModal({ item, preset, onClose }: { item: Expense | null; preset?: Partial<Expense>; onClose: () => void }) {
  const [e, setE] = useState<Expense>(
    item ?? { id: uid(), date: today(), category: "Producten & materiaal", description: "", amount: 0, method: "cash", fixed: false, ...preset },
  );
  const valid = e.amount > 0;
  return (
    <Modal isOpen onOpenChange={(o) => !o && onClose()}>
      <ModalHeader title={item ? "Kosten bewerken" : "Kosten toevoegen"} description="Bewaar het bonnetje: maak er een foto van en zet de datum erbij." />
      <ModalBody>
        <div className="flex flex-col gap-4">
          <Input label="Omschrijving" placeholder="bv. Gel polish set, huur december" value={e.description} onChange={(v) => setE({ ...e, description: v })} autoFocus />
          <FormGrid>
            <DateInput label="Datum" value={e.date} onChange={(v) => setE({ ...e, date: v })} />
            <MoneyInput label="Bedrag" value={e.amount} onChange={(v) => setE({ ...e, amount: v })} />
            <Pick label="Categorie" value={e.category} onChange={(v) => setE({ ...e, category: v })} options={EXPENSE_CATEGORIES.map((c) => ({ id: c, label: c }))} />
            <Pick label="Betaald met" value={e.method} onChange={(v) => setE({ ...e, method: v })} options={[{ id: "cash", label: "Cash" }, { id: "bank", label: "Bankoverschrijving" }]} />
          </FormGrid>
          <Toggle label="Vaste maandlast (huur, internet…)" isSelected={e.fixed} onChange={(v) => setE({ ...e, fixed: v })} />
        </div>
      </ModalBody>
      <ModalFooter>
        <Button variant="secondary" onClick={onClose}>Annuleren</Button>
        <Button disabled={!valid} onClick={() => { upsert("expenses", { ...e, description: e.description.trim() || e.category }); toast.success("Kosten opgeslagen"); onClose(); }}>Opslaan</Button>
      </ModalFooter>
    </Modal>
  );
}

export function Kosten() {
  const d = useData();
  const [period, setPeriod] = useState<Period>("maand");
  const [edit, setEdit] = useState<Expense | null | "new">(null);
  const { ask, dialog } = useConfirm();
  const r = periodRange(period);
  const rows = d.expenses.filter((e) => inRange(e.date, r.from, r.to)).sort((a, b) => b.date.localeCompare(a.date));
  const total = rows.reduce((t, e) => t + e.amount, 0);
  const byCat = EXPENSE_CATEGORIES.map((c) => ({ c, v: rows.filter((e) => e.category === c).reduce((t, e) => t + e.amount, 0) }))
    .filter((x) => x.v > 0)
    .sort((a, b) => b.v - a.v);

  // Vaste lasten van vorige maand overnemen naar deze maand
  const cur = periodRange("maand");
  const prev = periodRange("vorigemaand");
  const prevFixed = d.expenses.filter((e) => e.fixed && inRange(e.date, prev.from, prev.to));
  const curFixed = d.expenses.filter((e) => e.fixed && inRange(e.date, cur.from, cur.to));
  const toCopy = prevFixed.filter((p) => !curFixed.some((c) => c.description === p.description && c.category === p.category));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Kosten"
        description={`Uitgaven ${r.label}: ${money(total)}.`}
        actions={
          <>
            <PeriodSwitch value={period} onChange={setPeriod} />
            <Button
              variant="secondary" leadingIcon={RiDownloadLine} disabled={rows.length === 0}
              onClick={() => downloadCsv(`kosten-${r.from}-${r.to}.csv`, [
                ["Datum", "Categorie", "Omschrijving", "Methode", "Vaste last", "Bedrag (SRD)"],
                ...rows.map((e) => [e.date, e.category, e.description, e.method, e.fixed ? "ja" : "nee", e.amount]),
              ])}
            >
              Exporteren
            </Button>
            <Button leadingIcon={RiAddLine} onClick={() => setEdit("new")}>Kosten toevoegen</Button>
          </>
        }
      />

      {toCopy.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border-button-default bg-background-primary-default px-4 py-3">
          <p className="text-body-medium text-text-primary">
            {toCopy.length} vaste last{toCopy.length === 1 ? "" : "en"} van vorige maand nog niet geboekt deze maand ({money(toCopy.reduce((t, e) => t + e.amount, 0))}).
          </p>
          <Button
            size="small" variant="secondary" leadingIcon={RiFileCopyLine}
            onClick={() => {
              const day = today() > cur.from ? today() : cur.from;
              update((x) => ({ ...x, expenses: [...x.expenses, ...toCopy.map((e) => ({ ...e, id: uid(), date: day }))] }));
              toast.success("Vaste lasten overgenomen", { description: "Controleer de bedragen even." });
            }}
          >
            Overnemen
          </Button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card title="Per categorie" className="lg:col-span-1">
          {byCat.length === 0 ? (
            <p className="text-body-regular text-text-secondary">Nog geen kosten in deze periode.</p>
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
        <Card title="Uitgaven" className="lg:col-span-2">
          {rows.length === 0 ? (
            <Empty icon={RiReceiptLine} title={`Geen kosten ${r.label}`} text="Huur, producten, elektra: alles wat de salon kost. Zonder kosten is de winst niet te berekenen." />
          ) : (
            <Table aria-label="Uitgaven">
              <TableHeader>
                <TableColumn id="date" isRowHeader>Datum</TableColumn>
                <TableColumn id="desc">Omschrijving</TableColumn>
                <TableColumn id="cat" className="max-sm:hidden">Categorie</TableColumn>
                <TableColumn id="m" className="max-sm:hidden">Methode</TableColumn>
                <TableColumn id="amt">Bedrag</TableColumn>
                <TableColumn id="act"> </TableColumn>
              </TableHeader>
              <TableBody>
                {rows.map((e) => (
                  <TableRow key={e.id} id={e.id}>
                    <TableCell><span className="sm:hidden">{nlDateShort(e.date)}</span><span className="max-sm:hidden">{nlDate(e.date)}</span></TableCell>
                    <TableCell><span className="flex items-center gap-2">{e.description}{e.fixed && <Chip variant="caption" color="soft">vast</Chip>}</span></TableCell>
                    <TableCell className="max-sm:hidden">{e.category}</TableCell>
                    <TableCell className="max-sm:hidden"><MethodChip method={e.method} /></TableCell>
                    <TableCell className="tabular-nums">{money(e.amount)}</TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        <Button size="small" variant="ghost" iconOnly leadingIcon={RiEdit2Line} aria-label="Bewerken" onClick={() => setEdit(e)} />
                        <Button size="small" variant="ghost" iconOnly leadingIcon={RiDeleteBinLine} aria-label="Verwijderen" onClick={() => ask({ title: "Kosten verwijderen?", description: `${e.description} · ${money(e.amount)}`, onConfirm: () => remove("expenses", e.id) })} />
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Card>
      </div>
      {edit && <ExpenseModal item={edit === "new" ? null : edit} onClose={() => setEdit(null)} />}
      {dialog}
    </div>
  );
}
