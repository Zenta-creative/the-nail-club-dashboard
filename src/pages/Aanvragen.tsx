import { useCallback, useEffect, useState } from "react";
import {
  RiCalendarCheckLine, RiCheckLine, RiCloseLine, RiErrorWarningLine, RiGiftLine, RiGlobalLine, RiKey2Line,
  RiRefreshLine, RiTimeLine, RiWhatsappLine,
} from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { Chip } from "@/components/base/badges/chip";
import { Modal, ModalBody, ModalFooter, ModalHeader } from "@/components/base/modal/modal";
import { toast } from "@/components/base/toast/toast";
import { getData, upsert, useData, type Data } from "../lib/store";
import { money, nlDate } from "../lib/format";
import { confirmationText } from "../lib/messages";
import {
  acceptWeb, declineWeb, fetchWebBookings, importedAppointment, importToAgenda, isLinked, proposeWeb, resetLink, type WebBooking,
} from "../lib/web";
import { Card, DateInput, Empty, FormGrid, PageHeader, TimeInput } from "../ui/kit";
import { waLink } from "../ui/shared";

/** Afspraken in de agenda die tegelijk vallen met deze aanvraag (zelfde dag, zelfde begintijd ±1 uur). */
function clashes(d: Data, date: string, time: string) {
  const m = (t: string) => +t.slice(0, 2) * 60 + +t.slice(3, 5);
  return d.appointments.filter((a) => a.date === date && a.status === "gepland" && Math.abs(m(a.time) - m(time)) < 60);
}

function ProposeModal({ b, onClose, onDone }: { b: WebBooking; onClose: () => void; onDone: () => void }) {
  const [date, setDate] = useState(b.date);
  const [time, setTime] = useState(b.time);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Modal isOpen onOpenChange={(o) => !o && onClose()}>
      <ModalHeader title="Ander tijdstip voorstellen" description={`${b.account.name} ziet je voorstel in haar account en kan akkoord geven.`} />
      <ModalBody>
        <div className="flex flex-col gap-4">
          <FormGrid>
            <DateInput label="Datum" value={date} onChange={setDate} />
            <TimeInput label="Tijd" value={time} onChange={setTime} />
          </FormGrid>
          <Input label="Bericht (optioneel)" value={note} onChange={setNote} placeholder="bv. 12:00 is al vol" />
        </div>
      </ModalBody>
      <ModalFooter>
        <Button variant="secondary" onClick={onClose}>Annuleren</Button>
        <Button
          disabled={busy || !date || !time}
          onClick={async () => {
            setBusy(true);
            try {
              await proposeWeb(getData(), b.id, date, time, note.trim());
              toast.success("Voorstel verstuurd", { description: `${nlDate(date)} om ${time}` });
              onDone();
              onClose();
            } catch (e) {
              toast.error("Niet gelukt", { description: (e as Error).message });
              setBusy(false);
            }
          }}
        >
          Voorstel versturen
        </Button>
      </ModalFooter>
    </Modal>
  );
}

function RequestCard({ b, onChanged, mode }: { b: WebBooking; onChanged: () => void; mode: "nieuw" | "akkoord" | "wacht" | "geannuleerd" }) {
  const d = useData();
  const [busy, setBusy] = useState(false);
  const [propose, setPropose] = useState(false);
  const clash = clashes(d, b.date, b.time);
  const local = importedAppointment(d, b.id);

  const act = async (fn: () => Promise<unknown>, ok: string, afterImport = false) => {
    setBusy(true);
    // WhatsApp-venster meteen openen (nog tijdens de klik), anders blokkeert de browser het.
    const wa = afterImport ? window.open("", "_blank") : null;
    try {
      await fn();
      if (afterImport) {
        const appt = importToAgenda(b) ?? importedAppointment(getData(), b.id) ?? null;
        const url = appt ? waLink(b.account.phone, confirmationText(getData(), appt)) : null;
        if (url && wa) wa.location.href = url;
        else wa?.close();
        toast.success(ok, { description: "Staat in de agenda. De WhatsApp-bevestiging staat klaar." });
      } else toast.success(ok);
      onChanged();
    } catch (e) {
      wa?.close();
      toast.error("Niet gelukt", { description: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className="flex flex-col gap-3 rounded-2xl border border-border-button-default bg-background-primary-default p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <p className="text-headline-medium text-text-primary">{b.account.name}</p>
          <p className="text-body-regular text-text-secondary">{b.account.phone} · {b.account.email}</p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <p className="text-body-medium text-text-primary">{nlDate(b.date)} om {b.time}</p>
          {b.status === "voorstel" && b.proposed && <p className="text-caption-1-medium text-text-tertiary">Voorgesteld: {nlDate(b.proposed.date)} om {b.proposed.time}</p>}
        </div>
      </div>
      <p className="text-body-regular text-text-primary">
        {b.services.map((s) => (s.qty > 1 ? `${s.name} × ${s.qty}` : s.name)).join(", ")}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-body-medium tabular-nums text-text-primary">{money(b.price)}</span>
        {b.discount && <Chip color="soft">{b.discount.label} −{b.discount.pct}% (van {money(b.listPrice)})</Chip>}
        {b.goodieBag && <Chip color="soft"><span className="flex items-center gap-1"><RiGiftLine className="size-3.5" aria-hidden /> Goodie bag</span></Chip>}
      </div>
      {b.note && <p className="text-body-regular text-text-secondary">“{b.note}”</p>}
      {mode !== "geannuleerd" && clash.length > 0 && (
        <p className="flex items-center gap-2 text-body-medium text-text-error-primary">
          <RiErrorWarningLine className="size-5 shrink-0" aria-hidden /> Rond dit tijdstip staat al: {clash.map((c) => `${d.clients.find((x) => x.id === c.clientId)?.name ?? "afspraak"} om ${c.time}`).join(", ")}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {mode === "nieuw" && (
          <>
            <Button size="small" leadingIcon={RiCheckLine} disabled={busy} onClick={() => act(() => acceptWeb(getData(), b.id), "Aanvraag geaccepteerd", true)}>Accepteren</Button>
            <Button size="small" variant="secondary" leadingIcon={RiTimeLine} disabled={busy} onClick={() => setPropose(true)}>Ander tijdstip</Button>
            <Button size="small" variant="ghost" leadingIcon={RiCloseLine} disabled={busy} onClick={() => {
              const note = window.prompt("Weigeren. Bericht voor de klant (optioneel):", "Helaas, dit lukt niet. Stuur ons een WhatsApp voor een ander moment.");
              if (note !== null) void act(() => declineWeb(getData(), b.id, note), "Aanvraag geweigerd");
            }}>Weigeren</Button>
          </>
        )}
        {mode === "akkoord" && (
          <Button size="small" leadingIcon={RiCalendarCheckLine} disabled={busy} onClick={() => act(async () => undefined, "Afspraak bevestigd", true)}>In agenda zetten</Button>
        )}
        {mode === "wacht" && (
          <Button size="small" variant="ghost" leadingIcon={RiCloseLine} disabled={busy} onClick={() => act(() => declineWeb(getData(), b.id, "Voorstel ingetrokken"), "Voorstel ingetrokken")}>Voorstel intrekken</Button>
        )}
        {mode === "geannuleerd" && local && local.status === "gepland" && (
          <Button size="small" variant="secondary" disabled={busy} onClick={() => { upsert("appointments", { ...local, status: "geannuleerd" }); toast.success("Ook in de agenda geannuleerd"); }}>Ook in agenda annuleren</Button>
        )}
        <Button size="small" variant="ghost" leadingIcon={RiWhatsappLine} onClick={() => { const u = waLink(b.account.phone, `Hoi ${b.account.name.split(" ")[0]}, `); if (u) window.open(u, "_blank", "noopener"); }}>WhatsApp</Button>
      </div>
      {propose && <ProposeModal b={b} onClose={() => setPropose(false)} onDone={onChanged} />}
    </li>
  );
}

function ResetLinkCard() {
  const [email, setEmail] = useState("");
  const [link, setLink] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <Card title="Wachtwoord vergeten?" className="lg:self-start">
      <div className="flex flex-col gap-3">
        <p className="text-body-regular text-text-secondary">Maak een herstel-link (48 uur geldig) en stuur die via WhatsApp naar de klant.</p>
        <Input label="E-mail van de klant" type="email" value={email} onChange={(v) => { setEmail(v); setLink(null); }} />
        <div>
          <Button size="small" variant="secondary" leadingIcon={RiKey2Line} disabled={busy || !email.includes("@")} onClick={async () => {
            setBusy(true);
            try {
              setLink((await resetLink(getData(), email.trim())).url);
            } catch (e) {
              toast.error("Niet gelukt", { description: (e as Error).message });
            } finally {
              setBusy(false);
            }
          }}>Herstel-link maken</Button>
        </div>
        {link && (
          <div className="flex flex-col gap-2 rounded-2xl bg-background-secondary-default p-3">
            <p className="break-all text-caption-1-medium text-text-primary" dir="ltr">{link}</p>
            <div className="flex flex-wrap gap-2">
              <Button size="small" variant="secondary" onClick={async () => { await navigator.clipboard.writeText(link); toast.success("Gekopieerd"); }}>Kopiëren</Button>
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}

/** Aantal aanvragen dat op de eigenaresse wacht (voor de badge in de zijbalk). */
export const pendingCount = (list: WebBooking[], d: Data) =>
  list.filter((b) => b.status === "aangevraagd" || (b.status === "bevestigd" && !importedAppointment(d, b.id))).length;

export function Aanvragen() {
  const d = useData();
  const [list, setList] = useState<WebBooking[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setList(await fetchWebBookings(getData()));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isLinked(getData())) return;
    const first = setTimeout(() => void load(), 0);
    const t = setInterval(() => void load(), 60_000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [load]);

  if (!isLinked(d)) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Online aanvragen" description="Boekingen van klanten via de website." />
        <Card>
          <Empty icon={RiGlobalLine} title="Nog niet gekoppeld" text="Vul bij Back-up & instellingen het adres van de website en de salon-code in." action={<Button size="small" onClick={() => { window.location.hash = "#/instellingen"; }}>Naar instellingen</Button>} />
        </Card>
      </div>
    );
  }

  const groups = list
    ? {
        nieuw: list.filter((b) => b.status === "aangevraagd"),
        akkoord: list.filter((b) => b.status === "bevestigd" && !importedAppointment(d, b.id)),
        wacht: list.filter((b) => b.status === "voorstel"),
        geannuleerd: list.filter((b) => b.status === "geannuleerd" && importedAppointment(d, b.id)?.status === "gepland"),
      }
    : null;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Online aanvragen"
        description="Klanten vragen een moment aan via de website. Accepteer, stel een ander tijdstip voor of weiger. Geaccepteerd komt vanzelf in de agenda."
        actions={<Button variant="secondary" leadingIcon={RiRefreshLine} disabled={loading} onClick={() => void load()}>Vernieuwen</Button>}
      />
      {error && (
        <div className="flex items-center gap-3 rounded-2xl border border-border-error-default bg-background-primary-default px-4 py-3">
          <RiErrorWarningLine className="size-5 shrink-0 text-foreground-icon-error" aria-hidden />
          <p className="text-body-medium text-text-primary">{error}</p>
        </div>
      )}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="flex flex-col gap-6 lg:col-span-2">
          {!groups ? (
            <Card><p className="text-body-regular text-text-secondary">{loading ? "Ophalen…" : "Nog niets opgehaald."}</p></Card>
          ) : (
            <>
              <Card title={`Nieuw (${groups.nieuw.length})`}>
                {groups.nieuw.length === 0 ? <p className="text-body-regular text-text-secondary">Geen nieuwe aanvragen.</p> : <ul className="flex flex-col gap-3">{groups.nieuw.map((b) => <RequestCard key={b.id} b={b} mode="nieuw" onChanged={load} />)}</ul>}
              </Card>
              {groups.akkoord.length > 0 && (
                <Card title="Klant akkoord met je voorstel">
                  <ul className="flex flex-col gap-3">{groups.akkoord.map((b) => <RequestCard key={b.id} b={b} mode="akkoord" onChanged={load} />)}</ul>
                </Card>
              )}
              {groups.wacht.length > 0 && (
                <Card title="Wacht op de klant">
                  <ul className="flex flex-col gap-3">{groups.wacht.map((b) => <RequestCard key={b.id} b={b} mode="wacht" onChanged={load} />)}</ul>
                </Card>
              )}
              {groups.geannuleerd.length > 0 && (
                <Card title="Door klant geannuleerd">
                  <ul className="flex flex-col gap-3">{groups.geannuleerd.map((b) => <RequestCard key={b.id} b={b} mode="geannuleerd" onChanged={load} />)}</ul>
                </Card>
              )}
            </>
          )}
        </div>
        <ResetLinkCard />
      </div>
    </div>
  );
}
