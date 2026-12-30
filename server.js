// Unified Hostinger Node.js Web App entry point (CommonJS wrapper for LiteSpeed lsnode.js).
// Uses dynamic import() so Hostinger's require(server.js) can boot an ESM backend
// containing top-level await without throwing ERR_REQUIRE_ASYNC_MODULE.

import("./Backend-Nordi-remittance/dist/index.js").catch((err) => {
  console.error("Failed to start unified server:", err);
  process.exit(1);
});
