import type { PrismaClient } from "@prisma/client";
import { hash } from "bcryptjs";

const profiles = [
  { username: "nebula-gestor", displayName: "Clara Ríos", role: "WAREHOUSE_MANAGER" },
  { username: "nebula-dev", displayName: "Hugo Developer", role: "DEVELOPER" },
  { username: "nebula-implantador", displayName: "Eva Implantadora", role: "PRODUCT_OWNER" },
] as const;

const items = [
  { sku: "NEB-100", description: "Contenedor apilable de 40 L", quantity: 38, minimum: 15 },
  { sku: "NEB-200", description: "Separador de cartón reciclado", quantity: 6, minimum: 20 },
];

export async function provisionDemoClient(prisma: PrismaClient) {
  const passwordHash = await hash("demo123", 10);
  await prisma.$transaction(async (db) => {
    const client = await db.client.upsert({
      where: { code: "NEBULA" },
      update: {},
      create: { code: "NEBULA", name: "Nébula Cargo", logoKey: "nebula-cargo" },
    });
    const site = await db.installation.upsert({
      where: { clientId_code: { clientId: client.id, code: "NEBULA01" } },
      update: {},
      create: { clientId: client.id, code: "NEBULA01", name: "Nébula Cargo · Centro Sevilla", city: "Sevilla", loginVisible: true },
    });

    for (const { username, displayName, role } of profiles) {
      const assignmentRole = await db.role.findUniqueOrThrow({ where: { key: role }, select: { id: true } });
      const user = await db.user.upsert({
        where: { username, clientId: client.id },
        update: {},
        create: { username, displayName, clientId: client.id, passwordHash, email: `${username}@nebula-cargo.example` },
      });
      await db.userInstallation.upsert({
        where: { userId_installationId: { userId: user.id, installationId: site.id } },
        update: {},
        create: { userId: user.id, installationId: site.id, roleId: assignmentRole.id },
      });
    }

    const installationId = site.id;
    const warehouse = "SEVILLA";
    const zone = "A";
    const position = "S-A-01";
    await db.warehouse.upsert({
      where: { installationId_code: { installationId, code: warehouse } },
      update: {},
      create: { installationId, code: warehouse, name: "Nave Sevilla" },
    });
    await db.installationExperience.upsert({
      where: { installationId },
      update: {},
      create: { installationId, brandColor: "#724E7E", sidebarColor: "#382541", dashboardWidgets: ["picking", "shipments", "stock"], hiddenScreens: {} },
    });
    await db.location.createMany({
      data: [{ id: `nebula-location-${installationId}`, installationId, code: position, warehouse, zone, status: "Disponible" }],
      skipDuplicates: true,
    });
    await db.product.createMany({
      data: items.map(({ sku, description }) => ({ id: `${sku}-${installationId}`, installationId, sku, description, family: "Embalaje", status: "Activo" })),
      skipDuplicates: true,
    });
    await db.stockItem.createMany({
      data: items.map((item) => ({
        ...item, installationId, warehouse, zone, position, available: item.quantity, reserved: 0, status: "Disponible",
        lot: "SEV-001", aisle: "01", bay: "01", level: "1", unit: "uds", lastMovement: new Date(),
        supplier: "Embalajes de muestra", owner: client.name, updatedBy: "Sistema",
      })),
      skipDuplicates: true,
    });
    await db.pickingTask.createMany({
      data: [{ id: `nebula-picking-${installationId}`, installationId, reference: "PK-NEB-01", orderNumber: "PED-NEB-01", status: "Pendiente", lines: 1, units: 4, zone }],
      skipDuplicates: true,
    });
    const shipment = await db.shipment.upsert({
      where: { installationId_reference: { installationId, reference: "EX-NEB-01" } },
      update: {},
      create: { id: `nebula-shipment-${installationId}`, installationId, reference: "EX-NEB-01", orderNumber: "PED-NEB-01", status: "Preparando", units: 4, dock: "S-01" },
    });
    await db.shipmentLine.createMany({
      data: [{ shipmentId: shipment.id, sku: items[0].sku, description: items[0].description, expectedUnits: 4 }],
      skipDuplicates: true,
    });
  });
}
