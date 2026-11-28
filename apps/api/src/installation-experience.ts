import type { Prisma, PrismaClient } from "@prisma/client";

export type InstallationActor = {
  client: { id: string };
  installation: { id: string };
  user: { id: string };
  role: { key: string };
};

export const configurableScreens = ["shipments", "picking", "loading_orders", "stock", "products", "operators", "equipment", "suppliers", "locations", "receipts", "inventory", "replenishment", "movements", "customers", "tasks"] as const;
export const dashboardWidgets = ["picking", "shipments", "stock", "activity"];
const knownRoles = ["WAREHOUSE_MANAGER", "DEVELOPER", "PRODUCT_OWNER"];

export const canConfigureInstallation = (actor: InstallationActor) => ["DEVELOPER", "PRODUCT_OWNER"].includes(actor.role.key);

export async function getInstallationExperience(db: PrismaClient, installationId: string) {
  const configured = await db.installationExperience.findUnique({ where: { installationId }, select: { brandColor: true, sidebarColor: true, dashboardWidgets: true, hiddenScreens: true } });
  const rules = configured?.hiddenScreens;
  const hiddenScreens: Record<string, string[]> = Object.create(null);
  if (rules && typeof rules === "object" && !Array.isArray(rules)) {
    for (const role of knownRoles) {
      const list = rules[role];
      if (Array.isArray(list)) hiddenScreens[role] = list.filter((value): value is string => typeof value === "string");
    }
  }
  return {
    brandColor: configured?.brandColor ?? "#24559B",
    sidebarColor: configured?.sidebarColor ?? "#1B2A41",
    dashboardWidgets: Array.isArray(configured?.dashboardWidgets) ? configured.dashboardWidgets.filter((value) => typeof value === "string" && dashboardWidgets.includes(value)) : dashboardWidgets,
    hiddenScreens,
  };
}

export async function canViewScreen(db: PrismaClient, actor: InstallationActor, resource: string) {
  if (!configurableScreens.some((key) => key === resource)) return true;
  const { hiddenScreens } = await getInstallationExperience(db, actor.installation.id);
  const hidden = hiddenScreens[actor.role.key] ?? [];
  return !hidden.includes(resource) && !(resource === "movements" && hidden.includes("stock"));
}

const parameterDefaults = { activityDays: 7, taskWarningMinutes: 60 };
const parameterSelect = { activityDays: true, taskWarningMinutes: true } as const;

export async function getInstallationParameters(db: PrismaClient, installationId: string) {
  return await db.installationExperience.findUnique({ where: { installationId }, select: parameterSelect }) ?? parameterDefaults;
}

export function parseInstallationParameters(input: unknown) {
  if (!input || typeof input !== "object") return null;
  const { activityDays, taskWarningMinutes } = input as Record<string, unknown>;
  if (typeof activityDays !== "number" || ![7, 14, 30].includes(activityDays) ||
      typeof taskWarningMinutes !== "number" || ![30, 60, 120, 240].includes(taskWarningMinutes)) return null;
  return { activityDays, taskWarningMinutes };
}

export async function saveInstallationParameters(db: PrismaClient, actor: InstallationActor, data: typeof parameterDefaults) {
  return db.$transaction(async (transaction: Prisma.TransactionClient) => {
    const installationId = actor.installation.id;
    const saved = await transaction.installationExperience.upsert({
      where: { installationId },
      update: data,
      create: { installationId, dashboardWidgets, hiddenScreens: {}, ...data },
      select: parameterSelect,
    });
    await transaction.auditEvent.create({ data: { clientId: actor.client.id, installationId, userId: actor.user.id, eventType: "CONFIGURATION", resource: "parameters", action: "INSTALLATION_PARAMETERS_UPDATED", details: data } });
    return saved;
  });
}

function hasReadableWhiteText(value: unknown): value is string {
  if (typeof value !== "string" || !/^#[A-Fa-f0-9]{6}$/.test(value)) return false;
  const channels = [1, 3, 5].map((index) => parseInt(value.slice(index, index + 2), 16) / 255);
  const [red, green, blue] = channels.map((channel) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
  const luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  return 1.05 / (luminance + 0.05) >= 4.5;
}

export function parseInstallationExperience(input: unknown) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return { error: "La configuración no es válida" } as const;
  const { brandColor, sidebarColor, dashboardWidgets: widgets, hiddenScreens } = input as Record<string, unknown>;
  if (!hasReadableWhiteText(brandColor) || !hasReadableWhiteText(sidebarColor)) return { error: "Usa colores con contraste suficiente para texto blanco (4,5:1 o superior)" } as const;
  if (!Array.isArray(widgets) || widgets.some((key) => !dashboardWidgets.includes(key))) return { error: "Hay un gráfico del panel que no se reconoce" } as const;
  if (!hiddenScreens || typeof hiddenScreens !== "object" || Array.isArray(hiddenScreens)) return { error: "La visibilidad de pantallas no es válida" } as const;
  const visibility: Record<string, string[]> = {};
  for (const [role, screens] of Object.entries(hiddenScreens)) {
    if (!knownRoles.includes(role) || !Array.isArray(screens) || screens.some((key) => !configurableScreens.includes(key))) return { error: "Hay un rol o pantalla que no se reconoce" } as const;
    visibility[role] = [...new Set<string>(screens)];
  }
  return { data: { brandColor, sidebarColor, dashboardWidgets: [...new Set<string>(widgets)], hiddenScreens: visibility } } as const;
}

export async function saveInstallationExperience(db: PrismaClient, actor: InstallationActor, data: NonNullable<ReturnType<typeof parseInstallationExperience>["data"]>) {
  return db.$transaction(async (transaction) => {
    const installationId = actor.installation.id;
    const saved = await transaction.installationExperience.upsert({ where: { installationId }, update: data, create: { installationId, ...data } });
    await transaction.auditEvent.create({ data: { clientId: actor.client.id, installationId, userId: actor.user.id, eventType: "CONFIGURATION", resource: "settings", action: "INSTALLATION_EXPERIENCE_UPDATED" } });
    return saved;
  });
}
