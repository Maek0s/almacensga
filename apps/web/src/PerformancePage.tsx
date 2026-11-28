import { useEffect, useState } from "react";
import { Activity, Clock3, Database, RefreshCw, Search, Server, TriangleAlert, type LucideIcon } from "lucide-react";
import type { AuthSession } from "./auth";
import { fetchPerformanceMetrics, type RouteMetric, type ServerMetrics } from "./workspace";

const number = new Intl.NumberFormat("es-ES");
const percent = new Intl.NumberFormat("es-ES", { style: "percent", maximumFractionDigits: 1 });
const date = new Intl.DateTimeFormat("es-ES", { dateStyle: "short", timeStyle: "medium" });
const timeLabel = (ms: number) => `${number.format(ms)} ms`;
const sorts = { averageMs: "Tiempo medio", maxMs: "Tiempo máximo", count: "Número de peticiones", errors: "Errores del servidor", slow: "Peticiones lentas" } as const;
const recentFilters = { all: "Todas", slow: "Lentas", errors: "Errores HTTP" } as const;
type RecentFilter = keyof typeof recentFilters;

function formatUptime(seconds: number) {
  if (seconds < 60) return `${seconds} s`;
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return hours > 0 ? `${hours} h ${minutes} min` : `${minutes} min`;
}

function MetricCard({ icon: Icon, label, value, detail, warning }: { icon: LucideIcon; label: string; value: string; detail: string; warning?: boolean }) {
  return <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-panel">
    <div className="flex items-center gap-2 text-sm font-semibold text-slate-700">
      <span className={`grid size-9 shrink-0 place-items-center rounded-lg ${warning ? "bg-amber-100 text-amber-900" : "sga-chart-icon"}`}><Icon size={17} aria-hidden="true" /></span>
      {label}
    </div>
    <p className="mt-3 text-2xl font-bold tabular-nums text-ink">{value}</p>
    <p className="mt-1 text-xs text-slate-600">{detail}</p>
  </article>;
}

function PerformanceSummary({ metrics }: { metrics: ServerMetrics }) {
  const totals = Object.values(metrics.routes).reduce((result, route) => ({
    count: result.count + route.count,
    errors: result.errors + route.errors,
    slow: result.slow + route.slow,
    totalMs: result.totalMs + route.totalMs,
  }), { count: 0, errors: 0, slow: 0, totalMs: 0 });
  const average = totals.count ? timeLabel(Math.round(totals.totalMs / totals.count)) : "—";
  const dbConnected = metrics.database.status === "connected";

  return <>
    <section aria-label="Resumen de peticiones" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <MetricCard icon={Activity} label="Peticiones" value={number.format(totals.count)} detail="Desde el arranque de la API" />
      <MetricCard icon={Clock3} label="Tiempo medio" value={average} detail={`${number.format(totals.slow)} peticiones lentas · Umbral ${timeLabel(metrics.slowRequestThresholdMs)}`} warning={totals.slow > 0} />
      <MetricCard icon={TriangleAlert} label="Errores del servidor" value={totals.count ? percent.format(totals.errors / totals.count) : "—"} detail={`${number.format(totals.errors)} respuestas HTTP 5xx`} warning={totals.errors > 0} />
      <MetricCard icon={Database} label="Base de datos" value={dbConnected ? "Conectada" : "No disponible"} detail={metrics.database.latencyMs === null ? "Sin respuesta" : `Latencia ${timeLabel(metrics.database.latencyMs)}`} warning={!dbConnected} />
    </section>
    <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600">
      <span className="inline-flex items-center gap-1.5"><Server size={15} aria-hidden="true" /> API activa desde hace {formatUptime(metrics.uptimeSeconds)}</span>
      <span>Memoria usada por la API {number.format(Math.round(metrics.memory.rss / 1024 ** 2))} MB</span>
      <span>Actualizado a las {date.format(new Date(metrics.generatedAt))}</span>
    </p>
  </>;
}

function RouteTimes({ routes }: { routes: ServerMetrics["routes"] }) {
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<keyof typeof sorts>("averageMs");
  const rows = Object.entries(routes)
    .filter(([route]) => route.toLowerCase().includes(search.trim().toLowerCase()))
    .sort(([leftRoute, left], [rightRoute, right]) => right[sortBy] - left[sortBy] || leftRoute.localeCompare(rightRoute));

  return <section className="rounded-xl border border-slate-200 bg-white shadow-panel">
    <div className="flex flex-wrap items-center justify-between gap-3 p-4">
      <h2 className="font-bold text-ink">Tiempos por ruta</h2>
      <div className="flex max-w-full flex-wrap gap-2">
        <label className="relative">
          <span className="sr-only">Buscar ruta</span>
          <Search size={15} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar ruta o método…" className="sga-control max-w-full !pl-9" />
        </label>
        <label className="flex items-center gap-2 text-sm font-semibold">
          Ordenar por
          <select className="sga-control min-w-0" value={sortBy} onChange={(event) => setSortBy(event.target.value as keyof typeof sorts)}>
            {Object.entries(sorts).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
      </div>
    </div>
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead className="border-y border-slate-100 bg-slate-50 text-xs text-slate-700"><tr>
          {["Ruta", "Peticiones", "Media", "Máximo", "Lentas", "Errores 5xx"].map((label) => <th scope="col" key={label} className="px-4 py-3">{label}</th>)}
        </tr></thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map(([route, metric]) => <RouteRow key={route} route={route} metric={metric} />)}
          {!rows.length && <tr><td colSpan={6} className="px-4 py-5 text-slate-600">{search ? "No hay rutas que coincidan con la búsqueda." : "Todavía no se han registrado peticiones para esta instalación."}</td></tr>}
        </tbody>
      </table>
    </div>
  </section>;
}

function RouteRow({ route, metric }: { route: string; metric: RouteMetric }) {
  return <tr className="hover:bg-slate-50">
    <th scope="row" className="px-4 py-3 font-mono text-xs font-semibold text-ink">{route}</th>
    <td className="px-4 py-3 tabular-nums">{number.format(metric.count)}</td>
    <td className="whitespace-nowrap px-4 py-3 font-semibold tabular-nums">{timeLabel(metric.averageMs)}</td>
    <td className="whitespace-nowrap px-4 py-3 tabular-nums">{timeLabel(metric.maxMs)}</td>
    <td className="px-4 py-3 tabular-nums">{number.format(metric.slow)}</td>
    <td className={`px-4 py-3 tabular-nums ${metric.errors ? "font-semibold text-red-700" : ""}`}>{number.format(metric.errors)}</td>
  </tr>;
}

function RecentRequests({ metrics }: { metrics: ServerMetrics }) {
  const [filter, setFilter] = useState<RecentFilter>("all");
  const [limit, setLimit] = useState(15);
  const rows = filter === "slow" ? metrics.slowRequests : metrics.recentRequests.filter((row) => filter === "all" || row.statusCode >= 400);

  return <section className="rounded-xl border border-slate-200 bg-white shadow-panel">
    <div className="flex flex-wrap items-center justify-between gap-3 p-4">
      <h2 className="font-bold text-ink">Peticiones recientes</h2>
      <div role="group" aria-label="Filtrar peticiones recientes" className="flex flex-wrap gap-2">
        {Object.entries(recentFilters).map(([key, label]) => (
          <button key={key} type="button" aria-pressed={filter === key} onClick={() => { setFilter(key as RecentFilter); setLimit(15); }} className="sga-environment min-h-9 rounded-lg border border-slate-200 px-3 text-sm font-semibold">{label}</button>
        ))}
      </div>
    </div>
    <div className="overflow-x-auto">
      <table className="w-full min-w-[660px] text-left text-sm">
        <thead className="border-y border-slate-100 bg-slate-50 text-xs text-slate-700"><tr>
          {["Momento", "Ruta", "Estado HTTP", "Duración", "Referencia"].map((label) => <th key={label} scope="col" className="px-4 py-3">{label}</th>)}
        </tr></thead>
        <tbody className="divide-y divide-slate-100">
          {rows.slice(0, limit).map((row) => <tr key={row.requestId}>
            <td className="whitespace-nowrap px-4 py-3 tabular-nums">{date.format(new Date(row.completedAt))}</td>
            <th scope="row" className="px-4 py-3 font-mono text-xs font-semibold">{row.method} {row.path}</th>
            <td className="px-4 py-3"><span className={`rounded-full px-2 py-1 text-xs font-semibold ${row.statusCode >= 500 ? "bg-red-100 text-red-900" : row.statusCode >= 400 ? "bg-amber-100 text-amber-950" : "bg-slate-100 text-slate-700"}`}>{row.statusCode}</span></td>
            <td className={`whitespace-nowrap px-4 py-3 font-semibold tabular-nums ${row.durationMs >= metrics.slowRequestThresholdMs ? "text-amber-900" : ""}`}>{timeLabel(row.durationMs)}</td>
            <td className="px-4 py-3 font-mono text-xs text-slate-600">{row.requestId}</td>
          </tr>)}
          {!rows.length && <tr><td colSpan={5} className="px-4 py-5 text-slate-600">No hay peticiones recientes para este filtro.</td></tr>}
        </tbody>
      </table>
    </div>
    {rows.length > limit && <button type="button" className="m-3 min-h-9 rounded-lg px-2 text-sm font-semibold text-brand hover:bg-slate-50" onClick={() => setLimit((value) => value + 15)}>Ver más peticiones</button>}
  </section>;
}

export function PerformancePage({ session }: { session: AuthSession }) {
  const [metrics, setMetrics] = useState<ServerMetrics | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    fetchPerformanceMetrics(session.token, controller.signal)
      .then((data) => { if (!controller.signal.aborted) setMetrics(data); })
      .catch((cause: Error) => { if (!controller.signal.aborted) setError(cause.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [session.token, refresh]);

  return <div className="space-y-5">
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand">Administración</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight text-ink">Rendimiento</h1>
        <p className="mt-1 text-sm text-slate-600">Peticiones de {session.installation.name} y estado de la API y la base de datos.</p>
      </div>
      <button type="button" disabled={loading} className="sga-control inline-flex items-center gap-2 font-semibold disabled:opacity-50" onClick={() => { setLoading(true); setError(""); setRefresh((value) => value + 1); }}>
        <RefreshCw size={16} aria-hidden="true" className={loading ? "motion-safe:animate-spin" : undefined} />
        {loading ? "Actualizando…" : "Actualizar métricas"}
      </button>
    </header>
    {error && <p role="alert" className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{error}</p>}
    {!metrics && loading && <p role="status" className="text-sm text-slate-600">Cargando rendimiento…</p>}
    {metrics && <>
      <PerformanceSummary metrics={metrics} />
      <RouteTimes routes={metrics.routes} />
      <RecentRequests metrics={metrics} />
      <p className="text-xs text-slate-600">La API conserva en memoria las últimas 100 peticiones y hasta 20 peticiones lentas por instalación. El historial de esta pantalla se reinicia cuando vuelve a arrancar la API.</p>
    </>}
  </div>;
}
