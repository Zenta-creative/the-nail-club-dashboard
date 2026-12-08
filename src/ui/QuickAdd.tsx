import { useMemo, useState } from "react";
import { RiAddLine } from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { Modal, ModalBody, ModalFooter, ModalHeader } from "@/components/base/modal/modal";
import { SegmentedControl, SegmentedControlItem } from "@/components/base/segmented-control/segmented-control";
import { toast } from "@/components/base/toast/toast";
import {
  budgetKey, EXPENSE_CATEGORIES, getData, PERSONAL_CATEGORIES, uid, upsert, useData,
  type Data, type PayMethod,
} from "../lib/store";
import { inRange, money, periodRange, today } from "../lib/format";
import { DateInput, FormGrid, MoneyInput, Pick } from "./kit";

export type Scope = "prive" | "zaak";

const DEFAULT_CAT: Record<Scope, string> = { prive: "Boodschappen", zaak: "Producten & materiaal" };
const catsFor = (s: Scope): readonly string[] => (s === "prive" ? PERSONAL_CATEGORIES : EXPENSE_CATEGORIES);

/** Eerdere uitgaven, nieuwste eerst: om omschrijving → categorie te onthouden. */
function history(d: Data) {
  return [
    ...d.personal.filter((x) => x.type === "uitgave").map((x) => ({ date: x.date, desc: x.description, scope: "prive" as Scope, cat: x.category as string, method: x.method })),
    ...d.expenses.map((x) => ({ date: x.date, desc: x.description, scope: "zaak" as Scope, cat: x.category as string, method: x.method })),
  ]
    .map((x, i) => ({ ...x, i }))
    .sort((a, b) => b.date.localeCompare(a.date) || b.i - a.i);
}

/** Uitgegeven deze maand in een categorie (voor de budgetmelding). */
export function spentThisMonth(d: Data, scope: Scope, cat: string, ref = today()) {
  const r = periodRange("maand", ref);
  const list = scope === "prive"
    ? d.personal.filter((x) => x.type === "uitgave" && x.category === cat && inRange(x.date, r.from, r.to))
    : d.expenses.filter((x) => x.category === cat && inRange(x.date, r.from, r.to));
  return list.reduce((t, x) => t + x.amount, 0);
}

export function QuickAddModal({ onClose }: { onClose: () => void }) {
  const d = useData();
  const hist = useMemo(() => history(d), [d]);
  const recent = useMemo(() => {
    const seen = new Set<string>();
    return hist.filter((h) => {
      const k = h.desc.trim().toLowerCase();
      if (!k || seen.has(k)) return false;
      seen.add(k);
      return true;
    }).slice(0, 8);
  }, [hist]);

  const [amount, setAmount] = useState(0);
  const [desc, setDesc] = useState("");
  const [scope, setScope] = useState<Scope>("prive");
  const [cat, setCat] = useState(DEFAULT_CAT.prive);
  const [method, setMethod] = useState<PayMethod>(hist[0]?.method ?? "cash");
  const [date, setDate] = useState(today());
  const [touched, setTouched] = useState({ scope: false, cat: false, method: false });

  const changeScope = (s: Scope, keepCat?: string) => {
    setScope(s);
    setCat((c) => keepCat ?? (catsFor(s).includes(c) ? c : DEFAULT_CAT[s]));
  };

  const apply = (h: (typeof hist)[number]) => {
    if (!touched.scope) changeScope(h.scope, touched.cat ? undefined : h.cat);
    else if (!touched.cat && h.scope === scope) setCat(h.cat);
    if (!touched.method) setMethod(h.method);
  };

  const onDesc = (v: string) => {
    setDesc(v);
    const h = hist.find((x) => x.desc.trim().toLowerCase() === v.trim().toLowerCase());
    if (h) apply(h);
  };

  const save = () => {
    const description = desc.trim() || cat;
    if (scope === "prive") {
      upsert("personal", { id: uid(), date, type: "uitgave", category: cat as (typeof PERSONAL_CATEGORIES)[number], description, amount, method });
    } else {
      upsert("expenses", { id: uid(), date, category: cat as (typeof EXPENSE_CATEGORIES)[number], description, amount, method, fixed: false });
    }
    const budget = getData().settings.budgets?.[budgetKey(scope, cat)] ?? 0;
    const spent = spentThisMonth(getData(), scope, cat, date);
    if (budget > 0 && spent > budget) {
      toast.error(`Budget ${cat} overschreden`, { description: `${money(spent)} van ${money(budget)} deze maand` });
    } else {
      toast.success(`${description} · ${money(amount)}`, {
        description: budget > 0 ? `${cat}: ${money(spent)} van ${money(budget)} deze maand` : `${scope === "prive" ? "Privé" : "Zaak"} · ${cat}`,
      });
    }
    onClose();
  };

  return (
    <Modal isOpen onOpenChange={(o) => !o && onClose()}>
      <ModalHeader title="Uitgave toevoegen" description="Snel iets loggen. Typ je iets dat je eerder hebt gekocht, dan vult de rest zich vanzelf in." />
      <ModalBody>
        <div className="flex flex-col gap-4">
          <FormGrid>
            <MoneyInput label="Bedrag" value={amount} onChange={setAmount} />
            <Input label="Waarvoor" placeholder="bv. fles sap, benzine" value={desc} onChange={onDesc} autoFocus />
          </FormGrid>
          {recent.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <p className="text-caption-1-medium text-text-tertiary">Eerder gekocht</p>
              <div className="flex flex-wrap gap-2">
                {recent.map((h) => (
                  <Button key={h.desc} size="small" variant="secondary" onClick={() => { setDesc(h.desc); apply(h); }}>{h.desc}</Button>
                ))}
              </div>
            </div>
          )}
          <SegmentedControl
            aria-label="Zaak of privé"
            selectedKeys={[scope]}
            onSelectionChange={(k) => {
              const v = [...k][0] as Scope | undefined;
              if (v) { setTouched((t) => ({ ...t, scope: true })); changeScope(v); }
            }}
          >
            <SegmentedControlItem id="prive">Privé</SegmentedControlItem>
            <SegmentedControlItem id="zaak">Zaak</SegmentedControlItem>
          </SegmentedControl>
          <FormGrid>
            <Pick label="Categorie" value={cat} onChange={(v) => { setTouched((t) => ({ ...t, cat: true })); setCat(v); }} options={catsFor(scope).map((c) => ({ id: c, label: c }))} />
            <Pick label="Betaald met" value={method} onChange={(v) => { setTouched((t) => ({ ...t, method: true })); setMethod(v); }} options={[{ id: "cash", label: "Cash" }, { id: "bank", label: "Bank / pinnen" }]} />
            <DateInput label="Datum" value={date} onChange={setDate} />
          </FormGrid>
        </div>
      </ModalBody>
      <ModalFooter>
        <Button variant="secondary" onClick={onClose}>Annuleren</Button>
        <Button disabled={!(amount > 0) || !date} onClick={save}>Opslaan</Button>
      </ModalFooter>
    </Modal>
  );
}

/** Vaste knop rechtsonder, op elke pagina. */
export function QuickAddButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="fixed end-4 bottom-4 z-30 rounded-full shadow-lg lg:end-8 lg:bottom-8">
        <Button leadingIcon={RiAddLine} onClick={() => setOpen(true)} className="rounded-full">Uitgave</Button>
      </div>
      {open && <QuickAddModal onClose={() => setOpen(false)} />}
    </>
  );
}
