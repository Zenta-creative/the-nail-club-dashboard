import { useState, type ReactNode } from "react";
import { SegmentedControl, SegmentedControlItem } from "@/components/base/segmented-control/segmented-control";
import { AlertDialog } from "@/components/base/modal/modal";
import type { Period } from "../lib/format";

export function PeriodSwitch({ value, onChange }: { value: Period; onChange: (p: Period) => void }) {
  return (
    <SegmentedControl
      aria-label="Periode"
      selectedKeys={[value]}
      onSelectionChange={(keys) => {
        const k = [...keys][0];
        if (k) onChange(k as Period);
      }}
    >
      <SegmentedControlItem id="week">Deze week</SegmentedControlItem>
      <SegmentedControlItem id="maand">Deze maand</SegmentedControlItem>
      <SegmentedControlItem id="vorigemaand">Vorige maand</SegmentedControlItem>
      <SegmentedControlItem id="jaar">Dit jaar</SegmentedControlItem>
    </SegmentedControl>
  );
}

/** Verwijderknop-flow: geeft een functie terug die een bevestiging opent. */
export function useConfirm() {
  const [req, setReq] = useState<{ title: string; description?: ReactNode; onConfirm: () => void } | null>(null);
  const dialog = (
    <AlertDialog
      isOpen={!!req}
      onOpenChange={(o) => !o && setReq(null)}
      title={req?.title ?? ""}
      description={req?.description}
      confirmLabel="Verwijderen"
      cancelLabel="Annuleren"
      onConfirm={() => {
        req?.onConfirm();
        setReq(null);
      }}
      onCancel={() => setReq(null)}
    />
  );
  return { ask: setReq, dialog };
}

/** WhatsApp-link met Surinaams landnummer (597) als er geen landnummer is. */
export function waLink(phone: string, text: string) {
  let digits = phone.replace(/\D/g, "");
  if (!digits) return null;
  if (digits.startsWith("00")) digits = digits.slice(2);
  else if (digits.length <= 7) digits = "597" + digits;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}
