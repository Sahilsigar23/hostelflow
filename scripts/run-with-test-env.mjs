import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const envTestPath = path.resolve(process.cwd(), ".env.test");
if (fs.existsSync(envTestPath)) {
  const content = fs.readFileSync(envTestPath, "utf8");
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

for (const key of ["DATABASE_URL", "DIRECT_URL"]) {
  const val = process.env[key];
  if (!val) {
    console.error(`Missing ${key} for test database command.`);
    process.exit(1);
  }
  const dbName = new URL(val).pathname.replace(/^\//, "");
  if (dbName === "neondb" || dbName === "hostelflow_dev") {
    console.error(
      `Refusing to run test DB command against protected database "${dbName}".`,
    );
    process.exit(1);
  }
}

const [, , cmd, ...args] = process.argv;
if (!cmd) {
  console.error("Usage: node scripts/run-with-test-env.mjs <cmd> [...args]");
  process.exit(1);
}

const result = spawnSync(cmd, args, {
  stdio: "inherit",
  shell: process.platform === "win32",
  env: process.env,
});

process.exit(result.status ?? 1);
