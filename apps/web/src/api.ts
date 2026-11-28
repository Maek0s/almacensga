export type AppEnvironment = "demo" | "development";

const demoApi = (import.meta.env.VITE_API_URL ?? "").trim().replace(/\/$/, "");
const developmentApi = (import.meta.env.VITE_DEVELOPMENT_API_URL ?? "").trim().replace(/\/$/, "");
let activeEnvironment: AppEnvironment = "demo";

export const setApiEnvironment = (environment: AppEnvironment) => { activeEnvironment = environment; };

export function apiUrl(path: string, environment = activeEnvironment) {
  if (environment === "demo") return `${demoApi}${path}`;
  return developmentApi ? `${developmentApi}${path}` : `/dev-api${path.slice("/api".length)}`;
}
