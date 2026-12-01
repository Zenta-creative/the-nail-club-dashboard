import { useMemo, useState } from "react";
import {
  RiAddLine, RiArrowLeftSLine, RiArrowRightSLine, RiCalendarLine, RiCheckLine, RiCloseCircleLine,
  RiDeleteBinLine, RiEdit2Line, RiUserForbidLine, RiWhatsappLine, RiErrorWarningLine,
} from "@remixicon/react";
import { Button, ButtonLink } from "@/components/base/buttons/button";
import { Textarea } from "@/components/base/textarea/textarea";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { Modal, ModalBody, ModalFooter, ModalHeader } from "@/components/base/modal/modal";
import { SegmentedControl, SegmentedControlItem } from "@/components/base/segmented-control/segmented-control";
import { Table, TableBody, TableCell, TableColumn, TableHeader, TableRow } from "@/components/base/table/table";
import { toast } from "@/components/base/toast/toast";
import { cx } from "@/utils/cx";
import { checkout, remove, uid, upsert, useData, type Appointment, type Channel, type Data, type PayMethod } from "../lib/store";
import { addDays, money, nlDate, nlDateShort, today, weekStart, fromISO, MONTHS } from "../lib/format";
import { Card, DateInput, Empty, FormGrid, MoneyInput, PageHeader, Pick, StatusChip, TimeInput } from "../ui/kit";
import { useConfirm, waLink } from "../ui/shared";
import { ClientModal } from "./Klanten";

const CHANNELS: Channel[] = ["WhatsApp", "Instagram DM", "Messenger", "Telefoon", "Walk-in", "Anders"];

export const serviceNames = (d: Data, ids: string[]) =>
  ids.map((id) => d.services.find((s) => s.id === id)?.name).filter(Boolean).join(", ");
export const clientName = (d: Data, id: string) => d.clients.find((c) => c.id === id)?.name ?? "Onbekende klant";

/* ------------------------------------------------------------ edit modal */

export function ApptModal({ item, defaultDate, onClose }: { item: Appointment | null; defaultDate?: string; onClose: () => void }) {
  const d = useData();
  const [a, setA] = useState<Appointment>(
    item ?? {
      id: uid(), date: defaultDate ?? today(), time: "10:00", clientId: "", serviceIds: [],
      staffId: d.staff.find((s) => s.active)?.id ?? "", price: 0, status: "gepland", channel: "WhatsApp", notes: "",
    },
  );
  const [priceTouched, setPriceTouched] = useState(!!item);
  const [newClient, setNewClient] = useState(false);
  const services = d.services.filter((s) => s.active || a.serviceIds.includes(s.id));
  const listPrice = a.serviceIds.reduce((t, id) => t + (d.services.find((s) => s.id === id)?.price ?? 0), 0);
  const duration = a.serviceIds.reduce((t, id) => t + (d.services.find((s) => s.id === id)?.duration ?? 0), 0);

  const toggleService = (id: string, on: boolean) => {
    const ids = on ? [...a.serviceIds, id] : a.serviceIds.filter((x) => x !== id);
    const lp = ids.reduce((t, x) => t + (d.services.find((s) => s.id === x)?.price ?? 0), 0);
    setA({ ...a, serviceIds: ids, price: priceTouched ? a.price : lp });
  };

  // Dubbele boeking: zelfde medewerker, zelfde dag, overlappende tijd.
  const clash = useMemo(() => {
    if (!a.time || !duration) return null;
    const toMin = (t: string) => +t.slice(0, 2) * 60 + +t.slice(3, 5);
    const start = toMin(a.time);
    const end = start + duration;
    return d.appointments.find((o) => {
      if (o.id === a.id || o.date !== a.date || o.staffId !== a.staffId || o.status !== "gepland") return false;
      const od = o.serviceIds.reduce((t, id) => t + (d.services.find((s) => s.id === id)?.duration ?? 0), 0) || 60;
      const os = toMin(o.time);
      return start < os + od && os < end;
    });
  }, [a, d, duration]);

  const valid = !!a.date && !!a.time && !!a.clientId;

  return (
    <>
      <Modal isOpen size="lg" onOpenChange={(o) => !o && onClose()}>
        <ModalHeader title={item ? "Afspraak bewerken" : "Nieuwe afspraak"} description="Kies klant en behandelingen; de prijs wordt automatisch opgeteld." />
        <ModalBody>
          <div className="flex flex-col gap-4">
            <FormGrid>
              <DateInput label="Datum" value={a.date} onChange={(v) => setA({ ...a, date: v })} />
              <TimeInput label="Tijd" value={a.time} onChange={(v) => setA({ ...a, time: v })} />
            </FormGrid>
            <div className="flex items-end gap-2">
              <Pick
                label="Klant"
                placeholder={d.clients.length ? "Kies een klant" : "Nog geen klanten, maak er een aan"}
                value={a.clientId}
                onChange={(v) => setA({ ...a, clientId: v })}
                options={[...d.clients].sort((x, y) => x.name.localeCompare(y.name)).map((c) => ({ id: c.id, label: c.phone ? `${c.name} · ${c.phone}` : c.name }))}
              />
              <Button variant="secondary" leadingIcon={RiAddLine} onClick={() => setNewClient(true)}>Nieuw</Button>
            </div>
            <div className="flex flex-col gap-2">
              <p className="text-body-medium text-text-primary">Behandelingen</p>
              {services.length === 0 ? (
                <p className="rounded-xl bg-background-secondary-default p-3 text-body-regular text-text-secondary">
                  Nog geen behandelingen. Vul eerst de prijslijst in via “Behandelingen”.
                </p>
              ) : (
                <div className="grid max-h-56 grid-cols-1 gap-2 overflow-y-auto rounded-xl border border-border-button-default p-3 sm:grid-cols-2">
                  {services.map((s) => (
                    <Checkbox key={s.id} isSelected={a.serviceIds.includes(s.id)} onChange={(on) => toggleService(s.id, on)}>
                      <span className="flex w-full justify-between gap-2">
                        <span>{s.name}</span>
                        <span className="text-text-tertiary tabular-nums">{money(s.price)}</span>
                      </span>
                    </Checkbox>
                  ))}
                </div>
              )}
              {duration > 0 && <p className="text-caption-1-medium text-text-tertiary">Geschatte duur: {duration} min · prijslijst: {money(listPrice)}</p>}
            </div>
            <FormGrid>
              <MoneyInput
                label="Prijs"
                value={a.price}
                hint={priceTouched && a.price !== listPrice ? "Handmatig aangepast (korting of toeslag)" : undefined}
                onChange={(v) => { setPriceTouched(true); setA({ ...a, price: v }); }}
              />
              <Pick label="Medewerker" value={a.staffId} onChange={(v) => setA({ ...a, staffId: v })} options={d.staff.filter((s) => s.active || s.id === a.staffId).map((s) => ({ id: s.id, label: s.name }))} />
              <Pick label="Geboekt via" value={a.channel} onChange={(v) => setA({ ...a, channel: v })} options={CHANNELS.map((c) => ({ id: c, label: c }))} />
            </FormGrid>
            <Textarea label="Notities" rows={2} value={a.notes} onChange={(v) => setA({ ...a, notes: v })} placeholder="bv. wil nude kleur, ronde vorm" />
            {clash && (
              <p className="flex items-center gap-2 rounded-xl bg-background-secondary-default p-3 text-body-regular text-text-error-primary">
                <RiErrorWarningLine className="size-5 shrink-0" aria-hidden />
                Overlapt met {clientName(d, clash.clientId)} om {clash.time}.
              </p>
            )}
          </div>
        </ModalBody>
        <ModalFooter>
          <Button variant="secondary" onClick={onClose}>Annuleren</Button>
          <Button
            disabled={!valid}
            onClick={() => {
              upsert("appointments", a);
              toast.success(item ? "Afspraak bijgewerkt" : "Afspraak ingepland", { description: `${nlDate(a.date)} om ${a.time}` });
              onClose();
            }}
          >
            Opslaan
          </Button>
        </ModalFooter>
      </Modal>
      {newClient && <ClientModal item={null} onClose={() => setNewClient(false)} onSaved={(c) => setA((x) => ({ ...x, clientId: c.id }))} />}
    </>
  );
}

/* ------------------------------------------------------------ checkout */

export function CheckoutModal({ appt, onClose }: { appt: Appointment; onClose: () => void }) {
  const d = useData();
  const [amount, setAmount] = useState(appt.price);
  const [method, setMethod] = useState<PayMethod>("cash");
  const desc = serviceNames(d, appt.serviceIds) || "Behandeling";
  return (
    <Modal isOpen onOpenChange={(o) => !o && onClose()}>
      <ModalHeader title="Afrekenen" description={`${clientName(d, appt.clientId)} · ${desc}`} />
      <ModalBody>
        <div className="flex flex-col gap-4">
          <MoneyInput label="Te betalen" value={amount} onChange={setAmount} />
          <div className="flex flex-col gap-1.5">
            <p className="text-body-medium text-text-primary">Betaalmethode</p>
            <SegmentedControl aria-label="Betaalmethode" selectedKeys={[method]} onSelectionChange={(k) => { const v = [...k][0]; if (v) setMethod(v as PayMethod); }}>
              <SegmentedControlItem id="cash">Cash</SegmentedControlItem>
              <SegmentedControlItem id="bank">Bankoverschrijving</SegmentedControlItem>
            </SegmentedControl>
          </div>
        </div>
      </ModalBody>
      <ModalFooter>
        <Button variant="secondary" onClick={onClose}>Annuleren</Button>
        <Button
          leadingIcon={RiCheckLine}
          onClick={() => {
            checkout(appt, amount, method, desc);
            toast.success("Afgerekend", { description: `${money(amount)} · ${method === "cash" ? "cash" : "bank"}` });
            onClose();
          }}
        >
          Betaald
        </Button>
      </ModalFooter>
    </Modal>
  );
}

/* ------------------------------------------------------------ detail */

export function ApptDetail({ appt, onClose, onEdit, onCheckout }: { appt: Appointment; onClose: () => void; onEdit: () => void; onCheckout: () => void }) {
  const d = useData();
  const { ask, dialog } = useConfirm();
  const client = d.clients.find((c) => c.id === appt.clientId);
  const staff = d.staff.find((s) => s.id === appt.staffId);
  const wa = client ? waLink(client.phone, `Hoi ${client.name.split(" ")[0]}! Een herinnering aan je afspraak bij ${d.settings.salonName} op ${nlDate(appt.date)} om ${appt.time}. Tot dan! 💅`) : null;
  const setStatus = (status: Appointment["status"]) => {
    upsert("appointments", { ...appt, status });
    toast.success(status === "no-show" ? "Gemarkeerd als no-show" : status === "geannuleerd" ? "Afspraak geannuleerd" : "Status bijgewerkt");
    onClose();
  };
  return (
    <Modal isOpen size="lg" onOpenChange={(o) => !o && onClose()}>
      <ModalHeader title={client?.name ?? "Afspraak"} description={`${nlDate(appt.date)} om ${appt.time}`} />
      <ModalBody>
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-body-regular">
          <dt className="text-text-secondary">Status</dt><dd><StatusChip status={appt.status} /></dd>
          <dt className="text-text-secondary">Behandeling</dt><dd className="text-text-primary">{serviceNames(d, appt.serviceIds) || "—"}</dd>
          <dt className="text-text-secondary">Prijs</dt><dd className="text-text-primary tabular-nums">{money(appt.price)}</dd>
          <dt className="text-text-secondary">Medewerker</dt><dd className="text-text-primary">{staff?.name ?? "—"}</dd>
          <dt className="text-text-secondary">Geboekt via</dt><dd className="text-text-primary">{appt.channel}</dd>
          {client?.notes && (<><dt className="text-text-secondary">Voorkeuren</dt><dd className="text-text-primary">{client.notes}</dd></>)}
          {appt.notes && (<><dt className="text-text-secondary">Notities</dt><dd className="text-text-primary">{appt.notes}</dd></>)}
        </dl>
      </ModalBody>
      <ModalFooter className="flex-wrap">
        <Button variant="ghost" iconOnly leadingIcon={RiDeleteBinLine} aria-label="Verwijderen" onClick={() => ask({ title: "Afspraak verwijderen?", description: appt.saleId ? "De bijbehorende kassaverkoop blijft staan; verwijder die apart bij Kassa als dat nodig is." : undefined, onConfirm: () => { remove("appointments", appt.id); onClose(); } })} />
        {wa && appt.status === "gepland" && <ButtonLink variant="secondary" leadingIcon={RiWhatsappLine} href={wa} target="_blank" rel="noreferrer">Herinnering</ButtonLink>}
        <Button variant="secondary" leadingIcon={RiEdit2Line} onClick={onEdit}>Bewerken</Button>
        {appt.status === "gepland" && (
          <>
            <Button variant="secondary" leadingIcon={RiUserForbidLine} onClick={() => setStatus("no-show")}>No-show</Button>
            <Button variant="secondary" leadingIcon={RiCloseCircleLine} onClick={() => setStatus("geannuleerd")}>Afspraak annuleren</Button>
            <Button leadingIcon={RiCheckLine} onClick={onCheckout}>Afrekenen</Button>
          </>
        )}
        {(appt.status === "no-show" || appt.status === "geannuleerd") && (
          <Button variant="secondary" onClick={() => setStatus("gepland")}>Terugzetten naar gepland</Button>
        )}
      </ModalFooter>
      {dialog}
    </Modal>
  );
}

/* ------------------------------------------------------------ hook voor modals */

export function useApptFlow() {
  const [detail, setDetail] = useState<Appointment | null>(null);
  const [edit, setEdit] = useState<{ item: Appointment | null; date?: string } | null>(null);
  const [pay, setPay] = useState<Appointment | null>(null);
  const d = useData();
  const fresh = (a: Appointment | null) => (a ? d.appointments.find((x) => x.id === a.id) ?? null : null);
  const node = (
    <>
      {detail && fresh(detail) && (
        <ApptDetail
          appt={fresh(detail)!}
          onClose={() => setDetail(null)}
          onEdit={() => { setEdit({ item: fresh(detail) }); setDetail(null); }}
          onCheckout={() => { setPay(fresh(detail)); setDetail(null); }}
        />
      )}
      {edit && <ApptModal item={edit.item} defaultDate={edit.date} onClose={() => setEdit(null)} />}
      {pay && <CheckoutModal appt={pay} onClose={() => setPay(null)} />}
    </>
  );
  return { open: setDetail, create: (date?: string) => setEdit({ item: null, date }), node };
}

/* ------------------------------------------------------------ page */

export function ApptCard({ a, onClick, compact }: { a: Appointment; onClick: () => void; compact?: boolean }) {
  const d = useData();
  const overdue = a.status === "gepland" && a.date < today();
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx(
        "flex w-full cursor-pointer flex-col gap-1 rounded-xl border p-2.5 text-start outline-none transition-colors duration-150",
        "hover:bg-background-secondary-hover focus-visible:ring-2 focus-visible:ring-border-focus-ring",
        overdue ? "border-border-error-default" : "border-border-button-default",
        a.status === "geannuleerd" && "opacity-60",
      )}
    >
      <span className="flex items-center justify-between gap-2">
        <span className="text-caption-1-semibold text-text-primary tabular-nums">{a.time}</span>
        {(!compact || a.status !== "gepland") && <StatusChip status={a.status} />}
      </span>
      <span className="truncate text-body-medium text-text-primary">{clientName(d, a.clientId)}</span>
      {<span className="truncate text-caption-1-medium text-text-secondary">{serviceNames(d, a.serviceIds) || "—"}</span>}
      {overdue && <span className="text-caption-1-medium text-text-error-primary">Nog niet afgerekend</span>}
    </button>
  );
}

export function Afspraken() {
  const d = useData();
  const [view, setView] = useState<"week" | "lijst">("week");
  const [anchor, setAnchor] = useState(weekStart(today()));
  const flow = useApptFlow();
  const t = today();

  const days = Array.from({ length: 7 }, (_, i) => addDays(anchor, i));
  const weekAppts = d.appointments.filter((a) => a.date >= days[0] && a.date <= days[6]);
  const overdue = d.appointments.filter((a) => a.status === "gepland" && a.date < t);
  const upcoming = [...d.appointments].filter((a) => a.date >= t).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const past = [...d.appointments].filter((a) => a.date < t).sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time)).slice(0, 50);
  const ws = fromISO(days[0]);
  const weekTotal = weekAppts.filter((a) => a.status !== "geannuleerd" && a.status !== "no-show").reduce((s, a) => s + a.price, 0);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Afspraken"
        description="Boekingen uit WhatsApp, DM en Messenger komen hier samen. Na de behandeling: afrekenen."
        actions={
          <>
            <SegmentedControl aria-label="Weergave" selectedKeys={[view]} onSelectionChange={(k) => { const v = [...k][0]; if (v) setView(v as "week" | "lijst"); }}>
              <SegmentedControlItem id="week">Week</SegmentedControlItem>
              <SegmentedControlItem id="lijst">Lijst</SegmentedControlItem>
            </SegmentedControl>
            <Button leadingIcon={RiAddLine} onClick={() => flow.create()}>Afspraak inplannen</Button>
          </>
        }
      />

      {overdue.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border-error-default bg-background-primary-default px-4 py-3">
          <p className="flex items-center gap-2 text-body-medium text-text-primary">
            <RiErrorWarningLine className="size-5 text-foreground-icon-error" aria-hidden />
            {overdue.length} afspraak{overdue.length === 1 ? "" : "en"} in het verleden nog op “gepland”. Afrekenen of als no-show markeren, anders klopt de omzet niet.
          </p>
          <Button size="small" variant="secondary" onClick={() => flow.open(overdue[0])}>Bekijk eerste</Button>
        </div>
      )}

      {view === "week" ? (
        <Card
          title={`Week van ${ws.getDate()} ${MONTHS[ws.getMonth()]}`}
          action={
            <div className="flex items-center gap-2">
              <span className="hidden text-body-regular text-text-secondary sm:inline">{weekAppts.length} afspraken · verwacht {money(weekTotal)}</span>
              <Button size="small" variant="secondary" iconOnly leadingIcon={RiArrowLeftSLine} aria-label="Vorige week" onClick={() => setAnchor(addDays(anchor, -7))} />
              <Button size="small" variant="secondary" onClick={() => setAnchor(weekStart(t))}>Vandaag</Button>
              <Button size="small" variant="secondary" iconOnly leadingIcon={RiArrowRightSLine} aria-label="Volgende week" onClick={() => setAnchor(addDays(anchor, 7))} />
            </div>
          }
        >
          <div className="grid grid-cols-1 gap-3 md:grid-cols-7">
            {days.map((day) => {
              const list = weekAppts.filter((a) => a.date === day).sort((a, b) => a.time.localeCompare(b.time));
              const isToday = day === t;
              return (
                <div key={day} className={cx("flex min-h-40 flex-col gap-2 rounded-2xl p-2", isToday ? "bg-accent-50 ring-1 ring-accent-200" : "bg-background-secondary-default")}>
                  <div className="flex items-center justify-between px-1">
                    <span className={cx("text-caption-1-semibold", isToday ? "text-accent-700" : "text-text-secondary")}>{nlDate(day).split(" ").slice(0, 3).join(" ")}</span>
                    <Button size="xs" variant="ghost" iconOnly leadingIcon={RiAddLine} aria-label={`Afspraak op ${nlDateShort(day)}`} onClick={() => flow.create(day)} />
                  </div>
                  {list.map((a) => <ApptCard key={a.id} a={a} compact onClick={() => flow.open(a)} />)}
                </div>
              );
            })}
          </div>
        </Card>
      ) : (
        <div className="flex flex-col gap-6">
          {[{ title: "Komend", rows: upcoming }, { title: "Afgelopen (laatste 50)", rows: past }].map((g) => (
            <Card key={g.title} title={g.title}>
              {g.rows.length === 0 ? (
                <Empty icon={RiCalendarLine} title="Geen afspraken" />
              ) : (
                <Table aria-label={g.title}>
                  <TableHeader>
                    <TableColumn id="date" isRowHeader>Datum</TableColumn>
                    <TableColumn id="time">Tijd</TableColumn>
                    <TableColumn id="client">Klant</TableColumn>
                    <TableColumn id="svc">Behandeling</TableColumn>
                    <TableColumn id="price">Prijs</TableColumn>
                    <TableColumn id="ch">Via</TableColumn>
                    <TableColumn id="status">Status</TableColumn>
                  </TableHeader>
                  <TableBody>
                    {g.rows.map((a) => (
                      <TableRow key={a.id} id={a.id} onAction={() => flow.open(a)} className="cursor-pointer">
                        <TableCell>{nlDate(a.date)}</TableCell>
                        <TableCell className="tabular-nums">{a.time}</TableCell>
                        <TableCell>{clientName(d, a.clientId)}</TableCell>
                        <TableCell>{serviceNames(d, a.serviceIds) || "—"}</TableCell>
                        <TableCell className="tabular-nums">{money(a.price)}</TableCell>
                        <TableCell>{a.channel}</TableCell>
                        <TableCell><StatusChip status={a.status} /></TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </Card>
          ))}
        </div>
      )}
      {flow.node}
    </div>
  );
}
