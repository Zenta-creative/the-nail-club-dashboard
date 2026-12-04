import { useMemo, useState } from "react";
import {
  RiAddLine, RiArrowLeftSLine, RiArrowRightSLine, RiCalendarLine, RiCheckLine, RiCloseCircleLine,
  RiDeleteBinLine, RiEdit2Line, RiUserForbidLine, RiWhatsappLine, RiErrorWarningLine, RiHandCoinLine,
} from "@remixicon/react";
import { Button, ButtonLink } from "@/components/base/buttons/button";
import { Textarea } from "@/components/base/textarea/textarea";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { Chip } from "@/components/base/badges/chip";
import { Modal, ModalBody, ModalFooter, ModalHeader } from "@/components/base/modal/modal";
import { SegmentedControl, SegmentedControlItem } from "@/components/base/segmented-control/segmented-control";
import { Table, TableBody, TableCell, TableColumn, TableHeader, TableRow } from "@/components/base/table/table";
import { toast } from "@/components/base/toast/toast";
import { cx } from "@/utils/cx";
import {
  checkout, closeAppointment, lineItems, recordDeposit, remove, SERVICE_CATEGORIES, uid, upsert, useData,
  type Appointment, type Channel, type Data, type PayMethod,
} from "../lib/store";
import { addDays, fromISO, money, money0, MONTHS, nlDate, nlDateShort, today, weekStart } from "../lib/format";
import { confirmationText, reminderText } from "../lib/messages";
import { Card, DateInput, Empty, FormGrid, MoneyInput, NumInput, PageHeader, Pick, StatusChip, TimeInput } from "../ui/kit";
import { useConfirm, waLink } from "../ui/shared";
import { ClientModal } from "./Klanten";
import { priceLabel } from "./Behandelingen";

const CHANNELS: Channel[] = ["WhatsApp", "Instagram DM", "Messenger", "Telefoon", "Walk-in", "Website", "Anders"];

/** Behandelingen van een afspraak als tekst, met aantallen (bv. "Removal per nail ×3"). */
export const apptLabel = (d: Data, a: Pick<Appointment, "serviceIds" | "serviceQty">) =>
  lineItems(d, a).map((l) => (l.qty > 1 ? `${l.service.name} ×${l.qty}` : l.service.name)).join(", ");
export const serviceNames = (d: Data, ids: string[]) => apptLabel(d, { serviceIds: ids });
export const clientName = (d: Data, id: string) => d.clients.find((c) => c.id === id)?.name ?? "Onbekende klant";

const startMs = (a: Pick<Appointment, "date" | "time">) => {
  const [y, m, dd] = a.date.split("-").map(Number);
  const [h, mi] = (a.time || "00:00").split(":").map(Number);
  return new Date(y, m - 1, dd, h, mi).getTime();
};
export const hoursUntil = (a: Pick<Appointment, "date" | "time">) => (startMs(a) - Date.now()) / 3600000;

/* ------------------------------------------------------------ edit modal */

export function ApptModal({ item, defaultDate, onClose }: { item: Appointment | null; defaultDate?: string; onClose: () => void }) {
  const d = useData();
  const [a, setA] = useState<Appointment>(
    item ?? {
      id: uid(), date: defaultDate ?? today(), time: "10:00", clientId: "", serviceIds: [], serviceQty: {},
      staffId: d.staff.find((s) => s.active)?.id ?? "", price: 0, status: "gepland", channel: "WhatsApp", notes: "",
    },
  );
  const [priceTouched, setPriceTouched] = useState(!!item);
  const [newClient, setNewClient] = useState(false);
  const services = d.services.filter((s) => s.active || a.serviceIds.includes(s.id));
  const groups = [...SERVICE_CATEGORIES, ...new Set(services.map((s) => s.category).filter((c) => !SERVICE_CATEGORIES.includes(c)))]
    .map((c) => ({ c, list: services.filter((s) => s.category === c).sort((x, y) => x.price - y.price) }))
    .filter((g) => g.list.length > 0);

  const items = lineItems(d, a);
  const listPrice = items.reduce((t, l) => t + l.amount, 0);
  // Duur per afspraak (v2.1): de combinatie bepaalt de tijd. Anders de som van bekende behandelduren.
  const apptDuration = (x: Appointment) => x.duration || lineItems(d, x).reduce((t, l) => t + l.service.duration * l.qty, 0);
  const duration = apptDuration(a);
  const hasRange = items.some((l) => l.service.priceMax);

  const recalc = (next: Appointment) => {
    const lp = lineItems(d, next).reduce((t, l) => t + l.amount, 0);
    setA({ ...next, price: priceTouched ? next.price : lp });
  };
  const toggleService = (id: string, on: boolean) =>
    recalc({ ...a, serviceIds: on ? [...a.serviceIds, id] : a.serviceIds.filter((x) => x !== id) });
  const setQty = (id: string, q: number) => recalc({ ...a, serviceQty: { ...a.serviceQty, [id]: Math.max(1, Math.round(q)) } });

  // Dubbele boeking: zelfde medewerker, zelfde dag, overlappende tijd (alleen als de duur bekend is).
  const clash = useMemo(() => {
    if (!a.time || !duration) return null;
    const toMin = (t: string) => +t.slice(0, 2) * 60 + +t.slice(3, 5);
    const start = toMin(a.time);
    const end = start + duration;
    return d.appointments.find((o) => {
      if (o.id === a.id || o.date !== a.date || o.staffId !== a.staffId || o.status !== "gepland") return false;
      const od = apptDuration(o);
      if (!od) return false;
      const os = toMin(o.time);
      return start < os + od && os < end;
    });
  }, [a, d, duration]);

  const valid = !!a.date && !!a.time && !!a.clientId;

  return (
    <>
      <Modal isOpen size="lg" onOpenChange={(o) => !o && onClose()}>
        <ModalHeader title={item ? "Afspraak bewerken" : "Nieuwe afspraak"} description="Kies de behandeling, en eventueel lengte, design en extra's. De prijs telt zichzelf op." />
        <ModalBody>
          <div className="flex flex-col gap-4">
            <FormGrid>
              <DateInput label="Datum" value={a.date} onChange={(v) => setA({ ...a, date: v })} />
              <TimeInput label="Tijd" value={a.time} onChange={(v) => setA({ ...a, time: v })} />
              <NumInput label="Duur (minuten, optioneel)" value={a.duration ?? 0} min={0} step={15} onChange={(v) => setA({ ...a, duration: v || undefined })} hint="Hangt af van de combinatie. Ingevuld = waarschuwing bij dubbele boeking." />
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
                  Nog geen behandelingen. Laad de prijslijst via “Behandelingen”.
                </p>
              ) : (
                <div className="flex max-h-80 flex-col gap-3 overflow-y-auto rounded-xl border border-border-button-default p-3">
                  {groups.map((g) => (
                    <div key={g.c} className="flex flex-col gap-1.5">
                      <p className="brand-caps text-[11px] text-brand-gold-muted">{g.c}</p>
                      <div className="grid grid-cols-1 gap-x-4 gap-y-1.5 sm:grid-cols-2">
                        {g.list.map((s) => {
                          const on = a.serviceIds.includes(s.id);
                          return (
                            <div key={s.id} className="flex items-center gap-2">
                              <Checkbox isSelected={on} onChange={(v) => toggleService(s.id, v)} className="flex-1">
                                <span className="flex w-full justify-between gap-2">
                                  <span>{s.name}</span>
                                  <span className="text-text-tertiary tabular-nums">{priceLabel(s).replace(" per stuk", "/st")}</span>
                                </span>
                              </Checkbox>
                              {on && s.perUnit && (
                                <div className="w-24 shrink-0">
                                  <NumInput label="" value={a.serviceQty?.[s.id] ?? 1} min={1} max={20} onChange={(v) => setQty(s.id, v)} />
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <p className="text-caption-1-medium text-text-tertiary">
                Prijslijst: {money(listPrice)}
                {duration > 0 ? ` · duur ca. ${duration} min` : ""}
                {hasRange ? " · bevat een prijsrange: pas de prijs zo nodig aan" : ""}
              </p>
            </div>
            <FormGrid>
              <MoneyInput
                label="Prijs"
                value={a.price}
                hint={priceTouched && a.price !== listPrice ? "Handmatig aangepast (korting of range)" : undefined}
                onChange={(v) => { setPriceTouched(true); setA({ ...a, price: v }); }}
              />
              <Pick label="Medewerker" value={a.staffId} onChange={(v) => setA({ ...a, staffId: v })} options={d.staff.filter((s) => s.active || s.id === a.staffId).map((s) => ({ id: s.id, label: s.name }))} />
              <Pick label="Geboekt via" value={a.channel} onChange={(v) => setA({ ...a, channel: v })} options={CHANNELS.map((c) => ({ id: c, label: c }))} />
            </FormGrid>
            <Textarea label="Notities" rows={2} value={a.notes} onChange={(v) => setA({ ...a, notes: v })} placeholder="bv. removal nodig, ook teennagels, kleurwens" />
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

/* ------------------------------------------------------------ afrekenen */

type Late = "optijd" | "kort" | "lang";

export function CheckoutModal({ appt, onClose }: { appt: Appointment; onClose: () => void }) {
  const d = useData();
  const s = d.settings;
  const [late, setLate] = useState<Late>("optijd");
  const [longFee, setLongFee] = useState(s.lateFeeLongMin);
  const lateFee = late === "kort" ? s.lateFeeShort : late === "lang" ? longFee : 0;
  const deposit = appt.deposit?.amount ?? 0;
  const [base, setBase] = useState(appt.price);
  const amount = Math.max(0, base + lateFee - deposit);
  const [method, setMethod] = useState<PayMethod>("cash");
  const desc = apptLabel(d, appt) || "Behandeling";
  return (
    <Modal isOpen onOpenChange={(o) => !o && onClose()}>
      <ModalHeader title="Afrekenen" description={`${clientName(d, appt.clientId)} · ${desc}`} />
      <ModalBody>
        <div className="flex flex-col gap-4">
          <MoneyInput label="Behandeling" value={base} onChange={setBase} />
          <div className="flex flex-col gap-1.5">
            <p className="text-body-medium text-text-primary">Op tijd gekomen?</p>
            <SegmentedControl aria-label="Te laat" selectedKeys={[late]} onSelectionChange={(k) => { const v = [...k][0]; if (v) setLate(v as Late); }}>
              <SegmentedControlItem id="optijd">Op tijd</SegmentedControlItem>
              <SegmentedControlItem id="kort">Tot 15 min (+{s.lateFeeShort})</SegmentedControlItem>
              <SegmentedControlItem id="lang">Ruim te laat</SegmentedControlItem>
            </SegmentedControl>
            {late === "lang" && (
              <MoneyInput
                label={`Toeslag (beleid: ${money(s.lateFeeLongMin)} – ${money(s.lateFeeLongMax)})`}
                value={longFee}
                onChange={(v) => setLongFee(Math.min(Math.max(v, 0), 100000))}
              />
            )}
          </div>
          <div className="flex flex-col gap-1.5">
            <p className="text-body-medium text-text-primary">Betaalmethode</p>
            <SegmentedControl aria-label="Betaalmethode" selectedKeys={[method]} onSelectionChange={(k) => { const v = [...k][0]; if (v) setMethod(v as PayMethod); }}>
              <SegmentedControlItem id="cash">Cash</SegmentedControlItem>
              <SegmentedControlItem id="bank">Bankoverschrijving</SegmentedControlItem>
            </SegmentedControl>
          </div>
          <dl className="grid grid-cols-[1fr_auto] gap-y-1 rounded-xl bg-background-secondary-default p-3 text-body-regular">
            <dt className="text-text-secondary">Behandeling</dt><dd className="tabular-nums text-text-primary">{money(base)}</dd>
            {lateFee > 0 && (<><dt className="text-text-secondary">Toeslag te laat</dt><dd className="tabular-nums text-text-primary">+ {money(lateFee)}</dd></>)}
            {deposit > 0 && (<><dt className="text-text-secondary">Aanbetaling al ontvangen</dt><dd className="tabular-nums text-text-primary">− {money(deposit)}</dd></>)}
            <dt className="mt-1 border-t border-separator-border pt-1 text-body-medium text-text-primary">Nu te betalen</dt>
            <dd className="mt-1 border-t border-separator-border pt-1 text-body-medium tabular-nums text-brand-gold-strong">{money(amount)}</dd>
          </dl>
        </div>
      </ModalBody>
      <ModalFooter>
        <Button variant="secondary" onClick={onClose}>Annuleren</Button>
        <Button
          leadingIcon={RiCheckLine}
          onClick={() => {
            checkout({ ...appt, price: base }, amount, method, lateFee ? `${desc} + toeslag te laat` : desc, lateFee);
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

/* ------------------------------------------------------------ aanbetaling */

function DepositModal({ appt, onClose }: { appt: Appointment; onClose: () => void }) {
  const d = useData();
  const [amount, setAmount] = useState(0);
  const [method, setMethod] = useState<PayMethod>("bank");
  const [date, setDate] = useState(today());
  return (
    <Modal isOpen onOpenChange={(o) => !o && onClose()}>
      <ModalHeader title="Aanbetaling ontvangen" description="Gaat bij afrekenen van het totaal af. Bij annuleren binnen de termijn of no-show vervalt hij." />
      <ModalBody>
        <div className="flex flex-col gap-4">
          <FormGrid>
            <MoneyInput label="Bedrag" value={amount} onChange={setAmount} />
            <DateInput label="Ontvangen op" value={date} onChange={setDate} />
          </FormGrid>
          <Pick label="Via" value={method} onChange={setMethod} options={[{ id: "bank", label: "Bankoverschrijving (online)" }, { id: "cash", label: "Cash in de salon" }]} />
        </div>
      </ModalBody>
      <ModalFooter>
        <Button variant="secondary" onClick={onClose}>Annuleren</Button>
        <Button
          disabled={amount <= 0}
          onClick={() => {
            recordDeposit(appt, amount, method, date, clientName(d, appt.clientId));
            toast.success("Aanbetaling vastgelegd", { description: `${money(amount)} staat in de kassa` });
            onClose();
          }}
        >
          Opslaan
        </Button>
      </ModalFooter>
    </Modal>
  );
}

/** Annuleren of no-show, met de aanbetalingsregel uit het salonbeleid als standaard. */
function CloseModal({ appt, status, onClose, onDone }: { appt: Appointment; status: "geannuleerd" | "no-show"; onClose: () => void; onDone: () => void }) {
  const d = useData();
  const hrs = hoursUntil(appt);
  const withinTerm = hrs < d.settings.cancelHours;
  const policyKeeps = status === "no-show" || withinTerm;
  const [keep, setKeep] = useState(policyKeeps);
  const dep = appt.deposit?.amount ?? 0;
  return (
    <Modal isOpen onOpenChange={(o) => !o && onClose()}>
      <ModalHeader
        title={status === "no-show" ? "Markeren als no-show" : "Afspraak annuleren"}
        description={`${clientName(d, appt.clientId)} · ${nlDate(appt.date)} om ${appt.time}`}
      />
      <ModalBody>
        {dep > 0 ? (
          <div className="flex flex-col gap-3">
            <p className="rounded-xl bg-background-secondary-default p-3 text-body-regular text-text-secondary">
              {status === "no-show"
                ? `Volgens het salonbeleid vervalt de aanbetaling van ${money(dep)} bij een no-show.`
                : withinTerm
                  ? `Geannuleerd binnen ${d.settings.cancelHours} uur voor de afspraak (${Math.max(0, Math.round(hrs))} uur van tevoren): volgens het beleid wordt de aanbetaling van ${money(dep)} niet terugbetaald.`
                  : `Geannuleerd ruim op tijd (${Math.round(hrs)} uur van tevoren): de aanbetaling van ${money(dep)} wordt volgens het beleid terugbetaald.`}
            </p>
            <SegmentedControl aria-label="Aanbetaling" selectedKeys={[keep ? "houden" : "terug"]} onSelectionChange={(k) => setKeep([...k][0] === "houden")}>
              <SegmentedControlItem id="houden">Aanbetaling houden</SegmentedControlItem>
              <SegmentedControlItem id="terug">Terugbetaald</SegmentedControlItem>
            </SegmentedControl>
            {keep !== policyKeeps && <p className="text-caption-1-medium text-text-tertiary">Je wijkt af van het beleid. Dat mag, het is jouw keuze.</p>}
          </div>
        ) : (
          <p className="text-body-regular text-text-secondary">Er is geen aanbetaling ontvangen voor deze afspraak.</p>
        )}
      </ModalBody>
      <ModalFooter>
        <Button variant="secondary" onClick={onClose}>Terug</Button>
        <Button
          variant={status === "no-show" ? "primary" : "danger"}
          onClick={() => {
            closeAppointment(appt, status, dep > 0 && keep);
            toast.success(status === "no-show" ? "Gemarkeerd als no-show" : "Afspraak geannuleerd", dep > 0 ? { description: keep ? `Aanbetaling ${money(dep)} blijft in de kassa` : "Aanbetaling uit de kassa gehaald" } : undefined);
            onDone();
          }}
        >
          {status === "no-show" ? "No-show" : "Annuleren bevestigen"}
        </Button>
      </ModalFooter>
    </Modal>
  );
}

/* ------------------------------------------------------------ detail */

export function ApptDetail({ appt, onClose, onEdit, onCheckout }: { appt: Appointment; onClose: () => void; onEdit: () => void; onCheckout: () => void }) {
  const d = useData();
  const { ask, dialog } = useConfirm();
  const [depOpen, setDepOpen] = useState(false);
  const [closing, setClosing] = useState<"geannuleerd" | "no-show" | null>(null);
  const client = d.clients.find((c) => c.id === appt.clientId);
  const staff = d.staff.find((s) => s.id === appt.staffId);
  const waConfirm = client ? waLink(client.phone, confirmationText(d, appt)) : null;
  const waRemind = client ? waLink(client.phone, reminderText(d, appt)) : null;
  return (
    <Modal isOpen size="lg" onOpenChange={(o) => !o && onClose()}>
      <ModalHeader title={client?.name ?? "Afspraak"} description={`${nlDate(appt.date)} om ${appt.time}`} />
      <ModalBody>
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-body-regular">
          <dt className="text-text-secondary">Status</dt><dd><StatusChip status={appt.status} /></dd>
          <dt className="text-text-secondary">Behandeling</dt><dd className="text-text-primary">{apptLabel(d, appt) || "—"}</dd>
          <dt className="text-text-secondary">Prijs</dt><dd className="text-text-primary tabular-nums">{money(appt.price)}{appt.lateFee ? ` + ${money(appt.lateFee)} toeslag te laat` : ""}</dd>
          <dt className="text-text-secondary">Aanbetaling</dt>
          <dd className="text-text-primary">
            {appt.deposit
              ? `${money(appt.deposit.amount)} ontvangen op ${nlDate(appt.deposit.date)} (${appt.deposit.method === "bank" ? "bank" : "cash"})${appt.depositForfeited ? " · vervallen" : ""}`
              : "Geen"}
          </dd>
          <dt className="text-text-secondary">Medewerker</dt><dd className="text-text-primary">{staff?.name ?? "—"}</dd>
          <dt className="text-text-secondary">Geboekt via</dt><dd className="text-text-primary">{appt.channel}</dd>
          {client?.notes && (<><dt className="text-text-secondary">Voorkeuren</dt><dd className="text-text-primary">{client.notes}</dd></>)}
          {appt.notes && (<><dt className="text-text-secondary">Notities</dt><dd className="text-text-primary">{appt.notes}</dd></>)}
        </dl>
        {appt.status === "gepland" && (waConfirm || waRemind) && (
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-separator-border pt-4">
            <span className="text-caption-1-medium text-text-tertiary">WhatsApp naar klant:</span>
            {waConfirm && <ButtonLink size="small" variant="secondary" leadingIcon={RiWhatsappLine} href={waConfirm} target="_blank" rel="noreferrer">Bevestiging + regels</ButtonLink>}
            {waRemind && <ButtonLink size="small" variant="secondary" leadingIcon={RiWhatsappLine} href={waRemind} target="_blank" rel="noreferrer">Herinnering</ButtonLink>}
          </div>
        )}
      </ModalBody>
      <ModalFooter className="flex-wrap">
        <Button variant="ghost" iconOnly leadingIcon={RiDeleteBinLine} aria-label="Verwijderen" onClick={() => ask({ title: "Afspraak verwijderen?", description: appt.saleId || appt.deposit ? "Betalingen in de kassa blijven staan; verwijder die apart bij Kassa als dat nodig is." : undefined, onConfirm: () => { remove("appointments", appt.id); onClose(); } })} />
        <Button variant="secondary" leadingIcon={RiEdit2Line} onClick={onEdit}>Bewerken</Button>
        {appt.status === "gepland" && (
          <>
            {!appt.deposit && <Button variant="secondary" leadingIcon={RiHandCoinLine} onClick={() => setDepOpen(true)}>Aanbetaling</Button>}
            <Button variant="secondary" leadingIcon={RiUserForbidLine} onClick={() => setClosing("no-show")}>No-show</Button>
            <Button variant="secondary" leadingIcon={RiCloseCircleLine} onClick={() => setClosing("geannuleerd")}>Afspraak annuleren</Button>
            <Button leadingIcon={RiCheckLine} onClick={onCheckout}>Afrekenen</Button>
          </>
        )}
        {(appt.status === "no-show" || appt.status === "geannuleerd") && (
          <Button variant="secondary" onClick={() => { upsert("appointments", { ...appt, status: "gepland", depositForfeited: undefined }); toast.success("Terug naar gepland"); }}>Terugzetten naar gepland</Button>
        )}
      </ModalFooter>
      {depOpen && <DepositModal appt={appt} onClose={() => setDepOpen(false)} />}
      {closing && <CloseModal appt={appt} status={closing} onClose={() => setClosing(null)} onDone={() => { setClosing(null); onClose(); }} />}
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
      {<span className="truncate text-caption-1-medium text-text-secondary">{apptLabel(d, a) || "—"}</span>}
      {a.deposit && a.status === "gepland" && <span><Chip variant="caption" color="yellow">Aanbet. {money0(a.deposit.amount)}</Chip></span>}
      {overdue && <span className="text-caption-1-medium text-text-error-primary">Nog niet afgerekend</span>}
    </button>
  );
}

export function Afspraken() {
  const d = useData();
  const [view, setView] = useState<"week" | "lijst">("week");
  const [anchor, setAnchor] = useState(weekStart(today()));
  const [pastShown, setPastShown] = useState(50);
  const flow = useApptFlow();
  const t = today();

  const days = Array.from({ length: 7 }, (_, i) => addDays(anchor, i));
  const weekAppts = d.appointments.filter((a) => a.date >= days[0] && a.date <= days[6]);
  const overdue = d.appointments.filter((a) => a.status === "gepland" && a.date < t);
  const upcoming = [...d.appointments].filter((a) => a.date >= t).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const pastAll = [...d.appointments].filter((a) => a.date < t).sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
  const past = pastAll.slice(0, pastShown);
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
                <div key={day} className={cx("flex min-h-40 flex-col gap-2 rounded-2xl p-2", isToday ? "bg-brand-gold-surface ring-1 ring-inset ring-brand-gold-ring" : "bg-background-secondary-default")}>
                  <div className="flex items-center justify-between px-1">
                    <span className={cx("text-caption-1-semibold", isToday ? "text-brand-gold" : "text-text-secondary")}>{nlDate(day).split(" ").slice(0, 3).join(" ")}</span>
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
          {[{ title: "Komend", rows: upcoming }, { title: `Afgelopen (${pastAll.length})`, rows: past }].map((g) => (
            <Card key={g.title} title={g.title}>
              {g.rows.length === 0 ? (
                <Empty icon={RiCalendarLine} title="Geen afspraken" />
              ) : (
                <Table aria-label={g.title}>
                  <TableHeader>
                    <TableColumn id="date" isRowHeader>Datum</TableColumn>
                    <TableColumn id="time">Tijd</TableColumn>
                    <TableColumn id="client">Klant</TableColumn>
                    <TableColumn id="svc" className="max-sm:hidden">Behandeling</TableColumn>
                    <TableColumn id="price" className="max-sm:hidden">Prijs</TableColumn>
                    <TableColumn id="ch" className="max-sm:hidden">Via</TableColumn>
                    <TableColumn id="status">Status</TableColumn>
                  </TableHeader>
                  <TableBody>
                    {g.rows.map((a) => (
                      <TableRow key={a.id} id={a.id} onAction={() => flow.open(a)} className="cursor-pointer">
                        <TableCell>{nlDate(a.date)}</TableCell>
                        <TableCell className="tabular-nums">{a.time}</TableCell>
                        <TableCell>{clientName(d, a.clientId)}</TableCell>
                        <TableCell className="max-sm:hidden">{apptLabel(d, a) || "—"}</TableCell>
                        <TableCell className="max-sm:hidden tabular-nums">{money(a.price)}</TableCell>
                        <TableCell className="max-sm:hidden">{a.channel}</TableCell>
                        <TableCell><StatusChip status={a.status} /></TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
              {g.rows === past && pastAll.length > past.length && (
                <div className="mt-4 flex justify-center">
                  <Button variant="secondary" onClick={() => setPastShown((n) => n + 50)}>
                    Meer tonen ({pastAll.length - past.length} over)
                  </Button>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
      {flow.node}
    </div>
  );
}
