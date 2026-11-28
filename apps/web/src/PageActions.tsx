import { useState, type FormEvent } from "react";
import { ArrowDownToLine, ArrowLeftRight, Boxes, CheckCircle2, ClipboardList, Code2, Database, FileCode2, MapPin, PackageOpen, Plus, Printer, RotateCcw, Save, Settings2, Trash2, Truck, Users, X, type LucideIcon } from "lucide-react";
import type { PageAction, PageActionVariant, WorkspaceResource } from "./workspace";
import { configurableScreens } from "./navigation";
import { useI18n } from "./i18n";

const actionButtonClass: Record<PageActionVariant, string> = {
  primary: "bg-brand text-white shadow-sm hover:bg-blue-700",
  secondary: "border border-slate-200 bg-white text-slate-700 hover:border-blue-200 hover:bg-blue-50 hover:text-brand",
  danger: "border border-red-200 bg-red-50 text-red-700 hover:bg-red-100",
};

const actionIcons: Record<string, LucideIcon> = {
  "new-stock-movement": ArrowLeftRight,
  "adjust-stock": RotateCcw,
  "view-stock-movements": ArrowLeftRight,
  "new-receipt": ArrowDownToLine,
  "validate-receipt": CheckCircle2,
  "new-picking-wave": ClipboardList,
  "assign-picker": Users,
  "start-picking": PackageOpen,
  "new-shipment": Truck,
  "confirm-load": CheckCircle2,
  "print-shipping-label": Printer,
  "new-installation": MapPin,
  "sync-installations": RotateCcw,
  "new-location": MapPin,
  "import-layout": FileCode2,
  "print-location-labels": Printer,
  "new-movement": ArrowLeftRight,
  "confirm-movement": CheckCircle2,
  "new-inventory-count": ClipboardList,
  "approve-differences": CheckCircle2,
  "new-query": Database,
  "test-query": Code2,
  "new-user": Users,
  "expire-sessions": RotateCcw,
  "new-product": Boxes,
  "import-products": FileCode2,
  "generate-replenishment": PackageOpen,
  "assign-replenishment": Users,
  "new-supplier": Truck,
  "new-customer": Users,
  "run-integration": Database,
  "retry-integration": RotateCcw,
  "new-role": Settings2,
};

function ActionIcon({ action }: { action: PageAction }) {
  const Icon = actionIcons[action.id] ?? (action.kind === "custom" ? Plus : Settings2);
  return <Icon size={15} strokeWidth={2.2} aria-hidden="true" />;
}

export function PageActionsBar({ actions, roleKey, canConfigure, busy = false, onAction, onConfigure }: { actions: PageAction[]; roleKey: string; canConfigure: boolean; busy?: boolean; onAction: (action: PageAction) => void; onConfigure: () => void }) {
  const { t } = useI18n();
  const visibleActions = actions.filter((action) => action.enabled && action.actionType !== "custom" && (!action.roleKeys || action.roleKeys.includes(roleKey)));
  if (!visibleActions.length && !canConfigure) return null;
  return <div role="group" aria-label={t("Acciones de la página")} aria-busy={busy} className="flex flex-wrap items-center gap-2">
    {visibleActions.map((action) => (
      <button key={action.id} type="button" disabled={busy} onClick={() => onAction(action)} className={`inline-flex min-h-11 items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition ${actionButtonClass[action.variant]} disabled:cursor-wait disabled:opacity-50`}>
        <ActionIcon action={action} />{action.label}
      </button>
    ))}
    {canConfigure && <button type="button" onClick={onConfigure} disabled={busy} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:cursor-wait disabled:opacity-50 sm:ml-auto" aria-label={t("Configurar acciones de la página")}>
      <Settings2 size={15} aria-hidden="true" />{t("Configurar acciones")}
    </button>}
  </div>;
}

export function PageActionsConfigurationPanel({ actions, onClose, onSave }: { actions: PageAction[]; onClose: () => void; onSave: (actions: PageAction[]) => Promise<void> }) {
  const [draft, setDraft] = useState(() => actions.map((action) => ({ ...action })));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  function update(id: string, change: Partial<PageAction>) {
    setDraft((current) => current.map((action) => action.id === id ? { ...action, ...change } : action));
  }

  function add() {
    const suffix = crypto.getRandomValues(new Uint32Array(2)).join("-");
    setDraft((current) => [...current, { id: `custom-${suffix}`, label: "Abrir pantalla", kind: "custom", actionType: "navigation", enabled: true, variant: "secondary" }]);
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setError("");
    setSaving(true);
    try {
      await onSave(draft);
      onClose();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No se pudieron guardar las acciones");
    } finally {
      setSaving(false);
    }
  }

  return <div className="fixed inset-0 z-50 !mt-0 flex items-start justify-end bg-slate-950/35 p-4 sm:p-6">
    <form onSubmit={save} className="max-h-[calc(100vh-2rem)] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="page-actions-config-title">
      <header className="flex items-center justify-between gap-2 border-b border-slate-100 px-5 py-4">
        <h2 id="page-actions-config-title" className="text-xl font-bold text-ink">Configurar acciones</h2>
        <button type="button" onClick={onClose} disabled={saving} className="grid h-10 w-10 place-items-center rounded-lg hover:bg-slate-100" aria-label="Cerrar configuración de acciones"><X size={19} /></button>
      </header>

      <fieldset disabled={saving} className="space-y-3 px-5 py-4">
        {draft.map((action) => <article key={action.id} className="space-y-3 rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between gap-2">
            <label className="flex items-center gap-2 text-sm font-semibold text-slate-700"><input type="checkbox" checked={action.enabled} onChange={(event) => update(action.id, { enabled: event.target.checked })} />{action.kind === "custom" ? "Botón personalizado activo" : action.label}</label>
            {action.kind === "custom" && <button type="button" onClick={() => setDraft((current) => current.filter((entry) => entry.id !== action.id))} className="grid h-9 w-9 place-items-center rounded-lg text-red-700 hover:bg-red-50" aria-label={`Quitar botón ${action.label}`}><Trash2 size={16} /></button>}
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            {action.kind === "custom" && <label className="text-xs font-semibold text-slate-700">Texto<input required maxLength={80} className="sga-control mt-1 w-full" value={action.label} onChange={(event) => update(action.id, { label: event.target.value })} /></label>}
            <label className="text-xs font-semibold text-slate-700">Estilo<select className="sga-control mt-1 w-full" value={action.variant} onChange={(event) => update(action.id, { variant: event.target.value as PageActionVariant })}><option value="primary">Principal</option><option value="secondary">Secundaria</option><option value="danger">Peligro</option></select></label>
            {action.kind === "custom" && action.actionType === "custom" && <label className="text-xs font-semibold text-slate-700">Acción<select className="sga-control mt-1 w-full" value={action.actionType} onChange={() => update(action.id, { actionType: "navigation" })}>
              <option value="custom" disabled>Selecciona una acción</option><option value="navigation">Abrir una pantalla</option>
            </select></label>}
          </div>
          {action.kind === "custom" && action.actionType === "navigation" && <label className="block text-xs font-semibold text-slate-700">Pantalla de destino<select required className="sga-control mt-1 block w-full sm:w-1/2" value={action.targetResource ?? ""} onChange={(event) => update(action.id, { targetResource: event.target.value as WorkspaceResource })}><option value="">Selecciona una pantalla</option>{configurableScreens.filter(({ screen }) => screen !== "tasks").map(({ screen, label }) => <option key={screen} value={screen}>{label}</option>)}</select></label>}
        </article>)}
        <button type="button" onClick={add} className="sga-control flex items-center gap-2 border-dashed font-semibold text-brand"><Plus size={16} aria-hidden="true" />Añadir botón</button>
        {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
      </fieldset>

      <footer className="flex flex-wrap justify-end gap-2 border-t border-slate-100 px-5 py-4">
        <button type="button" disabled={saving} onClick={onClose} className="sga-control font-semibold">Cancelar</button>
        <button className="sga-primary flex min-h-11 items-center gap-2" type="submit" disabled={saving}><Save size={16} aria-hidden="true" />{saving ? "Guardando…" : "Guardar acciones"}</button>
      </footer>
    </form>
  </div>;
}
