import { apiUrl } from "./api";
import type { ConfigurableScreen } from "./navigation";

export const dashboardWidgetLabels = { picking: "Picking por estado", shipments: "Expediciones por estado", stock: "Disponibilidad de stock", activity: "Entradas y salidas" };
export type DashboardWidget = keyof typeof dashboardWidgetLabels;
export type InstallationExperience = {
  brandColor: string;
  sidebarColor: string;
  dashboardWidgets: DashboardWidget[];
  hiddenScreens: Record<string, ConfigurableScreen[]>;
};

export type InstallationParameters = { activityDays: number; taskWarningMinutes: number };

export async function installationRequest<T>(token: string, path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set("Authorization", `Bearer ${token}`);
  if (options.body) headers.set("Content-Type", "application/json");
  const response = await fetch(apiUrl(path), { ...options, headers });
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { message?: string } | null;
    throw new Error(body?.message ?? "No se pudo completar la operación.");
  }
  return (response.status === 204 ? undefined : await response.json()) as T;
}
