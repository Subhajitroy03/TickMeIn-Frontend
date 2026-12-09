import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const ts = require("typescript");

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, "..");

const libDir = path.join(projectRoot, "lib");
const libFiles = fs
  .readdirSync(libDir)
  .filter((name) => name.endsWith(".ts") && !name.endsWith(".d.ts"))
  .map((name) => path.posix.join("lib", name));

const sourceFiles = [...libFiles, "tests/rbac.test.ts"];
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "tickmein-rbac-tests-"));

try {
  for (const relPath of sourceFiles) {
    const absPath = path.join(projectRoot, relPath);
    const source = fs.readFileSync(absPath, "utf8");
    const result = ts.transpileModule(source, {
      fileName: absPath,
      reportDiagnostics: true,
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
        moduleResolution: ts.ModuleResolutionKind.NodeJs,
        esModuleInterop: true,
        strict: true,
      },
    });

    const outRelPath = relPath.replace(/\.ts$/, ".js");
    const outAbsPath = path.join(tempDir, outRelPath);
    fs.mkdirSync(path.dirname(outAbsPath), { recursive: true });
    fs.writeFileSync(outAbsPath, result.outputText, "utf8");
  }

  const compiledTestFile = path.join(tempDir, "tests", "rbac.test.js");
  const testRun = spawnSync(process.execPath, ["--test", compiledTestFile], {
    cwd: projectRoot,
    stdio: "inherit",
  });

  if (testRun.error) {
    throw testRun.error;
  }

  process.exitCode = testRun.status ?? 1;
} finally {
  fs.rmSync(tempDir, { recursive: true, force: true });
}
