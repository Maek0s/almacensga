import { Prisma, type PrismaClient } from "@prisma/client";
import { getInstallationExperience, getInstallationParameters, type InstallationActor } from "./installation-experience.js";

export const taskSources = ["all", "picking", "replenishment"] as const;
export const taskFilters = ["open", "overdue", "upcoming"] as const;
type Source = typeof taskSources[number];
type Filter = typeof taskFilters[number];
type TaskSource = Exclude<Source, "all">;
const pageSize = 25;
const openStatuses = {
  picking: ["Pendiente", "En curso", "Pausado"],
  replenishment: ["Pendiente", "Asignada", "En curso", "Bloqueada"],
};
const assignableStatuses = ["Disponible", "En uso"];
type Task = {
  id: string;
  source: TaskSource;
  reference: string;
  equipmentId: string | null;
  equipmentCode: string | null;
  equipmentName: string | null;
  priority: string;
  status: string;
  dueAt: Date | null;
  urgency: "overdue" | "upcoming" | null;
};

export async function listOpenTasks(db: PrismaClient, actor: InstallationActor, source: Source, filter: Filter, page: number, canAssign: boolean, search = "") {
  const installationId = actor.installation.id;
  const [{ hiddenScreens }, { taskWarningMinutes }] = await Promise.all([
    getInstallationExperience(db, installationId),
    getInstallationParameters(db, installationId),
  ]);
  const hidden = hiddenScreens[actor.role.key] ?? [];
  if (hidden.includes("tasks")) return null;
  const sources: Prisma.Sql[] = [];
  if (source !== "replenishment" && !hidden.includes("picking")) {
    sources.push(Prisma.sql`
      SELECT id, 'picking' AS source, reference, "equipmentId", priority, status, "dueAt"
      FROM "PickingTask" WHERE "installationId" = ${installationId}
        AND status IN (${Prisma.join(openStatuses.picking)})`);
  }
  if (source !== "picking" && !hidden.includes("replenishment")) {
    sources.push(Prisma.sql`
      SELECT id, 'replenishment' AS source, reference, "equipmentId", priority, status, "dueAt"
      FROM "ReplenishmentTask" WHERE "installationId" = ${installationId}
        AND status IN (${Prisma.join(openStatuses.replenishment)})`);
  }
  if (sources.length === 0) return { items: [], hasNext: false, taskWarningMinutes, canAssign, equipmentOptions: [] };
  const now = new Date();
  const cutoff = new Date(now.getTime() + taskWarningMinutes * 60_000);
  const [rows, equipmentOptions] = await Promise.all([db.$queryRaw<Task[]>`
    WITH tasks AS (${Prisma.join(sources, " UNION ALL ")}),
    classified AS (
      SELECT *, CASE WHEN "dueAt" < ${now} THEN 'overdue'
        WHEN "dueAt" <= ${cutoff} THEN 'upcoming' END AS urgency FROM tasks
    )
    SELECT t.*, e.code AS "equipmentCode", e.name AS "equipmentName"
    FROM classified t LEFT JOIN "WarehouseEquipment" e ON e.id = t."equipmentId" AND e."installationId" = ${installationId}
    WHERE (${filter} = 'open' OR t.urgency = ${filter})
      AND (${search} = '' OR strpos(lower(t.reference), lower(${search})) > 0
        OR strpos(lower(coalesce(e.code, '')), lower(${search})) > 0
        OR strpos(lower(coalesce(e.name, '')), lower(${search})) > 0)
    ORDER BY t."dueAt" ASC NULLS LAST, t.source ASC, t.id ASC
    LIMIT ${pageSize + 1} OFFSET ${(page - 1) * pageSize}`,
    canAssign ? db.warehouseEquipment.findMany({
      where: { installationId, status: { in: assignableStatuses } },
      select: { id: true, code: true, name: true, status: true }, orderBy: { code: "asc" },
    }) : [],
  ]);
  return { items: rows.slice(0, pageSize), hasNext: rows.length > pageSize, taskWarningMinutes, canAssign, equipmentOptions };
}

type TaskSelection = { id: string; source: TaskSource };
type Assignment = { equipmentId: string; tasks: TaskSelection[] };
function isIdentifier(value: unknown): value is string {
  return typeof value === "string" && value.trim() === value && value.length > 0 && value.length <= 128;
}

export function parseTaskAssignment(input: unknown): Assignment | null {
  if (!input || typeof input !== "object") return null;
  const { equipmentId, tasks } = input as Record<string, unknown>;
  if (!isIdentifier(equipmentId) || !Array.isArray(tasks) || !tasks.length || tasks.length > pageSize) return null;
  const selected = new Map<string, TaskSelection>();
  for (const task of tasks) {
    if (!task || !isIdentifier(task.id) || (task.source !== "picking" && task.source !== "replenishment")) return null;
    selected.set(`${task.source}:${task.id}`, { source: task.source, id: task.id });
  }
  return { equipmentId, tasks: [...selected.values()] };
}

export class TaskAssignmentConflict extends Error {}

export async function assignTaskEquipment(db: PrismaClient, actor: InstallationActor, input: Assignment) {
  const installationId = actor.installation.id;
  const { hiddenScreens } = await getInstallationExperience(db, installationId);
  const hidden = hiddenScreens[actor.role.key] ?? [];
  if (hidden.includes("tasks") || input.tasks.some(({ source }) => hidden.includes(source))) return null;

  return db.$transaction(async (transaction) => {
    const equipment = await transaction.warehouseEquipment.findFirst({
      where: { id: input.equipmentId, installationId, status: { in: assignableStatuses } },
      select: { id: true, code: true },
    });
    if (!equipment) throw new TaskAssignmentConflict("El recurso seleccionado ya no está disponible en esta instalación.");
    const picking = input.tasks.filter(({ source }) => source === "picking").map(({ id }) => id);
    const replenishment = input.tasks.filter(({ source }) => source === "replenishment").map(({ id }) => id);
    const data = { equipmentId: equipment.id };
    const updatedPicking = picking.length ? (await transaction.pickingTask.updateMany({
      where: { id: { in: picking }, installationId, status: { in: openStatuses.picking } }, data,
    })).count : 0;
    const updatedReplenishment = replenishment.length ? (await transaction.replenishmentTask.updateMany({
      where: { id: { in: replenishment }, installationId, status: { in: openStatuses.replenishment } }, data,
    })).count : 0;
    const updated = updatedPicking + updatedReplenishment;
    if (updated !== input.tasks.length) throw new TaskAssignmentConflict("Alguna tarea ya no está abierta en esta instalación. Actualiza la lista y vuelve a seleccionar.");
    await transaction.auditEvent.create({ data: {
      clientId: actor.client.id, installationId, userId: actor.user.id, eventType: "OPERATION", resource: "tasks",
      action: "TASK_EQUIPMENT_ASSIGNED", details: { equipmentCode: equipment.code, picking, replenishment },
    } });
    return { updated };
  });
}
