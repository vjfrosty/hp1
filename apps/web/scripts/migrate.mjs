// Applies committed Drizzle migrations (./drizzle) before `next build` on Vercel.
// Each Vercel environment has its own Neon branch, so production and every
// preview get the schema that matches their code. Skips when no database is
// configured (CI, local builds without .env.local).
//
// Runs over the WebSocket Pool, not neon-http: the neon-serverless migrator
// applies all pending migrations and their journal rows in one transaction,
// so a failed statement rolls back the whole run instead of leaving a
// half-applied migration that every later build trips over.
import { Pool, neonConfig } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import { migrate } from "drizzle-orm/neon-serverless/migrator";
import ws from "ws";

import { applyLocalNeonProxy } from "../lib/db/local-proxy.mjs";

const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!url) {
  console.log("[migrate] no DATABASE_URL, skipping");
  process.exit(0);
}

neonConfig.webSocketConstructor = ws;
applyLocalNeonProxy(neonConfig, url);
const pool = new Pool({ connectionString: url });
try {
  await migrate(drizzle(pool), { migrationsFolder: "./drizzle" });
  console.log("[migrate] migrations applied");
} finally {
  await pool.end();
}
