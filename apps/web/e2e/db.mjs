// `npm run e2e:db`: start the throwaway e2e database, wait for it, migrate, seed.
// `npm run e2e:db:down`: remove its containers. See e2e/README.md.
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { neon, neonConfig } from "@neondatabase/serverless";

import { applyLocalNeonProxy, isLocalDatabaseUrl } from "../lib/db/local-proxy.mjs";

const webDir = join(dirname(fileURLToPath(import.meta.url)), "..");
const compose = ["compose", "-f", join(webDir, "e2e/docker-compose.yml")];
const url = process.env.E2E_DATABASE_URL || "postgres://postgres:postgres@db.localtest.me:5432/main";

function run(cmd, args, env = process.env) {
  const r = spawnSync(cmd, args, { cwd: webDir, env, stdio: "inherit" });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

async function waitForProxy() {
  applyLocalNeonProxy(neonConfig, url);
  const sql = neon(url);
  for (let i = 0; ; i++) {
    try {
      await sql`select 1`;
      return;
    } catch (err) {
      if (i >= 60) throw err;
      await new Promise((r) => setTimeout(r, 500));
    }
  }
}

const command = process.argv[2];
if (command === "down") {
  run("docker", [...compose, "down", "--volumes", "--remove-orphans"]);
} else if (command === "up") {
  if (!isLocalDatabaseUrl(url)) {
    console.error("[e2e:db] E2E_DATABASE_URL host must be localhost, 127.0.0.1 or *.localtest.me");
    process.exit(1);
  }
  run("docker", [...compose, "up", "--detach", "--wait"]);
  await waitForProxy();
  // Both names point at the local database, so a DATABASE_URL or
  // DATABASE_URL_UNPOOLED inherited from the shell can never be migrated or seeded.
  const env = { ...process.env, DATABASE_URL: url, DATABASE_URL_UNPOOLED: url };
  run(process.execPath, ["scripts/migrate.mjs"], env);
  run(process.execPath, ["--import", "tsx", "scripts/seed.ts"], env);
  console.log(`[e2e:db] ready. DATABASE_URL=${url}`);
} else {
  console.error("usage: node e2e/db.mjs up|down");
  process.exit(1);
}
