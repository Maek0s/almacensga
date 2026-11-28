import type { Prisma, PrismaClient } from "@prisma/client";
import { configurableScreens, getInstallationExperience, getInstallationParameters, type InstallationActor } from "./installation-experience.js";
import { readLogDiagnostic } from "./log-diagnostics.js";

const openPickingStatuses = ["Pendiente", "En curso", "Pausado"];
const activeShipmentStatuses = ["Pendiente", "Preparando", "Listo para cargar", "En tránsito"];

const overduePickingWhere = (now: Date) => ({ status: { in: openPickingStatuses }, dueAt: { lt: now } });

export async function getDashboardRowFilter(db: PrismaClient, installationId: string, resource: string, focus: string) {
  if (resource === "picking" && focus === "picking-vencido") {
    const overdue = await db.pickingTask.findMany({
      where: { installationId, ...overduePickingWhere(new Date()) },
      select: { id: true, reference: true },
    });
    const ids = new Set(overdue.map(({ id }) => id));
    const references = new Set(overdue.map(({ reference }) => reference));
    return (row: Record<string, unknown>) => ids.has(String(row.id)) || references.has(String(row.reference));
  }

  return undefined;
}

export async function getDashboardData(db: PrismaClient, installationId: string) {
  const { activityDays } = await getInstallationParameters(db, installationId);
  const where = { installationId };
  const now = new Date();
  const firstDay = new Date(now);
  firstDay.setUTCHours(0, 0, 0, 0);
  firstDay.setUTCDate(firstDay.getUTCDate() - activityDays + 1);

  const [stock, pendingReceipts, pickingOverdue, picking, shipments, stockZones, movements, [stockHealth]] = await Promise.all([
    db.stockItem.aggregate({ where, _sum: { quantity: true } }),
    db.receipt.count({ where: { ...where, status: { in: ["Pendiente", "En descarga", "Parcial"] } } }),
    db.pickingTask.count({ where: { ...where, ...overduePickingWhere(now) } }),
    db.pickingTask.groupBy({ by: ["status"], where, _count: { _all: true }, orderBy: [{ _count: { status: "desc" } }, { status: "asc" }] }),
    db.shipment.groupBy({ by: ["status"], where, _count: { _all: true }, orderBy: [{ _count: { status: "desc" } }, { status: "asc" }] }),
    db.stockItem.groupBy({ by: ["zone"], where, _sum: { quantity: true }, orderBy: { _sum: { quantity: "desc" } }, take: 6 }),
    db.$queryRaw<{ day: string; type: string; total: bigint }[]>`
      SELECT to_char("createdAt", 'YYYY-MM-DD') AS day, type, SUM(quantity)::bigint AS total
      FROM "StockMovement"
      WHERE "installationId" = ${installationId} AND status = 'CONFIRMED'
        AND "createdAt" BETWEEN ${firstDay} AND ${now}
      GROUP BY day, type`,
    db.$queryRaw<{ unavailable: number; belowMinimum: number; sufficient: number; needsReplenishment: number }[]>`
      WITH by_sku AS (
        SELECT SUM(available) AS available, BOOL_OR(available < minimum) AS below_minimum
        FROM "StockItem"
        WHERE "installationId" = ${installationId}
        GROUP BY sku
      )
      SELECT COUNT(*) FILTER (WHERE available <= 0)::int AS unavailable,
        COUNT(*) FILTER (WHERE available > 0 AND below_minimum)::int AS "belowMinimum",
        COUNT(*) FILTER (WHERE available > 0 AND NOT below_minimum)::int AS sufficient,
        COUNT(*) FILTER (WHERE below_minimum)::int AS "needsReplenishment"
      FROM by_sku`,
  ]);

  const activity = Array.from({ length: activityDays }, (_, offset) => {
    const date = new Date(firstDay);
    date.setUTCDate(firstDay.getUTCDate() + offset);
    const dateKey = date.toISOString().slice(0, 10);
    return {
      date: dateKey,
      incoming: Number(movements.find((row) => row.day === dateKey && row.type === "IN")?.total ?? 0),
      outgoing: Number(movements.find((row) => row.day === dateKey && row.type === "OUT")?.total ?? 0),
    };
  });

  return {
    metrics: {
      stock: stock._sum.quantity ?? 0,
      pendingReceipts,
      pickingTasks: picking.filter(({ status }) => openPickingStatuses.includes(status)).reduce((total, row) => total + row._count._all, 0),
      shipmentsToday: shipments.filter(({ status }) => activeShipmentStatuses.includes(status)).reduce((total, row) => total + row._count._all, 0),
      pickingOverdue,
      shipmentsReady: shipments.find(({ status }) => status === "Listo para cargar")?._count._all ?? 0,
      shipmentIssues: shipments.find(({ status }) => status === "Incidencia")?._count._all ?? 0,
      stockBelowMinimum: stockHealth.needsReplenishment,
    },
    charts: {
      picking: picking.map(({ status, _count }) => ({ label: status, value: _count._all })),
      shipments: shipments.map(({ status, _count }) => ({ label: status, value: _count._all })),
      stock: stockZones.map(({ zone, _sum }) => ({ label: zone, value: _sum.quantity ?? 0 })),
      stockAvailability: [
        { label: "Con stock y en nivel", value: stockHealth.sufficient },
        { label: "Con stock, bajo mínimo", value: stockHealth.belowMinimum },
        { label: "Sin stock disponible", value: stockHealth.unavailable },
      ],
      activity,
    },
  };
}

async function notificationScope(db: PrismaClient, actor: InstallationActor): Promise<Prisma.AuditEventWhereInput> {
  const { hiddenScreens } = await getInstallationExperience(db, actor.installation.id);
  const denied = hiddenScreens[actor.role.key] ?? [];
  const resources = configurableScreens.filter((resource) => !denied.includes(resource) && !(resource === "movements" && denied.includes("stock")));
  return { installationId: actor.installation.id, eventType: "OPERATION", outcome: "SUCCESS", resource: { in: resources } };
}

export async function getNotifications(db: PrismaClient, actor: InstallationActor) {
  const rows = await db.auditEvent.findMany({
    where: await notificationScope(db, actor),
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 30,
    select: { id: true, action: true, resource: true, createdAt: true, notificationReads: { where: { userId: actor.user.id }, select: { readAt: true } } },
  });
  const items = rows.map(({ notificationReads, ...row }) => ({ ...row, read: notificationReads.length > 0 }));
  return { items, unread: items.filter((row) => !row.read).length };
}

export async function markNotificationsRead(db: PrismaClient, actor: InstallationActor, eventId?: string) {
  const rows = await db.auditEvent.findMany({ where: { ...await notificationScope(db, actor), id: eventId }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], select: { id: true }, take: eventId ? 1 : 30 });
  if (!rows.length) return !eventId;
  await db.notificationRead.createMany({ data: rows.map(({ id }) => ({ userId: actor.user.id, eventId: id })), skipDuplicates: true });
  return true;
}

const categorizedEvents = {
  operations: ["OPERATION"],
  configuration: ["CONFIGURATION"],
  access: ["ACCESS"],
  technical: ["TECHNICAL", "TOOL", "INTEGRATION", "SUPPORT"],
  deletions: ["SENSITIVE_DELETE"],
} as const;

export const logCategories = { all: Object.values(categorizedEvents).flat(), ...categorizedEvents };
export const logLevels = ["INFO", "WARNING", "ERROR"] as const;
type LogLevel = typeof logLevels[number];
const diagnosticActions = new Set(["HTTP_ERROR", "HTTP_WARNING", "SLOW_REQUEST"]);

export async function listLogs(db: PrismaClient, actor: InstallationActor, filters: { category: keyof typeof logCategories; search: string; outcome: string; level?: LogLevel; from?: Date; to?: Date; page: number }) {
  const where: Prisma.AuditEventWhereInput = {
    clientId: actor.client.id,
    installationId: actor.installation.id,
    eventType: { in: [...logCategories[filters.category]] },
    outcome: filters.outcome || undefined,
    AND: filters.level ? [{ outcome: filters.level === "INFO" ? { notIn: ["WARNING", "ERROR"] } : filters.level }] : undefined,
    createdAt: { gte: filters.from, lt: filters.to },
    OR: filters.search ? [
      { action: { contains: filters.search, mode: "insensitive" } },
      { resource: { contains: filters.search, mode: "insensitive" } },
      { user: { displayName: { contains: filters.search, mode: "insensitive" } } },
      ...(["all", "technical"].includes(filters.category) ? [{ entityId: { contains: filters.search, mode: "insensitive" as const }, eventType: { in: ["SUPPORT", "TECHNICAL"] } }] : []),
    ] : undefined,
  };
  const limit = 25;
  const [total, items] = await Promise.all([
    db.auditEvent.count({ where }),
    db.auditEvent.findMany({
      where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: limit, skip: (filters.page - 1) * limit,
      select: { id: true, eventType: true, action: true, resource: true, outcome: true, createdAt: true, entityId: true, user: { select: { displayName: true } } },
    }),
  ]);
  const diagnosticIds = items.filter(({ eventType, action }) => eventType === "TECHNICAL" && diagnosticActions.has(action)).map(({ id }) => id);
  const diagnostics = diagnosticIds.length ? await db.auditEvent.findMany({
    where: { id: { in: diagnosticIds }, clientId: actor.client.id, installationId: actor.installation.id },
    select: { id: true, details: true },
  }) : [];
  const metadata = new Map(diagnostics.map(({ id, details }) => [id, details]));
  return { total, pageSize: limit, items: items.map(({ user, entityId, ...item }) => {
    const level: LogLevel = item.outcome === "ERROR" || item.outcome === "WARNING" ? item.outcome : "INFO";
    const details = metadata.get(item.id);
    const diagnostic = details && typeof details === "object" && !Array.isArray(details)
      ? { httpStatus: typeof details.status === "number" ? details.status : null, durationMs: typeof details.durationMs === "number" ? details.durationMs : null }
      : null;
    return { ...item, level, diagnostic, actor: user?.displayName ?? "Sistema", reference: ["SUPPORT", "TECHNICAL"].includes(item.eventType) ? entityId : null };
  }) };
}

export async function getLogDetails(db: PrismaClient, actor: InstallationActor, id: string) {
  const row = await db.auditEvent.findFirst({
    where: { id, clientId: actor.client.id, installationId: actor.installation.id, eventType: { in: logCategories.all.filter((type) => type !== "SUPPORT") } },
    select: { id: true, action: true, eventType: true, resource: true, outcome: true, createdAt: true, entityId: true, details: true, user: { select: { displayName: true } } },
  });
  if (!row) return null;
  const { details, user, entityId, ...event } = row;
  const technicalRequest = row.eventType === "TECHNICAL" && diagnosticActions.has(row.action);
  return {
    ...event,
    actor: user?.displayName ?? "Sistema",
    reference: technicalRequest ? entityId : null,
    diagnostic: technicalRequest ? readLogDiagnostic(details) : null,
  };
}
