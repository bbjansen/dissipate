#!/usr/bin/env node
/**
 * Container entrypoint — wraps the proxy's startServer with 0.0.0.0 binding
 * so it's reachable from other Docker containers and the host.
 */

// Suppress noisy subprocess logs from claude-max-api-proxy internals
const _suppress = (msg) =>
  typeof msg === 'string' && (
    msg.includes('[Subprocess] Received') ||
    msg.includes('[Subprocess] stderr:') ||
    msg.includes('[Subprocess] stdout:') ||
    msg.includes('[Subprocess] Process')
  );

const _origLog = console.log;
const _origError = console.error;
console.log = (...args) => { if (!_suppress(args[0])) _origLog.apply(console, args); };
console.error = (...args) => { if (!_suppress(args[0])) _origError.apply(console, args); };

import { startServer, stopServer } from "/usr/local/lib/node_modules/claude-max-api-proxy/dist/server/index.js";
import { verifyClaude, verifyAuth } from "/usr/local/lib/node_modules/claude-max-api-proxy/dist/subprocess/manager.js";

const PORT = parseInt(process.env.PORT || "3456", 10);

async function main() {
  console.log("Claude Code CLI Provider (container mode)");
  console.log("==========================================\n");

  const cli = await verifyClaude();
  if (!cli.ok) { console.error("Claude CLI error:", cli.error); process.exit(1); }
  console.log(`  Claude CLI: ${cli.version || "OK"}`);

  const auth = await verifyAuth();
  if (!auth.ok) { console.error("Auth error:", auth.error); process.exit(1); }
  console.log("  Authentication: OK\n");

  await startServer({ port: PORT, host: "0.0.0.0" });
  console.log(`[Server] Listening on 0.0.0.0:${PORT}`);

  const shutdown = async () => { console.log("\nShutting down..."); await stopServer(); process.exit(0); };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch(err => { console.error("Fatal:", err); process.exit(1); });
