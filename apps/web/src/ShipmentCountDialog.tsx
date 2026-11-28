import { useEffect, useState, type FormEvent } from "react";
import { Plus, RotateCcw, X } from "lucide-react";
import { installationRequest } from "./installation";

type Article = { sku: string; description: string };
type Line = Article & { id: string; expectedUnits: number; countedUnits: number | null; version: number };
type ShipmentContents = { shipment: { id: string; reference: string }; lines: Line[] };
const number = new Intl.NumberFormat("es-ES");

export function ShipmentCountDialog({ id, token, onClose, onChanged }: { id: string; token: string; onClose: () => void; onChanged: () => void }) {
  const [shipment, setShipment] = useState<ShipmentContents | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(false);
  const [search, setSearch] = useState("");
  const [options, setOptions] = useState<Article[]>([]);
  const [article, setArticle] = useState<Article | null>(null);
  const [expected, setExpected] = useState("1");
  const base = `/api/shipments/${encodeURIComponent(id)}`;

  useEffect(() => {
    const controller = new AbortController();
    installationRequest<ShipmentContents>(token, `${base}/lines`, { signal: controller.signal })
      .then((data) => { if (!controller.signal.aborted) { setShipment(data); setDraft({}); } })
      .catch((caught) => { if (!controller.signal.aborted) setError(caught instanceof Error ? caught.message : "No se pudieron cargar los artículos."); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [base, token, refresh]);

  useEffect(() => {
    if (!adding || article || search.trim().length < 2) return;
    const controller = new AbortController();
    const query = new URLSearchParams({ search });
    const timer = window.setTimeout(() => {
      installationRequest<{ items: Article[] }>(token, `${base}/articles?${query}`, { signal: controller.signal })
        .then(({ items }) => { if (!controller.signal.aborted) setOptions(items); })
        .catch((caught) => { if (!controller.signal.aborted) setError(caught instanceof Error ? caught.message : "No se pudo buscar en el catálogo."); });
    }, 150);
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [adding, article, base, search, token]);

  function reload() {
    setError("");
    setLoading(true);
    setRefresh((value) => value + 1);
  }

  const lines = shipment?.lines ?? [];
  const pending = lines.filter((line) => (draft[line.id] ?? String(line.countedUnits ?? "")) === "").length;
  const changed = lines.filter((line) => draft[line.id] && Number(draft[line.id]) !== line.countedUnits);

  async function saveCount() {
    const updates = changed.map((line) => ({ id: line.id, version: line.version, countedUnits: Number(draft[line.id]) }));
    if (!updates.length || updates.some(({ countedUnits }) => !Number.isInteger(countedUnits) || countedUnits < 0 || countedUnits > 1000000)) {
      setError("Introduce unidades enteras entre 0 y 1.000.000.");
      return;
    }
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await installationRequest<void>(token, `${base}/count`, { method: "PUT", body: JSON.stringify({ lines: updates }) });
      setMessage(updates.length === 1 ? "Conteo guardado para 1 artículo." : `Conteo guardado para ${updates.length} artículos.`);
      onChanged();
      reload();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No se pudo guardar el conteo.");
    } finally {
      setBusy(false);
    }
  }

  async function addArticle(event: FormEvent) {
    event.preventDefault();
    if (!article) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const line = await installationRequest<Line>(token, `${base}/lines`, { method: "POST", body: JSON.stringify({ sku: article.sku, expectedUnits: Number(expected) }) });
      setShipment((current) => current && { ...current, lines: [...current.lines, line].sort((a, b) => a.sku.localeCompare(b.sku)) });
      setMessage(`Artículo ${line.sku} añadido.`);
      setAdding(false);
      onChanged();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No se pudo añadir el artículo.");
    } finally {
      setBusy(false);
    }
  }

  return <div className="fixed inset-0 z-50 !mt-0 flex items-center justify-center bg-slate-950/45 p-3 sm:p-6" onKeyDown={(event) => { if (event.key === "Escape" && !busy) onClose(); }}>
    <section role="dialog" aria-modal="true" aria-labelledby="shipment-count-title" className="max-h-[calc(100dvh-1.5rem)] w-full max-w-3xl overflow-y-auto rounded-xl bg-white shadow-2xl">
      <header className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
        <div><h2 id="shipment-count-title" className="text-xl font-bold text-ink">Conteo por artículo</h2><p className="mt-1 text-sm text-slate-600">{shipment?.shipment.reference ?? "Expedición"}{lines.length > 0 ? ` · ${lines.length - pending} de ${lines.length} artículos con conteo` : ""}</p></div>
        <button autoFocus type="button" disabled={busy} aria-label="Cerrar conteo" onClick={onClose} className="grid h-10 w-10 place-items-center rounded-lg hover:bg-slate-100"><X size={20} /></button>
      </header>
      <div className="space-y-4 px-5 py-4">
        {message && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">{message}</p>}
        {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        {loading && <p className="text-sm text-slate-600" role="status">Cargando artículos…</p>}
        {!loading && !lines.length && shipment && <p className="text-sm text-slate-600">Esta expedición aún no tiene artículos. Añade un SKU y su cantidad prevista para iniciar el conteo.</p>}
        {lines.length > 0 && <div className="overflow-hidden rounded-lg border border-slate-200">
          <div className="hidden grid-cols-[minmax(0,1fr)_5rem_7rem_5rem] gap-3 bg-slate-50 p-3 text-xs font-semibold uppercase text-slate-600 sm:grid" aria-hidden="true"><span>Artículo</span><span>Previstas</span><span>Contadas</span><span>Diferencia</span></div>
          <ul className="divide-y divide-slate-200">
            {lines.map((line) => {
              const value = draft[line.id] ?? String(line.countedUnits ?? "");
              const difference = value ? Number(value) - line.expectedUnits : null;
              return <li key={line.id} className="grid items-center gap-3 p-3 sm:grid-cols-[minmax(0,1fr)_5rem_7rem_5rem]">
                <div><p className="break-words text-sm font-bold text-ink">{line.sku}</p><p className="text-sm text-slate-600">{line.description}</p></div>
                <div className="grid grid-cols-3 items-center gap-3 sm:contents">
                  <span className="text-sm tabular-nums"><span className="block text-xs text-slate-600 sm:sr-only">Previstas </span>{number.format(line.expectedUnits)}</span>
                  <label><span className="block text-xs text-slate-600 sm:sr-only">Contadas </span><input aria-label={`Unidades contadas de ${line.sku}`} type="number" inputMode="numeric" min={0} max={1000000} step={1} value={value} disabled={busy || loading} onChange={(event) => setDraft((current) => ({ ...current, [line.id]: event.target.value }))} className="sga-control w-full tabular-nums" /></label>
                  <span className={`text-sm font-semibold tabular-nums ${difference === null ? "text-slate-500" : difference === 0 ? "text-emerald-800" : "text-amber-900"}`}><span className="block text-xs font-normal text-slate-600 sm:sr-only">Diferencia </span>{difference === null ? "—" : `${difference > 0 ? "+" : ""}${number.format(difference)}`}</span>
                </div>
              </li>;
            })}
          </ul>
        </div>}

        {adding ? <form className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4" onSubmit={addArticle}>
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_9rem]">
            <label className="text-sm font-semibold">SKU o descripción<input autoFocus className="sga-control mt-1 w-full" value={article ? `${article.sku} · ${article.description}` : search} disabled={busy} onChange={(event) => { setArticle(null); setOptions([]); setSearch(event.target.value); }} placeholder="Escribe al menos dos caracteres" /></label>
            <label className="text-sm font-semibold">Unidades previstas<input required type="number" min={1} max={1000000} step={1} className="sga-control mt-1 w-full" value={expected} disabled={busy} onChange={(event) => setExpected(event.target.value)} /></label>
          </div>
          {options.length > 0 && !article && <ul className="max-h-32 overflow-y-auto rounded-lg border border-slate-200 bg-white">
            {options.map((option) => <li key={option.sku}><button type="button" disabled={lines.some((line) => line.sku === option.sku)} onClick={() => setArticle(option)} className="w-full px-3 py-2 text-left text-sm hover:bg-slate-100 disabled:text-slate-500"><strong>{option.sku}</strong> · {option.description}</button></li>)}
          </ul>}
          <div className="flex justify-end gap-2"><button type="button" disabled={busy} className="sga-control" onClick={() => setAdding(false)}>Cancelar</button><button type="submit" disabled={busy || !article} className="sga-primary">Añadir a la expedición</button></div>
        </form> : shipment && <button type="button" disabled={busy || loading} className="sga-control flex items-center gap-2 font-semibold text-brand" onClick={() => { setArticle(null); setSearch(""); setOptions([]); setExpected("1"); setAdding(true); }}><Plus size={16} aria-hidden="true" /> Añadir artículo</button>}
      </div>
      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-5 py-4"><button type="button" disabled={loading || busy} onClick={reload} className="sga-control flex items-center gap-2 font-semibold"><RotateCcw size={16} aria-hidden="true" /> Recargar líneas</button><button type="button" disabled={!changed.length || loading || busy} onClick={() => void saveCount()} className="sga-primary min-h-11">{busy ? "Guardando…" : "Guardar conteo"}</button></footer>
    </section>
  </div>;
}
