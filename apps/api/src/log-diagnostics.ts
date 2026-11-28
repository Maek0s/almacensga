import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Prisma } from "@prisma/client";

const apiRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const sourceFile = /^(src|dist)\/[\w./-]+\.[cm]?[jt]s$/;
const knownReasons: Record<string, string> = {
  P2002: "Ya existe un registro con la misma clave.",
  P2025: "El registro necesario para completar la operación no existe.",
  P2034: "La operación entró en conflicto con otro cambio simultáneo.",
  "42703": "La consulta referencia una columna que no existe.",
  "42P01": "La consulta referencia una tabla o vista que no existe.",
  "42601": "La base de datos rechazó la sintaxis de la consulta.",
  "57014": "La base de datos canceló la consulta.",
};

function asObject(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function safeCode(value: unknown) {
  return typeof value === "string" && /^(?:[A-Z0-9]{5}|ERR_[A-Z0-9_]{1,40})$/.test(value) ? value : null;
}

function readFrames(stack: string) {
  return stack.split("\n").slice(1).flatMap((frame) => {
    const match = frame.match(/(?:\(|\s)((?:file:\/\/|[A-Za-z]:[\\/]|\/).+?):(\d+):(\d+)\)?$/);
    if (!match) return [];
    const [, location, line, column] = match;
    try {
      const file = relative(apiRoot, location.startsWith("file:") ? fileURLToPath(location) : location).replaceAll("\\", "/");
      if (!sourceFile.test(file)) return [];
      return [{ file, line: Number(line), column: Number(column) }];
    } catch {
      return [];
    }
  }).slice(0, 8);
}

function runtimeReason(message: unknown) {
  if (typeof message !== "string") return null;
  const missingProperty = /^Cannot read properties of (undefined|null) \(reading '([A-Za-z_$][\w$]{0,60})'\)$/.exec(message);
  if (missingProperty) return `Se intentó leer la propiedad ${missingProperty[2]} de un valor ${missingProperty[1]}.`;
  const missingVariable = /^([A-Za-z_$][\w$]{0,60}) is not defined$/.exec(message);
  return missingVariable ? `La variable ${missingVariable[1]} no está definida.` : null;
}

export function captureLogException(error: unknown, context: string): Prisma.InputJsonObject {
  const exception = asObject(error);
  const code = safeCode(exception.code);
  const databaseCode = safeCode(asObject(exception.meta).code);
  const name = error instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,60}$/.test(error.name) ? error.name : "Error";
  return {
    context,
    name,
    code,
    databaseCode,
    reason: knownReasons[databaseCode ?? ""] ?? knownReasons[code ?? ""] ?? runtimeReason(exception.message),
    frames: typeof exception.stack === "string" ? readFrames(exception.stack) : [],
  };
}

export function readLogDiagnostic(details: unknown) {
  const data = asObject(details);
  const exception = asObject(data.exception);
  return {
    httpStatus: typeof data.status === "number" ? data.status : null,
    durationMs: typeof data.durationMs === "number" ? data.durationMs : null,
    method: typeof data.method === "string" && /^[A-Z]{3,12}$/.test(data.method) ? data.method : null,
    exception: typeof exception.context === "string" && typeof exception.name === "string" ? {
      context: exception.context,
      name: exception.name,
      code: safeCode(exception.code),
      databaseCode: safeCode(exception.databaseCode),
      reason: typeof exception.reason === "string" ? exception.reason : null,
      frames: (Array.isArray(exception.frames) ? exception.frames : []).flatMap((value: unknown) => {
        const { file, line, column } = asObject(value);
        return typeof file === "string" && sourceFile.test(file) && typeof line === "number" && typeof column === "number"
          ? [{ file, line, column }] : [];
      }).slice(0, 8),
    } : null,
  };
}
