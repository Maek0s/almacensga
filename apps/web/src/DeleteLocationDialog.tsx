import { useState, type FormEvent } from "react";
import { installationRequest } from "./installation";
import type { WorkspaceRow } from "./workspace";

export function DeleteLocationDialog({ row, token, onClose, onSaved }: { row: WorkspaceRow; token: string; onClose: () => void; onSaved: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const identifier = String(row.code ?? row.id);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await installationRequest<void>(token, `/api/workspace/locations/${encodeURIComponent(row.id)}`, { method: "DELETE" });
      onSaved();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No se pudo guardar la operación.");
    } finally {
      setBusy(false);
    }
  }

  return <div className="fixed inset-0 z-50 !mt-0 grid place-items-center bg-slate-950/45 p-4">
    <form onSubmit={submit} role="dialog" aria-modal="true" aria-labelledby="warehouse-operation-title" className="w-full max-w-md space-y-4 rounded-xl bg-white p-5 shadow-2xl">
      <h2 id="warehouse-operation-title" className="text-xl font-bold text-ink">Eliminar ubicación</h2>
      <p className="text-sm text-slate-700">Vas a eliminar la ubicación {identifier}. Solo se permite borrar ubicaciones sin stock ni reservas.</p>
      {error && <p role="alert" className="rounded bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      <footer className="flex flex-wrap justify-end gap-2"><button autoFocus type="button" onClick={onClose} disabled={busy} className="sga-control font-semibold">Cancelar</button><button type="submit" disabled={busy} className="rounded-lg bg-red-700 px-4 py-2 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-60">{busy ? "Eliminando…" : "Eliminar ubicación"}</button></footer>
    </form>
  </div>;
}
