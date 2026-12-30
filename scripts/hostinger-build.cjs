#!/usr/bin/env node
// ============================================================================
// HOSTINGER UNIFIED BUILD & ARTIFACT OPTIMIZER
// 1. Installs website frontend deps with PINNED pnpm@10.11.0 (skips mobile)
// 2. Builds Vite website → Frontend-Nordi-Remittance/apps/website/dist
// 3. Removes ALL frontend node_modules & caches (~2.2 GB saved before publish!)
// 4. Installs backend deps (PUPPETEER_SKIP_DOWNLOAD=true)
// 5. Compiles Express backend → Backend-Nordi-remittance/dist (+ runtime assets)
// 6. Prunes backend devDependencies so only runtime modules remain
// 7. Prints exact artifact size & file-count report
// ============================================================================

const { execSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");
const FRONTEND_DIR = path.join(ROOT, "Frontend-Nordi-Remittance");
const WEBSITE_DIR = path.join(FRONTEND_DIR, "apps", "website");
const WEBSITE_DIST = path.join(WEBSITE_DIR, "dist");
const BACKEND_DIR = path.join(ROOT, "Backend-Nordi-remittance");
const BACKEND_DIST = path.join(BACKEND_DIR, "dist");
const PNPM_VERSION = "10.11.0";

function run(cmd, cwd, extraEnv = {}) {
  console.log(`\n▶ [${path.relative(ROOT, cwd) || "."}] ${cmd}`);
  execSync(cmd, {
    cwd,
    stdio: "inherit",
    env: { ...process.env, ...extraEnv },
  });
}

function rmSafe(target) {
  if (fs.existsSync(target)) {
    fs.rmSync(target, { recursive: true, force: true });
    console.log(`  🗑 Removed ${path.relative(ROOT, target)}`);
  }
}

function dirStats(dir) {
  if (!fs.existsSync(dir)) return { bytes: 0, files: 0, dirs: 0 };
  let bytes = 0;
  let files = 0;
  let dirs = 0;
  const stack = [dir];
  while (stack.length > 0) {
    const cur = stack.pop();
    let entries;
    try {
      entries = fs.readdirSync(cur, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const e of entries) {
      const full = path.join(cur, e.name);
      try {
        if (e.isSymbolicLink()) continue;
        if (e.isDirectory()) {
          dirs++;
          stack.push(full);
        } else if (e.isFile()) {
          files++;
          bytes += fs.statSync(full).size;
        }
      } catch {
        // ignore unreadable entries
      }
    }
  }
  return { bytes, files, dirs };
}

function fmtMB(bytes) {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function assertExists(filePath, label) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Missing required artifact: ${label} (${filePath})`);
  }
}

(function main() {
  const skipInstall = process.env.SKIP_INSTALL === "1";

  // 1. Frontend install (pinned pnpm 10.11.0, website workspace only)
  if (!skipInstall) {
    run(
      `npx --yes pnpm@${PNPM_VERSION} install --prod=false --frozen-lockfile --filter remitwave...`,
      FRONTEND_DIR,
    );
  }

  // 2. Build Vite website
  run(`npx --yes pnpm@${PNPM_VERSION} --filter remitwave build`, FRONTEND_DIR);
  assertExists(path.join(WEBSITE_DIST, "index.html"), "Frontend index.html");

  // 3. Remove frontend node_modules & build caches (not needed at runtime!)
  if (process.env.KEEP_FRONTEND_NODE_MODULES !== "1") {
    console.log("\n🧹 Removing frontend node_modules & caches before publishing...");
    rmSafe(path.join(FRONTEND_DIR, "node_modules"));
    rmSafe(path.join(WEBSITE_DIR, "node_modules"));
    rmSafe(path.join(FRONTEND_DIR, "packages", "shared", "node_modules"));
    rmSafe(path.join(FRONTEND_DIR, ".turbo"));
    rmSafe(path.join(WEBSITE_DIR, ".turbo"));
    rmSafe(path.join(FRONTEND_DIR, "packages", "shared", ".turbo"));
  }

  // 4. Backend install (with devDeps for tsc/tsx, skip 300MB Chrome download)
  if (!skipInstall) {
    run(
      "npm ci --include=dev --legacy-peer-deps",
      BACKEND_DIR,
      { PUPPETEER_SKIP_DOWNLOAD: "true" },
    );
  }

  // 5. Build Express backend (+ copy mail/pdf templates & json data)
  run("npm run build", BACKEND_DIR, { PUPPETEER_SKIP_DOWNLOAD: "true" });
  assertExists(path.join(BACKEND_DIST, "index.js"), "Backend dist/index.js");
  assertExists(
    path.join(BACKEND_DIST, "core", "mail", "template", "Template.html"),
    "Email template",
  );
  assertExists(
    path.join(BACKEND_DIST, "core", "pdf", "template", "pdf-base.html"),
    "PDF template",
  );

  // 6. Prune backend devDependencies to shrink published artifact dramatically
  if (process.env.KEEP_BACKEND_DEV_DEPS !== "1") {
    console.log("\n🧹 Pruning backend devDependencies...");
    run("npm prune --omit=dev --legacy-peer-deps", BACKEND_DIR, {
      PUPPETEER_SKIP_DOWNLOAD: "true",
    });
  }

  // 7. Verify root server entry point
  assertExists(path.join(ROOT, "server.js"), "Root server.js");

  // 8. Artifact size report
  const feDist = dirStats(WEBSITE_DIST);
  const beDist = dirStats(BACKEND_DIST);
  const beModules = dirStats(path.join(BACKEND_DIR, "node_modules"));
  const totalBytes = feDist.bytes + beDist.bytes + beModules.bytes;
  const totalFiles = feDist.files + beDist.files + beModules.files;
  const totalDirs = feDist.dirs + beDist.dirs + beModules.dirs;

  console.log("\n════════════════════════════════════════════════════════");
  console.log("  HOSTINGER DEPLOYMENT ARTIFACT REPORT");
  console.log("════════════════════════════════════════════════════════");
  console.log(`  Frontend dist             : ${fmtMB(feDist.bytes)} (${feDist.files} files, ${feDist.dirs} dirs)`);
  console.log(`  Backend dist              : ${fmtMB(beDist.bytes)} (${beDist.files} files, ${beDist.dirs} dirs)`);
  console.log(`  Backend prod node_modules : ${fmtMB(beModules.bytes)} (${beModules.files} files, ${beModules.dirs} dirs)`);
  console.log("────────────────────────────────────────────────────────");
  console.log(`  TOTAL RUNTIME FOOTPRINT   : ${fmtMB(totalBytes)} (${totalFiles} files, ${totalDirs} dirs)`);
  console.log("════════════════════════════════════════════════════════\n");
})();
