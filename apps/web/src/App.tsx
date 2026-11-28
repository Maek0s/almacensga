import { Component, lazy, Suspense, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { ChevronsLeft, ChevronsRight, Headset, LogOut, Menu, X } from "lucide-react";
import { setApiEnvironment } from "./api";
import { getCurrentSession, logout, sessionStorageKey, type AuthSession } from "./auth";
import { BrandMark } from "./BrandMark";
import { classifyError, type SupportIncident } from "./error-utils";
import { I18nProvider, LanguageSelector, useI18n } from "./i18n";
import { installationRequest, type InstallationExperience } from "./installation";
import { LoginPage } from "./LoginPage";
import { LogsPage } from "./LogsPage";
import { PerformancePage } from "./PerformancePage";
import { navigationGroups, screenLabel, type Screen } from "./navigation";
import { Notifications } from "./Notifications";
import { SiteSettings } from "./SiteSettings";
import { SiteParameters } from "./SiteParameters";
import { TaskControl } from "./TaskControl";
import { SupportReportPanel } from "./SupportReportPanel";
import { WarehouseModule } from "./WarehouseModule";
import { canManageConfiguration, workspaceFocusLabels, type WorkspaceFilters, type WorkspaceFocus, type WorkspaceResource } from "./workspace";

const DashboardHome = lazy(() => import("./DashboardHome").then(({ DashboardHome }) => ({ default: DashboardHome })));

export function App() {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);

  useEffect(() => {
    const stored = sessionStorage.getItem(sessionStorageKey);
    if (!stored) { setCheckingSession(false); return; }
    try {
      const parsed = JSON.parse(stored) as AuthSession;
      const environment = parsed.apiEnvironment === "development" ? "development" : "demo";
      getCurrentSession(parsed.token, environment)
        .then((current) => { setApiEnvironment(environment); setSession(current); })
        .catch(() => sessionStorage.removeItem(sessionStorageKey))
        .finally(() => setCheckingSession(false));
    } catch {
      sessionStorage.removeItem(sessionStorageKey);
      setCheckingSession(false);
    }
  }, []);

  return <I18nProvider userKey={session?.user.username}>
    {checkingSession ? <FullPageStatus>Comprobando sesión…</FullPageStatus> : !session ? <LoginPage onLogin={(current) => { setApiEnvironment(current.apiEnvironment ?? "demo"); setSession(current); }} /> :
      <DashboardErrorBoundary key={session.sessionId}><InstallationWorkspace session={session} onLogout={async () => {
        await logout(session.token);
        sessionStorage.removeItem(sessionStorageKey);
        setApiEnvironment("demo");
        setSession(null);
      }} /></DashboardErrorBoundary>}
  </I18nProvider>;
}

function FullPageStatus({ children }: { children: ReactNode }) {
  return <main className="grid min-h-screen place-items-center bg-slate-50 px-6 text-center text-sm text-slate-600">{children}</main>;
}

class DashboardErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false };

  static getDerivedStateFromError() { return { hasError: true }; }

  render() {
    return this.state.hasError ? <FullPageStatus><div role="alert"><h1 className="text-xl font-bold">No se pudo cargar esta sección</h1><button className="sga-primary mt-4" type="button" onClick={() => window.location.reload()}>Recargar aplicación</button></div></FullPageStatus> : this.props.children;
  }
}

function InstallationWorkspace({ session, onLogout }: { session: AuthSession; onLogout: () => Promise<void> }) {
  const [experience, setExperience] = useState<InstallationExperience | null>(null);
  const [loadError, setLoadError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    installationRequest<InstallationExperience>(session.token, "/api/installation-experience", { signal: controller.signal })
      .then((data) => { if (!controller.signal.aborted) setExperience(data); })
      .catch(() => { if (!controller.signal.aborted) setLoadError("No se pudo cargar la configuración de la instalación."); });
    return () => controller.abort();
  }, [session.token, retry]);

  if (!experience) return <FullPageStatus>{loadError ? <div role="alert"><p>{loadError}</p><button className="sga-primary mt-3" type="button" onClick={() => { setLoadError(""); setRetry((value) => value + 1); }}>Reintentar</button></div> : <p role="status">Cargando instalación…</p>}</FullPageStatus>;
  return <WorkspaceShell session={session} experience={experience} onExperienceSaved={setExperience} onLogout={onLogout} />;
}

function readWorkspaceRoute() {
  const [path, query] = window.location.hash.replace(/^#\/?/, "").split("?", 2);
  const params = new URLSearchParams(query);
  const focus = params.get("filtro");
  return {
    screen: (path || "dashboard") as Screen,
    status: params.get("estado") || "all",
    focus: focus && Object.hasOwn(workspaceFocusLabels, focus) ? focus as WorkspaceFocus : undefined,
  };
}

function WorkspaceShell({ session, experience, onExperienceSaved, onLogout }: { session: AuthSession; experience: InstallationExperience; onExperienceSaved: (experience: InstallationExperience) => void; onLogout: () => Promise<void> }) {
  const { t } = useI18n();
  const [route, setRoute] = useState(readWorkspaceRoute);
  const environment = session.workspaceEnvironment === "production"
    ? "production"
    : session.apiEnvironment === "development" ? "development" : session.workspaceEnvironment ?? "demo";
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem("almacensga.sidebar") === "collapsed");
  const [support, setSupport] = useState<SupportIncident | null>(null);
  const [logoutError, setLogoutError] = useState("");
  const roleKey = session.role.key;
  const admin = canManageConfiguration(roleKey);
  const groups = useMemo(() => {
    const hidden = new Set<Screen>(experience.hiddenScreens[roleKey] ?? []);
    return navigationGroups.filter((group) => !group.administration || admin).map((group) => ({ ...group, links: group.links.filter(({ screen }) => !hidden.has(screen) && !(screen === "movements" && hidden.has("stock"))) })).filter((group) => group.links.length);
  }, [experience.hiddenScreens, roleKey, admin]);
  const visible = useMemo(() => {
    return new Set(groups.flatMap(({ links }) => links.map(({ screen }) => screen)));
  }, [groups]);
  const screen = visible.has(route.screen) ? route.screen : "dashboard";

  useEffect(() => {
    const sync = () => {
      const requested = readWorkspaceRoute();
      if (visible.has(requested.screen)) {
        setRoute(requested);
      } else {
        window.history.replaceState(window.history.state, "", "#/dashboard");
        setRoute({ screen: "dashboard", status: "all", focus: undefined });
      }
    };
    sync();
    window.addEventListener("hashchange", sync);
    window.addEventListener("popstate", sync);
    return () => { window.removeEventListener("hashchange", sync); window.removeEventListener("popstate", sync); };
  }, [visible]);

  useEffect(() => {
    if (!mobileOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === "Escape") setMobileOpen(false); };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [mobileOpen]);

  function navigate(target: Screen, { status = "all", focus }: WorkspaceFilters = {}) {
    if (!visible.has(target)) return;
    setRoute({ screen: target, status, focus });
    setMobileOpen(false);
    const params = new URLSearchParams();
    if (status !== "all") params.set("estado", status);
    if (focus) params.set("filtro", focus);
    const hash = `#/${target}${params.size ? `?${params}` : ""}`;
    if (window.location.hash !== hash) window.history.pushState({}, "", hash);
  }

  function toggleSidebar() {
    const next = !collapsed;
    localStorage.setItem("almacensga.sidebar", next ? "collapsed" : "expanded");
    setCollapsed(next);
  }

  function openSupport(incident: SupportIncident) {
    setSupport({ ...incident, resource: incident.resource ?? screen, route: incident.route || window.location.hash || window.location.pathname });
  }

  const theme = { "--sga-brand": experience.brandColor, "--sga-sidebar": experience.sidebarColor } as CSSProperties;

  return <div className="sga-shell min-h-screen text-ink" style={theme} data-collapsed={collapsed}>
    {mobileOpen && <button type="button" className="fixed inset-0 z-20 bg-slate-950/50 lg:hidden" onClick={() => setMobileOpen(false)} aria-label="Cerrar navegación" />}
    <aside className={`sga-sidebar fixed inset-y-0 left-0 z-30 flex flex-col text-white ${mobileOpen ? "sga-sidebar-open" : ""}`} id="sga-sidebar">
      <div className="sga-sidebar-heading flex min-h-[76px] items-center justify-between gap-2 border-b border-white/15 px-4 py-3">
        <BrandMark />
        <button type="button" onClick={toggleSidebar} className="sga-collapse hidden h-10 w-10 shrink-0 place-items-center rounded-lg hover:bg-white/15 lg:grid" aria-label={collapsed ? "Ampliar navegación" : "Minimizar navegación"} aria-expanded={!collapsed} aria-controls="sga-nav">{collapsed ? <ChevronsRight size={19} /> : <ChevronsLeft size={19} />}</button>
        <button type="button" className="grid h-10 w-10 place-items-center rounded-lg hover:bg-white/15 lg:hidden" onClick={() => setMobileOpen(false)} aria-label="Cerrar menú"><X size={19} /></button>
      </div>
      <nav id="sga-nav" aria-label="Navegación principal" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4">
        {groups.map(({ label, links }) => <section key={label} className="sga-nav-group mb-4 last:mb-0" aria-label={t(label)}>
          <h2 className="sga-nav-label mb-1 px-3 text-[11px] font-semibold uppercase tracking-widest text-white/70">{t(label)}</h2>
          {links.map(({ screen: target, label: text, icon: Icon }) => <button type="button" key={target} onClick={() => navigate(target)} title={t(text)} aria-label={t(text)} aria-current={screen === target ? "page" : undefined} className="sga-nav-button flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-sm font-medium text-white/85"><Icon size={18} className="shrink-0" aria-hidden="true" /><span className="sga-nav-text">{t(text)}</span></button>)}
        </section>)}
      </nav>
      <div className="sga-sidebar-footer border-t border-white/15 px-4 py-4"><p className="truncate text-sm font-semibold">{session.client.name}</p><p className="mt-1 truncate text-xs text-white/70" title={session.installation.name}>{session.installation.name}</p></div>
    </aside>

    <main className="sga-main min-w-0 min-h-screen">
      <header className="sticky top-0 z-10 flex min-h-16 items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <button type="button" className="grid h-11 w-11 shrink-0 place-items-center rounded-lg hover:bg-slate-100 lg:hidden" onClick={() => setMobileOpen(!mobileOpen)} aria-label="Abrir navegación" aria-expanded={mobileOpen} aria-controls="sga-sidebar"><Menu size={22} /></button>
          <span className="hidden truncate text-sm font-semibold text-slate-700 sm:block">{t(screenLabel(screen))}</span>
          {environment === "demo" && (
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-amber-300 bg-amber-100 px-2.5 py-1 text-xs font-extrabold tracking-wide text-amber-950" title={t("Entorno de demostración")}>
              <span className="size-1.5 rounded-full bg-amber-700" aria-hidden="true" />
              DEMO
            </span>
          )}
          {environment === "development" && <span className="shrink-0 rounded-md bg-sky-100 px-2 py-1 text-xs font-bold text-sky-950">{t("Desarrollo")}</span>}
        </div>
        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          <div className="hidden md:block"><LanguageSelector compact /></div>
          <Notifications token={session.token} onNavigate={navigate} />
          <button
            type="button"
            className="inline-flex h-11 shrink-0 items-center gap-2 rounded-lg px-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 hover:text-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
            aria-label={t("Notificar incidencia")}
            title={t("Notificar incidencia")}
            onClick={() => openSupport({ ...classifyError(new Error("Necesito ayuda con una operación del almacén")), title: "Ayuda con una operación", message: "Añade una observación para que soporte pueda revisar la incidencia." })}
          >
            <Headset size={20} aria-hidden="true" />
            <span className="hidden lg:inline">{t("Soporte")}</span>
          </button>
          <button type="button" className="flex min-h-11 items-center gap-3 rounded-lg px-2 text-slate-700 hover:bg-slate-100" aria-label="Cerrar sesión" onClick={() => { setLogoutError(""); void onLogout().catch(() => setLogoutError("No se pudo cerrar la sesión. Inténtalo de nuevo.")); }}>
            <span className="hidden text-left leading-tight lg:block"><strong className="block max-w-40 truncate text-xs">{session.user.displayName}</strong><span className="text-[11px] text-slate-600">{session.role.name}</span></span><LogOut size={19} />
          </button>
        </div>
      </header>
      <div className="mx-auto max-w-[1580px] px-3 py-5 sm:px-6 lg:py-7">
        {logoutError && <p className="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-800" role="alert">{logoutError}</p>}
        {screen === "dashboard" ? <Suspense fallback={<p role="status" className="text-sm text-slate-600">Cargando panel…</p>}>
          <DashboardHome session={session} experience={experience} canOpen={(target) => visible.has(target)} onNavigate={navigate} />
        </Suspense> :
          screen === "settings" ? <SiteSettings session={session} experience={experience} onSaved={onExperienceSaved} /> :
          screen === "parameters" ? <SiteParameters token={session.token} installation={session.installation.name} /> :
          screen === "tasks" ? <TaskControl token={session.token} canOpen={(target) => visible.has(target)} onNavigate={navigate} /> :
          screen === "logs" ? <LogsPage token={session.token} /> :
          screen === "performance" ? <PerformancePage session={session} /> :
          <WarehouseModule key={`${screen}:${route.status}:${route.focus ?? ""}`} resource={screen} initialStatus={route.status} initialFocus={route.focus} session={session} onNavigate={navigate as (resource: WorkspaceResource) => void} onReportError={openSupport} />}
      </div>
    </main>
    {support && <SupportReportPanel session={session} incident={support} onClose={() => setSupport(null)} />}
  </div>;
}
