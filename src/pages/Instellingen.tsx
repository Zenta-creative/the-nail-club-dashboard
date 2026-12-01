import { useRef, useState } from "react";
import { RiDownloadLine, RiShieldCheckLine, RiUploadLine } from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { AlertDialog } from "@/components/base/modal/modal";
import { toast } from "@/components/base/toast/toast";
import { downloadBackup, hasSaveError, replaceAll, resetAll, updateSettings, useData, validate, type Data } from "../lib/store";
import { daysBetween, nlDate, today } from "../lib/format";
import { Card, PageHeader } from "../ui/kit";

export const backupAge = (d: Data) => (d.settings.lastBackupAt ? daysBetween(d.settings.lastBackupAt.slice(0, 10), today()) : Infinity);
export const hasData = (d: Data) => d.appointments.length + d.sales.length + d.expenses.length + d.clients.length + d.services.length + d.stock.length > 0;

export function Instellingen() {
  const d = useData();
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<Data | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [phrase, setPhrase] = useState("");
  const age = backupAge(d);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Back-up & instellingen" description="Alle gegevens staan alleen op deze laptop, in deze browser. Een back-up is je verzekering." />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card title="Back-up">
          <div className="flex flex-col gap-4">
            <div className="flex items-start gap-3 rounded-2xl bg-background-secondary-default p-4">
              <RiShieldCheckLine className={age <= 7 ? "size-6 shrink-0 text-foreground-icon-primary" : "size-6 shrink-0 text-foreground-icon-error"} aria-hidden />
              <div className="flex flex-col gap-1">
                <p className="text-body-medium text-text-primary">
                  {d.settings.lastBackupAt ? `Laatste back-up: ${nlDate(d.settings.lastBackupAt.slice(0, 10))}${age > 0 ? ` (${age} dagen geleden)` : " (vandaag)"}` : "Nog nooit een back-up gemaakt"}
                </p>
                <p className="text-body-regular text-text-secondary">
                  Maak minstens één keer per week een back-up en zet het bestand op een USB-stick, in Google Drive of mail het naar jezelf.
                  Wis je de browsergegevens of gaat de laptop kapot, dan zet je met dit bestand alles terug.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button leadingIcon={RiDownloadLine} onClick={() => { downloadBackup(); toast.success("Back-up gedownload", { description: "Zet het bestand nu op een veilige plek." }); }}>
                Back-up downloaden
              </Button>
              <Button variant="secondary" leadingIcon={RiUploadLine} onClick={() => fileRef.current?.click()}>Back-up terugzetten</Button>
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
            {hasSaveError() && <p className="text-body-medium text-text-error-primary">Let op: de laatste wijziging kon niet worden opgeslagen (opslag vol?). Maak direct een back-up.</p>}
          </div>
        </Card>

        <Card title="Salon">
          <div className="flex flex-col gap-4">
            <Input label="Naam van de salon" value={d.settings.salonName} onChange={(v) => updateSettings({ salonName: v })} hint="Staat in de zijbalk en in WhatsApp-herinneringen." />
            <Input label="Naam eigenaresse" value={d.settings.ownerName} onChange={(v) => updateSettings({ ownerName: v })} />
            <p className="text-body-regular text-text-secondary">
              In gebruik sinds {nlDate(d.settings.createdAt.slice(0, 10))} · {d.appointments.length} afspraken · {d.sales.length} verkopen · {d.expenses.length} kostenposten
            </p>
          </div>
        </Card>

        <Card title="Alles wissen" className="lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-body-regular text-text-secondary">Verwijdert alle gegevens van deze laptop. Alleen doen met een recente back-up op zak.</p>
            <Button variant="danger" onClick={() => setConfirmReset(true)}>Alles wissen…</Button>
          </div>
        </Card>
      </div>

      <AlertDialog
        isOpen={!!pending}
        onOpenChange={(o) => !o && setPending(null)}
        variant="default"
        title="Back-up terugzetten?"
        description={pending ? `Alle huidige gegevens worden vervangen door de back-up (${pending.appointments.length} afspraken, ${pending.sales.length} verkopen, ${pending.clients.length} klanten).` : ""}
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
