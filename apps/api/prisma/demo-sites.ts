import type { PrismaClient } from "@prisma/client";

export async function provisionDemoSites(prisma: PrismaClient) {
  await prisma.$executeRaw`CREATE OR REPLACE VIEW loading_orders AS SELECT id, reference, "orderNumber" AS "order", vehicle, dock, carrier, "scheduledAt", packages, status, observations, "installationId" AS installation_id FROM "TruckLoadingOrder"`;
  await prisma.$executeRaw`CREATE OR REPLACE VIEW operators AS SELECT id, code, name, shift, zone, status, "installationId" AS installation_id FROM "WarehouseOperator"`;
  await prisma.$executeRaw`CREATE OR REPLACE VIEW equipment AS SELECT id, code, name, type, zone, status, "installationId" AS installation_id FROM "WarehouseEquipment"`;
  await prisma.$executeRaw`
    CREATE OR REPLACE VIEW shipments AS
    SELECT s.id, s.reference, s."orderNumber" AS "order", s.customer, s."shippingDate", s.dock, s.route,
      s.carrier, s.tracking, s.packages, s.units, s."weightKg", s.status, s.operator, s.service, s."createdAt",
      s.notes, s."installationId" AS installation_id, s."countedPackages", s."countedAt",
      totals."expectedArticleUnits", totals."countedArticleUnits"
    FROM "Shipment" s
    LEFT JOIN LATERAL (
      SELECT SUM("expectedUnits") AS "expectedArticleUnits", SUM("countedUnits") AS "countedArticleUnits"
      FROM "ShipmentLine" WHERE "shipmentId" = s.id
    ) totals ON true`;
  const primary = await prisma.installation.findFirstOrThrow({
    where: { client: { code: "NORTELOG" }, code: "MADRID01" },
    include: { assignments: { where: { user: { username: { in: ["jgarcia", "adev", "powner"] } } } } },
  });

  await prisma.$transaction(async (db) => {
    const secondary = await db.installation.upsert({
      where: { clientId_code: { clientId: primary.clientId, code: "ZARAGOZA01" } },
      update: { loginVisible: true },
      create: { clientId: primary.clientId, code: "ZARAGOZA01", name: "Plataforma Logística del Ebro", city: "Zaragoza", loginVisible: true },
    });
    await db.installation.update({ where: { id: primary.id }, data: { loginVisible: true } });
    await db.role.updateMany({ where: { key: "PRODUCT_OWNER" }, data: { name: "Implantador" } });
    await db.user.updateMany({ where: { clientId: primary.clientId, username: "powner", displayName: "Pablo Product Owner" }, data: { displayName: "Pablo Implantador" } });
    await db.userInstallation.createMany({
      data: primary.assignments.map(({ userId, roleId }) => ({ userId, roleId, installationId: secondary.id })),
      skipDuplicates: true,
    });
    await db.warehouse.upsert({
      where: { installationId_code: { installationId: secondary.id, code: "EBRO" } },
      update: {},
      create: { installationId: secondary.id, code: "EBRO", name: "Nave Ebro" },
    });
    await db.installationExperience.upsert({
      where: { installationId: secondary.id },
      update: {},
      create: { installationId: secondary.id, brandColor: "#85421E", sidebarColor: "#39231B", dashboardWidgets: ["picking", "shipments", "activity"], hiddenScreens: { WAREHOUSE_MANAGER: ["suppliers"] } },
    });

    for (const site of [primary, secondary]) {
      const zaragoza = site.id === secondary.id;
      await db.warehouseOperator.createMany({ data: [
        { installationId: site.id, code: "OP-01", name: zaragoza ? "Laura Martín" : "Lucía Vidal", shift: "Mañana", zone: zaragoza ? "EBRO-1" : "A" },
        { installationId: site.id, code: "OP-02", name: zaragoza ? "David Sanz" : "Álvaro Ruiz", shift: "Tarde", zone: zaragoza ? "EBRO-2" : "B" },
      ], skipDuplicates: true });
      await db.warehouseEquipment.createMany({ data: [
        { installationId: site.id, code: "EQ-01", name: zaragoza ? "Carretilla retráctil Ebro" : "Carretilla frontal", type: "Carretilla", zone: zaragoza ? "EBRO-1" : "A" },
        { installationId: site.id, code: "EQ-02", name: "Transpaleta eléctrica", type: "Transpaleta", zone: zaragoza ? "EBRO-2" : "B", status: "En uso" },
      ], skipDuplicates: true });
      await db.truckLoadingOrder.createMany({ data: [
        { installationId: site.id, reference: zaragoza ? "ZC-1001" : "OC-1001", orderNumber: "PED-1001", dock: zaragoza ? "Z-01" : "M-01", packages: zaragoza ? 12 : 24, status: "Pendiente" },
      ], skipDuplicates: true });
      await db.auditEvent.createMany({ data: [{ id: `demo-order-${site.id}`, installationId: site.id, clientId: site.clientId, eventType: "OPERATION", resource: "loading_orders", action: "RECORD_CREATED" }], skipDuplicates: true });
      await db.auditEvent.updateMany({ where: { id: `demo-order-${site.id}`, resource: "loading-orders" }, data: { resource: "loading_orders" } });
      const shipmentView = await db.queryConfiguration.findUnique({ where: { installationId_resource: { installationId: site.id, resource: "shipments" } } });
      if (shipmentView?.name === "shipments operativo" && Array.isArray(shipmentView.columns)) {
        const keyFor = (column: unknown) => column && typeof column === "object" && "key" in column ? column.key : undefined;
        if (!shipmentView.columns.some((column) => keyFor(column) === "countedArticleUnits")) {
          const columns = shipmentView.columns.filter((column) => column !== null && !["countedPackages", "countedAt"].includes(String(keyFor(column))));
          await db.queryConfiguration.update({ where: { id: shipmentView.id }, data: { columns: [...columns, { key: "expectedArticleUnits", label: "Unidades previstas", visible: true, type: "number" }, { key: "countedArticleUnits", label: "Unidades contadas", visible: true, type: "number" }] } });
        }
      }
    }

    const erpSku = "EBR-410";
    await db.product.createMany({ data: [{ id: `ebro-product-${secondary.id}`, installationId: secondary.id, sku: erpSku, description: "Caja plegable 60 × 40", family: "Embalaje", unit: "uds", status: "Activo" }], skipDuplicates: true });
    await db.location.createMany({ data: [
      { id: `ebro-location-1-${secondary.id}`, installationId: secondary.id, code: "E-01-01-01", warehouse: "EBRO", zone: "EBRO-1", capacity: 200, occupied: 72, status: "Disponible" },
      { id: `ebro-location-2-${secondary.id}`, installationId: secondary.id, code: "E-02-01-01", warehouse: "EBRO", zone: "EBRO-2", capacity: 200, status: "Disponible" },
    ], skipDuplicates: true });
    await db.stockItem.createMany({ data: [{ installationId: secondary.id, sku: erpSku, description: "Caja plegable 60 × 40", lot: "EBRO-001", warehouse: "EBRO", zone: "EBRO-1", aisle: "01", bay: "01", level: "1", position: "E-01-01-01", status: "Disponible", quantity: 72, available: 60, reserved: 12, minimum: 20, unit: "uds", lastMovement: new Date(), supplier: "Embalajes del Ebro", owner: "Nortelog", updatedBy: "Sistema" }], skipDuplicates: true });
    await db.supplier.createMany({ data: [{ id: `ebro-supplier-${secondary.id}`, installationId: secondary.id, code: "PRV-EBR", name: "Embalajes del Ebro", city: "Zaragoza", status: "Activo" }], skipDuplicates: true });
    await db.pickingTask.createMany({ data: [{ id: `ebro-picking-${secondary.id}`, installationId: secondary.id, reference: "PK-EBR-01", orderNumber: "PED-1001", lines: 2, units: 12, zone: "EBRO-1", status: "Pendiente" }], skipDuplicates: true });
    await db.shipment.createMany({ data: [{ id: `ebro-shipment-${secondary.id}`, installationId: secondary.id, reference: "EX-EBR-01", orderNumber: "PED-1001", dock: "Z-01", packages: 12, units: 12, status: "Preparando" }], skipDuplicates: true });
    const ebro = await db.shipment.findUniqueOrThrow({ where: { installationId_reference: { installationId: secondary.id, reference: "EX-EBR-01" } } });
    await db.shipmentLine.createMany({ data: [{ shipmentId: ebro.id, sku: erpSku, description: "Caja plegable 60 × 40", expectedUnits: 12 }], skipDuplicates: true });

    const dailyShipment = await db.shipment.findFirst({ where: { installationId: primary.id, id: "shipment-1" }, select: { id: true, units: true } });
    const sampleArticles = await db.product.findMany({ where: { installationId: primary.id, active: { not: "No" } }, orderBy: { sku: "asc" }, take: 2, select: { sku: true, description: true } });
    if (dailyShipment && sampleArticles.length === 2) {
      const total = Math.max(2, dailyShipment.units);
      await db.shipmentLine.createMany({ data: sampleArticles.map((article, index) => ({ shipmentId: dailyShipment.id, ...article, expectedUnits: index === 0 ? Math.ceil(total / 2) : Math.floor(total / 2) })), skipDuplicates: true });
    }
  });
}
