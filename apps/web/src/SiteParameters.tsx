import { useEffect, useState, type FormEvent } from "react";
import { ParameterCatalog } from "./ParameterCatalog";
import { installationRequest, type InstallationParameters } from "./installation";

const endpoint = "/api/installation-parameters";
const periodOptions = [7, 14, 30];
const warningOptions = [30, 60, 120, 240];

export function SiteParameters({ token, installation }: { token: string; installation: string }) {
  return <section className="space-y-5">
    <header>
      <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand">Administración</p>
      <h1 className="mt-1 text-3xl font-bold tracking-tight text-ink">Parámetros</h1>
      <p className="mt-1 text-sm text-slate-600">{installation}</p>
    </header>
    <ParameterCatalog key={token} token={token} />
    <details className="rounded-xl border border-slate-200 bg-white shadow-panel">
      <summary className="cursor-pointer rounded-xl px-5 py-4 text-sm font-semibold text-ink">Ajustes del dashboard y Control de tareas</summary>
      <OperationalParameters token={token} />
    </details>
  </section>;
}

function OperationalParameters({ token }: { token: string }) {
  const [draft, setDraft] = useState<InstallationParameters | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    installationRequest<InstallationParameters>(token, endpoint, { signal: controller.signal })
      .then(setDraft)
      .catch((cause: Error) => { if (!controller.signal.aborted) setError(cause.message); });
    return () => controller.abort();
  }, [token]);

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!draft || saving) return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      setDraft(await installationRequest<InstallationParameters>(token, endpoint, { method: "PUT", body: JSON.stringify(draft) }));
      setMessage("Parámetros guardados para esta instalación.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudieron guardar los parámetros.");
    } finally {
      setSaving(false);
    }
  }

  return <section className="space-y-4 border-t border-slate-100 px-5 py-4">
    {error && <p role="alert" className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{error}</p>}
    {message && <p role="status" className="rounded-lg bg-emerald-50 p-4 text-sm text-emerald-800">{message}</p>}
    {!draft && !error && <p role="status" className="text-sm text-slate-600">Cargando parámetros…</p>}
    {draft && <form onSubmit={save}>
      <fieldset disabled={saving} className="grid gap-5 md:grid-cols-2">
        <label className="block text-sm font-semibold">Periodo de entradas y salidas
          <select className="sga-control mt-2 w-full" value={draft.activityDays} aria-describedby="activity-period-help" onChange={(event) => setDraft({ ...draft, activityDays: Number(event.target.value) })}>
            {periodOptions.map((days) => <option key={days} value={days}>{days} días</option>)}
          </select>
          <span id="activity-period-help" className="mt-2 block font-normal text-slate-600">Días de movimientos confirmados que muestra el dashboard.</span>
        </label>
        <label className="block text-sm font-semibold">Antelación del aviso de tareas
          <select className="sga-control mt-2 w-full" value={draft.taskWarningMinutes} aria-describedby="task-warning-help" onChange={(event) => setDraft({ ...draft, taskWarningMinutes: Number(event.target.value) })}>
            {warningOptions.map((minutes) => <option key={minutes} value={minutes}>{minutes} minutos</option>)}
          </select>
          <span id="task-warning-help" className="mt-2 block font-normal text-slate-600">Umbral de «Próximas a vencer» en Control de tareas.</span>
        </label>
      </fieldset>
      <button type="submit" disabled={saving} className="sga-primary mt-5 min-h-11">{saving ? "Guardando…" : "Guardar parámetros"}</button>
    </form>}
  </section>;
}
