import { useState } from "react";
import { RiAddLine, RiDeleteBinLine, RiEdit2Line, RiTeamLine } from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { Modal, ModalBody, ModalFooter, ModalHeader } from "@/components/base/modal/modal";
import { Table, TableBody, TableCell, TableColumn, TableHeader, TableRow } from "@/components/base/table/table";
import { Chip } from "@/components/base/badges/chip";
import { toast } from "@/components/base/toast/toast";
import { remove, uid, upsert, useData, type Staff } from "../lib/store";
import { inRange, money, periodRange, type Period } from "../lib/format";
import { Card, Empty, NumInput, PageHeader, Toggle } from "../ui/kit";
import { PeriodSwitch, useConfirm } from "../ui/shared";

function StaffModal({ item, onClose }: { item: Staff | null; onClose: () => void }) {
  const [s, setS] = useState<Staff>(item ?? { id: uid(), name: "", commissionPct: 30, active: true });
  return (
    <Modal isOpen onOpenChange={(o) => !o && onClose()}>
      <ModalHeader title={item ? "Medewerker bewerken" : "Nieuwe medewerker"} description="Commissie wordt berekend over de omzet van de behandelingen die zij uitvoert." />
      <ModalBody>
        <div className="flex flex-col gap-4">
          <Input label="Naam" value={s.name} onChange={(v) => setS({ ...s, name: v })} autoFocus />
          <NumInput label="Commissie (%)" value={s.commissionPct} min={0} max={100} step={5} onChange={(v) => setS({ ...s, commissionPct: v })} hint="Voor de eigenaresse zelf: 0%." />
          <Toggle label="Actief" isSelected={s.active} onChange={(v) => setS({ ...s, active: v })} />
        </div>
      </ModalBody>
      <ModalFooter>
        <Button variant="secondary" onClick={onClose}>Annuleren</Button>
        <Button
          disabled={!s.name.trim()}
          onClick={() => {
            upsert("staff", { ...s, name: s.name.trim() });
            toast.success("Opgeslagen");
            onClose();
          }}
        >
          Opslaan
        </Button>
      </ModalFooter>
    </Modal>
  );
}

export function Personeel() {
  const d = useData();
  const [period, setPeriod] = useState<Period>("maand");
  const [edit, setEdit] = useState<Staff | null | "new">(null);
  const { ask, dialog } = useConfirm();
  const r = periodRange(period);

  const rows = d.staff.map((s) => {
    const sales = d.sales.filter((x) => x.staffId === s.id && inRange(x.date, r.from, r.to));
    const omzet = sales.reduce((t, x) => t + x.amount, 0);
    const appts = d.appointments.filter((a) => a.staffId === s.id && a.status === "voltooid" && inRange(a.date, r.from, r.to)).length;
    return { s, omzet, appts, commissie: (omzet * s.commissionPct) / 100 };
  });
  const totalComm = rows.reduce((t, x) => t + x.commissie, 0);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Personeel & commissie"
        description={`Commissie ${r.label}: ${money(totalComm)} te betalen. Boek een uitbetaling bij Kosten onder “Salaris & commissie”.`}
        actions={
          <>
            <PeriodSwitch value={period} onChange={setPeriod} />
            <Button leadingIcon={RiAddLine} onClick={() => setEdit("new")}>Medewerker toevoegen</Button>
          </>
        }
      />
      <Card>
        {rows.length === 0 ? (
          <Empty icon={RiTeamLine} title="Geen medewerkers" action={<Button onClick={() => setEdit("new")}>Toevoegen</Button>} />
        ) : (
          <Table aria-label="Personeel">
            <TableHeader>
              <TableColumn id="name" isRowHeader>Naam</TableColumn>
              <TableColumn id="pct">Commissie</TableColumn>
              <TableColumn id="appts">Behandelingen</TableColumn>
              <TableColumn id="omzet">Omzet</TableColumn>
              <TableColumn id="comm">Commissie verdiend</TableColumn>
              <TableColumn id="status">Status</TableColumn>
              <TableColumn id="act"> </TableColumn>
            </TableHeader>
            <TableBody>
              {rows.map(({ s, omzet, appts, commissie }) => (
                <TableRow key={s.id} id={s.id}>
                  <TableCell>{s.name}</TableCell>
                  <TableCell className="tabular-nums">{s.commissionPct}%</TableCell>
                  <TableCell className="tabular-nums">{appts}</TableCell>
                  <TableCell className="tabular-nums">{money(omzet)}</TableCell>
                  <TableCell className="tabular-nums">{money(commissie)}</TableCell>
                  <TableCell>{s.active ? <Chip variant="caption" color="lime">Actief</Chip> : <Chip variant="caption" color="neutral">Inactief</Chip>}</TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      <Button size="small" variant="ghost" iconOnly leadingIcon={RiEdit2Line} aria-label="Bewerken" onClick={() => setEdit(s)} />
                      {s.id !== "eigenaresse" && (
                        <Button
                          size="small"
                          variant="ghost"
                          iconOnly
                          leadingIcon={RiDeleteBinLine}
                          aria-label="Verwijderen"
                          onClick={() => ask({ title: `${s.name} verwijderen?`, description: "Zet iemand die vertrekt liever op inactief, dan blijven de cijfers kloppen.", onConfirm: () => remove("staff", s.id) })}
                        />
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
      {edit && <StaffModal item={edit === "new" ? null : edit} onClose={() => setEdit(null)} />}
      {dialog}
    </div>
  );
}
