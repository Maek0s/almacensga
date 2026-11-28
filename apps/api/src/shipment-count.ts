import { Router, type RequestHandler } from "express";
import type { Prisma, PrismaClient } from "@prisma/client";
import { canViewScreen, type InstallationActor } from "./installation-experience.js";

const validUnits = (units: unknown): units is number =>
  typeof units === "number" && Number.isInteger(units) && units >= 0 && units <= 1000000;

const lineFields = { id: true, sku: true, description: true, expectedUnits: true, countedUnits: true, countedAt: true, version: true } as const;
type ShipmentActor = InstallationActor & { role: { permissions: string[] } };
type Scope = { shipment: { id: string; reference: string }; actor: ShipmentActor };
type Count = { id: string; countedUnits: number; version: number };

class CountConflict extends Error {}

function parseCounts(body: unknown): Count[] | null {
  if (!body || typeof body !== "object" || !("lines" in body) || !Array.isArray(body.lines)) return null;
  if (body.lines.length < 1 || body.lines.length > 500) return null;
  const counts: Count[] = [];
  const ids = new Set<string>();
  for (const input of body.lines) {
    if (!input || typeof input.id !== "string" || input.id.length === 0 || input.id.length > 64 || ids.has(input.id) || !validUnits(input.countedUnits) || !Number.isInteger(input.version) || input.version < 1) return null;
    counts.push({ id: input.id, countedUnits: input.countedUnits, version: input.version });
    ids.add(input.id);
  }
  return counts;
}

async function persistCounts(db: PrismaClient, scope: Scope, counts: Count[]) {
  const shipmentId = scope.shipment.id;
  return db.$transaction(async (transaction) => {
    const entries = await transaction.shipmentLine.findMany({ where: { shipmentId, id: { in: counts.map(({ id }) => id) } } });
    if (entries.length !== counts.length) return "missing";
    const byId = new Map(entries.map((entry) => [entry.id, entry]));
    if (counts.some((count) => byId.get(count.id)?.version !== count.version)) return "conflict";
    const changed = counts.filter((count) => byId.get(count.id)?.countedUnits !== count.countedUnits).sort((a, b) => a.id.localeCompare(b.id));
    const countedAt = new Date();
    for (const count of changed) {
      const saved = await transaction.shipmentLine.updateMany({ where: { shipmentId, id: count.id, version: count.version }, data: { countedUnits: count.countedUnits, countedAt, version: { increment: 1 } } });
      if (!saved.count) throw new CountConflict();
    }
    if (changed.length) await recordShipmentEvent(transaction, scope, "SHIPMENT_COUNT_RECORDED", { articles: changed.length });
    return "saved";
  });
}

function recordShipmentEvent(db: Prisma.TransactionClient, { actor, shipment }: Scope, action: string, details?: Prisma.InputJsonValue) {
  return db.auditEvent.create({ data: { clientId: actor.client.id, installationId: actor.installation.id, userId: actor.user.id, eventType: "OPERATION", resource: "shipments", action, entityId: shipment.id, details } });
}

export function createShipmentCountRouter(db: PrismaClient, requireSession: RequestHandler) {
  const router = Router({ mergeParams: true });
  router.use(requireSession, async (request, response, next) => {
    const actor = response.locals.session as ShipmentActor;
    if (!await canViewScreen(db, actor, "shipments") || (request.method !== "GET" && !actor.role.permissions.includes("workspace.operate"))) {
      return response.status(403).json({ message: "Tu rol no puede realizar esta operación de expedición" });
    }
    const shipment = await db.shipment.findFirst({ where: { id: String(request.params.shipmentId), installationId: actor.installation.id }, select: { id: true, reference: true } });
    if (!shipment) return response.status(404).json({ message: "Expedición no encontrada" });
    response.locals.shipmentScope = { actor, shipment };
    next();
  });

  router.get("/lines", async (_request, response) => {
    const { shipment } = response.locals.shipmentScope as Scope;
    const lines = await db.shipmentLine.findMany({ where: { shipmentId: shipment.id }, select: lineFields, orderBy: { sku: "asc" } });
    return response.json({ shipment, lines });
  });

  router.get("/articles", async (request, response) => {
    const { actor } = response.locals.shipmentScope as Scope;
    const search = String(request.query.search ?? "").trim().slice(0, 100);
    if (search.length < 2) return response.json({ items: [] });
    const items = await db.product.findMany({
      where: { installationId: actor.installation.id, active: { not: "No" }, OR: [{ sku: { contains: search, mode: "insensitive" } }, { description: { contains: search, mode: "insensitive" } }] },
      select: { sku: true, description: true }, orderBy: { sku: "asc" }, take: 12,
    });
    return response.json({ items });
  });

  router.post("/lines", async (request, response) => {
    const scope = response.locals.shipmentScope as Scope;
    const sku = typeof request.body?.sku === "string" ? request.body.sku.trim() : "";
    const expectedUnits = request.body?.expectedUnits;
    if (!sku || sku.length > 120 || !validUnits(expectedUnits) || expectedUnits === 0) return response.status(400).json({ message: "Selecciona un SKU e introduce una cantidad prevista mayor que cero" });
    const article = await db.product.findFirst({ where: { installationId: scope.actor.installation.id, sku, active: { not: "No" } }, select: { sku: true, description: true } });
    if (!article) return response.status(404).json({ message: "Artículo activo no encontrado en esta instalación" });
    const line = await db.$transaction(async (transaction) => {
      const created = await transaction.shipmentLine.createMany({ data: [{ shipmentId: scope.shipment.id, ...article, expectedUnits }], skipDuplicates: true });
      if (!created.count) return null;
      await recordShipmentEvent(transaction, scope, "SHIPMENT_ARTICLE_ADDED");
      return transaction.shipmentLine.findUniqueOrThrow({ where: { shipmentId_sku: { shipmentId: scope.shipment.id, sku: article.sku } }, select: lineFields });
    });
    return line ? response.status(201).json(line) : response.status(409).json({ message: "El artículo ya está incluido en esta expedición" });
  });

  router.put("/count", async (request, response) => {
    const counts = parseCounts(request.body);
    if (!counts) return response.status(400).json({ message: "Introduce un número entero de unidades por artículo (entre 0 y 1.000.000)" });
    const status = await persistCounts(db, response.locals.shipmentScope as Scope, counts).catch((error) => {
      if (error instanceof CountConflict) return "conflict";
      throw error;
    });
    if (status === "missing") return response.status(404).json({ message: "Alguno de los artículos no pertenece a esta expedición" });
    if (status === "conflict") return response.status(409).json({ message: "El conteo ha cambiado. Recarga las líneas antes de guardar." });
    return response.status(204).send();
  });

  return router;
}
