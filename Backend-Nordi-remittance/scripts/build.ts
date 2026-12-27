import { exec } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import fs from "fs-extra";

// ============================================================================
// BUILD SCRIPT — Nordi Remittance Backend
// Compiles TypeScript with tsconfig.prod.json → dist/ and copies runtime assets
// ============================================================================

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, "..");
const tempDir = path.join(projectRoot, "temp");
const distDir = path.join(projectRoot, "dist");

const RUNTIME_ASSET_DIRS = [
  "core/mail/template",
  "core/pdf/template",
  "core/data",
];

function runCommand(cmd: string, cwd: string): Promise<void> {
  return new Promise((resolve, reject) => {
    exec(cmd, { cwd, maxBuffer: 1024 * 1024 * 10 }, (err, stdout, stderr) => {
      if (stdout) process.stdout.write(stdout);
      if (stderr) process.stderr.write(stderr);
      if (err) {
        reject(new Error(`Command "${cmd}" failed with exit code ${err.code ?? 1}`));
        return;
      }
      resolve();
    });
  });
}

(async () => {
  try {
    console.log("🧹 Removing previous build artifacts...");
    await fs.remove(distDir);
    await fs.remove(tempDir);

    console.log("🔨 Compiling TypeScript (tsconfig.prod.json)...");
    await runCommand("npx tsc --project tsconfig.prod.json", projectRoot);

    console.log("📦 Moving temp → dist...");
    await fs.ensureDir(distDir);
    await fs.move(tempDir, distDir, { overwrite: true });

    console.log("📄 Copying runtime assets into dist/...");
    for (const relDir of RUNTIME_ASSET_DIRS) {
      const src = path.join(projectRoot, relDir);
      const dest = path.join(distDir, relDir);
      if (await fs.pathExists(src)) {
        await fs.copy(src, dest, { overwrite: true });
        console.log(`   ✓ ${relDir}`);
      }
    }

    console.log("✅ Build complete → dist/");
  } catch (err) {
    console.error("❌ Build failed:", err instanceof Error ? err.message : err);
    process.exit(1);
  }
})();
