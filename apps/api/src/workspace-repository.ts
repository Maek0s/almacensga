import type { PrismaClient } from "@prisma/client";

export type WorkspaceReadRow = Record<string, unknown>;

export type WorkspaceRepository = {
  findTypedRows(resource: string, installationId: string): Promise<WorkspaceReadRow[]>;
  findEditableRecord(resource: string, installationId: string, id: string): Promise<WorkspaceReadRow | null>;
};

export const createWorkspaceRepository = (prisma: PrismaClient): WorkspaceRepository => ({
  async findEditableRecord(resource, installationId, id) {
    const where = { installationId, id };
    if (resource === "products") return prisma.product.findFirst({ where });
    if (resource === "locations") return prisma.location.findFirst({ where });
    if (resource === "operators") return prisma.warehouseOperator.findFirst({ where });
    if (resource === "loading_orders") return prisma.truckLoadingOrder.findFirst({ where });
    return null;
  },
  async findTypedRows(resource, installationId) {
    if (resource === "receipts") return (await prisma.receipt.findMany({ where: { installationId }, orderBy: { createdAt: "desc" } })) as unknown as WorkspaceReadRow[];
    if (resource === "picking") return (await prisma.pickingTask.findMany({ where: { installationId }, orderBy: { createdAt: "desc" } })) as unknown as WorkspaceReadRow[];
    if (resource === "shipments") {
      const rows = await prisma.shipment.findMany({ where: { installationId }, orderBy: { createdAt: "desc" }, include: { lines: { select: { expectedUnits: true, countedUnits: true } } } });
      return rows.map(({ lines, ...row }) => {
        const counted = lines.filter((line) => line.countedUnits !== null);
        return {
          ...row,
          expectedArticleUnits: lines.length ? lines.reduce((total, line) => total + line.expectedUnits, 0) : null,
          countedArticleUnits: counted.length ? counted.reduce((total, line) => total + (line.countedUnits ?? 0), 0) : null,
        };
      });
    }
    if (resource === "loading_orders") return (await prisma.truckLoadingOrder.findMany({ where: { installationId }, orderBy: { createdAt: "desc" } })) as unknown as WorkspaceReadRow[];
    if (resource === "operators") return (await prisma.warehouseOperator.findMany({ where: { installationId }, orderBy: { code: "asc" } })) as unknown as WorkspaceReadRow[];
    if (resource === "equipment") return (await prisma.warehouseEquipment.findMany({ where: { installationId }, orderBy: { code: "asc" } })) as unknown as WorkspaceReadRow[];
    if (resource === "locations") return (await prisma.location.findMany({ where: { installationId }, orderBy: { code: "asc" } })) as unknown as WorkspaceReadRow[];
    if (resource === "inventory") return (await prisma.inventoryCount.findMany({ where: { installationId }, orderBy: { reference: "asc" } })) as unknown as WorkspaceReadRow[];
    if (resource === "replenishment") return (await prisma.replenishmentTask.findMany({ where: { installationId }, orderBy: { createdAt: "desc" } })) as unknown as WorkspaceReadRow[];
    if (resource === "products") return (await prisma.product.findMany({ where: { installationId }, orderBy: { sku: "asc" } })) as unknown as WorkspaceReadRow[];
    if (resource === "suppliers") return (await prisma.supplier.findMany({ where: { installationId }, orderBy: { code: "asc" } })) as unknown as WorkspaceReadRow[];
    if (resource === "customers") return (await prisma.customer.findMany({ where: { installationId }, orderBy: { code: "asc" } })) as unknown as WorkspaceReadRow[];
    if (resource === "integrations") return (await prisma.integration.findMany({ where: { installationId }, orderBy: { code: "asc" } })) as unknown as WorkspaceReadRow[];
    if (resource === "movements") return (await prisma.movementRecord.findMany({ where: { installationId }, orderBy: { createdAt: "desc" } })) as unknown as WorkspaceReadRow[];
    if (resource === "queries") return (await prisma.savedQuery.findMany({ where: { installationId }, orderBy: { code: "asc" } })) as unknown as WorkspaceReadRow[];
    if (resource === "users") {
      const installation = await prisma.installation.findUnique({ where: { id: installationId }, select: { clientId: true } });
      if (!installation) return [];
      return (await prisma.user.findMany({ where: { clientId: installation.clientId }, orderBy: { username: "asc" }, include: { assignments: { where: { installationId }, include: { role: true, installation: true } } } })) as unknown as WorkspaceReadRow[];
    }
    if (resource === "roles") return (await prisma.role.findMany({ orderBy: { key: "asc" }, include: { permissions: { include: { permission: true } } } })) as unknown as WorkspaceReadRow[];
    return [];
  },
});
