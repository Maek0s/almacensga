import { useEffect, useRef, useState, type FormEvent } from "react";
import { Download, Pencil, Plus, Trash2, Upload } from "lucide-react";
import { installationRequest } from "./installation";

type Value = string | number | boolean;
type Parameter = { key: string; value: Value };
type Catalog = { parameters: Parameter[]; revision: number };
type ValueType = "string" | "number" | "boolean";
type Editor = { originalKey?: string; key: string; type: ValueType; text: string };

const endpoint = "/api/custom-parameters";
const keyPattern = /^[\p{L}][\p{L}\p{N}_-]{0,63}$/u;
const typeLabels = { string: "Texto", number: "Número", boolean: "Booleano" } as const;
const emptyEditor: Editor = { key: "", type: "string", text: "" };
const normalizeKey = (key: string) => key.trim().normalize("NFC").toUpperCase();

function readImport(text: string): Parameter[] {
  let data: unknown;
  try { data = JSON.parse(text); } catch { throw new Error("El archivo no contiene JSON válido."); }
  if (!Array.isArray(data) || !data.length || data.length > 200) {
    throw new Error('El archivo debe contener una lista de 1 a 200 elementos como [{"key":"AÑADIRSSCC","value":true}].');
  }
  const keys = new Set<string>();
  return data.map((row) => {
    const key = typeof row?.key === "string" ? normalizeKey(row.key) : "";
    if (!keyPattern.test(key)) throw new Error("Hay un nombre de parámetro no válido en el archivo.");
    if (keys.has(key)) throw new Error(`El archivo repite el parámetro ${key}.`);
    keys.add(key);
    const value: unknown = row.value;
    if (typeof value === "boolean" || (typeof value === "number" && Number.isFinite(value)) || (typeof value === "string" && value.length <= 500)) return { key, value };
    throw new Error(`El valor de ${key} debe ser texto, un número o un booleano.`);
  });
}

export function ParameterCatalog({ token }: { token: string }) {
  const [saved, setSaved] = useState<Catalog | null>(null);
  const [draft, setDraft] = useState<Parameter[]>([]);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const dirty = saved !== null && draft !== saved.parameters;

  useEffect(() => {
    const controller = new AbortController();
    installationRequest<Catalog>(token, endpoint, { signal: controller.signal })
      .then((result) => {
        if (controller.signal.aborted) return;
        setSaved(result);
        setDraft(result.parameters);
      })
      .catch((cause: Error) => { if (!controller.signal.aborted) setError(cause.message); });
    return () => controller.abort();
  }, [token]);

  function applyEdit(event: FormEvent) {
    event.preventDefault();
    if (!editor) return;
    const key = normalizeKey(editor.key);
    if (!keyPattern.test(key)) {
      setError("El parámetro debe empezar por una letra. Usa letras, números, guiones o guiones bajos.");
      return;
    }
    if (draft.some((row) => row.key === key && row.key !== editor.originalKey)) {
      setError(`Ya existe el parámetro ${key}.`);
      return;
    }
    if (editor.type === "number" && (!editor.text.trim() || !Number.isFinite(Number(editor.text)))) {
      setError("Introduce un número válido.");
      return;
    }
    const value = editor.type === "number" ? Number(editor.text) : editor.type === "boolean" ? editor.text === "true" : editor.text;
    const parameter = { key, value };
    setDraft(editor.originalKey ? draft.map((row) => row.key === editor.originalKey ? parameter : row) : [...draft, parameter]);
    setEditor(null);
    setError("");
    setMessage("");
  }

  async function importFile(file: File) {
    if (file.size > 850_000) { setError("El archivo supera el límite de 850 KB."); return; }
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const imported = readImport(await file.text());
      const merged = new Map(draft.map((row) => [row.key, row]));
      const replaced = imported.filter(({ key }) => merged.has(key)).length;
      for (const row of imported) merged.set(row.key, row);
      if (merged.size > 200) throw new Error("La lista resultante supera los 200 parámetros.");
      setDraft([...merged.values()]);
      setMessage(`Parámetros importados al borrador: ${imported.length - replaced} nuevos y ${replaced} actualizados. Revisa la lista antes de guardarla.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo importar el archivo.");
    } finally {
      setBusy(false);
    }
  }

  function exportFile() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(draft, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "rumbo6-parametros.json";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
  }

  async function save() {
    if (!saved || busy || editor) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await installationRequest<Catalog>(token, endpoint, {
        method: "PUT",
        body: JSON.stringify({ parameters: draft, revision: saved.revision }),
      });
      setSaved(result);
      setDraft(result.parameters);
      setMessage("Parámetros guardados para esta instalación.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudieron guardar los parámetros.");
    } finally {
      setBusy(false);
    }
  }

  return <section aria-label="Parámetros personalizados" className="space-y-4">
    {saved && <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" className="sga-primary inline-flex min-h-11 items-center gap-2" disabled={busy || editor !== null || draft.length >= 200} onClick={() => { setEditor(emptyEditor); setMessage(""); setError(""); }}><Plus size={16} aria-hidden="true" />Añadir parámetro</button>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="sga-control inline-flex items-center gap-2 disabled:opacity-50" disabled={busy || editor !== null} onClick={() => fileInput.current?.click()}><Upload size={16} aria-hidden="true" />Importar JSON</button>
          <button type="button" className="sga-control inline-flex items-center gap-2 disabled:opacity-50" disabled={!draft.length || busy || editor !== null} onClick={exportFile}><Download size={16} aria-hidden="true" />Exportar JSON</button>
          <input ref={fileInput} type="file" accept=".json,application/json" hidden onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (file) void importFile(file);
          }} />
        </div>
      </div>
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-panel">
        <table className="w-full min-w-[28rem] text-left text-sm">
          <thead className="bg-slate-50 text-xs text-slate-700"><tr>
            <th scope="col" className="px-4 py-3">Parámetro</th>
            <th scope="col" className="px-4 py-3">Valor</th>
            <th scope="col" className="px-4 py-3">Tipo</th>
            <th scope="col" className="px-4 py-3 text-right">Acciones</th>
          </tr></thead>
          <tbody className="divide-y divide-slate-100">
            {draft.map(({ key, value }) => <tr key={key}>
              <th scope="row" className="break-all px-4 py-3 font-mono font-semibold text-ink">{key}</th>
              <td className="max-w-sm whitespace-pre-wrap break-words px-4 py-3 text-slate-700">{typeof value === "string" && value === "" ? "Texto vacío" : String(value)}</td>
              <td className="px-4 py-3 text-slate-600">{typeLabels[typeof value as ValueType]}</td>
              <td className="px-4 py-2">
                <div className="flex justify-end gap-1">
                  <button type="button" className="grid size-10 place-items-center rounded-lg text-brand hover:bg-slate-100 disabled:opacity-50" aria-label={`Editar ${key}`} disabled={busy || editor !== null} onClick={() => { setEditor({ originalKey: key, key, type: typeof value as ValueType, text: String(value) }); setError(""); setMessage(""); }}><Pencil size={16} aria-hidden="true" /></button>
                  <button type="button" className="grid size-10 place-items-center rounded-lg text-slate-600 hover:bg-red-50 hover:text-red-700 disabled:opacity-50" aria-label={`Quitar ${key} del borrador`} disabled={busy || editor !== null} onClick={() => { setDraft(draft.filter((row) => row.key !== key)); setError(""); setMessage(""); }}><Trash2 size={16} aria-hidden="true" /></button>
                </div>
              </td>
            </tr>)}
            {!draft.length && <tr><td colSpan={4} className="px-4 py-7 text-slate-600">Añade un parámetro o importa una lista JSON.</td></tr>}
          </tbody>
        </table>
      </div>
      {editor && <form onSubmit={applyEdit} className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-panel">
        <h2 className="font-semibold text-ink">{editor.originalKey ? "Editar parámetro" : "Nuevo parámetro"}</h2>
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_9rem_minmax(0,1fr)]">
          <label className="text-sm font-semibold">Parámetro
            <input autoFocus required maxLength={64} className="sga-control mt-1 block w-full font-mono" placeholder="PREFIJOFD" value={editor.key} onChange={(event) => setEditor({ ...editor, key: event.target.value })} />
          </label>
          <label className="text-sm font-semibold">Tipo
            <select className="sga-control mt-1 block w-full" value={editor.type} onChange={(event) => {
              const type = event.target.value as ValueType;
              setEditor({ ...editor, type, text: type === "boolean" ? "true" : "" });
            }}>
              {Object.entries(typeLabels).map(([type, label]) => <option key={type} value={type}>{label}</option>)}
            </select>
          </label>
          <label className="text-sm font-semibold">Valor
            {editor.type === "boolean"
              ? <select className="sga-control mt-1 block w-full" value={editor.text} onChange={(event) => setEditor({ ...editor, text: event.target.value })}><option value="true">True</option><option value="false">False</option></select>
              : <input className="sga-control mt-1 block w-full" type={editor.type === "number" ? "number" : "text"} maxLength={500} step="any" required={editor.type === "number"} value={editor.text} onChange={(event) => setEditor({ ...editor, text: event.target.value })} />}
          </label>
        </div>
        <div className="flex justify-end gap-2">
          <button className="sga-control" type="button" onClick={() => { setEditor(null); setError(""); }}>Cancelar</button>
          <button className="sga-primary" type="submit">Aplicar al borrador</button>
        </div>
      </form>}
      {dirty && <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3">
        <span className="text-sm font-semibold text-blue-900">Cambios sin guardar</span>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="sga-control disabled:opacity-50" disabled={busy || editor !== null} onClick={() => { setDraft(saved.parameters); setError(""); setMessage(""); }}>Descartar cambios</button>
          <button type="button" className="sga-primary disabled:opacity-50" disabled={busy || editor !== null} onClick={() => void save()}>Guardar parámetros</button>
        </div>
      </div>}
    </>}
    {!saved && !error && <p role="status" className="text-sm text-slate-600">Cargando parámetros…</p>}
    {error && <p role="alert" className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{error}</p>}
    {message && <p role="status" className="rounded-lg bg-blue-50 p-4 text-sm text-blue-900">{message}</p>}
  </section>;
}
