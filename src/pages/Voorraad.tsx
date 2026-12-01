import { useState } from "react";
import { RiAddLine, RiArchiveLine, RiDeleteBinLine, RiEdit2Line, RiShoppingCart2Line, RiSubtractLine } from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { Modal, ModalBody, ModalFooter, ModalHeader } from "@/components/base/modal/modal";
import { Table, TableBody, TableCell, TableColumn, TableHeader, TableRow } from "@/components/base/table/table";
import { Chip } from "@/components/base/badges/chip";
import { toast } from "@/components/base/toast/toast";
import { adjustStock, remove, uid, update, upsert, useData, type PayMethod, type StockItem } from "../lib/store";
import { money, today } from "../lib/format";
import { Card, Empty, FormGrid, MoneyInput, NumInput, PageHeader, Pick, Toggle } from "../ui/kit";
import { useConfirm } from "../ui/shared";

const STOCK_CATEGORIES = ["Gel polish", "Acryl & poeder", "BIAB / builder gel", "Tips & vormen", "Nail art", "Verzorging", "Wegwerp & hygiëne", "Gereedschap", "Verkoopproducten", "Overig"];

export const isLow = (s: StockItem) => s.qty <= s.minQty;

function ItemModal({ item, onClose }: { item: StockItem | null; onClose: () => void }) {
  const [s, setS] = useState<StockItem>(item ?? { id: uid(), name: "", category: "Gel polish", unit: "stuks", qty: 0, minQty: 2, costPrice: 0, supplier: "" });
  return (
    <Modal isOpen onOpenChange={(o) => !o && onClose()}>
      <ModalHeader title={item ? "Product bewerken" : "Product toevoegen"} description="Bij de minimumvoorraad krijg je een melding op het overzicht." />
      <ModalBody>
        <div className="flex flex-col gap-4">
          <Input label="Naam" placeholder="bv. Gel polish nude #12" value={s.name} onChange={(v) => setS({ ...s, name: v })} autoFocus />
          <FormGrid>
            <Pick label="Categorie" value={s.category} onChange={(v) => setS({ ...s, category: v })} options={STOCK_CATEGORIES.map((c) => ({ id: c, label: c }))} />
            <Input label="Eenheid" placeholder="stuks, flesjes, dozen" value={s.unit} onChange={(v) => setS({ ...s, unit: v })} />
            <NumInput label="Huidige voorraad" value={s.qty} onChange={(v) => setS({ ...s, qty: v })} />
            <NumInput label="Minimumvoorraad" value={s.minQty} onChange={(v) => setS({ ...s, minQty: v })} />
            <MoneyInput label="Inkoopprijs per eenheid" value={s.costPrice} onChange={(v) => setS({ ...s, costPrice: v })} />
            <Input label="Leverancier" value={s.supplier} onChange={(v) => setS({ ...s, supplier: v })} />
          </FormGrid>
        </div>
      </ModalBody>
      <ModalFooter>
        <Button variant="secondary" onClick={onClose}>Annuleren</Button>
        <Button disabled={!s.name.trim()} onClick={() => { upsert("stock", { ...s, name: s.name.trim() }); toast.success("Opgeslagen"); onClose(); }}>Opslaan</Button>
      </ModalFooter>
    </Modal>
  );
}

function PurchaseModal({ item, onClose }: { item: StockItem; onClose: () => void }) {
  const [qty, setQty] = useState(1);
  const [total, setTotal] = useState(item.costPrice);
  const [book, setBook] = useState(true);
  const [method, setMethod] = useState<PayMethod>("cash");
  return (
    <Modal isOpen onOpenChange={(o) => !o && onClose()}>
      <ModalHeader title={`Inkoop: ${item.name}`} description="Verhoogt de voorraad en boekt het bedrag bij Kosten." />
      <ModalBody>
        <div className="flex flex-col gap-4">
          <FormGrid>
            <NumInput label={`Aantal (${item.unit})`} value={qty} min={1} onChange={(v) => { setQty(v); setTotal(+(v * item.costPrice).toFixed(2)); }} />
            <MoneyInput label="Totaalbedrag" value={total} onChange={setTotal} />
          </FormGrid>
          <Toggle label="Ook boeken als kosten (Producten & materiaal)" isSelected={book} onChange={setBook} />
          {book && <Pick label="Betaald met" value={method} onChange={setMethod} options={[{ id: "cash", label: "Cash" }, { id: "bank", label: "Bankoverschrijving" }]} />}
        </div>
      </ModalBody>
      <ModalFooter>
        <Button variant="secondary" onClick={onClose}>Annuleren</Button>
        <Button
          onClick={() => {
            update((d) => ({
              ...d,
              stock: d.stock.map((s) => (s.id === item.id ? { ...s, qty: s.qty + qty, costPrice: qty > 0 ? +(total / qty).toFixed(2) : s.costPrice } : s)),
              expenses: book && total > 0
                ? [...d.expenses, { id: uid(), date: today(), category: "Producten & materiaal", description: `${item.name} (${qty} ${item.unit})`, amount: total, method, fixed: false }]
                : d.expenses,
            }));
            toast.success("Inkoop verwerkt");
            onClose();
          }}
        >
          Verwerken
        </Button>
      </ModalFooter>
    </Modal>
  );
}

export function Voorraad() {
  const d = useData();
  const [edit, setEdit] = useState<StockItem | null | "new">(null);
  const [buy, setBuy] = useState<StockItem | null>(null);
  const { ask, dialog } = useConfirm();
  const rows = [...d.stock].sort((a, b) => Number(isLow(b)) - Number(isLow(a)) || a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
  const value = d.stock.reduce((t, s) => t + s.qty * s.costPrice, 0);
  const low = d.stock.filter(isLow).length;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Voorraad"
        description={`${d.stock.length} producten · waarde ${money(value)} · ${low} bijna op`}
        actions={<Button leadingIcon={RiAddLine} onClick={() => setEdit("new")}>Product toevoegen</Button>}
      />
      <Card>
        {rows.length === 0 ? (
          <Empty icon={RiArchiveLine} title="Nog geen voorraad" text="Begin met de producten die je het vaakst gebruikt: gel, acryl, tips, vijlen." action={<Button leadingIcon={RiAddLine} onClick={() => setEdit("new")}>Eerste product toevoegen</Button>} />
        ) : (
          <Table aria-label="Voorraad">
            <TableHeader>
              <TableColumn id="name" isRowHeader>Product</TableColumn>
              <TableColumn id="cat">Categorie</TableColumn>
              <TableColumn id="qty">Voorraad</TableColumn>
              <TableColumn id="min">Minimum</TableColumn>
              <TableColumn id="status">Status</TableColumn>
              <TableColumn id="val">Waarde</TableColumn>
              <TableColumn id="act"> </TableColumn>
            </TableHeader>
            <TableBody>
              {rows.map((s) => (
                <TableRow key={s.id} id={s.id}>
                  <TableCell>
                    <span className="flex flex-col">
                      <span>{s.name}</span>
                      {s.supplier && <span className="text-caption-1-medium text-text-tertiary">{s.supplier}</span>}
                    </span>
                  </TableCell>
                  <TableCell>{s.category}</TableCell>
                  <TableCell>
                    <span className="flex items-center gap-1">
                      <Button size="xs" variant="secondary" iconOnly leadingIcon={RiSubtractLine} aria-label="Eén gebruikt" onClick={() => adjustStock(s.id, -1)} />
                      <span className="min-w-14 text-center tabular-nums">{s.qty} {s.unit}</span>
                      <Button size="xs" variant="secondary" iconOnly leadingIcon={RiAddLine} aria-label="Eén erbij" onClick={() => adjustStock(s.id, 1)} />
                    </span>
                  </TableCell>
                  <TableCell className="tabular-nums">{s.minQty}</TableCell>
                  <TableCell>{s.qty === 0 ? <Chip variant="caption" color="rose">Op</Chip> : isLow(s) ? <Chip variant="caption" color="yellow">Bijna op</Chip> : <Chip variant="caption" color="lime">Op voorraad</Chip>}</TableCell>
                  <TableCell className="tabular-nums">{money(s.qty * s.costPrice)}</TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      <Button size="small" variant="secondary" leadingIcon={RiShoppingCart2Line} onClick={() => setBuy(s)}>Inkoop</Button>
                      <Button size="small" variant="ghost" iconOnly leadingIcon={RiEdit2Line} aria-label="Bewerken" onClick={() => setEdit(s)} />
                      <Button size="small" variant="ghost" iconOnly leadingIcon={RiDeleteBinLine} aria-label="Verwijderen" onClick={() => ask({ title: `${s.name} verwijderen?`, onConfirm: () => remove("stock", s.id) })} />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
      {edit && <ItemModal item={edit === "new" ? null : edit} onClose={() => setEdit(null)} />}
      {buy && <PurchaseModal item={buy} onClose={() => setBuy(null)} />}
      {dialog}
    </div>
  );
}
