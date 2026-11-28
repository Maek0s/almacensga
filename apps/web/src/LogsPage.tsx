import { useEffect, useState, type FormEvent } from "react";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { installationRequest } from "./installation";
import { screenLabel } from "./navigation";
import { SupportIncidentDetails } from "./SupportIncidentDetails";
import { LogDetailsDialog } from "./LogDetailsDialog";

const categories = { all: "Todos", operations: "Operaciones", configuration: "Configuración", access: "Accesos", technical: "Técnicos", deletions: "Eliminaciones" };
type Category = keyof typeof categories;
type Filters = { search: string; from: string; to: string; outcome: string };
type Level = "INFO" | "WARNING" | "ERROR";
type LogRow = { id: string; eventType: string; action: string; resource: string; outcome: string; level: Level; actor: string; createdAt: string; reference: string | null; diagnostic: { httpStatus: number | null; durationMs: number | null } | null };
type Results = { total: number; pageSize: number; items: LogRow[] };
const blankFilters: Filters = { search: "", from: "", to: "", outcome: "" };
const date = new Intl.DateTimeFormat("es-ES", { dateStyle: "short", timeStyle: "medium" });
const outcomes: Record<string, { label: string; color: string }> = {
  SUCCESS: { label: "Correcto", color: "bg-emerald-50 text-emerald-800" },
  ERROR: { label: "Error", color: "bg-red-50 text-red-800" },
  OPEN: { label: "Abierto", color: "bg-amber-50 text-amber-900" },
  WARNING: { label: "Advertencia", color: "bg-amber-50 text-amber-900" },
};
const severity: Record<Level, { label: string; color: string }> = {
  INFO: { label: "Información", color: "bg-slate-100 text-slate-700" },
  WARNING: { label: "Advertencia", color: "bg-amber-100 text-amber-950" },
  ERROR: { label: "Error", color: "bg-red-100 text-red-900" },
};
const levelFilters: { value: Level | ""; label: string }[] = [
  { value: "", label: "Todos los niveles" },
  { value: "ERROR", label: "Errores" },
  { value: "WARNING", label: "Advertencias" },
  { value: "INFO", label: "Información" },
];
const eventTypes: Record<string, string> = { OPERATION: "Operación", CONFIGURATION: "Configuración", ACCESS: "Acceso", TECHNICAL: "Técnico", TOOL: "Herramienta", INTEGRATION: "Integración", SUPPORT: "Soporte", SENSITIVE_DELETE: "Eliminación" };
const diagnosticLabels: Record<string, string> = { HTTP_ERROR: "Error del servidor", HTTP_WARNING: "Solicitud rechazada", SLOW_REQUEST: "Respuesta lenta" };

export function LogsPage({ token }: { token: string }) {
  const [category, setCategory] = useState<Category>("all");
  const [level, setLevel] = useState<Level | "">("");
  const [draft, setDraft] = useState(blankFilters);
  const [filters, setFilters] = useState(blankFilters);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Results | null>(null);
  const [error, setError] = useState("");
  const [incidentReference, setIncidentReference] = useState<string | null>(null);
  const [logId, setLogId] = useState<string | null>(null);
  const showReference = category === "all" || category === "technical";

  useEffect(() => {
    const controller = new AbortController();
    setData(null);
    setError("");
    const params = new URLSearchParams({ category, level, ...filters, page: String(page) });
    installationRequest<Results>(token, `/api/logs?${params}`, { signal: controller.signal })
      .then((result) => { if (!controller.signal.aborted) setData(result); })
      .catch((caught) => { if (!controller.signal.aborted) setError(caught instanceof Error ? caught.message : "No se pudieron cargar los registros."); });
    return () => controller.abort();
  }, [token, category, level, filters, page]);

  function submit(event: FormEvent) {
    event.preventDefault();
    setPage(1);
    setFilters({ ...draft });
  }

  return <div className="space-y-5">
    <header><h1 className="text-3xl font-bold tracking-tight text-ink">Registros del SGA</h1><p className="mt-2 text-sm text-slate-600">Consulta la actividad guardada en esta instalación.</p></header>
    <div className="flex flex-wrap gap-2" role="group" aria-label="Tipo de registro">
      {(Object.entries(categories) as [Category, string][]).map(([key, label]) => <button type="button" key={key} aria-pressed={category === key} onClick={() => { setCategory(key); setPage(1); }} className="sga-environment min-h-11 rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold">{label}</button>)}
    </div>
    {category === "deletions" && <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">El registro de eliminación conserva la fecha, la acción y el actor. El contenido borrado queda fuera del registro.</p>}
    <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-panel">
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 pb-3" role="group" aria-label="Nivel de registro">
        <span className="mr-1 text-sm font-semibold text-slate-700">Nivel</span>
        {levelFilters.map(({ value, label }) => (
          <button key={value} type="button" aria-pressed={level === value} onClick={() => { setLevel(value); setPage(1); }} className={`min-h-9 rounded-full border px-3 text-xs font-semibold hover:border-slate-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand ${level === value ? value ? severity[value].color + " border-current" : "border-brand bg-brand/10 text-brand" : "border-slate-200 bg-white text-slate-700"}`}>{label}</button>
        ))}
      </div>
    <form onSubmit={submit} className="grid items-end gap-3 md:grid-cols-2 xl:grid-cols-[minmax(11rem,2fr)_repeat(3,minmax(7.5rem,1fr))_auto]">
      <label className="text-sm font-semibold">Buscar<input className="sga-control mt-2 w-full" type="search" placeholder="Acción, pantalla o actor" value={draft.search} onChange={(event) => setDraft({ ...draft, search: event.target.value })} /></label>
      <label className="text-sm font-semibold">Desde<input className="sga-control mt-2 w-full" type="date" value={draft.from} onChange={(event) => setDraft({ ...draft, from: event.target.value })} /></label>
      <label className="text-sm font-semibold">Hasta<input className="sga-control mt-2 w-full" type="date" value={draft.to} onChange={(event) => setDraft({ ...draft, to: event.target.value })} /></label>
      <label className="text-sm font-semibold">Resultado<select className="sga-control mt-2 w-full" value={draft.outcome} onChange={(event) => setDraft({ ...draft, outcome: event.target.value })}><option value="">Todos</option>{Object.entries(outcomes).map(([value, { label }]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <button className="sga-primary flex min-h-11 items-center justify-center gap-2" type="submit"><Search size={16} aria-hidden="true" /> Filtrar</button>
    </form>
    {(level || Object.values(filters).some(Boolean)) && <button type="button" className="text-sm font-semibold text-brand hover:underline" onClick={() => { setDraft(blankFilters); setFilters(blankFilters); setLevel(""); setPage(1); }}>Limpiar filtros</button>}
    </section>
    {error && <p role="alert" className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{error}</p>}
    {!data && !error && <p role="status" className="p-4 text-sm text-slate-600">Cargando registros…</p>}
    {data && (data.items.length ? <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-panel">
      <table className="w-full min-w-[760px] text-left text-sm"><thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600"><tr>{["Fecha y hora", "Nivel", "Acción", "Pantalla", "Actor", ...(showReference ? ["Referencia"] : []), "Resultado"].map((heading) => <th key={heading} scope="col" className="px-4 py-3">{heading}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">
        {data.items.map((log) => <tr key={log.id}>
          <td className="whitespace-nowrap px-4 py-3 tabular-nums">{date.format(new Date(log.createdAt))}</td>
          <td className="px-4 py-3"><span className={`whitespace-nowrap rounded-full px-2 py-1 text-xs font-semibold ${severity[log.level].color}`}>{severity[log.level].label}</span></td>
          <td className="px-4 py-3">
            <button type="button" className="min-h-8 rounded text-left font-semibold text-brand hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
              onClick={() => log.eventType === "SUPPORT" && log.reference ? setIncidentReference(log.reference) : setLogId(log.id)}
              aria-label={`Ver detalle de ${diagnosticLabels[log.action] ?? log.action}`}>
              {diagnosticLabels[log.action] ?? log.action}
            </button>
            <span className="block text-xs text-slate-600">{[eventTypes[log.eventType] ?? log.eventType, ...(log.diagnostic?.httpStatus != null ? [`HTTP ${log.diagnostic.httpStatus}`] : []), ...(log.diagnostic?.durationMs != null ? [`${log.diagnostic.durationMs} ms`] : [])].join(" · ")}</span>
          </td>
          <td className="px-4 py-3">{screenLabel(log.resource)}</td>
          <td className="px-4 py-3">{log.actor}</td>
          {showReference && <td className="px-4 py-3 font-mono text-xs">{log.eventType === "SUPPORT" && log.reference
            ? <button className="min-h-11 rounded px-1 font-semibold text-brand underline underline-offset-2" type="button" onClick={() => setIncidentReference(log.reference)} aria-label={`Abrir incidencia ${log.reference}`}>{log.reference}</button>
            : log.reference ?? "—"}</td>}
          <td className="px-4 py-3"><span className={`rounded-full px-2 py-1 text-xs font-semibold ${outcomes[log.outcome]?.color ?? "bg-slate-100 text-slate-700"}`}>{outcomes[log.outcome]?.label ?? log.outcome}</span></td>
        </tr>)}
      </tbody></table>
    </div> : <p className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-600">No hay registros para estos filtros.</p>)}
    {data && data.total > 0 && <footer className="flex items-center justify-between gap-2 text-sm text-slate-600"><span>{data.total} registros</span><div className="flex items-center gap-2"><button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Página anterior" className="grid h-10 w-10 place-items-center rounded border border-slate-300 bg-white disabled:opacity-50"><ChevronLeft size={18} /></button><span>Página {page}</span><button type="button" disabled={page * data.pageSize >= data.total} onClick={() => setPage(page + 1)} aria-label="Página siguiente" className="grid h-10 w-10 place-items-center rounded border border-slate-300 bg-white disabled:opacity-50"><ChevronRight size={18} /></button></div></footer>}
    {incidentReference && <SupportIncidentDetails key={incidentReference} token={token} reference={incidentReference} onClose={() => setIncidentReference(null)} />}
    {logId && <LogDetailsDialog key={logId} token={token} logId={logId} onClose={() => setLogId(null)} />}
  </div>;
}
