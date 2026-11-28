import { useEffect, useState } from "react";
import { ArrowUpRight, ClipboardList, Clock3, PackageCheck, RefreshCw, Settings2, TriangleAlert } from "lucide-react";
import type { AuthSession } from "./auth";
import { ActivityChart, DistributionChart, type DashboardActivity, type DashboardSeries } from "./DashboardCharts";
import { dashboardWidgetLabels, installationRequest, type DashboardWidget, type InstallationExperience } from "./installation";
import type { Screen } from "./navigation";
import type { WorkspaceFilters } from "./workspace";

type DashboardData = {
  metrics: { pickingOverdue: number; shipmentsReady: number; shipmentIssues: number; stockBelowMinimum: number };
  charts: { picking: DashboardSeries; shipments: DashboardSeries; stockAvailability: DashboardSeries; activity: DashboardActivity };
};

const number = new Intl.NumberFormat("es-ES");

const indicators = [
  { title: "Picking vencido", detail: "Tareas abiertas fuera de plazo", metric: "pickingOverdue", target: "picking", filters: { focus: "picking-vencido" }, icon: Clock3, alert: true },
  { title: "Expediciones listas para cargar", detail: "Pendientes de carga", metric: "shipmentsReady", target: "shipments", filters: { status: "Listo para cargar" }, icon: PackageCheck, alert: false },
  { title: "Expediciones con incidencia", detail: "Marcadas para revisión", metric: "shipmentIssues", target: "shipments", filters: { status: "Incidencia" }, icon: TriangleAlert, alert: true },
  { title: "Referencias bajo mínimo", detail: "Algún registro por debajo de su mínimo", metric: "stockBelowMinimum", target: "stock", filters: { focus: "bajo-minimo" }, icon: ClipboardList, alert: true },
] as const;

const widgetDetails = {
  picking: { target: "picking", action: "Ver picking", description: "Distribución de las tareas registradas", chart: "picking", unit: { singular: "tarea", plural: "tareas" } },
  shipments: { target: "shipments", action: "Ver expediciones", description: "Distribución de las expediciones registradas", chart: "shipments", unit: { singular: "expedición", plural: "expediciones" } },
  stock: { target: "stock", action: "Ver stock", description: "Referencias con existencias registradas, según disponibilidad y mínimos", chart: "stockAvailability", unit: { singular: "referencia", plural: "referencias" } },
  activity: { target: "movements", action: "Ver movimientos", description: "Unidades de movimientos confirmados" },
} as const satisfies Record<DashboardWidget, { target: Screen; action: string; description: string; chart?: keyof DashboardData["charts"]; unit?: { singular: string; plural: string } }>;

export function DashboardHome({ session, experience, canOpen, onNavigate }: { session: AuthSession; experience: InstallationExperience; canOpen: (screen: Screen) => boolean; onNavigate: (screen: Screen, filters?: WorkspaceFilters) => void }) {
  const [data, setData] = useState<DashboardData | null>(null);
  const [message, setMessage] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    installationRequest<DashboardData>(session.token, "/api/dashboard", { signal: controller.signal })
      .then((snapshot) => { if (!controller.signal.aborted) setData(snapshot); })
      .catch((error: Error) => { if (!controller.signal.aborted) setMessage(error.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [session.token, refresh]);

  const widgets = experience.dashboardWidgets.filter((widget) => canOpen(widgetDetails[widget].target));

  return <div className="space-y-6">
    <header className="sga-dashboard-header flex flex-wrap items-end justify-between gap-4 rounded-2xl border border-slate-200 px-5 py-7 sm:px-7">
      <div>
        <p className="text-xs font-bold uppercase tracking-widest text-brand">{session.installation.code}</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-ink sm:text-4xl">Panel de operaciones</h1>
        <p className="mt-2 text-sm text-slate-600">{session.installation.name}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {canOpen("settings") && <button className="sga-control inline-flex items-center gap-2 font-semibold" onClick={() => onNavigate("settings")}><Settings2 size={16} aria-hidden="true" /> Configurar panel</button>}
        <button className="sga-control inline-flex items-center gap-2 font-semibold disabled:opacity-60" disabled={loading} onClick={() => { setLoading(true); setMessage(""); setRefresh((n) => n + 1); }}><RefreshCw size={16} aria-hidden="true" /> Actualizar</button>
      </div>
    </header>
    {message && <p className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800" role="alert">{message}</p>}
    {loading && !data && <p className="text-sm text-slate-600" role="status">Cargando indicadores…</p>}

    <section aria-label="Indicadores de almacén" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {indicators.filter(({ target }) => canOpen(target)).map(({ title, detail, metric, target, filters, icon: Icon, alert }) => {
        const value = data?.metrics[metric];
        const needsAttention = alert && !!value;
        return <button key={metric} type="button" onClick={() => onNavigate(target, filters)} className="group flex flex-col rounded-xl border border-slate-200 bg-white p-4 text-left shadow-panel hover:border-slate-400">
          <span className="flex w-full items-center justify-between gap-2"><span className={`grid h-10 w-10 place-items-center rounded-lg ${needsAttention ? "bg-amber-50 text-amber-800" : "sga-chart-icon"}`}><Icon size={19} aria-hidden="true" /></span><ArrowUpRight className="text-slate-500 group-hover:text-brand" size={17} aria-hidden="true" /></span>
          <strong className="mt-3 block text-3xl tabular-nums text-ink">{value === undefined ? "—" : number.format(value)}</strong>
          <span className="mt-1 block text-sm font-semibold text-ink">{title}</span>
          <span className="mt-1 block text-xs text-slate-600">{detail}</span>
        </button>;
      })}
    </section>

    {data && widgets.length > 0 && <section aria-label="Gráficos del almacén" className="grid gap-4 xl:grid-cols-2">
      {widgets.map((widget) => {
        const details = widgetDetails[widget];
        return <section key={widget} className="flex min-w-0 flex-col rounded-xl border border-slate-200 bg-white p-5 shadow-panel">
          <header className="mb-5 flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
            <div>
              <h2 className="font-bold text-ink">{dashboardWidgetLabels[widget]}</h2>
              <p className="mt-1 text-sm text-slate-600">{details.description}{widget === "activity" && ` en los últimos ${data.charts.activity.length} días`}</p>
            </div>
            <button type="button" className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-md px-2 text-sm font-semibold text-brand hover:bg-slate-50" onClick={() => onNavigate(details.target)}>{details.action}<ArrowUpRight size={15} aria-hidden="true" /></button>
          </header>
          <div className="my-auto">
            {"chart" in details
              ? <DistributionChart
                rows={data.charts[details.chart] ?? []}
                unit={details.unit}
                kind={details.chart}
                onSelect={details.target === "stock" ? undefined : (status) => onNavigate(details.target, { status })}
              />
              : <ActivityChart rows={data.charts.activity} />}
          </div>
        </section>;
      })}
    </section>}
  </div>;
}
