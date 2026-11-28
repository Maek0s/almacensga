import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { installationRequest } from "./installation";
import { screenLabel } from "./navigation";

type RecentLog = {
  createdAt: string;
  eventType: "TECHNICAL" | "OPERATION";
  resource: string;
  action: string;
  outcome: string;
  requestId: string | null;
  httpStatus: number | null;
  durationMs: number | null;
};

type IncidentDetails = {
  title: string;
  message: string;
  code: string;
  technicalMessage?: string;
  userDescription?: string;
  route?: string;
  delivery?: "LOCAL" | "EXTERNAL";
  actor: string;
  createdAt: string;
  screenshotDataUrl: string | null;
  screenshotName?: string | null;
  includeRecentLogs: boolean;
  recentLogs: RecentLog[];
};

const date = new Intl.DateTimeFormat("es-ES", { dateStyle: "short", timeStyle: "medium" });

export function SupportIncidentDetails({ token, reference, onClose }: { token: string; reference: string; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [incident, setIncident] = useState<IncidentDetails | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    installationRequest<IncidentDetails>(token, `/api/support/incidents/${encodeURIComponent(reference)}`, { signal: controller.signal })
      .then((data) => { if (!controller.signal.aborted) setIncident(data); })
      .catch((caught) => { if (!controller.signal.aborted) setError(caught instanceof Error ? caught.message : "No se pudo cargar la incidencia."); });
    return () => controller.abort();
  }, [token, reference]);

  return <dialog ref={dialogRef} aria-labelledby="support-incident-heading" className="w-[calc(100%-2rem)] max-w-2xl rounded-2xl border border-slate-200 bg-white text-ink shadow-2xl backdrop:bg-slate-950/40" onCancel={(event) => { event.preventDefault(); onClose(); }}>
    <header className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
      <div>
        <h2 id="support-incident-heading" className="text-lg font-bold">Incidencia de soporte</h2>
        <p className="mt-1 break-all font-mono text-xs text-slate-600">{reference}</p>
      </div>
      <button type="button" aria-label="Cerrar incidencia" onClick={onClose} className="grid size-11 shrink-0 place-items-center rounded-lg hover:bg-slate-100"><X size={19} aria-hidden="true" /></button>
    </header>
    <div className="space-y-5 p-5 text-sm">
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-800">{error}</p>}
      {!incident && !error && <p role="status" className="text-slate-600">Cargando incidencia…</p>}
      {incident && <>
        <section className="space-y-2 break-words">
          <h3 className="font-bold">{incident.title}</h3>
          <p className="text-xs text-slate-600">{incident.actor} · {date.format(new Date(incident.createdAt))} · {incident.delivery === "EXTERNAL" ? "Enviada a soporte" : "Guardada en Registros"}</p>
          <p>{incident.message}</p>
          {incident.userDescription && <p className="whitespace-pre-wrap">{incident.userDescription}</p>}
          {incident.technicalMessage && <p className="whitespace-pre-wrap text-slate-600">{incident.technicalMessage}</p>}
          <p className="break-all font-mono text-xs text-slate-600">{[incident.code, incident.route].filter(Boolean).join(" · ")}</p>
        </section>
        {incident.screenshotDataUrl && <section aria-label="Captura adjunta">
          <h3 className="mb-2 font-bold">Captura adjunta</h3>
          <a download={incident.screenshotName ?? "captura-incidencia"} href={incident.screenshotDataUrl} className="block rounded-lg border border-slate-200 bg-slate-50" aria-label="Descargar captura adjunta">
            <img src={incident.screenshotDataUrl} alt="Captura adjunta a la incidencia" className="mx-auto max-h-80 w-full object-contain" />
            <span className="block border-t border-slate-200 px-3 py-2 text-xs font-semibold text-brand">Descargar imagen</span>
          </a>
        </section>}
        <section aria-label="Registros adjuntos">
          <h3 className="mb-2 font-bold">Registros adjuntos ({incident.recentLogs.length})</h3>
          {incident.recentLogs.length ? <ol className="divide-y divide-slate-200 rounded-lg border border-slate-200">
            {incident.recentLogs.map((log, index) => <li key={index} className="space-y-1 break-words px-3 py-2">
              <p><strong>{log.action}</strong> · {screenLabel(log.resource)} · {log.outcome}</p>
              <p className="text-xs text-slate-600">{date.format(new Date(log.createdAt))} · {log.eventType === "TECHNICAL" ? "Técnico" : "Operativo"}{log.httpStatus !== null && ` · HTTP ${log.httpStatus}`}{log.durationMs !== null && ` · ${log.durationMs} ms`}{log.requestId && ` · Petición ${log.requestId}`}</p>
            </li>)}
          </ol> : <p className="text-slate-600">{incident.includeRecentLogs ? "No había eventos recientes al enviar la incidencia." : "La incidencia se registró sin registros adjuntos."}</p>}
        </section>
      </>}
    </div>
  </dialog>;
}
