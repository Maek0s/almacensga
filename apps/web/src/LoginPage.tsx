import { useEffect, useState, type FormEvent } from "react";
import { ArrowRight, BriefcaseBusiness, ChevronDown, Code2, Eye, EyeOff, LockKeyhole, MapPin, PackageOpen, Settings2, UserRound } from "lucide-react";
import { version as appVersion } from "../../../package.json";
import type { AppEnvironment } from "./api";
import { fetchLoginInstallations, login, sessionStorageKey, type AuthSession, type LoginInstallation } from "./auth";
import { RumboLogo } from "./BrandMark";
import { LanguageSelector, useI18n } from "./i18n";
import "./rumbo-login.css";

const demoRoles = [
  { key: "warehouse-manager", label: "Gestor de almacén", icon: BriefcaseBusiness },
  { key: "developer", label: "Developer", icon: Code2 },
  { key: "product-owner", label: "Implantador", icon: Settings2 },
] as const;

type DemoRole = typeof demoRoles[number]["key"];
const demoUsers = new Map<string, Record<DemoRole, string>>([
  ["nortelog", { "warehouse-manager": "jgarcia", developer: "adev", "product-owner": "powner" }],
  ["nebula-cargo", { "warehouse-manager": "nebula-gestor", developer: "nebula-dev", "product-owner": "nebula-implantador" }],
]);

const environments = [
  { key: "demo", label: "DEMO" },
  { key: "development", label: "Desarrollo" },
] as const;

const clientLogos = new Map([["nortelog", "nortelog-demo-logo.png"]]);

function ClientBrand({ client }: { client?: LoginInstallation["client"] }) {
  const logo = client?.logoKey ? clientLogos.get(client.logoKey) : undefined;
  return <div className="rumbo-client-brand">
    {client?.logoKey === "nebula-cargo" ? (
      <span className="rumbo-nebula-logo" role="img" aria-label={client.name}>
        <span className="rumbo-nebula-symbol" aria-hidden="true"><PackageOpen size={33} strokeWidth={1.65} /></span>
        <span className="rumbo-nebula-name" aria-hidden="true">nébula<span>cargo</span></span>
      </span>
    ) : logo && client ? <img src={`${import.meta.env.BASE_URL}${logo}`} alt={client.name} width={2172} height={724} /> : client && <span>{client.name}</span>}
  </div>;
}

export function LoginPage({ onLogin }: { onLogin: (session: AuthSession) => void }) {
  const { t } = useI18n();
  const [environment, setEnvironment] = useState<AppEnvironment>("demo");
  const [installations, setInstallations] = useState<LoginInstallation[]>([]);
  const [installationId, setInstallationId] = useState("");
  const [loadingSites, setLoadingSites] = useState(true);
  const [sitesError, setSitesError] = useState("");
  const [siteRetry, setSiteRetry] = useState(0);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [selectedRole, setSelectedRole] = useState<DemoRole | "">("");
  const client = installations.find((installation) => installation.id === installationId)?.client;
  const demoUsernames = client?.logoKey ? demoUsers.get(client.logoKey) : undefined;

  useEffect(() => {
    const controller = new AbortController();
    fetchLoginInstallations(environment, controller.signal)
      .then((sites) => {
        if (controller.signal.aborted) return;
        setInstallations(sites);
        setInstallationId(sites[0]?.id ?? "");
        if (!sites.length) setSitesError("No hay instalaciones disponibles en este entorno.");
      })
      .catch(() => { if (!controller.signal.aborted) setSitesError("No se pudieron cargar las instalaciones."); })
      .finally(() => { if (!controller.signal.aborted) setLoadingSites(false); });
    return () => controller.abort();
  }, [environment, siteRetry]);

  function clearDemoCredentials() {
    if (!selectedRole) return;
    setSelectedRole("");
    setUsername("");
    setPassword("");
  }

  function chooseInstallation(next: string) {
    const nextClient = installations.find((installation) => installation.id === next)?.client;
    if (nextClient?.logoKey !== client?.logoKey) clearDemoCredentials();
    setInstallationId(next);
    setError("");
  }

  function chooseEnvironment(next: AppEnvironment) {
    if (next === environment) return;
    clearDemoCredentials();
    setEnvironment(next);
    setInstallations([]);
    setInstallationId("");
    setLoadingSites(true);
    setSitesError("");
    setError("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!installationId || loadingSites || loading) return;
    setLoading(true);
    setError("");
    try {
      const session = await login(username.trim(), password, environment, installationId);
      sessionStorage.setItem(sessionStorageKey, JSON.stringify(session));
      onLogin(session);
    } catch (loginError) {
      setError(loginError instanceof Error ? loginError.message : t("No se pudo iniciar sesión"));
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="rumbo-login">
      <header className="rumbo-login-tools">
        <div className="rumbo-installation">
          <div className="rumbo-installation-control">
            <span className="rumbo-installation-icon" aria-hidden="true"><MapPin size={18} /></span>
            <div className="rumbo-installation-field">
              <label htmlFor="login-installation">{t("Instalación")}</label>
              <select
                id="login-installation"
                value={installationId}
                aria-describedby={sitesError ? "login-installation-error" : undefined}
                disabled={loadingSites || loading || !installations.length}
                onChange={(event) => chooseInstallation(event.target.value)}
              >
                {!installations.length && <option value="">{t(loadingSites ? "Cargando instalaciones…" : "Sin instalaciones disponibles")}</option>}
                {installations.map(({ id, name, code }) => <option key={id} value={id}>{code} · {name}</option>)}
              </select>
            </div>
            <ChevronDown size={16} className="rumbo-installation-chevron" aria-hidden="true" />
          </div>
          {sitesError && <p id="login-installation-error" className="rumbo-installation-error" role="alert">{t(sitesError)} <button type="button" onClick={() => { setLoadingSites(true); setSitesError(""); setSiteRetry((attempt) => attempt + 1); }}>{t("Reintentar")}</button></p>}
        </div>
        <div className="rumbo-login-language"><LanguageSelector compact /></div>
      </header>

      <div className="rumbo-login-brand">
        <div className="rumbo-warehouse-scene" aria-hidden="true">
          <img className="rumbo-warehouse-photo" src={`${import.meta.env.BASE_URL}rumbo-warehouse.webp`} alt="" fetchPriority="high" />
        </div>
        <RumboLogo />
      </div>

      <div className="rumbo-login-body">
        <section className="rumbo-login-card" aria-labelledby="login-title">
          <div className="rumbo-login-content">
            <header className="rumbo-login-heading">
              <ClientBrand client={client} />
              <h1 id="login-title">{t("Iniciar sesión")}</h1>
            </header>

            <form className="rumbo-login-form" onSubmit={handleSubmit} aria-busy={loading}>
              <div className="rumbo-login-field">
                <label htmlFor="username">{t("Usuario")}</label>
                <div className="rumbo-login-input">
                  <UserRound size={18} className="rumbo-input-icon" aria-hidden="true" />
                  <input data-testid="login-username" id="username" name="username" autoComplete="username" required value={username} onChange={(event) => { setUsername(event.target.value); setSelectedRole(""); setError(""); }} />
                </div>
              </div>
              <div className="rumbo-login-field">
                <label htmlFor="password">{t("Contraseña")}</label>
                <div className="rumbo-login-input">
                  <LockKeyhole size={18} className="rumbo-input-icon" aria-hidden="true" />
                  <input data-testid="login-password" id="password" name="password" autoComplete="current-password" type={showPassword ? "text" : "password"} required value={password} onChange={(event) => { setPassword(event.target.value); setSelectedRole(""); setError(""); }} />
                  <button data-testid="toggle-password" type="button" aria-label={t(showPassword ? "Ocultar contraseña" : "Mostrar contraseña")} onClick={() => setShowPassword(!showPassword)}>
                    {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                  </button>
                </div>
              </div>
              {error && <p role="alert" className="rumbo-login-error">{error}</p>}
              <button data-testid="login-submit" type="submit" className="rumbo-login-submit" disabled={loading || loadingSites || !installationId}>
                {t(loading ? "Validando acceso…" : "Entrar")}
                {!loading && <ArrowRight size={18} aria-hidden="true" />}
              </button>
            </form>

            {demoUsernames && <details className="rumbo-test-profiles">
              <summary>{t("Accesos de prueba")}<ChevronDown size={14} aria-hidden="true" /></summary>
              <div className="rumbo-test-profile-list">
                {demoRoles.map(({ key, label, icon: Icon }) => (
                  <button key={key} type="button" data-testid={`select-role-${key}`} disabled={loading} aria-pressed={selectedRole === key} onClick={() => { setUsername(demoUsernames[key]); setPassword("demo123"); setSelectedRole(key); setError(""); }}>
                    <Icon size={16} aria-hidden="true" />{t(label)}
                  </button>
                ))}
              </div>
            </details>}
          </div>
        </section>
      </div>

      <footer className="rumbo-login-footer">
        <label htmlFor="login-environment">{t("Entorno")}</label>
        <select id="login-environment" value={environment} disabled={loading} onChange={(event) => chooseEnvironment(event.target.value as AppEnvironment)}>
          {environments.map(({ key, label }) => <option key={key} value={key}>{t(label)}</option>)}
        </select>
        <span className="rumbo-login-version"><span className="sr-only">{t("Versión")} </span>v{appVersion}</span>
      </footer>
    </main>
  );
}
