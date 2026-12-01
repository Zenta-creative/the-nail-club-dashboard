import { useEffect, useState, type ReactNode } from "react";
import { RiDeleteBin6Line, RiLockLine, RiShieldKeyholeLine } from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { ThemeToggle } from "@/components/application/theme/theme-toggle";
import { dropPlainCloud, lockNow, setup, unlock, vaultMode, wipeDevice, type VaultMode } from "../lib/vault";
import { startAutoBackup } from "../lib/autobackup";

/** Na zoveel minuten zonder aanraken/typen gaat het dashboard op slot. */
export const IDLE_MINUTES = 15;

function useIdleLock(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const limit = IDLE_MINUTES * 60 * 1000;
    let last = Date.now();
    let timer: ReturnType<typeof setTimeout>;
    const arm = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void lockNow(), limit);
    };
    const touch = () => {
      last = Date.now();
      arm();
    };
    // Terug in het tabblad of de app na lange tijd (timers lopen dan soms niet door): direct op slot.
    const visible = () => {
      if (document.visibilityState === "visible" && Date.now() - last >= limit) void lockNow();
    };
    const events = ["pointerdown", "keydown", "wheel", "touchstart"] as const;
    events.forEach((e) => window.addEventListener(e, touch, { passive: true }));
    document.addEventListener("visibilitychange", visible);
    arm();
    return () => {
      clearTimeout(timer);
      events.forEach((e) => window.removeEventListener(e, touch));
      document.removeEventListener("visibilitychange", visible);
    };
  }, [active]);
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background-full p-4">
      <div className="absolute end-4 top-4">
        <ThemeToggle appearance="segmented" size="small" />
      </div>
      <section className="flex w-full max-w-md flex-col gap-6 rounded-3xl border border-border-button-default bg-background-primary-default p-6 sm:p-8">
        <div className="flex flex-col items-center gap-3 text-center">
          <span aria-hidden className="flex h-14 w-12 items-center justify-center rounded-full border border-brand-gold-muted font-display text-[20px] font-semibold italic text-brand-gold">
            NC
          </span>
          <p className="brand-caps text-[14px] text-brand-gold-strong">The Nail Club</p>
        </div>
        {children}
      </section>
    </main>
  );
}

function LockScreen({ mode, onOpen }: { mode: VaultMode; onOpen: () => void }) {
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [forgot, setForgot] = useState(false);
  const isNew = mode.kind === "new";
  const mismatch = isNew && pw2 !== "" && pw !== pw2;
  const ready = isNew ? pw.length >= 10 && pw === pw2 : pw.length > 0;

  const submit = async () => {
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    try {
      if (mode.kind === "locked") await unlock(pw);
      else await setup(pw);
      onOpen();
    } catch (e) {
      setError((e as Error).message);
      setPw("");
      setPw2("");
      setBusy(false);
    }
  };

  if (forgot) {
    return (
      <Shell>
        <div className="flex flex-col gap-3">
          <h1 className="brand-title text-center text-[26px] leading-8">Wachtwoord vergeten</h1>
          <p className="text-body-regular text-text-secondary">
            Zonder wachtwoord kan niemand de gegevens openen, ook Zenta niet. Dat is de bescherming.
            Je online back-ups gebruiken hetzelfde wachtwoord en zijn dan ook niet te openen.
          </p>
          <p className="text-body-regular text-text-secondary">
            Heb je een <strong className="text-text-primary">back-upbestand</strong> gedownload? Wis dan dit apparaat, kies een nieuw wachtwoord en zet het bestand terug via <em>Back-up &amp; instellingen</em>.
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <Button
            variant="secondary"
            leadingIcon={RiDeleteBin6Line}
            onClick={() => {
              if (window.confirm("Alle gegevens op dit apparaat wissen? Dit kan niet ongedaan worden gemaakt.")) {
                wipeDevice();
                window.location.reload();
              }
            }}
          >
            Dit apparaat wissen en opnieuw beginnen
          </Button>
          <Button variant="ghost" onClick={() => setForgot(false)}>Terug naar inloggen</Button>
        </div>
      </Shell>
    );
  }

  return (
    <Shell>
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div className="flex flex-col gap-2 text-center">
          <h1 className="brand-title text-[28px] leading-9">
            {mode.kind === "locked" ? "Inloggen" : "Beveilig je dashboard"}
          </h1>
          <p className="text-body-regular text-text-secondary">
            {mode.kind === "locked"
              ? "Je gegevens staan versleuteld op dit apparaat."
              : mode.kind === "migrate"
                ? "Vul het wachtwoord in dat je bij de online back-up hebt gekozen. Daarmee log je voortaan in, en je gegevens worden op dit apparaat versleuteld."
                : "Kies een wachtwoord van minstens 10 tekens. Je gegevens worden ermee versleuteld. Gebruik hetzelfde wachtwoord later voor de online back-up."}
          </p>
        </div>
        <Input label="Wachtwoord" type="password" value={pw} onChange={(v) => { setPw(v); setError(null); }} autoFocus validationBehavior="aria" isInvalid={!!error} hint={error ?? undefined} />
        {isNew && (
          <Input label="Herhaal wachtwoord" type="password" value={pw2} onChange={setPw2} validationBehavior="aria" isInvalid={mismatch} hint={mismatch ? "Wachtwoorden zijn niet gelijk" : undefined} />
        )}
        <Button type="submit" leadingIcon={mode.kind === "locked" ? RiLockLine : RiShieldKeyholeLine} disabled={!ready || busy}>
          {busy ? "Bezig…" : mode.kind === "locked" ? "Inloggen" : "Beveiligen en openen"}
        </Button>
        {mode.kind === "locked" && (
          <Button variant="ghost" onClick={() => setForgot(true)}>Wachtwoord vergeten?</Button>
        )}
        {mode.kind === "migrate" && (
          <Button
            variant="ghost"
            onClick={() => {
              if (window.confirm("Back-upwachtwoord vergeten? De online back-up wordt op dit apparaat ontkoppeld; je gegevens blijven staan. Daarna kies je een nieuw wachtwoord en koppel je de back-up opnieuw.")) {
                dropPlainCloud();
                window.location.reload();
              }
            }}
          >
            Back-upwachtwoord vergeten?
          </Button>
        )}
        {isNew && (
          <p className="text-caption-1-medium text-text-tertiary">
            Schrijf het wachtwoord op een veilige plek op. Wachtwoord kwijt = gegevens onleesbaar.
          </p>
        )}
      </form>
    </Shell>
  );
}

/** Toont het inlogscherm tot de kluis open is, daarna het dashboard. */
export function Gate({ children }: { children: ReactNode }) {
  const [mode] = useState<VaultMode>(() => vaultMode());
  const [open, setOpen] = useState(false);
  useIdleLock(open);

  if (!open) {
    return (
      <LockScreen
        mode={mode}
        onOpen={() => {
          startAutoBackup();
          setOpen(true);
        }}
      />
    );
  }
  return <>{children}</>;
}
