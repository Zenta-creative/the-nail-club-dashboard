import { useState } from "react";
import { RiAddLine, RiCashLine, RiDeleteBinLine, RiDownloadLine, RiEdit2Line } from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { Modal, ModalBody, ModalFooter, ModalHeader } from "@/components/base/modal/modal";
import { Table, TableBody, TableCell, TableColumn, TableHeader, TableRow } from "@/components/base/table/table";
import { toast } from "@/components/base/toast/toast";
import { downloadCsv, remove, uid, upsert, useData, type Sale } from "../lib/store";
import { inRange, money, nlDate, nlDateShort, periodRange, today, type Period } from "../lib/format";
import { Card, DateInput, Empty, FormGrid, MethodChip, MoneyInput, PageHeader, Pick } from "../ui/kit";
import { PeriodSwitch, useConfirm } from "../ui/shared";
import { clientName } from "./Afspraken";

function SaleModal({ item, onClose }: { item: Sale | null; onClose: () => void }) {
  const d = useData();
  const [s, setS] = useState<Sale>(
    item ?? { id: uid(), date: today(), description: "", category: "Productverkoop", amount: 0, method: "cash", staffId: d.staff[0]?.id },
  );
  const valid = s.description.trim() !== "" && s.amount > 0;
  return (
    <Modal isOpen onOpenChange={(o) => !o && onClose()}>
      <ModalHeader title={item ? "Verkoop bewerken" : "Losse verkoop"} description="Behandelingen reken je af via een afspraak. Hier: producten, cadeaubonnen, walk-ins zonder afspraak." />
      <ModalBody>
        <div className="flex flex-col gap-4">
          <Input label="Omschrijving" placeholder="bv. Nagelolie, cadeaubon" value={s.description} onChange={(v) => setS({ ...s, description: v })} autoFocus />
          <FormGrid>
            <DateInput label="Datum" value={s.date} onChange={(v) => setS({ ...s, date: v })} />
            <MoneyInput label="Bedrag" value={s.amount} onChange={(v) => setS({ ...s, amount: v })} />
            <Pick label="Soort" value={s.category} onChange={(v) => setS({ ...s, category: v })} options={[{ id: "Behandeling", label: "Behandeling" }, { id: "Aanbetaling", label: "Aanbetaling" }, { id: "Productverkoop", label: "Productverkoop" }, { id: "Overig", label: "Overig" }]} />
            <Pick label="Betaalmethode" value={s.method} onChange={(v) => setS({ ...s, method: v })} options={[{ id: "cash", label: "Cash" }, { id: "bank", label: "Bankoverschrijving" }]} />
            <Pick label="Klant (optioneel)" value={s.clientId ?? ""} onChange={(v) => setS({ ...s, clientId: v })} options={d.clients.map((c) => ({ id: c.id, label: c.name }))} placeholder="Geen klant" />
            <Pick label="Medewerker" value={s.staffId ?? ""} onChange={(v) => setS({ ...s, staffId: v })} options={d.staff.map((x) => ({ id: x.id, label: x.name }))} />
          </FormGrid>
        </div>
      </ModalBody>
      <ModalFooter>
        <Button variant="secondary" onClick={onClose}>Annuleren</Button>
        <Button disabled={!valid} onClick={() => { upsert("sales", { ...s, description: s.description.trim() }); toast.success("Verkoop opgeslagen"); onClose(); }}>Opslaan</Button>
      </ModalFooter>
    </Modal>
  );
}

export function Kassa() {
  const d = useData();
  const [period, setPeriod] = useState<Period>("maand");
  const [edit, setEdit] = useState<Sale | null | "new">(null);
  const { ask, dialog } = useConfirm();
  const r = periodRange(period);
  const t = today();

  const rows = d.sales.filter((s) => inRange(s.date, r.from, r.to)).sort((a, b) => b.date.localeCompare(a.date));
  const sum = (list: Sale[], m?: "cash" | "bank") => list.filter((s) => !m || s.method === m).reduce((x, s) => x + s.amount, 0);
  const todays = d.sales.filter((s) => s.date === t);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Kassa"
        description={`Alle inkomsten ${r.label}. Afspraken die je afrekent komen hier automatisch in.`}
        actions={
          <>
            <PeriodSwitch value={period} onChange={setPeriod} />
            <Button
              variant="secondary"
              leadingIcon={RiDownloadLine}
              disabled={rows.length === 0}
              onClick={() =>
                downloadCsv(`kassa-${r.from}-${r.to}.csv`, [
                  ["Datum", "Omschrijving", "Soort", "Klant", "Methode", "Bedrag (SRD)"],
                  ...rows.map((s) => [s.date, s.description, s.category, s.clientId ? clientName(d, s.clientId) : "", s.method, s.amount]),
                ])
              }
            >
              Exporteren
            </Button>
            <Button leadingIcon={RiAddLine} onClick={() => setEdit("new")}>Losse verkoop</Button>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[
          { label: `Totaal ${r.label}`, value: sum(rows), sub: `${rows.length} transacties` },
          { label: "Cash", value: sum(rows, "cash"), sub: `Vandaag in de kas: ${money(sum(todays, "cash"))}` },
          { label: "Bank", value: sum(rows, "bank"), sub: `Vandaag via bank: ${money(sum(todays, "bank"))}` },
        ].map((k) => (
          <div key={k.label} className="flex flex-col gap-1 rounded-3xl border border-border-button-default bg-background-primary-default p-5">
            <p className="text-body-medium text-text-secondary">{k.label}</p>
            <p className="text-title-1-medium text-text-primary tabular-nums">{money(k.value)}</p>
            <p className="text-caption-1-medium text-text-tertiary">{k.sub}</p>
          </div>
        ))}
      </div>

      <Card title="Transacties">
        {rows.length === 0 ? (
          <Empty icon={RiCashLine} title={`Geen inkomsten ${r.label}`} text="Reken een afspraak af of voeg een losse verkoop toe." />
        ) : (
          <Table aria-label="Transacties">
            <TableHeader>
              <TableColumn id="date" isRowHeader>Datum</TableColumn>
              <TableColumn id="desc">Omschrijving</TableColumn>
              <TableColumn id="cat" className="max-sm:hidden">Soort</TableColumn>
              <TableColumn id="client" className="max-sm:hidden">Klant</TableColumn>
              <TableColumn id="m" className="max-sm:hidden">Methode</TableColumn>
              <TableColumn id="amt">Bedrag</TableColumn>
              <TableColumn id="act"> </TableColumn>
            </TableHeader>
            <TableBody>
              {rows.map((s) => (
                <TableRow key={s.id} id={s.id}>
                  <TableCell><span className="sm:hidden">{nlDateShort(s.date)}</span><span className="max-sm:hidden">{nlDate(s.date)}</span></TableCell>
                  <TableCell>{s.description}</TableCell>
                  <TableCell className="max-sm:hidden">{s.category}</TableCell>
                  <TableCell className="max-sm:hidden">{s.clientId ? clientName(d, s.clientId) : "—"}</TableCell>
                  <TableCell className="max-sm:hidden"><MethodChip method={s.method} /></TableCell>
                  <TableCell className="tabular-nums">{money(s.amount)}</TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      <Button size="small" variant="ghost" iconOnly leadingIcon={RiEdit2Line} aria-label="Bewerken" onClick={() => setEdit(s)} />
                      <Button
                        size="small" variant="ghost" iconOnly leadingIcon={RiDeleteBinLine} aria-label="Verwijderen"
                        onClick={() => ask({
                          title: "Verkoop verwijderen?",
                          description: s.appointmentId ? "De gekoppelde afspraak gaat terug naar “gepland”." : `${s.description} · ${money(s.amount)}`,
                          onConfirm: () => remove("sales", s.id),
                        })}
                      />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
      {edit && <SaleModal item={edit === "new" ? null : edit} onClose={() => setEdit(null)} />}
      {dialog}
    </div>
  );
}
