import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { installationRequest } from "./installation";
import { screenLabel } from "./navigation";

type Frame = { file: string; line: number; column: number };
type Exception = { context: string; name: string; code: string | null; databaseCode: string | null; reason: string | null; frames: Frame[] };
type LogDetails = {
  action: string; resource: string; outcome: string; actor: string; createdAt: string; reference: string | null;
  diagnostic: { httpStatus: number | null; durationMs: number | null; method: string | null; exception: Exception | null } | null;
};

const date = new Intl.DateTimeFormat("es-ES", { dateStyle: "short", timeStyle: "medium" });
const statuses: Record<number, string> = {
  400: "Solicitud no válida",
  403: "Permiso denegado",
  409: "Conflicto con el estado actual de los datos",
  413: "La solicitud supera el tamaño permitido",
  422: "La operación no se pudo procesar",
  429: "Límite de solicitudes alcanzado",
  500: "Error interno del servidor",
  502: "Fallo en un servicio conectado",
  503: "Servicio no disponible",
};
const outcomes: Record<string, string> = { SUCCESS: "Correcto", ERROR: "Error", WARNING: "Advertencia", OPEN: "Abierto" };

function Field({ label, value, monospace }: { label: string; value: string; monospace?: boolean }) {
  return <div className="min-w-0">
    <dt className="text-xs font-semibold text-slate-600">{label}</dt>
    <dd className={`mt-1 break-words text-ink ${monospace ? "font-mono text-xs" : ""}`}>{value}</dd>
  </div>;
}

export function LogDetailsDialog({ token, logId, onClose }: { token: string; logId: string; onClose: () => void }) {
  const modal = useRef<HTMLDialogElement>(null);
  const [log, setLog] = useState<LogDetails | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const dialog = modal.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    installationRequest<LogDetails>(token, `/api/logs/${encodeURIComponent(logId)}`, { signal: controller.signal })
      .then((result) => { if (!controller.signal.aborted) setLog(result); })
      .catch((cause: Error) => { if (!controller.signal.aborted) setError(cause.message); });
    return () => controller.abort();
  }, [token, logId]);

  const diagnostic = log?.diagnostic;
  const exception = diagnostic?.exception;

  return <dialog ref={modal} aria-labelledby="log-detail-title" className="max-h-[90vh] w-[calc(100%-2rem)] max-w-2xl rounded-xl border border-slate-200 bg-white text-ink shadow-2xl backdrop:bg-slate-950/40" onCancel={(event) => { event.preventDefault(); onClose(); }}>
    <header className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
      <h2 id="log-detail-title" className="text-lg font-bold">Detalle del registro</h2>
      <button type="button" aria-label="Cerrar detalle" onClick={onClose} className="grid size-10 place-items-center rounded-lg hover:bg-slate-100"><X size={19} aria-hidden="true" /></button>
    </header>
    <div className="space-y-5 p-5 text-sm">
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-800">{error}</p>}
      {!log && !error && <p role="status">Cargando detalle…</p>}
      {log && <>
        <dl className="grid gap-4 sm:grid-cols-2">
          <Field label="Acción" value={log.action} monospace />
          <Field label="Resultado" value={outcomes[log.outcome] ?? log.outcome} />
          <Field label="Fecha y hora" value={date.format(new Date(log.createdAt))} />
          <Field label="Actor" value={log.actor} />
          <Field label={diagnostic ? "Ruta" : "Pantalla"} value={[diagnostic?.method, screenLabel(log.resource)].filter(Boolean).join(" ")} monospace={Boolean(diagnostic)} />
          {log.reference && <Field label="Referencia" value={log.reference} monospace />}
          {diagnostic?.httpStatus != null && <Field label="Código HTTP" value={`${diagnostic.httpStatus}${statuses[diagnostic.httpStatus] ? ` · ${statuses[diagnostic.httpStatus]}` : ""}`} />}
          {diagnostic?.durationMs != null && <Field label="Duración" value={`${diagnostic.durationMs} ms`} />}
        </dl>
        {diagnostic && <section aria-label="Diagnóstico del servidor" className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
          <h3 className="font-semibold">Diagnóstico del servidor</h3>
          {exception ? <>
            <p>{exception.context}</p>
            {exception.reason && <p className="text-slate-700">{exception.reason}</p>}
            <p className="break-words font-mono text-xs text-slate-600">{[exception.name, exception.code, exception.databaseCode].filter(Boolean).join(" · ")}</p>
            {exception.frames.length ? <ol aria-label="Traza de archivos, líneas y columnas" className="divide-y divide-slate-200 overflow-hidden rounded-md border border-slate-200 bg-white font-mono text-xs">
              {exception.frames.map(({ file, line, column }, index) => <li key={index} className="break-all px-3 py-2">{file}:{line}:{column}</li>)}
            </ol> : <p className="text-slate-600">La traza no contiene una línea del código de Rumbo6.</p>}
          </> : <p className="text-slate-600">No se guardó una excepción con archivo y línea para este evento.</p>}
        </section>}
      </>}
    </div>
  </dialog>;
}
