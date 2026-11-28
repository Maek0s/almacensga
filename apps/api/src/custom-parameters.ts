import { Prisma, type PrismaClient } from "@prisma/client";
import { dashboardWidgets, type InstallationActor } from "./installation-experience.js";

type Parameter = { key: string; value: string | number | boolean };
type ParameterCatalog = { parameters: Parameter[]; revision: number };
const keyPattern = /^[\p{L}][\p{L}\p{N}_-]{0,63}$/u;
const selectCatalog = { customParameters: true, parameterRevision: true } as const;

export function parseParameterCatalog(input: unknown): { data: ParameterCatalog } | { error: string } {
  if (!input || typeof input !== "object") return { error: "La lista de parámetros no es válida." } as const;
  const { parameters, revision } = input as Record<string, unknown>;
  if (typeof revision !== "number" || !Number.isSafeInteger(revision) || revision < 0) {
    return { error: "La revisión de la lista no es válida." } as const;
  }
  if (!Array.isArray(parameters) || parameters.length > 200) {
    return { error: "La lista admite hasta 200 parámetros." } as const;
  }

  const catalog = new Map<string, Parameter>();
  for (const row of parameters) {
    const rawKey = row?.key;
    const key = typeof rawKey === "string" ? rawKey.trim().normalize("NFC").toUpperCase() : "";
    if (!keyPattern.test(key)) return { error: "Usa nombres de hasta 64 caracteres que empiecen por una letra. Se permiten letras, números, guiones y guiones bajos." } as const;
    if (catalog.has(key)) return { error: `El parámetro ${key} está repetido.` } as const;

    const value: unknown = row.value;
    if ((typeof value === "string" && value.length <= 500) || typeof value === "boolean" || (typeof value === "number" && Number.isFinite(value))) {
      catalog.set(key, { key, value });
    } else {
      return { error: `El valor de ${key} debe ser un texto de hasta 500 caracteres, un número finito o un booleano.` } as const;
    }
  }

  return { data: { revision, parameters: [...catalog.values()] } };
}

export async function getParameterCatalog(db: PrismaClient, installationId: string) {
  const row = await db.installationExperience.findUnique({ where: { installationId }, select: selectCatalog });
  return { parameters: row?.customParameters ?? [], revision: row?.parameterRevision ?? 0 };
}

export async function saveParameterCatalog(db: PrismaClient, actor: InstallationActor, data: ParameterCatalog) {
  const installationId = actor.installation.id;
  try {
    return await db.$transaction(async (transaction) => {
      const current = await transaction.installationExperience.findUnique({ where: { installationId }, select: { parameterRevision: true } });
      if ((current?.parameterRevision ?? 0) !== data.revision) return null;

      const revision = data.revision + 1;
      if (current) {
        const updated = await transaction.installationExperience.updateMany({
          where: { installationId, parameterRevision: data.revision },
          data: { customParameters: data.parameters, parameterRevision: revision },
        });
        if (!updated.count) return null;
      } else {
        await transaction.installationExperience.create({
          data: { installationId, dashboardWidgets, hiddenScreens: {}, customParameters: data.parameters, parameterRevision: revision },
        });
      }

      await transaction.auditEvent.create({
        data: { clientId: actor.client.id, installationId, userId: actor.user.id, eventType: "CONFIGURATION", resource: "parameters", action: "CUSTOM_PARAMETERS_UPDATED", details: { revision, count: data.parameters.length } },
      });
      return { parameters: data.parameters, revision };
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return null;
    throw error;
  }
}
