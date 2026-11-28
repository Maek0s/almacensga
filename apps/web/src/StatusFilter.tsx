import { useId, useRef, useState } from "react";
import { Check, ChevronDown, Filter, List } from "lucide-react";
import { useI18n } from "./i18n";

type StatusFilterProps = {
  value: string;
  options: string[];
  onChange: (value: string) => void;
  label?: string;
  allLabel?: string;
  allValue?: string;
  formatOption?: (value: string) => string;
  disabled?: boolean;
};

export function StatusFilter({ value, options, onChange, label = "Estado", allLabel = "Cualquier estado", allValue = "all", formatOption, disabled }: StatusFilterProps) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const active = value !== allValue;
  const displayOption = (option: string) => t(option === allValue ? allLabel : formatOption?.(option) ?? option);

  function selectStatus(status: string) {
    onChange(status);
    setOpen(false);
    trigger.current?.focus();
  }

  return (
    <div
      className="relative min-w-0"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (!open || event.key !== "Escape") return;
        event.stopPropagation();
        setOpen(false);
        trigger.current?.focus();
      }}
    >
      <button
        ref={trigger}
        type="button"
        disabled={disabled}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((previous) => !previous)}
        className={`flex min-h-11 min-w-44 max-w-full items-center gap-2.5 rounded-xl border py-1.5 pl-1.5 pr-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 ${active || open ? "border-brand/40 bg-brand/5" : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"}`}
      >
        <span className={`grid size-8 shrink-0 place-items-center rounded-lg ${active ? "bg-brand text-white" : "bg-slate-100 text-slate-600"}`}>
          <Filter size={15} aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-xs font-medium leading-tight text-slate-600">{t(label)}</span>
          <span className={`block truncate text-sm font-semibold leading-tight ${active ? "text-brand" : "text-slate-800"}`}>
            {displayOption(value)}
          </span>
        </span>
        <ChevronDown size={15} className={`shrink-0 text-slate-500 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>

      {open && (
        <div id={panelId} className="absolute left-0 top-full z-30 mt-2 w-full rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl">
          <div role="group" aria-label={label === "Estado" ? t("Filtrar por estado") : t(label)} className="max-h-72 space-y-0.5 overflow-y-auto">
            {[allValue, ...options].map((option) => {
              const selected = value === option;
              const showAll = option === allValue;
              return (
                <button
                  key={option}
                  type="button"
                  disabled={disabled}
                  aria-pressed={selected}
                  onClick={() => selectStatus(option)}
                  className={`flex min-h-10 w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand ${selected ? "bg-brand/10 font-semibold text-brand" : "text-slate-700 hover:bg-slate-100"}`}
                >
                  {showAll && <List size={15} className="shrink-0" aria-hidden="true" />}
                  <span className="flex-1">{displayOption(option)}</span>
                  {selected && <Check size={16} className="shrink-0" aria-hidden="true" />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
