import { useState } from "react";
import { RiAddLine, RiDeleteBinLine, RiDownload2Line, RiEdit2Line, RiPriceTag3Line } from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { Modal, ModalBody, ModalFooter, ModalHeader } from "@/components/base/modal/modal";
import { Table, TableBody, TableCell, TableColumn, TableHeader, TableRow } from "@/components/base/table/table";
import { Chip } from "@/components/base/badges/chip";
import { toast } from "@/components/base/toast/toast";
import { loadPriceList, remove, SERVICE_CATEGORIES, uid, upsert, useData, type Service } from "../lib/store";
import { money } from "../lib/format";
import { Card, Empty, FormGrid, MoneyInput, NumInput, PageHeader, Pick, Toggle } from "../ui/kit";
import { useConfirm } from "../ui/shared";


const blank = (): Service => ({ id: uid(), name: "", category: "Handen", price: 0, duration: 0, active: true });

export const priceLabel = (s: Service) => (s.priceMax && s.priceMax > s.price ? `${money(s.price)} – ${money(s.priceMax)}` : money(s.price)) + (s.perUnit ? " per stuk" : "");

export function ServiceModal({ item, onClose }: { item: Service | null; onClose: () => void }) {
  const [s, setS] = useState<Service>(item ?? blank());
  const valid = s.name.trim() !== "";
  return (
    <Modal isOpen onOpenChange={(o) => !o && onClose()}>
      <ModalHeader title={item ? "Behandeling bewerken" : "Nieuwe behandeling"} description="Prijzen in SRD. Pas later gerust aan, oude verkopen veranderen niet mee." />
      <ModalBody>
        <div className="flex flex-col gap-4">
          <Input label="Naam" placeholder="bv. BIAB overlay handen" value={s.name} onChange={(v) => setS({ ...s, name: v })} autoFocus />
          <FormGrid>
            <Pick label="Categorie" value={s.category} onChange={(v) => setS({ ...s, category: v })} options={SERVICE_CATEGORIES.map((c) => ({ id: c, label: c }))} />
            <NumInput label="Duur (minuten)" value={s.duration} step={15} onChange={(v) => setS({ ...s, duration: v })} hint="Nodig om dubbele boekingen te herkennen. 0 = onbekend." />
            <MoneyInput label={s.priceMax ? "Prijs vanaf" : "Prijs"} value={s.price} onChange={(v) => setS({ ...s, price: v })} />
            <MoneyInput label="Prijs tot (optioneel)" value={s.priceMax ?? 0} onChange={(v) => setS({ ...s, priceMax: v || undefined })} hint="Alleen bij een range, zoals 200–275." />
          </FormGrid>
          <Toggle label="Prijs per stuk (bv. per nagel); aantal kies je bij de afspraak" isSelected={!!s.perUnit} onChange={(v) => setS({ ...s, perUnit: v || undefined })} />
          <Toggle label="Actief (zichtbaar bij nieuwe afspraken)" isSelected={s.active} onChange={(v) => setS({ ...s, active: v })} />
        </div>
      </ModalBody>
      <ModalFooter>
        <Button variant="secondary" onClick={onClose}>Annuleren</Button>
        <Button
          disabled={!valid}
          onClick={() => {
            upsert("services", { ...s, name: s.name.trim() });
            toast.success(item ? "Behandeling bijgewerkt" : "Behandeling toegevoegd");
            onClose();
          }}
        >
          Opslaan
        </Button>
      </ModalFooter>
    </Modal>
  );
}

export function Behandelingen() {
  const d = useData();
  const [edit, setEdit] = useState<Service | null | "new">(null);
  const { ask, dialog } = useConfirm();
  const catIdx = (c: string) => { const i = SERVICE_CATEGORIES.indexOf(c); return i < 0 ? 99 : i; };
  const sorted = [...d.services].sort((a, b) => catIdx(a.category) - catIdx(b.category) || a.price - b.price || a.name.localeCompare(b.name));
  const unknownDuration = d.services.filter((s) => s.active && !s.duration).length;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Behandelingen & prijslijst"
        description={unknownDuration ? `Alle bedragen in SRD. Nog bij ${unknownDuration} behandelingen de duur invullen.` : "Alle bedragen in SRD. Afspraken en de kassa rekenen met deze prijzen."}
        actions={
          <>
            <Button variant="secondary" leadingIcon={RiDownload2Line} onClick={() => { const n = loadPriceList(); toast.success(n ? `${n} behandelingen toegevoegd` : "Prijslijst is al compleet"); }}>Prijslijst laden</Button>
            <Button leadingIcon={RiAddLine} onClick={() => setEdit("new")}>Behandeling toevoegen</Button>
          </>
        }
      />
      <Card>
        {sorted.length === 0 ? (
          <Empty
            icon={RiPriceTag3Line}
            title="Nog geen behandelingen"
            text="Begin met de prijslijst: elke behandeling met prijs en duur. Dit is stap 1, de rest bouwt hierop."
            action={<Button leadingIcon={RiAddLine} onClick={() => setEdit("new")}>Eerste behandeling toevoegen</Button>}
          />
        ) : (
          <Table aria-label="Behandelingen">
            <TableHeader>
              <TableColumn id="name" isRowHeader>Behandeling</TableColumn>
              <TableColumn id="cat">Categorie</TableColumn>
              <TableColumn id="dur">Duur</TableColumn>
              <TableColumn id="price">Prijs</TableColumn>
              <TableColumn id="status">Status</TableColumn>
              <TableColumn id="act"> </TableColumn>
            </TableHeader>
            <TableBody>
              {sorted.map((s) => (
                <TableRow key={s.id} id={s.id}>
                  <TableCell>{s.name}</TableCell>
                  <TableCell>{s.category}</TableCell>
                  <TableCell>{s.duration ? `${s.duration} min` : <span className="text-text-tertiary">nog invullen</span>}</TableCell>
                  <TableCell className="tabular-nums">{priceLabel(s)}</TableCell>
                  <TableCell>{s.active ? <Chip variant="caption" color="lime">Actief</Chip> : <Chip variant="caption" color="neutral">Inactief</Chip>}</TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      <Button size="small" variant="ghost" iconOnly leadingIcon={RiEdit2Line} aria-label="Bewerken" onClick={() => setEdit(s)} />
                      <Button
                        size="small"
                        variant="ghost"
                        iconOnly
                        leadingIcon={RiDeleteBinLine}
                        aria-label="Verwijderen"
                        onClick={() =>
                          ask({
                            title: `“${s.name}” verwijderen?`,
                            description: "Bestaande afspraken en verkopen blijven staan. Tip: zet een behandeling liever op inactief.",
                            onConfirm: () => remove("services", s.id),
                          })
                        }
                      />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
      {edit && <ServiceModal item={edit === "new" ? null : edit} onClose={() => setEdit(null)} />}
      {dialog}
    </div>
  );
}
