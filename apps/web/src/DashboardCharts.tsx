import { useMemo } from "react";
import { WarehouseDistributionPlot } from "./WarehouseDistributionPlot";

export type DashboardSeries = { label: string; value: number }[];
export type DashboardActivity = { date: string; incoming: number; outgoing: number }[];

const number = new Intl.NumberFormat("es-ES");
const compactNumber = new Intl.NumberFormat("es-ES", { notation: "compact" });
const percent = new Intl.NumberFormat("es-ES", { style: "percent", maximumFractionDigits: 1 });
const shortDay = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", timeZone: "UTC" });

const colorsByStatus = new Map(Object.entries({
  "Pendiente": "#556783",
  "En curso": "#2a59a0",
  "Pausado": "#ad6418",
  "Completado": "#187963",
  "Preparando": "#2a59a0",
  "Listo para cargar": "#077986",
  "Cargado": "#73529e",
  "En tránsito": "#685787",
  "Expedido": "#187963",
  "Incidencia": "#b43751",
  "Con stock y en nivel": "#187963",
  "Con stock, bajo mínimo": "#ad6418",
  "Sin stock disponible": "#b43751",
}));
const chartPalette = ["#2a59a0", "#077986", "#73529e", "#ad6418", "#b43751", "#556783"];

const statusOrder = {
  picking: ["Pendiente", "En curso", "Pausado", "Completado"],
  shipments: ["Pendiente", "Preparando", "Listo para cargar", "Cargado", "En tránsito", "Expedido", "Incidencia"],
  stockAvailability: ["Con stock y en nivel", "Con stock, bajo mínimo", "Sin stock disponible"],
};

type DistributionKind = keyof typeof statusOrder;

function getDistribution(rows: DashboardSeries, kind: DistributionKind) {
  const ranked = rows.filter(({ value }) => value > 0).sort((a, b) => b.value - a.value);
  const total = ranked.reduce((sum, { value }) => sum + value, 0);

  const visible = ranked.length <= 6 ? ranked : [
    ...ranked.slice(0, 5),
    { label: "Otros estados", value: ranked.slice(5).reduce((sum, { value }) => sum + value, 0) },
  ];
  const order = new Map(statusOrder[kind].map((label, index) => [label, index]));
  const rank = (label: string) => order.get(label) ?? Number.MAX_SAFE_INTEGER;
  visible.sort((a, b) => rank(a.label) - rank(b.label) || b.value - a.value);
  const knownColors = new Set(visible.map(({ label }) => colorsByStatus.get(label)));
  const fallbackColors = chartPalette.filter((color) => !knownColors.has(color));
  const slices = visible.map(({ label, value }) => {
    const color = colorsByStatus.get(label) ?? fallbackColors.shift() ?? "#64748b";
    return { label: label || "Sin estado", value, color };
  });
  return { slices, total };
}

export function DistributionChart({ rows, unit, kind, onSelect }: { rows: DashboardSeries; unit: { singular: string; plural: string }; kind: DistributionKind; onSelect?: (status: string) => void }) {
  const { slices, total } = useMemo(() => getDistribution(rows, kind), [rows, kind]);
  const canSelect = (label: string) => Boolean(onSelect && rows.some((row) => row.label === label));
  if (!total) return <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600">Sin datos para esta instalación.</p>;

  return <div className="dashboard-distribution">
    <div className="dashboard-distribution-layout grid items-center gap-5">
      <figure className="min-w-0 rounded-xl border border-slate-200 bg-slate-50 px-2 pb-3">
        <WarehouseDistributionPlot slices={slices} stock={kind === "stockAvailability"} onSelect={onSelect && ((label) => { if (canSelect(label)) onSelect(label); })} />
        <figcaption className="mt-2 text-center text-sm text-slate-600">
          <strong className="tabular-nums text-ink">{number.format(total)}</strong> {total === 1 ? unit.singular : unit.plural} en total
        </figcaption>
      </figure>
      <ul className="min-w-0 space-y-1.5 text-sm" aria-label="Desglose del gráfico">
        {slices.map(({ label, value, color }) => {
          const className = "grid w-full grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2 rounded-md bg-slate-50 px-2 py-2.5 text-left";
          const content = <>
            <span className="flex min-w-0 items-center gap-2 text-slate-700"><span className="h-4 w-1 shrink-0 rounded-full" style={{ backgroundColor: color }} aria-hidden="true" /><span className="break-words">{label}</span></span>
            <strong className="text-right tabular-nums text-ink">{number.format(value)}</strong>
            <span className="min-w-[3rem] text-right text-xs tabular-nums text-slate-600">{percent.format(value / total)}</span>
          </>;
          return <li key={label}>
            {canSelect(label)
              ? <button type="button" className={`${className} hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand`} onClick={() => onSelect?.(label)}>{content}</button>
              : <div className={className}>{content}</div>}
          </li>;
        })}
      </ul>
    </div>
  </div>;
}

const movementSeries = [
  { key: "incoming", label: "Entradas", color: "#2a59a0", dash: undefined },
  { key: "outgoing", label: "Salidas", color: "#ad6418", dash: "6 4" },
] as const;

function formatDay(day: string) {
  return shortDay.format(new Date(`${day}T00:00:00Z`));
}

export function ActivityChart({ rows }: { rows: DashboardActivity }) {
  const totals = rows.reduce((total, row) => ({ incoming: total.incoming + row.incoming, outgoing: total.outgoing + row.outgoing }), { incoming: 0, outgoing: 0 });
  const max = Math.max(0, ...rows.flatMap(({ incoming, outgoing }) => [incoming, outgoing]));
  if (!max) return <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600">Sin movimientos de stock confirmados en este periodo.</p>;

  const step = Math.ceil(max / 2);
  const plot = { left: 46, right: 437, top: 16, bottom: 110 };
  const x = (index: number) => plot.left + (plot.right - plot.left) * index / Math.max(1, rows.length - 1);
  const y = (value: number) => plot.bottom - (plot.bottom - plot.top) * value / (step * 2);
  const axisDays = [0, Math.floor((rows.length - 1) / 2), rows.length - 1];

  return <div>
    <ul className="mb-3 flex flex-wrap gap-x-5 gap-y-2 text-sm">
      {movementSeries.map(({ key, color, label }) => <li key={key} className="flex items-center gap-2 text-slate-700"><span className="size-2.5 rounded-full" style={{ backgroundColor: color }} aria-hidden="true" />{label} <strong className="tabular-nums text-ink">{number.format(totals[key])}</strong></li>)}
    </ul>
    <svg viewBox="0 0 468 140" className="w-full" aria-hidden="true">
      {[step * 2, step, 0].map((tick) => <g key={tick}>
        <line x1={plot.left} x2={plot.right} y1={y(tick)} y2={y(tick)} stroke="#e2e8f0" />
        <text x={plot.left - 8} y={y(tick)} dy="0.35em" textAnchor="end" fill="#475569" fontSize="13">{compactNumber.format(tick)}</text>
      </g>)}
      {movementSeries.map(({ key, color, dash }) => <g key={key}>
        <polyline fill="none" stroke={color} strokeWidth="2.5" strokeDasharray={dash} strokeLinejoin="round" points={rows.map((row, index) => `${x(index)},${y(row[key])}`).join(" ")} />
        {rows.map((row, index) => <circle key={row.date} cx={x(index)} cy={y(row[key])} r="3.5" fill="white" stroke={color} strokeWidth="2" />)}
      </g>)}
      {rows.map(({ date }, index) => axisDays.includes(index) && <text key={date} x={x(index)} y="132" textAnchor="middle" fill="#475569" fontSize="13">{formatDay(date)}</text>)}
    </svg>
    <details className="mt-2 rounded-lg border border-slate-200 text-sm">
      <summary className="cursor-pointer rounded-lg px-3 py-2 font-semibold text-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">Ver cifras por día</summary>
      <table className="w-full text-left tabular-nums text-slate-700">
        <thead className="bg-slate-50"><tr><th scope="col" className="px-3 py-2">Día</th><th scope="col" className="px-3 py-2 text-right">Entradas</th><th scope="col" className="px-3 py-2 text-right">Salidas</th></tr></thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map(({ date, incoming, outgoing }) => <tr key={date}><th scope="row" className="px-3 py-1.5 font-normal">{formatDay(date)}</th><td className="px-3 py-1.5 text-right">{number.format(incoming)}</td><td className="px-3 py-1.5 text-right">{number.format(outgoing)}</td></tr>)}
        </tbody>
      </table>
    </details>
  </div>;
}
