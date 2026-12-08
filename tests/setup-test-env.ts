import fs from "node:fs";
import path from "node:path";

function loadEnvFile(filePath: string) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let value = line.slice(eqIdx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}

if (!process.env.CI) {
  loadEnvFile(path.resolve(process.cwd(), ".env.test"));
}

function assertNotProtectedDatabase(envVar: string) {
  const urlStr = process.env[envVar];
  if (!urlStr) return;
  const dbName = new URL(urlStr).pathname.replace(/^\//, "");
  if (dbName === "neondb" || dbName === "hostelflow_dev") {
    throw new Error(
      `Refusing to run automated tests against protected database "${dbName}" (${envVar}). Configure .env.test or a CI test database.`,
    );
  }
}

assertNotProtectedDatabase("DATABASE_URL");
assertNotProtectedDatabase("DIRECT_URL");
