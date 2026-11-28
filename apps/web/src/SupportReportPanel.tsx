import { useEffect, useRef, useState } from "react";
import { Camera, CheckCircle2, Copy, FileImage, Headset, Send, X } from "lucide-react";
import type { AuthSession } from "./auth";
import type { SupportIncident } from "./error-utils";
import { canCaptureCurrentTab, captureCurrentTab, prepareSupportScreenshot, screenshotFileTypes, type SupportScreenshot } from "./support-capture";
import { reportSupportIncident } from "./workspace";

type SupportReportPanelProps = { session: AuthSession; incident: SupportIncident; onClose: () => void };

export function SupportReportPanel({ session, incident, onClose }: SupportReportPanelProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const uploadRef = useRef<HTMLInputElement>(null);
  const [observations, setObservations] = useState("");
  const [screenshot, setScreenshot] = useState<SupportScreenshot | null>(null);
  const [includeRecentLogs, setIncludeRecentLogs] = useState(true);
  const [phase, setPhase] = useState<"capturing" | "attaching" | "sending" | null>(null);
  const [feedback, setFeedback] = useState<{ message: string; error?: boolean } | null>(null);
  const [result, setResult] = useState<Awaited<ReturnType<typeof reportSupportIncident>> | null>(null);
  const captureAvailable = canCaptureCurrentTab();

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  async function copyReport() {
    const report = ["Incidencia Rumbo6", `Código: ${incident.code}`, `Módulo: ${incident.resource ?? "Pantalla actual"}`, `Ruta: ${incident.route}`, `Mensaje: ${incident.message}`, `Detalle técnico: ${incident.technicalMessage ?? "No disponible"}`, `Observaciones: ${observations.trim() || "Ninguna"}`].join("\n");
    try {
      await navigator.clipboard.writeText(report);
      setFeedback({ message: "Informe copiado." });
    } catch {
      setFeedback({ message: "No se pudo copiar el informe.", error: true });
    }
  }

  async function captureScreen() {
    const dialog = dialogRef.current;
    if (!dialog || phase) return;
    dialog.dataset.capturing = "true";
    setPhase("capturing");
    setFeedback(null);
    try {
      setScreenshot(await captureCurrentTab());
    } catch (error) {
      const cancelled = error instanceof DOMException && error.name === "NotAllowedError";
      setFeedback({ error: !cancelled, message: cancelled ? "Captura cancelada. Puedes intentarlo de nuevo o adjuntar una imagen." : error instanceof Error ? error.message : "No se pudo capturar la pantalla." });
    } finally {
      delete dialog.dataset.capturing;
      setPhase(null);
      dialog.focus();
    }
  }

  async function attachFile(file: File | undefined) {
    if (!file || phase) return;
    setPhase("attaching");
    setFeedback(null);
    try {
      setScreenshot(await prepareSupportScreenshot(file));
    } catch (error) {
      setFeedback({ error: true, message: error instanceof Error ? error.message : "No se pudo adjuntar la imagen." });
    } finally {
      setPhase(null);
    }
  }

  async function sendReport() {
    if (phase || result) return;
    setPhase("sending");
    setFeedback(null);
    try {
      setResult(await reportSupportIncident(session.token, {
        ...incident,
        userDescription: observations.trim(),
        screenshotDataUrl: screenshot?.dataUrl,
        screenshotName: screenshot?.name,
        includeRecentLogs,
      }));
    } catch (error) {
      setFeedback({ error: true, message: error instanceof Error ? error.message : "No se pudo enviar la incidencia." });
    } finally {
      setPhase(null);
    }
  }

  return <dialog
    ref={dialogRef}
    className="sga-support-report w-[calc(100%-2rem)] max-w-xl rounded-2xl border border-slate-200 bg-white text-ink shadow-2xl backdrop:bg-slate-950/40"
    aria-labelledby="support-report-title"
    onCancel={(event) => { event.preventDefault(); if (!phase) onClose(); }}
    onClick={(event) => { if (event.target === event.currentTarget && !phase) onClose(); }}
  >
    <div>
      <header className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
        <div className="flex items-center gap-3">
          <span className="sga-chart-icon grid size-10 shrink-0 place-items-center rounded-lg"><Headset size={20} aria-hidden="true" /></span>
          <h2 id="support-report-title" className="text-xl font-bold">Ayuda con una incidencia</h2>
        </div>
        <button type="button" onClick={onClose} disabled={Boolean(phase)} className="grid size-11 shrink-0 place-items-center rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-50" aria-label="Cerrar ayuda"><X size={19} aria-hidden="true" /></button>
      </header>

      <div className="space-y-5 px-5 py-5 sm:px-6">
        {result ? <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
          <div className="flex items-center gap-2 font-bold"><CheckCircle2 size={18} aria-hidden="true" />Incidencia registrada</div>
          <p className="mt-2">{result.message}</p>
          <p className="mt-2">Referencia <strong className="font-mono">{result.reference}</strong></p>
          {includeRecentLogs && result.recentLogCount !== undefined && <p className="mt-2">{result.recentLogCount > 0 ? `Registros de hoy adjuntos: ${result.recentLogCount}` : "No había registros de hoy para adjuntar."}</p>}
        </div> : <>
          <section aria-label="Contexto de la incidencia" className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
            <h3 className="font-bold">{incident.title}</h3>
            <p className="mt-1 text-slate-700">{incident.message}</p>
            <p className="mt-2 break-all text-xs text-slate-600">{incident.resource ?? "Pantalla actual"} · {incident.route} · {incident.code}</p>
          </section>

          <label className="block text-sm font-semibold">Observaciones <span className="font-normal text-slate-500">(opcional)</span>
            <textarea value={observations} disabled={Boolean(phase)} onChange={(event) => setObservations(event.target.value)} maxLength={1000} className="mt-2 min-h-20 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal outline-none focus:border-brand focus:ring-4 focus:ring-blue-100" placeholder="Describe qué estabas haciendo y qué ocurrió." />
          </label>

          <section className="space-y-3" aria-labelledby="support-screenshot-title">
            <h3 id="support-screenshot-title" className="text-sm font-semibold">Captura de pantalla <span className="font-normal text-slate-500">(opcional)</span></h3>
            <div className="flex flex-wrap gap-2">
              {captureAvailable && <button type="button" disabled={Boolean(phase)} onClick={() => void captureScreen()} className="sga-control inline-flex items-center gap-2 font-semibold hover:bg-slate-50 disabled:opacity-50"><Camera size={16} aria-hidden="true" />Capturar pantalla actual</button>}
              <button type="button" disabled={Boolean(phase)} onClick={() => uploadRef.current?.click()} className="sga-control inline-flex items-center gap-2 font-semibold hover:bg-slate-50 disabled:opacity-50"><FileImage size={16} aria-hidden="true" />Adjuntar imagen</button>
              <input ref={uploadRef} type="file" accept={screenshotFileTypes} hidden onChange={(event) => { const file = event.currentTarget.files?.[0]; event.currentTarget.value = ""; void attachFile(file); }} />
            </div>
            <p className="text-xs text-slate-600">{captureAvailable ? "Para capturar, selecciona esta pestaña de Rumbo6 cuando lo pida el navegador. Tamaño máximo de la imagen: 750 KB." : "Puedes adjuntar una imagen de hasta 750 KB."}</p>
            {screenshot && <figure className="overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
              <img src={screenshot.dataUrl} alt="Vista previa de la captura adjunta" className="mx-auto max-h-56 w-full object-contain" />
              <figcaption className="flex items-center justify-between gap-2 border-t border-slate-200 px-3 text-xs">
                <span className="min-w-0 truncate text-slate-600" title={screenshot.name}>{screenshot.name}</span>
                <button type="button" disabled={Boolean(phase)} onClick={() => setScreenshot(null)} className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-md px-2 font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"><X size={14} aria-hidden="true" />Quitar captura</button>
              </figcaption>
            </figure>}
          </section>

          <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
            <input type="checkbox" checked={includeRecentLogs} disabled={Boolean(phase)} onChange={(event) => setIncludeRecentLogs(event.target.checked)} aria-describedby="support-logs-description" className="mt-0.5 size-4 shrink-0 accent-[var(--sga-brand)]" />
            <span className="text-sm font-semibold">Adjuntar registros de hoy
              <span id="support-logs-description" className="mt-1 block text-xs font-normal leading-relaxed text-slate-600">Incluye los eventos técnicos y operativos de tu usuario desde las 00:00, según la hora de esta instalación.</span>
            </span>
          </label>
          {feedback && <p role={feedback.error ? "alert" : "status"} className={`rounded-lg p-3 text-sm ${feedback.error ? "bg-red-50 text-red-800" : "bg-blue-50 text-blue-900"}`}>{feedback.message}</p>}
        </>}
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-5 py-4 sm:px-6">
        {result ? <button type="button" onClick={onClose} className="sga-control ml-auto font-semibold hover:bg-slate-50">Cerrar</button> : <>
          <button type="button" disabled={Boolean(phase)} onClick={() => void copyReport()} className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"><Copy size={15} aria-hidden="true" />Copiar informe</button>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={Boolean(phase)} onClick={onClose} className="sga-control font-semibold hover:bg-slate-50 disabled:opacity-50">Cancelar</button>
            <button type="button" disabled={Boolean(phase)} onClick={() => void sendReport()} className="sga-primary inline-flex min-h-11 items-center gap-2"><Send size={15} aria-hidden="true" />{phase === "sending" ? "Enviando…" : "Enviar a soporte"}</button>
          </div>
        </>}
      </footer>
    </div>
  </dialog>;
}
