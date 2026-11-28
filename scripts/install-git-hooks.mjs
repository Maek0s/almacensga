import { spawnSync } from "node:child_process";
import { chmodSync } from "node:fs";
import { fileURLToPath } from "node:url";

const cwd = fileURLToPath(new URL("../", import.meta.url));
const configured = spawnSync("git", ["config", "--get", "core.hooksPath"], { cwd, encoding: "utf8" });
if (configured.error || ![0, 1].includes(configured.status)) {
  throw new Error("No se pudo consultar la configuración de Git.", { cause: configured.error });
}
if (configured.status === 0 && configured.stdout.trim() !== ".githooks") {
  throw new Error("Este repositorio ya usa otra carpeta de hooks. Revisa core.hooksPath antes de cambiarla.");
}

chmodSync(new URL("../.githooks/pre-commit", import.meta.url), 0o755);
const result = spawnSync("git", ["config", "--local", "core.hooksPath", ".githooks"], { cwd, stdio: "inherit" });
if (result.status !== 0) throw new Error("No se pudo activar el hook de Git.", { cause: result.error });
console.log("Comprobaciones activadas para los commits de este repositorio.");
