import { useEffect, useState } from "react";
import { ArrowUpRight, RefreshCw, Search } from "lucide-react";
import { installationRequest } from "./installation";
import type { Screen } from "./navigation";
import { StatusFilter } from "./StatusFilter";

const sources = { picking: "Picking", replenishment: "Reposiciones" } as const;
const deadlines = { overdue: "Vencidas", upcoming: "Próximas a vencer" } as const;
type Source = keyof typeof sources;
type Task = { id: string; source: Source; reference: string; equipmentCode: string | null; equipmentName: string | null; priority: string; status: string; dueAt: string | null; urgency: "overdue" | "upcoming" | null };
type Equipment = { id: string; code: string; name: string; status: string };
type Results = { items: Task[]; hasNext: boolean; taskWarningMinutes: number; canAssign: boolean; equipmentOptions: Equipment[] };
const date = new Intl.DateTimeFormat("es-ES", { dateStyle: "short", timeStyle: "short" });
const taskKey = (task: Task) => `${task.source}:${task.id}`;

export function TaskControl({ token, canOpen, onNavigate }: { token: string; canOpen: (screen: Screen) => boolean; onNavigate: (screen: Screen) => void }) {
  const [source, setSource] = useState("all");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("open");
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [result, setResult] = useState<Results | null>(null);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [equipmentId, setEquipmentId] = useState("");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState("");
  const allSelected = Boolean(result?.items.length && selected.length === result.items.length);
  const hasFilters = Boolean(search.trim()) || source !== "all" || filter !== "open";

  useEffect(() => {
    const controller = new AbortController();
    setResult(null);
    setError("");
    setSelected([]);
    setEquipmentId("");
    const params = new URLSearchParams({ source, filter, page: String(page), search: search.trim() });
    const timer = window.setTimeout(() => {
      installationRequest<Results>(token, `/api/tasks?${params}`, { signal: controller.signal })
        .then((data) => { if (!controller.signal.aborted) setResult(data); })
        .catch((cause: Error) => { if (!controller.signal.aborted) setError(cause.message); });
    }, search.trim() ? 220 : 0);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [token, source, filter, search, page, refresh]);

  function clearSelection() {
    setSelected([]);
    setEquipmentId("");
  }

  function clearFilters() {
    setSearch("");
    setSource("all");
    setFilter("open");
    setPage(1);
  }

  async function assign() {
    if (!result?.canAssign || !selected.length || !equipmentId || saving) return;
    setSaving(true);
    setError("");
    setFeedback("");
    try {
      const tasks = result.items.filter((task) => selected.includes(taskKey(task))).map(({ id, source }) => ({ id, source }));
      const { updated } = await installationRequest<{ updated: number }>(token, "/api/tasks/equipment", {
        method: "PATCH", body: JSON.stringify({ equipmentId, tasks }),
      });
      setFeedback(updated === 1 ? "Recurso asignado a 1 tarea." : `Recurso asignado a ${updated} tareas.`);
      clearSelection();
      setRefresh((count) => count + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo asignar el recurso.");
    } finally {
      setSaving(false);
    }
  }

  return <section className="space-y-5">
    <header>
      <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand">Pedidos</p>
      <h1 className="mt-1 text-3xl font-bold tracking-tight text-ink">Control de tareas</h1>
      <p className="mt-1 text-sm text-slate-500">Consulta el estado, el recurso asignado y el vencimiento de las tareas abiertas.</p>
    </header>
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-panel">
      <div className="flex flex-wrap items-center gap-3">
        <label className="relative min-w-[min(100%,260px)] flex-1">
          <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <span className="sr-only">Buscar tareas</span>
          <input type="search" value={search} maxLength={120} disabled={saving} placeholder="Buscar por referencia o recurso…" onChange={(event) => { setSearch(event.target.value); setPage(1); }} className="h-11 w-full rounded-lg border border-slate-200 bg-slate-50 pl-10 pr-4 text-sm text-ink outline-none focus:border-brand focus:bg-white focus:ring-2 focus:ring-brand/15" />
        </label>
        <StatusFilter label="Tipo de tarea" allLabel="Todos los tipos" value={source} options={Object.keys(sources).filter((key) => canOpen(key as Source))} formatOption={(key) => sources[key as Source]} disabled={saving} onChange={(value) => { setSource(value); setPage(1); }} />
        <StatusFilter label="Vencimiento" allLabel="Todas las abiertas" allValue="open" value={filter} options={Object.keys(deadlines)} formatOption={(key) => deadlines[key as keyof typeof deadlines]} disabled={saving} onChange={(value) => { setFilter(value); setPage(1); }} />
        <button type="button" disabled={saving || (!result && !error)} className="grid size-11 place-items-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-50" aria-label="Actualizar datos" title="Actualizar datos" onClick={() => setRefresh((count) => count + 1)}><RefreshCw size={16} aria-hidden="true" /></button>
      </div>
      {hasFilters && <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 text-xs">
        <span className="text-slate-600">{result && filter === "upcoming" ? `Vencen en los próximos ${result.taskWarningMinutes} minutos.` : "Filtros aplicados"}</span>
        <button type="button" disabled={saving} onClick={clearFilters} className="min-h-8 rounded px-2 font-semibold text-brand hover:bg-slate-50">Limpiar filtros</button>
      </div>}
    </div>
    {error && <p role="alert" className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{error}</p>}
    {feedback && <p role="status" className="rounded-lg bg-emerald-50 p-4 text-sm text-emerald-800">{feedback}</p>}
    {!result && !error && <p role="status" className="text-sm text-slate-600">Cargando tareas…</p>}
    {result && <div className="rounded-xl border border-slate-200 bg-white shadow-panel">
      {result.canAssign && selected.length > 0 && <div className="flex flex-wrap items-center justify-between gap-3 rounded-t-xl border-b border-blue-200 bg-blue-50 px-4 py-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <p role="status" className="text-sm font-semibold text-blue-900">{selected.length === 1 ? "1 tarea seleccionada" : `${selected.length} tareas seleccionadas`}</p>
          <button type="button" onClick={clearSelection} disabled={saving} className="min-h-9 text-sm font-semibold text-brand hover:underline">Limpiar selección</button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label>
            <span className="sr-only">Nuevo recurso</span>
            <select className="sga-control max-w-[min(21rem,75vw)]" value={equipmentId} disabled={saving || !result.equipmentOptions.length} onChange={(event) => setEquipmentId(event.target.value)}>
              <option value="">{result.equipmentOptions.length ? "Selecciona un recurso" : "No hay recursos disponibles"}</option>
              {result.equipmentOptions.map(({ id, code, name, status }) => <option key={id} value={id}>{code} · {name}{status === "En uso" ? " (en uso)" : ""}</option>)}
            </select>
          </label>
          <button type="button" className="sga-primary min-h-11" disabled={saving || !equipmentId} onClick={() => void assign()}>{saving ? "Asignando…" : "Asignar recurso"}</button>
        </div>
      </div>}
      <div className="overflow-x-auto rounded-t-xl">
      <table className="w-full min-w-[720px] text-left text-sm">
        <thead className="bg-slate-50 text-xs text-slate-600"><tr>
          {result.canAssign && <th scope="col"><label className="grid size-11 place-items-center">
            <input type="checkbox" className="size-4 accent-[var(--sga-brand)]" aria-label="Seleccionar todas las tareas de esta página" checked={allSelected} disabled={saving || !result.items.length}
              ref={(input) => { if (input) input.indeterminate = !allSelected && selected.length > 0; }}
              onChange={(event) => { if (event.target.checked) setSelected(result.items.map(taskKey)); else clearSelection(); }} />
          </label></th>}
          {["Referencia", "Tipo", "Recurso asignado", "Prioridad", "Estado", "Vencimiento", "Operativa"].map((label) => <th key={label} scope="col" className="px-4 py-3">{label}</th>)}
        </tr></thead>
        <tbody className="divide-y divide-slate-100">
          {result.items.map((task) => <tr key={taskKey(task)} className={selected.includes(taskKey(task)) ? "bg-blue-50/70" : undefined}>
            {result.canAssign && <td><label className="grid size-11 place-items-center">
              <input type="checkbox" className="size-4 accent-[var(--sga-brand)]" aria-label={`Seleccionar tarea ${task.reference}`} checked={selected.includes(taskKey(task))} disabled={saving}
                onChange={(event) => {
                  if (event.target.checked) setSelected((current) => [...current, taskKey(task)]);
                  else if (selected.length === 1) clearSelection();
                  else setSelected((current) => current.filter((key) => key !== taskKey(task)));
                }} />
            </label></td>}
            <th scope="row" className="px-4 py-3 font-semibold">{task.reference}</th>
            <td className="px-4 py-3">{sources[task.source]}</td>
            <td className="px-4 py-3">{task.equipmentName ? <><span className="block font-medium">{task.equipmentName}</span><span className="text-xs text-slate-600">{task.equipmentCode}</span></> : <span className="text-slate-500">Sin asignar</span>}</td>
            <td className="px-4 py-3">{task.priority}</td>
            <td className="px-4 py-3">{task.status}</td>
            <td className="whitespace-nowrap px-4 py-3">{task.dueAt ? date.format(new Date(task.dueAt)) : "Sin plazo"}
              {task.urgency && <span className={`mt-1 block text-xs font-semibold ${task.urgency === "overdue" ? "text-red-700" : "text-amber-800"}`}>{task.urgency === "overdue" ? "Vencida" : "Próxima a vencer"}</span>}
            </td>
            <td className="px-4 py-3"><button type="button" className="inline-flex min-h-10 items-center gap-1 font-semibold text-brand" onClick={() => onNavigate(task.source)} aria-label={`Abrir ${sources[task.source]}`}>Abrir módulo <ArrowUpRight size={14} aria-hidden="true" /></button></td>
          </tr>)}
          {!result.items.length && <tr><td colSpan={result.canAssign ? 8 : 7} className="px-4 py-6 text-slate-600">No hay tareas para los filtros seleccionados.</td></tr>}
        </tbody>
      </table>
      </div>
      <footer className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-200 p-3 text-sm">
        <button type="button" className="sga-control disabled:opacity-50" disabled={saving || page === 1} onClick={() => setPage(page - 1)}>Anterior</button>
        <span>Página {page}</span>
        <button type="button" className="sga-control disabled:opacity-50" disabled={saving || !result.hasNext} onClick={() => setPage(page + 1)}>Siguiente</button>
      </footer>
    </div>}
  </section>;
}
