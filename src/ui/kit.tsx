import type { ComponentType, ReactNode } from "react";
import { parseDate, parseTime, type CalendarDate, type Time } from "@internationalized/date";
import { cx } from "@/utils/cx";
import { DatePicker } from "@/components/base/date-picker/date-picker";
import { TimeField } from "@/components/base/time-field/time-field";
import { NumberField } from "@/components/base/number-field/number-field";
import { Select, SelectItem } from "@/components/base/select/select";
import { Label } from "@/components/base/input/label";
import { Chip, type ChipColor } from "@/components/base/badges/chip";
import { Switch } from "@/components/base/switch/switch";

type Icon = ComponentType<{ className?: string; "aria-hidden"?: boolean | "true" | "false" }>;

export function Card({ title, action, children, className, bodyClassName }: {
  title?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={cx("flex min-w-0 flex-col rounded-3xl border border-border-button-default bg-background-primary-default", className)}>
      {(title || action) && (
        <header className="flex items-center justify-between gap-3 px-4 pt-4 pb-3 sm:px-5">
          {title && <h2 className="brand-title text-[20px] leading-7">{title}</h2>}
          {action}
        </header>
      )}
      <div className={cx("min-w-0 px-4 pb-4 sm:px-5 sm:pb-5", !title && !action && "pt-4 sm:pt-5", bodyClassName)}>{children}</div>
    </section>
  );
}

export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex flex-col gap-1">
        <h1 className="brand-title text-[34px] leading-[1.15]">{title}</h1>
        {description && <p className="text-body-regular text-text-secondary">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Empty({ icon: IconC, title, text, action }: { icon: Icon; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-12 text-center">
      <span className="flex size-12 items-center justify-center rounded-full bg-background-secondary-default">
        <IconC className="size-6 text-foreground-icon-tertiary" aria-hidden />
      </span>
      <div className="flex flex-col gap-1">
        <p className="text-headline-medium text-text-primary">{title}</p>
        {text && <p className="max-w-sm text-body-regular text-text-secondary">{text}</p>}
      </div>
      {action}
    </div>
  );
}

/** Datumveld dat met ISO-strings (YYYY-MM-DD) werkt. */
export function DateInput({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  let cd: CalendarDate | null = null;
  try {
    cd = value ? parseDate(value) : null;
  } catch {
    cd = null;
  }
  return (
    <div className="flex flex-col gap-1.5">
      <Label>{label}</Label>
      <DatePicker aria-label={label} value={cd} onChange={(v) => onChange(v ? v.toString() : "")} />
    </div>
  );
}

/** Tijdveld dat met "HH:MM" werkt. */
export function TimeInput({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  let t: Time | null = null;
  try {
    t = value ? parseTime(value) : null;
  } catch {
    t = null;
  }
  return (
    <TimeField
      label={label}
      hourCycle={24}
      value={t}
      onChange={(v) => onChange(v ? v.toString().slice(0, 5) : "")}
    />
  );
}

export function MoneyInput({ label, value, onChange, hint }: { label: string; value: number; onChange: (v: number) => void; hint?: ReactNode }) {
  return (
    <NumberField
      label={label}
      hint={hint}
      value={Number.isFinite(value) ? value : 0}
      minValue={0}
      step={5}
      hideSteppers
      formatOptions={{ style: "currency", currency: "SRD", minimumFractionDigits: 2 }}
      onChange={(v) => onChange(Number.isFinite(v) ? v : 0)}
    />
  );
}

export function NumInput({ label, value, onChange, min = 0, max, step = 1, hint }: {
  label: string; value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number; hint?: ReactNode;
}) {
  return (
    <NumberField
      label={label}
      hint={hint}
      value={Number.isFinite(value) ? value : 0}
      minValue={min}
      maxValue={max}
      step={step}
      onChange={(v) => onChange(Number.isFinite(v) ? v : 0)}
    />
  );
}

export function Pick<T extends string>({ label, value, onChange, options, placeholder, className }: {
  label?: string;
  value: T | "";
  onChange: (v: T) => void;
  options: { id: T; label: ReactNode }[];
  placeholder?: string;
  className?: string;
}) {
  return (
    <Select
      label={label}
      aria-label={label ? undefined : placeholder}
      placeholder={placeholder ?? "Kies…"}
      className={cx("w-full", className)}
      triggerClassName="w-full"
      selectedKey={value || null}
      onSelectionChange={(k) => k != null && onChange(String(k) as T)}
    >
      {options.map((o) => (
        <SelectItem key={o.id} id={o.id} textValue={typeof o.label === "string" ? o.label : o.id}>
          {o.label}
        </SelectItem>
      ))}
    </Select>
  );
}

export function Toggle({ label, isSelected, onChange }: { label: string; isSelected: boolean; onChange: (v: boolean) => void }) {
  return (
    <Switch isSelected={isSelected} onChange={onChange}>
      {label}
    </Switch>
  );
}

export const STATUS_CHIP: Record<string, { color: ChipColor; label: string }> = {
  gepland: { color: "yellow", label: "Gepland" },
  voltooid: { color: "lime", label: "Voltooid" },
  "no-show": { color: "rose", label: "No-show" },
  geannuleerd: { color: "neutral", label: "Geannuleerd" },
};

export function StatusChip({ status }: { status: string }) {
  const s = STATUS_CHIP[status] ?? { color: "neutral" as ChipColor, label: status };
  return <Chip variant="caption" color={s.color}>{s.label}</Chip>;
}

export function MethodChip({ method }: { method: "cash" | "bank" }) {
  return <Chip variant="caption" color={method === "cash" ? "yellow" : "cyan"}>{method === "cash" ? "Cash" : "Bank"}</Chip>;
}

export function FormGrid({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">{children}</div>;
}
