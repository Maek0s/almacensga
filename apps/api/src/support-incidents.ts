import { randomBytes } from "node:crypto";
import type { Prisma, PrismaClient } from "@prisma/client";
import type { InstallationActor } from "./installation-experience.js";

type SupportActor = InstallationActor & {
  installation: { name: string; timezone: string };
  client: { name: string };
  user: { displayName: string; email: string };
};
type SupportReport = {
  code: string;
  title: string;
  message: string;
  technicalMessage: string;
  userDescription: string;
  route: string;
  resource: string;
  action: string;
  screenshotDataUrl: string | null;
  screenshotName: string | null;
  includeRecentLogs: boolean;
};
type InvalidReport = { status: 400 | 413; error: string };

const screenshotByteLimit = 750_000;
const screenshotPrefix = /^data:image\/(png|jpeg|webp|gif);base64,/;
const screenshotTypes = {
  png: (bytes: Buffer) => bytes.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex")),
  jpeg: (bytes: Buffer) => bytes.subarray(0, 3).equals(Buffer.from("ffd8ff", "hex")),
  webp: (bytes: Buffer) => bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP",
  gif: (bytes: Buffer) => ["GIF87a", "GIF89a"].includes(bytes.toString("ascii", 0, 6)),
};

function parseScreenshot(value: unknown): { dataUrl: string | null } | InvalidReport {
  if (value === undefined || value === null || value === "") return { dataUrl: null } as const;
  const invalid = { status: 400, error: "La captura debe ser una imagen PNG, JPEG, WebP o GIF válida." } as const;
  const tooLarge = { status: 413, error: "La captura supera el límite de 750 KB." } as const;
  if (typeof value !== "string") return invalid;
  const match = screenshotPrefix.exec(value);
  if (!match) return invalid;
  const encoded = value.slice(match[0].length);
  if (encoded.length > Math.ceil(screenshotByteLimit / 3) * 4) return tooLarge;
  if (encoded.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) return invalid;
  const bytes = Buffer.from(encoded, "base64");
  if (bytes.length > screenshotByteLimit) return tooLarge;
  return screenshotTypes[match[1] as keyof typeof screenshotTypes](bytes) ? { dataUrl: value } as const : invalid;
}

export function parseSupportReport(body: Record<string, unknown>): { data: SupportReport } | InvalidReport {
  const text = (key: string, maxLength: number, fallback = "") => typeof body[key] === "string" ? body[key].trim().slice(0, maxLength) : fallback;
  const message = text("message", 500, "No se ha podido completar una operación");
  if (!message) return { status: 400, error: "El mensaje de la incidencia es obligatorio" } as const;
  const screenshot = parseScreenshot(body.screenshotDataUrl);
  if ("error" in screenshot) return screenshot;
  return {
    data: {
      code: text("code", 80, "OPERACION_NO_COMPLETADA"),
      title: text("title", 180, "Incidencia de operación"),
      message,
      technicalMessage: text("technicalMessage", 500),
      userDescription: text("userDescription", 1000),
      route: text("route", 180),
      resource: text("resource", 80),
      action: text("action", 120),
      screenshotDataUrl: screenshot.dataUrl,
      screenshotName: screenshot.dataUrl ? text("screenshotName", 160) || null : null,
      includeRecentLogs: body.includeRecentLogs === true,
    },
  } as const;
}

function asJsonObject(value: Prisma.JsonValue | null): Prisma.JsonObject {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}

function startOfInstallationDay(now: Date, timezone: string): Date {
  let calendar: Intl.DateTimeFormat;
  try {
    calendar = new Intl.DateTimeFormat("es-ES", { timeZone: timezone, dateStyle: "short" });
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    calendar = new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", dateStyle: "short" });
  }

  const today = calendar.format(now);
  let end = now.getTime();
  let start = end - 48 * 60 * 60 * 1_000;
  // Find midnight in the installation's time zone, including on daylight saving days.
  while (start < end) {
    const middle = Math.floor((start + end) / 2);
    if (calendar.format(middle) === today) end = middle;
    else start = middle + 1;
  }
  return new Date(start);
}

async function recentSupportLogs(db: PrismaClient, actor: SupportActor) {
  const now = new Date();
  const logs = await db.auditEvent.findMany({
    where: {
      clientId: actor.client.id,
      installationId: actor.installation.id,
      userId: actor.user.id,
      createdAt: { gte: startOfInstallationDay(now, actor.installation.timezone), lte: now },
      eventType: { in: ["TECHNICAL", "OPERATION"] },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { createdAt: true, eventType: true, resource: true, action: true, outcome: true, entityId: true, details: true },
  });

  return logs.map(({ createdAt, entityId, details, ...event }) => {
    const metadata = asJsonObject(details);
    const httpEvent = event.eventType === "TECHNICAL" && ["HTTP_ERROR", "HTTP_WARNING", "SLOW_REQUEST"].includes(event.action);
    return {
      ...event,
      createdAt: createdAt.toISOString(),
      requestId: httpEvent && entityId && /^[0-9a-f]{16}$/i.test(entityId) ? entityId : null,
      httpStatus: httpEvent && typeof metadata.status === "number" ? metadata.status : null,
      durationMs: httpEvent && typeof metadata.durationMs === "number" ? metadata.durationMs : null,
    };
  });
}

export async function saveSupportIncident(db: PrismaClient, actor: SupportActor, report: SupportReport, webhookUrl: string) {
  const reference = `INC-${Date.now().toString(36).toUpperCase()}-${randomBytes(3).toString("hex").toUpperCase()}`;
  const recentLogs = report.includeRecentLogs ? await recentSupportLogs(db, actor) : [];
  const details = {
    ...report,
    reference,
    screenshotAttached: Boolean(report.screenshotDataUrl),
    recentLogs,
  };
  const audit = await db.auditEvent.create({
    data: {
      clientId: actor.client.id,
      installationId: actor.installation.id,
      userId: actor.user.id,
      eventType: "SUPPORT",
      resource: "support",
      action: "REPORT_INCIDENT",
      entityId: reference,
      outcome: "OPEN",
      details: { ...details, delivery: "LOCAL" },
    },
    select: { id: true },
  });

  let delivery: "LOCAL" | "EXTERNAL" = "LOCAL";
  if (webhookUrl) {
    try {
      const response = await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-SGA-Incident": reference },
        body: JSON.stringify({ ...details, installation: actor.installation.name, client: actor.client.name, user: actor.user.displayName, replyTo: actor.user.email }),
        signal: AbortSignal.timeout(8000),
      });
      if (response.ok) {
        delivery = "EXTERNAL";
        await db.auditEvent.update({ where: { id: audit.id }, data: { details: { ...details, delivery } } });
      }
    } catch {
      console.warn(`No se pudo completar el registro de entrega a soporte de ${reference}`);
    }
  }

  return {
    reference,
    delivery,
    recentLogCount: recentLogs.length,
    message: delivery === "EXTERNAL"
      ? "El equipo de soporte revisará tu incidencia. Recibirás la respuesta en el correo asociado a tu cuenta o en la plataforma de soporte."
      : "La incidencia quedó guardada en Registros para que el equipo de soporte pueda revisarla. Cuando soporte haga el seguimiento, podrá responderte por el correo asociado a tu cuenta o por la plataforma de soporte.",
  };
}

export async function getSupportIncident(db: PrismaClient, actor: InstallationActor, reference: string) {
  const incident = await db.auditEvent.findFirst({
    where: { clientId: actor.client.id, installationId: actor.installation.id, eventType: "SUPPORT", resource: "support", action: "REPORT_INCIDENT", entityId: reference },
    select: { details: true, createdAt: true, user: { select: { displayName: true } } },
  });
  if (!incident) return null;
  const details = asJsonObject(incident.details);
  const image = parseScreenshot(details.screenshotDataUrl);
  return {
    reference,
    createdAt: incident.createdAt,
    actor: incident.user?.displayName ?? "Sistema",
    title: details.title,
    message: details.message,
    code: details.code,
    technicalMessage: details.technicalMessage,
    userDescription: details.userDescription,
    route: details.route,
    delivery: details.delivery,
    screenshotDataUrl: "dataUrl" in image ? image.dataUrl : null,
    screenshotName: details.screenshotName,
    includeRecentLogs: details.includeRecentLogs === true,
    recentLogs: Array.isArray(details.recentLogs) ? details.recentLogs : [],
  };
}
