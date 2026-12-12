// Local Postgres behind ghcr.io/timowilhelm/local-neon-http-proxy (see e2e/README.md).
// Plain JS so scripts/migrate.mjs can import it under bare `node` on Vercel.

/**
 * Is the DATABASE_URL host this machine (localhost, 127.0.0.1, *.localtest.me)?
 *
 * @param {string} url
 * @returns {boolean}
 */
export function isLocalDatabaseUrl(url) {
  let host;
  try {
    host = new URL(url).hostname;
  } catch {
    return false;
  }
  return host === "localhost" || host === "127.0.0.1" || host === "localtest.me" || host.endsWith(".localtest.me");
}

/**
 * Points the neon drivers at the local proxy (plain HTTP and WS on one port)
 * when `url` is local. Real Neon URLs leave `config` untouched.
 *
 * @param {Partial<Pick<import("@neondatabase/serverless").NeonConfig, "useSecureWebSocket" | "pipelineTLS" | "pipelineConnect" | "wsProxy" | "fetchEndpoint">>} config the driver's `neonConfig`
 * @param {string | undefined} url the DATABASE_URL
 * @param {string} [port] the proxy port, NEON_LOCAL_PROXY_PORT or 4444
 * @returns {boolean} whether the overrides were applied
 */
export function applyLocalNeonProxy(config, url, port = process.env.NEON_LOCAL_PROXY_PORT || "4444") {
  if (!url || !isLocalDatabaseUrl(url)) return false;
  config.useSecureWebSocket = false;
  config.pipelineTLS = false;
  config.pipelineConnect = false;
  config.wsProxy = (host) => `${host}:${port}/v1`;
  config.fetchEndpoint = (host) => `http://${host}:${port}/sql`;
  return true;
}
