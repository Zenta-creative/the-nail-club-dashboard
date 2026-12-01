import { useMemo, useState } from "react";
import { RiAddLine, RiCakeLine, RiDeleteBinLine, RiEdit2Line, RiUserHeartLine, RiWhatsappLine } from "@remixicon/react";
import { Button, ButtonLink } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { Textarea } from "@/components/base/textarea/textarea";
import { SearchField } from "@/components/base/search-field/search-field";
import { Modal, ModalBody, ModalFooter, ModalHeader } from "@/components/base/modal/modal";
import { Table, TableBody, TableCell, TableColumn, TableHeader, TableRow } from "@/components/base/table/table";
import { Chip } from "@/components/base/badges/chip";
import { toast } from "@/components/base/toast/toast";
import { lineItems, remove, uid, upsert, useData, type Client, type Data } from "../lib/store";
import { daysBetween, daysToBirthday, money, nlDate, nlDateShort, today } from "../lib/format";
import { Card, DateInput, Empty, FormGrid, PageHeader, StatusChip } from "../ui/kit";
import { useConfirm, waLink } from "../ui/shared";

export const blankClient = (): Client => ({ id: uid(), name: "", phone: "", birthday: "", notes: "", createdAt: today() });

export function clientStats(d: Data, id: string) {
  const appts = d.appointments.filter((a) => a.clientId === id);
  const done = appts.filter((a) => a.status === "voltooid").sort((a, b) => b.date.localeCompare(a.date));
  const spent = d.sales.filter((s) => s.clientId === id).reduce((t, s) => t + s.amount, 0);
  const noShows = appts.filter((a) => a.status === "no-show").length;
  return { visits: done.length, last: done[0]?.date ?? "", spent, noShows, appts };
}

export function ClientModal({ item, onClose, onSaved }: { item: Client | null; onClose: () => void; onSaved?: (c: Client) => void }) {
  const d = useData();
  const [c, setC] = useState<Client>(item ?? blankClient());
  const valid = c.name.trim() !== "";
  const history = item ? clientStats(d, item.id).appts.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8) : [];
  return (
    <Modal isOpen size="lg" onOpenChange={(o) => !o && onClose()}>
      <ModalHeader title={item ? c.name || "Klant" : "Nieuwe klant"} description="Voorkeuren en bijzonderheden helpen bij elk volgend bezoek." />
      <ModalBody>
        <div className="flex flex-col gap-4">
          <FormGrid>
            <Input label="Naam" value={c.name} onChange={(v) => setC({ ...c, name: v })} autoFocus />
            <Input label="Telefoon / WhatsApp" placeholder="bv. 8123456" value={c.phone} onChange={(v) => setC({ ...c, phone: v })} />
            <DateInput label="Verjaardag" value={c.birthday} onChange={(v) => setC({ ...c, birthday: v })} />
          </FormGrid>
          <Textarea label="Voorkeuren & notities" placeholder="Vorm, lengte, favoriete kleuren, gevoelige huid, allergie voor bepaalde producten…" rows={3} value={c.notes} onChange={(v) => setC({ ...c, notes: v })} />
          {history.length > 0 && (
            <div className="flex flex-col gap-2">
              <p className="text-caption-1-semibold text-text-secondary">Laatste afspraken</p>
              <ul className="flex flex-col divide-y divide-separator-border rounded-xl border border-border-button-default">
                {history.map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-3 px-3 py-2 text-body-regular text-text-primary">
                    <span>{nlDate(a.date)} · {a.time}</span>
                    <span className="truncate text-text-secondary">{lineItems(d, a).map((l) => (l.qty > 1 ? `${l.service.name} ×${l.qty}` : l.service.name)).join(", ") || "—"}</span>
                    <span className="flex items-center gap-2 tabular-nums">{money(a.price)} <StatusChip status={a.status} /></span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </ModalBody>
      <ModalFooter>
        <Button variant="secondary" onClick={onClose}>Annuleren</Button>
        <Button
          disabled={!valid}
          onClick={() => {
            const saved = { ...c, name: c.name.trim(), phone: c.phone.trim() };
            upsert("clients", saved);
            toast.success(item ? "Klant bijgewerkt" : "Klant toegevoegd");
            onSaved?.(saved);
            onClose();
          }}
        >
          Opslaan
        </Button>
      </ModalFooter>
    </Modal>
  );
}

export function Klanten() {
  const d = useData();
  const [q, setQ] = useState("");
  const [edit, setEdit] = useState<Client | null | "new">(null);
  const { ask, dialog } = useConfirm();
  const t = today();

  const rows = useMemo(
    () =>
      d.clients
        .filter((c) => (c.name + " " + c.phone).toLowerCase().includes(q.toLowerCase()))
        .map((c) => ({ c, ...clientStats(d, c.id) }))
        .sort((a, b) => a.c.name.localeCompare(b.c.name)),
    [d, q],
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Klanten"
        description={`${d.clients.length} klanten. Klik op een klant voor voorkeuren en geschiedenis.`}
        actions={
          <>
            <SearchField className="w-64" aria-label="Zoek klant" placeholder="Zoek op naam of nummer" value={q} onChange={setQ} />
            <Button leadingIcon={RiAddLine} onClick={() => setEdit("new")}>Klant toevoegen</Button>
          </>
        }
      />
      <Card>
        {d.clients.length === 0 ? (
          <Empty icon={RiUserHeartLine} title="Nog geen klanten" text="Klanten kun je hier toevoegen, of direct bij het inplannen van een afspraak." action={<Button leadingIcon={RiAddLine} onClick={() => setEdit("new")}>Eerste klant toevoegen</Button>} />
        ) : rows.length === 0 ? (
          <p className="py-8 text-center text-body-regular text-text-secondary">Geen klant gevonden voor “{q}”.</p>
        ) : (
          <Table aria-label="Klanten">
            <TableHeader>
              <TableColumn id="name" isRowHeader>Naam</TableColumn>
              <TableColumn id="phone" className="max-sm:hidden">Telefoon</TableColumn>
              <TableColumn id="visits" className="max-sm:hidden">Bezoeken</TableColumn>
              <TableColumn id="last" className="max-sm:hidden">Laatste bezoek</TableColumn>
              <TableColumn id="spent" className="max-sm:hidden">Totaal besteed</TableColumn>
              <TableColumn id="bday" className="max-sm:hidden">Verjaardag</TableColumn>
              <TableColumn id="act"> </TableColumn>
            </TableHeader>
            <TableBody>
              {rows.map(({ c, visits, last, spent, noShows }) => {
                const bd = daysToBirthday(c.birthday, t);
                const away = last ? daysBetween(last, t) : -1;
                const wa = waLink(c.phone, `Hoi ${c.name.split(" ")[0]}, `);
                return (
                  <TableRow key={c.id} id={c.id} onAction={() => setEdit(c)} className="cursor-pointer">
                    <TableCell>
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        {c.name}
                        {noShows > 0 && <Chip variant="caption" color="rose">{noShows}× no-show</Chip>}
                      </span>
                      {/* Op telefoons staat het nummer onder de naam */}
                      <span className="block whitespace-nowrap text-body-regular text-text-secondary sm:hidden">{c.phone || "—"}</span>
                    </TableCell>
                    <TableCell className="max-sm:hidden whitespace-nowrap">{c.phone || "—"}</TableCell>
                    <TableCell className="max-sm:hidden tabular-nums">{visits}</TableCell>
                    <TableCell className="max-sm:hidden">
                      {last ? (
                        <span className="flex items-center gap-2">
                          {nlDateShort(last)}
                          {away > 42 && <Chip variant="caption" color="yellow">{away} dagen weg</Chip>}
                        </span>
                      ) : "—"}
                    </TableCell>
                    <TableCell className="max-sm:hidden tabular-nums">{money(spent)}</TableCell>
                    <TableCell className="max-sm:hidden">
                      {c.birthday ? (
                        <span className="flex items-center gap-2">
                          {nlDateShort(c.birthday)}
                          {bd <= 7 && <Chip variant="caption" color="purple"><RiCakeLine className="inline size-3.5" aria-hidden /> {bd === 0 ? "vandaag" : `over ${bd} d`}</Chip>}
                        </span>
                      ) : "—"}
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        {wa && <ButtonLink size="small" variant="ghost" iconOnly leadingIcon={RiWhatsappLine} aria-label="WhatsApp" href={wa} target="_blank" rel="noreferrer" />}
                        <Button size="small" variant="ghost" iconOnly leadingIcon={RiEdit2Line} aria-label="Bewerken" onClick={() => setEdit(c)} />
                        <Button
                          size="small"
                          variant="ghost"
                          iconOnly
                          leadingIcon={RiDeleteBinLine}
                          aria-label="Verwijderen"
                          onClick={() =>
                            ask({
                              title: `${c.name} verwijderen?`,
                              description: "De klant verdwijnt uit de lijst. Afspraken en verkopen blijven bewaard, maar zonder naam.",
                              onConfirm: () => remove("clients", c.id),
                            })
                          }
                        />
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </Card>
      {edit && <ClientModal item={edit === "new" ? null : edit} onClose={() => setEdit(null)} />}
      {dialog}
    </div>
  );
}
