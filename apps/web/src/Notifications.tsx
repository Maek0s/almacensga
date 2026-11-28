import { useEffect, useState } from "react";
import { Bell, CheckCheck, X } from "lucide-react";
import { installationRequest } from "./installation";
import { screenLabel, type Screen } from "./navigation";

type Notification = { id: string; resource: Screen; action: string; createdAt: string; read: boolean };
type Inbox = { unread: number; items: Notification[] };
const actionLabels: Record<string, string> = { RECORD_CREATED: "Nuevo registro", RECORD_UPDATED: "Registro actualizado", STOCK_MOVEMENT: "Movimiento de stock", SHIPMENT_COUNT_RECORDED: "Conteo registrado", SHIPMENT_ARTICLE_ADDED: "Artículo añadido a expedición", TASK_EQUIPMENT_ASSIGNED: "Recurso de tarea asignado" };
const date = new Intl.DateTimeFormat("es-ES", { dateStyle: "short", timeStyle: "short" });

export function Notifications({ token, onNavigate }: { token: string; onNavigate: (screen: Screen) => void }) {
  const [inbox, setInbox] = useState<Inbox>({ unread: 0, items: [] });
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const load = () => installationRequest<Inbox>(token, "/api/notifications", { signal: controller.signal })
      .then((data) => { if (!controller.signal.aborted) { setInbox(data); setError(""); } })
      .catch(() => { if (!controller.signal.aborted) setError("No se pudieron cargar las notificaciones."); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    void load();
    const timer = window.setInterval(() => { if (!document.hidden) void load(); }, 25000);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, [token, refresh]);

  async function markRead(item?: Notification) {
    setSaving(true);
    setError("");
    try {
      if (!item?.read) {
        const path = item ? `/api/notifications/${encodeURIComponent(item.id)}/read` : "/api/notifications/read-all";
        await installationRequest<void>(token, path, { method: "PATCH" });
      }
      setRefresh((value) => value + 1);
      if (item) { setOpen(false); onNavigate(item.resource); }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No se pudo marcar la notificación.");
    } finally {
      setSaving(false);
    }
  }

  return <div className="relative" onKeyDown={(event) => { if (event.key === "Escape") setOpen(false); }}>
    <button type="button" onClick={() => { setOpen(!open); if (!open) setRefresh((value) => value + 1); }} aria-label={inbox.unread ? `Notificaciones, ${inbox.unread} sin leer` : "Notificaciones"} aria-expanded={open} aria-controls="notification-inbox" className="relative grid h-11 w-11 place-items-center rounded-lg text-slate-700 hover:bg-slate-100">
      <Bell size={20} aria-hidden="true" />{inbox.unread > 0 && <span aria-hidden="true" className="absolute right-0 top-0 grid min-h-5 min-w-5 place-items-center rounded-full bg-brand px-1 text-[10px] font-bold text-white">{inbox.unread}</span>}
    </button>
    {open && <section id="notification-inbox" aria-label="Notificaciones de la instalación" className="sga-notification-inbox z-30 mt-2 overflow-hidden rounded-xl border border-slate-200 bg-white text-ink shadow-xl">
      <header className="flex min-h-12 items-center justify-between gap-2 border-b border-slate-200 px-4"><h2 className="font-bold">Notificaciones</h2><button type="button" onClick={() => setOpen(false)} className="grid h-9 w-9 place-items-center rounded hover:bg-slate-100" aria-label="Cerrar notificaciones"><X size={16} aria-hidden="true" /></button></header>
      {inbox.unread > 0 && <button type="button" disabled={saving} className="flex min-h-10 items-center gap-2 px-4 text-sm font-semibold text-brand hover:underline" onClick={() => void markRead()}><CheckCheck size={16} aria-hidden="true" /> Marcar todas como leídas</button>}
      {error && <p role="alert" className="px-4 py-3 text-sm text-red-800">{error}</p>}
      {loading && <p role="status" className="px-4 py-3 text-sm text-slate-600">Cargando notificaciones…</p>}
      {!loading && !inbox.items.length && !error && <p className="px-4 py-4 text-sm text-slate-600">Todavía no hay novedades.</p>}
      <ul className="max-h-[min(350px,55vh)] overflow-y-auto divide-y divide-slate-100">
        {inbox.items.map((item) => <li key={item.id}><button type="button" disabled={saving} onClick={() => void markRead(item)} className="w-full px-4 py-3 text-left hover:bg-slate-50"><span className="block text-sm font-semibold">{actionLabels[item.action] ?? item.action} · {screenLabel(item.resource)}</span><span className="mt-1 block text-xs text-slate-600">{date.format(new Date(item.createdAt))}{!item.read && " · Sin leer"}</span></button></li>)}
      </ul>
    </section>}
  </div>;
}
