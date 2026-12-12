import assert from "node:assert/strict";
import { test } from "node:test";

import { applyLocalNeonProxy, isLocalDatabaseUrl } from "../lib/db/local-proxy.mjs";

const NEON = "postgresql://app:secret@ep-cool-river-123456-pooler.eu-central-1.aws.neon.tech/neondb?sslmode=require";
const LOCAL = "postgres://postgres:postgres@db.localtest.me:5432/main";

test("local-proxy: a neon.tech URL gets no override", () => {
  const config = {};
  assert.equal(isLocalDatabaseUrl(NEON), false);
  assert.equal(applyLocalNeonProxy(config, NEON, "4444"), false);
  assert.deepEqual(config, {});
});

test("local-proxy: a localtest.me URL talks plain HTTP and WS to the proxy port", () => {
  const config: Parameters<typeof applyLocalNeonProxy>[0] = {};
  assert.equal(applyLocalNeonProxy(config, LOCAL, "4555"), true);
  assert.equal(config.useSecureWebSocket, false);
  assert.equal(config.pipelineTLS, false);
  assert.equal(config.pipelineConnect, false);
  assert.equal(typeof config.fetchEndpoint === "function" && config.fetchEndpoint("db.localtest.me", 5432), "http://db.localtest.me:4555/sql");
  assert.equal(typeof config.wsProxy === "function" && config.wsProxy("db.localtest.me", 5432), "db.localtest.me:4555/v1");
});

test("local-proxy: only this machine counts as local", () => {
  for (const url of ["postgres://u:p@localhost:5432/db", "postgres://u:p@127.0.0.1/db", "postgres://u:p@x.localtest.me/db"]) {
    assert.equal(isLocalDatabaseUrl(url), true, url);
  }
  for (const url of [NEON, "postgres://u:p@localtest.me.evil.com/db", "postgres://u:p@notlocalhost/db", "", "not a url"]) {
    assert.equal(isLocalDatabaseUrl(url), false, url);
  }
  assert.equal(applyLocalNeonProxy({}, undefined), false);
});
