import { useState, type FormEvent } from "react";
import { Check, Palette, Save } from "lucide-react";
import type { AuthSession } from "./auth";
import { dashboardWidgetLabels, installationRequest, type DashboardWidget, type InstallationExperience } from "./installation";
import { configurableScreens, type ConfigurableScreen } from "./navigation";

const roles = { WAREHOUSE_MANAGER: "Gestor de almacén", DEVELOPER: "Developer", PRODUCT_OWNER: "Implantador" };
type RoleKey = keyof typeof roles;

export function SiteSettings({ session, experience, onSaved }: { session: AuthSession; experience: InstallationExperience; onSaved: (experience: InstallationExperience) => void }) {
  const [draft, setDraft] = useState(experience);
  const [role, setRole] = useState<RoleKey>("WAREHOUSE_MANAGER");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const hidden = draft.hiddenScreens[role] ?? [];

  async function save(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const saved = await installationRequest<InstallationExperience>(session.token, "/api/installation-experience", { method: "PUT", body: JSON.stringify(draft) });
      setDraft(saved);
      onSaved(saved);
      setMessage("Configuración guardada para esta instalación.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No se pudo guardar la configuración.");
    } finally {
      setSaving(false);
    }
  }

  function toggleScreen(screen: ConfigurableScreen) {
    setDraft({ ...draft, hiddenScreens: { ...draft.hiddenScreens, [role]: hidden.includes(screen) ? hidden.filter((entry) => entry !== screen) : [...hidden, screen] } });
  }

  function toggleWidget(widget: DashboardWidget) {
    setDraft({ ...draft, dashboardWidgets: draft.dashboardWidgets.includes(widget) ? draft.dashboardWidgets.filter((entry) => entry !== widget) : [...draft.dashboardWidgets, widget] });
  }

  return <form className="space-y-5" onSubmit={save}>
    <header className="flex flex-wrap items-end justify-between gap-4"><div><h1 className="text-3xl font-bold tracking-tight text-ink">Configuración de la instalación</h1><p className="mt-1 text-sm text-slate-600">{session.installation.name}</p></div><button className="sga-primary inline-flex min-h-11 items-center gap-2" disabled={saving}><Save size={17} aria-hidden="true" /> {saving ? "Guardando…" : "Guardar configuración"}</button></header>
    {message && <p role="status" className="flex items-center gap-2 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900"><Check size={17} aria-hidden="true" /> {message}</p>}
    {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    <div className="grid gap-4 xl:grid-cols-2">
      <fieldset disabled={saving} className="min-w-0 rounded-xl border border-slate-200 bg-white p-5 shadow-panel">
        <legend className="px-2 font-bold text-ink">Apariencia</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          {([['brandColor', 'Color principal'], ['sidebarColor', 'Color de navegación']] as const).map(([field, label]) => <label key={field} className="block text-sm font-semibold text-slate-700">{label}<span className="mt-2 flex items-center gap-3"><input type="color" value={draft[field]} onChange={(event) => setDraft({ ...draft, [field]: event.target.value })} className="h-11 w-14 rounded border border-slate-300 bg-white p-1" /><code className="text-xs text-slate-600">{draft[field].toUpperCase()}</code></span></label>)}
        </div>
        <div className="mt-5 flex overflow-hidden rounded-lg border border-slate-200" aria-label="Vista previa de los colores"><span className="grid w-14 place-items-center text-white" style={{ background: draft.sidebarColor }}><Palette size={18} aria-hidden="true" /></span><div className="p-3"><span className="block rounded px-3 py-2 text-sm font-semibold text-white" style={{ background: draft.brandColor }}>Vista previa</span></div></div>
      </fieldset>

      <fieldset disabled={saving} className="min-w-0 space-y-1 rounded-xl border border-slate-200 bg-white p-5 shadow-panel">
        <legend className="px-2 font-bold text-ink">Gráficos del panel</legend>
        {(Object.entries(dashboardWidgetLabels) as [DashboardWidget, string][]).map(([widget, label]) => <label className="flex min-h-10 items-center gap-3 text-sm text-slate-700" key={widget}><input className="accent-[var(--sga-brand)]" type="checkbox" checked={draft.dashboardWidgets.includes(widget)} onChange={() => toggleWidget(widget)} />{label}</label>)}
      </fieldset>
    </div>
    <fieldset disabled={saving} className="min-w-0 rounded-xl border border-slate-200 bg-white p-5 shadow-panel">
      <legend className="px-2 font-bold text-ink">Pantallas visibles por rol</legend>
      <label className="block max-w-xs text-sm font-semibold text-slate-700">Rol<select className="sga-control mt-2 w-full" value={role} onChange={(event) => setRole(event.target.value as RoleKey)}>{Object.entries(roles).map(([key, name]) => <option value={key} key={key}>{name}</option>)}</select></label>
      <div className="mt-4 grid gap-x-5 sm:grid-cols-2 lg:grid-cols-3">
        {configurableScreens.map(({ screen, label }) => {
          const parentHidden = screen === "movements" && hidden.includes("stock");
          return <label key={screen} className="flex min-h-10 items-center gap-3 text-sm text-slate-700"><input type="checkbox" className="accent-[var(--sga-brand)]" disabled={parentHidden} checked={!hidden.includes(screen) && !parentHidden} onChange={() => toggleScreen(screen)} />{label}</label>;
        })}
      </div>
      <p className="mt-4 text-sm text-slate-600">Para editar las columnas, los tipos de campo o el JSON, abre la pantalla y selecciona «Configurar vista».</p>
    </fieldset>
  </form>;
}
