#!/usr/bin/env node
// @effect-diagnostics nodeBuiltinImport:off globalConsole:off - Sequential child runs with inherited stdio.

// Builds the x64 Windows installer and this fork's portable zip from one bundle build.
// Extra arguments (--build-version, --verbose, ...) go to both packaging runs.

import * as NodeChildProcess from "node:child_process";
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";
import * as NodeURL from "node:url";

import { ancestorNodeModulesPaths } from "./build-desktop-artifact.ts";

const repoRoot = NodeURL.fileURLToPath(new URL("..", import.meta.url));
const forwardedArgs = process.argv.slice(2);
const keepStage =
  forwardedArgs.includes("--keep-stage") ||
  /^(1|true|yes|y|on)$/i.test(process.env.T3CODE_DESKTOP_KEEP_STAGE ?? "");

// The packaged-bundle probe refuses to pass when a node_modules is visible above its temp
// directory, and %TEMP% sits under the user profile, which may hold one. Use a sibling of the
// checkout instead, checked here so a bad location fails before the long build.
const buildTempRoot = NodePath.resolve(repoRoot, "..", "t3code-build-tmp");
const visibleNodeModules = ancestorNodeModulesPaths(
  NodePath.join(buildTempRoot, "run"),
  NodePath.sep,
).filter((candidate) => NodeFS.existsSync(candidate));
if (visibleNodeModules.length > 0) {
  console.error(
    `${visibleNodeModules.join(", ")} is visible from ${buildTempRoot}, so the packaged-bundle probe would fail. Move the checkout or that folder.`,
  );
  process.exit(1);
}
NodeFS.mkdirSync(buildTempRoot, { recursive: true });
const buildTemp = NodeFS.mkdtempSync(NodePath.join(buildTempRoot, "run-"));

const baseEnv = { ...process.env, TEMP: buildTemp, TMP: buildTemp };
const packageEnv = {
  ...baseEnv,
  // The preflight also demands MSVC Spectre libraries, which only a node-pty source build links,
  // and node-pty ships win32 prebuilds. Reusing the resource monitor built below skips it.
  T3CODE_DESKTOP_REUSE_RESOURCE_MONITOR: "true",
  // Endpoint protection can still lock the probed exe when the build removes its stage, failing
  // a finished build. Keep the stage and remove it below with retries instead.
  T3CODE_DESKTOP_KEEP_STAGE: "true",
};
const buildArgs = ["scripts/build-desktop-artifact.ts", "--platform", "win", "--arch", "x64"];

const steps: ReadonlyArray<readonly [string, ReadonlyArray<string>, NodeJS.ProcessEnv]> = [
  [
    "cargo",
    [
      "build",
      "--locked",
      "--release",
      "--manifest-path",
      "native/resource-monitor/Cargo.toml",
      "--target",
      "x86_64-pc-windows-msvc",
    ],
    baseEnv,
  ],
  [process.execPath, [...buildArgs, "--target", "nsis", ...forwardedArgs], packageEnv],
  // The env var, not --skip-build, so a forwarded --skip-build does not repeat the flag.
  [
    process.execPath,
    [...buildArgs, "--target", "zip", ...forwardedArgs],
    { ...packageEnv, T3CODE_DESKTOP_SKIP_BUILD: "true" },
  ],
];

let status = 0;
for (const [command, args, env] of steps) {
  const result = NodeChildProcess.spawnSync(command, args, {
    cwd: repoRoot,
    stdio: "inherit",
    env,
  });
  if (result.error) console.error(`Could not run ${command}: ${String(result.error)}`);
  status = result.status ?? 1;
  if (status !== 0) break;
}

if (keepStage) {
  console.log(`Kept the build files in ${buildTemp}.`);
} else {
  try {
    NodeFS.rmSync(buildTemp, { recursive: true, force: true, maxRetries: 10, retryDelay: 1000 });
  } catch (error) {
    console.warn(`Could not remove ${buildTemp}; delete it once nothing holds its files.`, error);
  }
}
process.exitCode = status;
