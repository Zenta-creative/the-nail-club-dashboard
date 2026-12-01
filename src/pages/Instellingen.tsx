import { useEffect, useRef, useState } from "react";
import { RiCloudLine, RiDownloadLine, RiGlobalLine, RiKey2Line, RiHistoryLine, RiLinkUnlink, RiShieldCheckLine, RiUploadCloud2Line, RiUploadLine } from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { AlertDialog } from "@/components/base/modal/modal";
import { toast } from "@/components/base/toast/toast";
import { changePassword, hasWriteError } from "../lib/vault";
import { fetchWebBookings } from "../lib/web";
import { downloadBackup, getData, hasSaveError, replaceAll, resetAll, updateSettings, useData, validate, type Data } from "../lib/store";
import { daysBetween, localDay, money, nlDate, today } from "../lib/format";
import { connectCloud, fetchBackup, forgetCloud, getCloud, listBackups, OTHER_PASSWORD } from "../lib/cloud";
import { backupNow, cloudLastAt, markCloudConnected, useCloudStatus } from "../lib/autobackup";
import { IDLE_MINUTES } from "../ui/Gate";
import { Card, FormGrid, MoneyInput, NumInput, PageHeader, Pick } from "../ui/kit";

/** Dagen sinds de meest recente back-up, lokaal (download) of online. */
export const backupAge = (d: Data) => {
  const dates = [d.settings.lastBackupAt, cloudLastAt()].filter(Boolean) as string[];
  if (!dates.length) return Infinity;
  const latest = dates.sort().at(-1)!;
  return daysBetween(localDay(latest), today());
};
/** Is er al echte salondata ingevoerd? (De voorgeladen prijslijst telt niet mee.) */
export const hasData = (d: Data) => d.appointments.length + d.sales.length + d.expenses.length + d.clients.length + d.stock.length > 0;

const timeAgo = (iso: string) => {
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 1) return "zojuist";
  if (min < 60) return `${min} min geleden`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} uur geleden`;
  return `${Math.round(h / 24)} dagen geleden`;
};

function WebsiteCard() {
  const d = useData();
  const [url, setUrl] = useState(d.settings.webUrl);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const linked = !!d.settings.webUrl && !!d.settings.webToken;
  return (
    <Card title="Website-boekingen">
      <div className="flex flex-col gap-4">
        <p className="text-body-regular text-text-secondary">
          Koppel de website, dan verschijnen online aanvragen onder <em>Online aanvragen</em>. {linked ? "Gekoppeld." : "Nog niet gekoppeld."}
        </p>
        <FormGrid>
          <Input label="Adres van de website" value={url} onChange={setUrl} placeholder="https://…" />
          <Input label="Salon-code" type="password" value={code} onChange={setCode} hint={linked ? "Laat leeg om de huidige code te houden." : "Krijg je van Zenta."} />
        </FormGrid>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            leadingIcon={RiGlobalLine}
            disabled={busy || !url.trim() || (!code.trim() && !linked)}
            onClick={async () => {
              setBusy(true);
              const next = { webUrl: url.trim(), webToken: code.trim() || d.settings.webToken };
              try {
                await fetchWebBookings({ ...getData(), settings: { ...getData().settings, ...next } });
                updateSettings(next);
                setCode("");
                toast.success("Website gekoppeld");
              } catch (e) {
                toast.error("Koppelen mislukt", { description: (e as Error).message });
              } finally {
                setBusy(false);
              }
            }}
          >
            {linked ? "Opslaan en testen" : "Website koppelen"}
          </Button>
          {linked && <Button variant="ghost" onClick={() => { updateSettings({ webUrl: "", webToken: "" }); setUrl(""); toast.success("Ontkoppeld"); }}>Ontkoppelen</Button>}
        </div>
      </div>
    </Card>
  );
}

function PasswordCard() {
  const [cur, setCur] = useState("");
  const [nw, setNw] = useState("");
  const [nw2, setNw2] = useState("");
  const [busy, setBusy] = useState(false);
  const mismatch = nw2 !== "" && nw !== nw2;
  return (
    <Card title="Wachtwoord">
      <div className="flex flex-col gap-4">
        <p className="text-body-regular text-text-secondary">
          Hiermee log je in én wordt alles versleuteld, ook de online back-up. Na {IDLE_MINUTES} minuten zonder gebruik gaat het dashboard vanzelf op slot.
          <strong className="text-text-primary"> Wachtwoord kwijt = gegevens onleesbaar.</strong>
        </p>
        <Input label="Huidig wachtwoord" type="password" value={cur} onChange={setCur} />
        <FormGrid>
          <Input label="Nieuw wachtwoord (min. 10 tekens)" type="password" value={nw} onChange={setNw} />
          <Input label="Herhaal nieuw wachtwoord" type="password" value={nw2} onChange={setNw2} validationBehavior="aria" isInvalid={mismatch} hint={mismatch ? "Wachtwoorden zijn niet gelijk" : undefined} />
        </FormGrid>
        <div>
          <Button
            variant="secondary"
            leadingIcon={RiKey2Line}
            disabled={busy || !cur || nw.length < 10 || nw !== nw2}
            onClick={async () => {
              setBusy(true);
              try {
                await changePassword(cur, nw, getData(), getCloud());
                setCur(""); setNw(""); setNw2("");
                toast.success("Wachtwoord gewijzigd", { description: "Schrijf het nieuwe wachtwoord op een veilige plek op." });
                if (getCloud()) await backupNow().catch(() => undefined);
              } catch (e) {
                toast.error("Niet gewijzigd", { description: (e as Error).message });
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? "Bezig…" : "Wachtwoord wijzigen"}
          </Button>
        </div>
      </div>
    </Card>
  );
}

function OnlineBackup() {
  const st = useCloudStatus();
  const [linked, setLinked] = useState(!!getCloud());
  const [url, setUrl] = useState(getCloud()?.url ?? "");
  const [token, setToken] = useState("");
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [list, setList] = useState<{ day: string; at: string; size: number }[] | null>(null);
  const [restore, setRestore] = useState<{ data: Data; label: string } | null>(null);
  const [unlink, setUnlink] = useState(false);

  useEffect(() => {
    if (linked) listBackups().then(setList).catch(() => setList(null));
  }, [linked, st.lastAt]);

  if (!linked) {
    return (
      <Card title="Online back-up">
        <div className="flex flex-col gap-4">
          <p className="text-body-regular text-text-secondary">
            Eenmalig koppelen. Daarna gaat er automatisch een versleutelde kopie naar de back-upserver, hoogstens eens per 10 minuten na een wijziging.
            De back-up wordt versleuteld met je inlogwachtwoord; ook Zenta kan hem niet lezen.
            <strong className="text-text-primary"> Wachtwoord kwijt = online back-ups onbruikbaar.</strong> Schrijf het op een veilige plek op.
          </p>
          <FormGrid>
            <Input label="Adres back-upserver" placeholder="https://nailclub-backup.….workers.dev" value={url} onChange={setUrl} hint="Krijg je van Zenta." />
            <Input label="Back-upcode" type="password" value={token} onChange={setToken} hint="Krijg je van Zenta." />
            <Input label="Je inlogwachtwoord" type="password" value={pw} onChange={setPw} hint="Hetzelfde wachtwoord als waarmee je inlogt." />
          </FormGrid>
          <div>
            <Button
              leadingIcon={RiCloudLine}
              disabled={busy || !url || !token || !pw}
              onClick={async () => {
                setBusy(true);
                try {
                  let st0;
                  try {
                    st0 = await connectCloud(url, token, pw);
                  } catch (e) {
                    if ((e as Error).message !== OTHER_PASSWORD) throw e;
                    const ok = window.confirm(`${OTHER_PASSWORD}\n\nToch koppelen? Er komt een nieuwe back-up met je huidige wachtwoord. Oudere online back-ups blijven op de server, maar zijn alleen met het oude wachtwoord te openen.`);
                    if (!ok) return;
                    st0 = { latest: null };
                    await connectCloud(url, token, pw, true);
                  }
                  markCloudConnected();
                  setLinked(true);
                  setPw(""); setToken("");
                  toast.success("Online back-up gekoppeld", { description: st0.latest ? `Er staat al een back-up van ${nlDate(localDay(st0.latest.at))}.` : "Eerste back-up wordt nu gemaakt." });
                  if (!st0.latest) await backupNow();
                } catch (e) {
                  toast.error("Koppelen mislukt", { description: (e as Error).message });
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy ? "Bezig…" : "Koppelen"}
            </Button>
          </div>
        </div>
      </Card>
    );
  }

  return (
    <Card
      title="Online back-up"
      action={<Button size="small" variant="ghost" leadingIcon={RiLinkUnlink} onClick={() => setUnlink(true)}>Ontkoppelen</Button>}
    >
      <div className="flex flex-col gap-4">
        <div className="flex items-start gap-3 rounded-2xl bg-background-secondary-default p-4">
          <RiShieldCheckLine className={st.error ? "size-6 shrink-0 text-foreground-icon-error" : "size-6 shrink-0 text-brand-gold"} aria-hidden />
          <div className="flex flex-col gap-1">
            <p className="text-body-medium text-text-primary">
              {st.busy ? "Back-up wordt gemaakt…" : st.lastAt ? `Laatste online back-up: ${timeAgo(st.lastAt)}` : "Nog geen online back-up"}
              {st.dirty && !st.busy ? " · wijzigingen wachten" : ""}
            </p>
            <p className="text-body-regular text-text-secondary">{st.error ? `Laatste poging mislukt: ${st.error}` : "Automatisch, versleuteld. Dagkopieën worden 90 dagen bewaard."}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            leadingIcon={RiUploadCloud2Line}
            disabled={st.busy}
            onClick={() => backupNow().then(() => toast.success("Online back-up gemaakt")).catch((e) => toast.error("Mislukt", { description: (e as Error).message }))}
          >
            Nu back-uppen
          </Button>
        </div>
        {list && list.length > 0 && (
          <div className="flex flex-col gap-2">
            <p className="brand-caps text-[11px] text-brand-gold-muted">Terugzetten</p>
            <ul className="flex max-h-56 flex-col divide-y divide-separator-border overflow-y-auto rounded-xl border border-border-button-default">
              {list.map((b) => (
                <li key={b.day} className="flex items-center justify-between gap-3 px-3 py-2 text-body-regular">
                  <span className="text-text-primary">{nlDate(localDay(b.at))} <span className="text-text-tertiary">· laatst om {new Date(b.at).toLocaleTimeString("nl-NL", { hour: "2-digit", minute: "2-digit" })}</span></span>
                  <Button
                    size="small"
                    variant="secondary"
                    leadingIcon={RiHistoryLine}
                    onClick={async () => {
                      try {
                        const data = await fetchBackup(b.day);
                        setRestore({ data, label: nlDate(localDay(b.at)) });
                      } catch (e) {
                        toast.error("Openen mislukt", { description: (e as Error).message });
                      }
                    }}
                  >
                    Terugzetten
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      <AlertDialog
        isOpen={!!restore}
        onOpenChange={(o) => !o && setRestore(null)}
        variant="default"
        title={`Back-up van ${restore?.label ?? ""} terugzetten?`}
        description={restore ? `Alle huidige gegevens worden vervangen (${restore.data.appointments.length} afspraken, ${restore.data.sales.length} kassaregels, ${restore.data.clients.length} klanten). Wat je daarna hebt ingevoerd, gaat verloren.` : ""}
        confirmLabel="Terugzetten"
        cancelLabel="Annuleren"
        onConfirm={() => { if (restore) { replaceAll(restore.data); toast.success("Back-up teruggezet"); } setRestore(null); }}
        onCancel={() => setRestore(null)}
      />
      <AlertDialog
        isOpen={unlink}
        onOpenChange={(o) => !o && setUnlink(false)}
        variant="default"
        title="Online back-up ontkoppelen?"
        description="Er worden geen online back-ups meer gemaakt vanaf deze laptop. Bestaande back-ups blijven op de server staan."
        confirmLabel="Ontkoppelen"
        cancelLabel="Annuleren"
        onConfirm={() => { forgetCloud(); setLinked(false); setList(null); setUnlink(false); }}
        onCancel={() => setUnlink(false)}
      />
    </Card>
  );
}

export function Instellingen() {
  const d = useData();
  const s = d.settings;
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<Data | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [phrase, setPhrase] = useState("");

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Back-up & instellingen" description="Gegevens staan versleuteld in deze browser. De online back-up en het back-upbestand zijn je verzekering." />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <OnlineBackup />

        <Card title="Back-upbestand">
          <div className="flex flex-col gap-4">
            <p className="text-body-regular text-text-secondary">
              {s.lastBackupAt ? `Laatste bestand gedownload: ${nlDate(localDay(s.lastBackupAt))}.` : "Nog geen back-upbestand gedownload."} Extra zekerheid naast de online back-up:
              zet het bestand af en toe op een USB-stick of in Google Drive.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" leadingIcon={RiDownloadLine} onClick={() => { downloadBackup(); toast.success("Back-up gedownload", { description: "Zet het bestand op een veilige plek." }); }}>
                Back-up downloaden
              </Button>
              <Button variant="secondary" leadingIcon={RiUploadLine} onClick={() => fileRef.current?.click()}>Bestand terugzetten</Button>
              <input
                ref={fileRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={async (ev) => {
                  const f = ev.target.files?.[0];
                  ev.target.value = "";
                  if (!f) return;
                  try {
                    const parsed = JSON.parse(await f.text());
                    if (!validate(parsed)) throw new Error("ongeldig");
                    setPending(parsed);
                  } catch {
                    toast.error("Dit is geen geldig back-upbestand", { description: "Kies een bestand dat begint met “nailclub-backup”." });
                  }
                }}
              />
            </div>
            {(hasSaveError() || hasWriteError()) && <p className="text-body-medium text-text-error-primary">Let op: de laatste wijziging kon niet worden opgeslagen (opslag vol?). Maak direct een back-up.</p>}
          </div>
        </Card>

        <WebsiteCard />
        <PasswordCard />
        <Card title="Salon">
          <div className="flex flex-col gap-4">
            <FormGrid>
              <Input label="Naam van de salon" value={s.salonName} onChange={(v) => updateSettings({ salonName: v })} />
              <Input label="Naam eigenaresse" value={s.ownerName} onChange={(v) => updateSettings({ ownerName: v })} hint="Voor de begroeting op het overzicht." />
              <Input label="WhatsApp salon" value={s.whatsapp} onChange={(v) => updateSettings({ whatsapp: v })} />
              <Input label="Instagram" value={s.instagram} onChange={(v) => updateSettings({ instagram: v })} />
            </FormGrid>
            <Pick
              label="Taal van berichten aan klanten"
              value={s.messageLang}
              onChange={(v) => updateSettings({ messageLang: v })}
              options={[{ id: "nl", label: "Nederlands" }, { id: "en", label: "Engels (zoals de prijslijst)" }]}
            />
            <p className="text-body-regular text-text-secondary">
              In gebruik sinds {s.createdAt ? nlDate(localDay(s.createdAt)) : "—"} · {d.appointments.length} afspraken · {d.sales.length} kassaregels · {d.expenses.length} kostenposten
            </p>
          </div>
        </Card>

        <Card title="Salonbeleid">
          <div className="flex flex-col gap-4">
            <p className="text-body-regular text-text-secondary">Uit het “Salon Policy”-overzicht. Wordt gebruikt bij afrekenen, annuleren en in WhatsApp-bevestigingen.</p>
            <FormGrid>
              <MoneyInput label="Tot 15 min te laat" value={s.lateFeeShort} onChange={(v) => updateSettings({ lateFeeShort: v })} />
              <NumInput label="Aanbetaling vervalt bij annuleren binnen (uur)" value={s.cancelHours} min={0} max={168} onChange={(v) => updateSettings({ cancelHours: v })} />
              <MoneyInput label="Ruim te laat: vanaf" value={s.lateFeeLongMin} onChange={(v) => updateSettings({ lateFeeLongMin: v })} />
              <MoneyInput label="Ruim te laat: tot" value={s.lateFeeLongMax} onChange={(v) => updateSettings({ lateFeeLongMax: v })} />
            </FormGrid>
            <p className="text-caption-1-medium text-text-tertiary">Nu: {money(s.lateFeeShort)} tot 15 min, {money(s.lateFeeLongMin)}–{money(s.lateFeeLongMax)} daarna, aanbetaling niet terug binnen {s.cancelHours} uur.</p>
          </div>
        </Card>

        <Card title="Alles wissen" className="lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-body-regular text-text-secondary">Verwijdert alle gegevens uit deze browser (online back-ups blijven bestaan). Alleen doen met een recente back-up.</p>
            <Button variant="danger" onClick={() => setConfirmReset(true)}>Alles wissen…</Button>
          </div>
        </Card>
      </div>

      <AlertDialog
        isOpen={!!pending}
        onOpenChange={(o) => !o && setPending(null)}
        variant="default"
        title="Back-up terugzetten?"
        description={pending ? `Alle huidige gegevens worden vervangen door de back-up (${pending.appointments.length} afspraken, ${pending.sales.length} kassaregels, ${pending.clients.length} klanten).` : ""}
        confirmLabel="Terugzetten"
        cancelLabel="Annuleren"
        onConfirm={() => { if (pending) { replaceAll(pending); toast.success("Back-up teruggezet"); } setPending(null); }}
        onCancel={() => setPending(null)}
      />
      <AlertDialog
        isOpen={confirmReset}
        onOpenChange={(o) => { if (!o) { setConfirmReset(false); setPhrase(""); } }}
        title="Echt alles wissen?"
        description="Dit kan niet ongedaan worden gemaakt. Typ WISSEN om te bevestigen."
        confirmLabel="Alles wissen"
        cancelLabel="Annuleren"
        isConfirmDisabled={phrase !== "WISSEN"}
        onConfirm={() => { resetAll(); setConfirmReset(false); setPhrase(""); toast.success("Alle gegevens gewist"); }}
        onCancel={() => { setConfirmReset(false); setPhrase(""); }}
      >
        <Input aria-label="Bevestiging" placeholder="WISSEN" value={phrase} onChange={setPhrase} />
      </AlertDialog>
    </div>
  );
}
